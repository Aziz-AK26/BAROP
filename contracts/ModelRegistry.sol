// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ModelRegistry
/// @notice Records model commits (CIDv1), parent pointer, minimal metadata, and statuses (UPDATE / HALT / RESUME).
/// Permissioned: only accounts with COMMITTER_ROLE can commit and finalize epochs.

import "@openzeppelin/contracts/access/AccessControl.sol";

contract ModelRegistry is AccessControl {
    bytes32 public constant COMMITTER_ROLE = keccak256("COMMITTER_ROLE");
    bytes32 public constant FINALIZER_ROLE = keccak256("FINALIZER_ROLE");

    enum Status { UPDATE, HALT, RESUME }

    struct Commit {
        string cid;           // IPFS CIDv1
        address publisher;    // publisher address (msg.sender)
        string parentCid;     // parent CID ("" if none)
        uint256 sizeBytes;    // artifact size
        bytes32 hyperHash;    // hash of hyperparams / metadata
        uint256 timestamp;    // block.timestamp at commit
        Status status;        // UPDATE / HALT / RESUME
    }

    // epoch -> list of commit indexes
    mapping(uint256 => uint256[]) private epochCommits;
    Commit[] public commits; // indexable storage of all commits

    // governance & events
    event Committed(uint256 indexed epoch, uint256 indexed commitIndex, string cid, address indexed publisher, string parentCid, uint256 sizeBytes, bytes32 hyperHash, uint256 timestamp, Status status);
    event EpochFinalized(uint256 indexed epoch, uint256 timestamp);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COMMITTER_ROLE, admin);
        _grantRole(FINALIZER_ROLE, admin);
    }

    /// @notice Commit a model artifact for a given epoch
    function commit(uint256 epoch, string calldata cid, string calldata parentCid, uint256 sizeBytes, bytes32 hyperHash, Status status) external onlyRole(COMMITTER_ROLE) returns (uint256) {
        Commit memory c = Commit({
            cid: cid,
            publisher: msg.sender,
            parentCid: parentCid,
            sizeBytes: sizeBytes,
            hyperHash: hyperHash,
            timestamp: block.timestamp,
            status: status
        });

        commits.push(c);
        uint256 idx = commits.length - 1;
        epochCommits[epoch].push(idx);

        emit Committed(epoch, idx, cid, msg.sender, parentCid, sizeBytes, hyperHash, c.timestamp, status);
        return idx;
    }

    /// @notice Finalize an epoch (so nodes know pool is finalized). Only FINALIZER_ROLE.
    function finalizeEpoch(uint256 epoch) external onlyRole(FINALIZER_ROLE) {
        emit EpochFinalized(epoch, block.timestamp);
    }

    /// @notice Get commit indices for an epoch
    function getCommitsForEpoch(uint256 epoch) external view returns (uint256[] memory) {
        return epochCommits[epoch];
    }

    /// @notice Return commit meta by index
    function getCommit(uint256 index) external view returns (string memory cid, address publisher, string memory parentCid, uint256 sizeBytes, bytes32 hyperHash, uint256 timestamp, Status status) {
        Commit storage c = commits[index];
        return (c.cid, c.publisher, c.parentCid, c.sizeBytes, c.hyperHash, c.timestamp, c.status);
    }

    /// @notice Return total commit count
    function totalCommits() external view returns (uint256) {
        return commits.length;
    }

    // Admin helpers: grant/revoke roles
    function grantCommitter(address who) external onlyRole(DEFAULT_ADMIN_ROLE) {
        grantRole(COMMITTER_ROLE, who);
    }
    function revokeCommitter(address who) external onlyRole(DEFAULT_ADMIN_ROLE) {
        revokeRole(COMMITTER_ROLE, who);
    }
    function grantFinalizer(address who) external onlyRole(DEFAULT_ADMIN_ROLE) {
        grantRole(FINALIZER_ROLE, who);
    }
    function revokeFinalizer(address who) external onlyRole(DEFAULT_ADMIN_ROLE) {
        revokeRole(FINALIZER_ROLE, who);
    }
}
