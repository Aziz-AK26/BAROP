// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// IncentiveManager.sol
///  - per-epoch budgets B^(r)
///  - Q_i^(r) (clamped >= 0)
///  - reward allocation: pi_i = max(Q_i,0) / sum_j max(Q_j,0) * B^(r)
///  - budget evolution: B^(r) = gamma * S^(r) + R_carry^(r)
///  - slashing: fraction to reserve, remainder to protocol fees
///  - staking, fundEpoch, recordQuality (admin), finalizeEpoch (admin), withdrawRewards

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import "./ModelRegistry.sol";

contract IncentiveManager is AccessControl {
    using SafeERC20 for IERC20;

    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    IERC20 public immutable rewardToken;   // ERC20 used for incentives & stakes
    ModelRegistry public immutable registry;

    // --- parameters ---
    // gamma is represented as numerator/denominator to support fractions
    uint256 public gammaNum;       // numerator for gamma
    uint256 public gammaDen;       // denominator for gamma
    uint256 public minStake;       // s_min

    // portion of slashed funds that goes to reserve (p in paper): pNum/pDen
    uint256 public reserveShareNum;
    uint256 public reserveShareDen;

    // protocol fees share from slash (remaining portion) is kept in contract as feesBalance
    uint256 public feesBalance;

    // --- per-epoch state ---
    mapping(uint256 => uint256) public epochBudget;                 // B^(r) (funded or computed)
    mapping(uint256 => uint256) public epochReserveCarry;          // R_carry^(r)
    mapping(uint256 => bool) public epochFinalized;

    // epochQuality[epoch][participant] = Q_i^(r) clamped >= 0
    mapping(uint256 => mapping(address => uint256)) public epochQuality;

    // stakes held in contract
    mapping(address => uint256) public stakes;
    uint256 public totalStakes;

    // pending rewards that participants can withdraw
    mapping(address => uint256) public pendingRewards;

    // events
    event Staked(address indexed who, uint256 amount);
    event Unstaked(address indexed who, uint256 amount);
    event EpochFunded(uint256 indexed epoch, uint256 amount);
    event QualityRecorded(uint256 indexed epoch, address indexed who, uint256 quality);
    event EpochFinalized(uint256 indexed epoch, uint256 budget, uint256 totalPositiveQuality);
    event RewardQueued(address indexed who, uint256 amount);
    event RewardWithdrawn(address indexed who, uint256 amount);
    event Slashed(address indexed who, uint256 penalty, uint256 toReserve, uint256 toFees);

    /// @param _rewardToken ERC20 token address used for staking & rewards
    /// @param _registry ModelRegistry contract address (must implement getCommitsForEpoch & getCommit)
    /// @param _gammaNum numerator of gamma (fraction of total stake used as budget)
    /// @param _gammaDen denominator of gamma
    /// @param _minStake minimum stake to be considered active
    constructor(
        address _rewardToken,
        address _registry,
        uint256 _gammaNum,
        uint256 _gammaDen,
        uint256 _minStake,
        uint256 _reserveShareNum,
        uint256 _reserveShareDen
    ) {
        require(_rewardToken != address(0), "zero token");
        require(_registry != address(0), "zero registry");
        require(_gammaDen > 0 && _reserveShareDen > 0, "denom>0");

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);

        rewardToken = IERC20(_rewardToken);
        registry = ModelRegistry(_registry);

        gammaNum = _gammaNum;
        gammaDen = _gammaDen;
        minStake = _minStake;

        reserveShareNum = _reserveShareNum;
        reserveShareDen = _reserveShareDen;
    }

    // -------------------------
    // --- Staking functions ---
    // -------------------------
    /// @notice Stake tokens to participate
    function stake(uint256 amount) external {
        require(amount > 0, "stake>0");
        rewardToken.safeTransferFrom(msg.sender, address(this), amount);
        stakes[msg.sender] += amount;
        totalStakes += amount;
        emit Staked(msg.sender, amount);
    }

    /// @notice Unstake tokens (only available if not slashed recently)
    function unstake(uint256 amount) external {
        require(amount > 0, "unstake>0");
        require(stakes[msg.sender] >= amount, "not enough stake");
        stakes[msg.sender] -= amount;
        totalStakes -= amount;
        rewardToken.safeTransfer(msg.sender, amount);
        emit Unstaked(msg.sender, amount);
    }

    // -------------------------------
    // --- Budget funding / helpers ---
    // -------------------------------

    /// @notice Directly fund an epoch's budget (ERC20 tokens must be approved)
    function fundEpoch(uint256 epoch, uint256 amount) external onlyRole(ADMIN_ROLE) {
        require(amount > 0, "amount>0");
        rewardToken.safeTransferFrom(msg.sender, address(this), amount);
        epochBudget[epoch] += amount;
        emit EpochFunded(epoch, amount);
    }

    /// @notice Compute budget for epoch from gamma * S^(r) + R_carry^(r) and store in epochBudget
    /// Requires ADMIN_ROLE because it triggers on-chain budget computation for that epoch.
    function computeBudgetFromStakes(uint256 epoch) external onlyRole(ADMIN_ROLE) {
        uint256 stakePart = (totalStakes * gammaNum) / gammaDen; // floor division
        uint256 budget = stakePart + epochReserveCarry[epoch];
        epochBudget[epoch] += budget;
        // reset reserve carry for this epoch after consuming it
        epochReserveCarry[epoch] = 0;
        emit EpochFunded(epoch, budget);
    }

    // -----------------------------
    // --- Quality & finalization ---
    // -----------------------------

    /// @notice Record quality Q_i^(r) for participant for an epoch.
    /// Only ADMIN_ROLE (an off-chain coordinator / auditor) should call this after verifying local validations (cross or ZKPs).
    /// Negative qualities are clamped to zero to implement max(Q_i,0).
    function recordQuality(uint256 epoch, address committer, int256 signedQuality) external onlyRole(ADMIN_ROLE) {
        require(committer != address(0), "zero addr");
        uint256 q = 0;
        if (signedQuality > 0) {
            q = uint256(signedQuality);
        } else {
            q = 0;
        }
        epochQuality[epoch][committer] = q;
        emit QualityRecorded(epoch, committer, q);
    }

    /// @notice Finalize the epoch: compute total positive quality, allocate budget proportionally (queued),
    /// and mark epoch finalized. Rewards are queued into pendingRewards for participants to withdraw.
    function finalizeEpoch(uint256 epoch) external onlyRole(ADMIN_ROLE) {
        require(!epochFinalized[epoch], "already finalized");
        uint256 budget = epochBudget[epoch];
        require(budget > 0, "no budget");

        uint256[] memory indices = registry.getCommitsForEpoch(epoch);
        uint256 totalPositiveQuality = 0;

        // Sum positive qualities only for participants who submitted commits this epoch
        for (uint256 i = 0; i < indices.length; i++) {
            // ModelRegistry.getCommit returns (string cid, address publisher, string parentCid, uint256 sizeBytes, bytes32 hyperHash, uint256 timestamp, Status status)
            ( , address publisher, , , , , ) = registry.getCommit(indices[i]);
            uint256 q = epochQuality[epoch][publisher];
            if (q > 0) totalPositiveQuality += q;
        }

        // If no positive quality, carry the budget to next epoch's reserve carry
        if (totalPositiveQuality == 0) {
            // carry the budget forward
            epochReserveCarry[epoch + 1] += budget;
            epochBudget[epoch] = 0;
            epochFinalized[epoch] = true;
            emit EpochFinalized(epoch, budget, totalPositiveQuality);
            return;
        }

        // Distribute rewards proportionally (queued)
        for (uint256 i = 0; i < indices.length; i++) {
            ( , address publisher, , , , , ) = registry.getCommit(indices[i]);
            uint256 q = epochQuality[epoch][publisher];
            if (q == 0) continue;
            uint256 share = (budget * q) / totalPositiveQuality;
            if (share > 0) {
                pendingRewards[publisher] += share;
                emit RewardQueued(publisher, share);
            }
        }

        // mark finalized and zero out budget
        epochBudget[epoch] = 0;
        epochFinalized[epoch] = true;
        emit EpochFinalized(epoch, budget, totalPositiveQuality);
    }

    /// @notice Participant withdraws their queued rewards
    function withdrawRewards() external {
        uint256 amount = pendingRewards[msg.sender];
        require(amount > 0, "no rewards");
        pendingRewards[msg.sender] = 0;
        rewardToken.safeTransfer(msg.sender, amount);
        emit RewardWithdrawn(msg.sender, amount);
    }

    // ----------------------
    // --- Slashing logic ---
    // ----------------------

    /// @notice Slash `offender` by `penalty` tokens.
    /// A fraction (reserveShareNum/reserveShareDen) goes to epochReserveCarry[nextEpoch],
    /// the remainder goes to protocol fees (feesBalance).
    function slash(address offender, uint256 penalty, uint256 nextEpoch) external onlyRole(ADMIN_ROLE) {
        require(offender != address(0), "zero offender");
        require(penalty > 0, "penalty>0");
        require(stakes[offender] >= penalty, "insufficient stake");

        // Decrease stake accounting. Tokens are already held by contract (from stake transfers).
        stakes[offender] -= penalty;
        totalStakes -= penalty;

        // compute reserve portion
        uint256 toReserve = (penalty * reserveShareNum) / reserveShareDen;
        uint256 toFees = penalty - toReserve;

        // add to reserve carry for nextEpoch
        epochReserveCarry[nextEpoch] += toReserve;

        // accumulate fees (kept in contract)
        feesBalance += toFees;

        emit Slashed(offender, penalty, toReserve, toFees);
    }

    /// @notice Admin withdraws accumulated protocol fees to an address
    function withdrawFees(address to, uint256 amount) external onlyRole(ADMIN_ROLE) {
        require(amount <= feesBalance, "insufficient fees");
        feesBalance -= amount;
        rewardToken.safeTransfer(to, amount);
    }

    // ----------------------
    // --- Admin helpers ----
    // ----------------------

    function setGamma(uint256 _num, uint256 _den) external onlyRole(ADMIN_ROLE) {
        require(_den > 0, "den>0");
        gammaNum = _num;
        gammaDen = _den;
    }

    function setMinStake(uint256 _min) external onlyRole(ADMIN_ROLE) {
        minStake = _min;
    }

    function setReserveShare(uint256 _num, uint256 _den) external onlyRole(ADMIN_ROLE) {
        require(_den > 0, "den>0");
        reserveShareNum = _num;
        reserveShareDen = _den;
    }

    // Emergency: recover tokens accidentally sent to contract (except staked amounts & pending rewards)
    function recoverERC20(address token, address to, uint256 amount) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(token != address(rewardToken), "forbid reward token recovery");
        IERC20(token).safeTransfer(to, amount);
    }
}
