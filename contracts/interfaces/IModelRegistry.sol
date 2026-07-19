// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title IModelRegistry
/// @notice Interface for ModelRegistry to be used by IncentiveManager
interface IModelRegistry {
    enum Status { UPDATE, HALT, RESUME }

    /// @notice Get commit indices for an epoch
    function getCommitsForEpoch(uint256 epoch) external view returns (uint256[] memory);

    /// @notice Return commit metadata by index
    /// @return cid IPFS CIDv1
    /// @return publisher address of committer
    /// @return parentCid parent commit CID ("" if none)
    /// @return sizeBytes artifact size in bytes
    /// @return hyperHash hash of hyperparameters/metadata
    /// @return timestamp block timestamp when committed
    /// @return status UPDATE / HALT / RESUME
    function getCommit(uint256 index)
        external
        view
        returns (
            string memory cid,
            address publisher,
            string memory parentCid,
            uint256 sizeBytes,
            bytes32 hyperHash,
            uint256 timestamp,
            Status status
        );

    /// @notice Return total commit count
    function totalCommits() external view returns (uint256);
}
