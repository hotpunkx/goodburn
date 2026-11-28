// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title GoodBurnVerifier — On-chain verification & anti-spam registry for GoodBurn requests
contract GoodBurnVerifier is Ownable2Step {
    enum ReviewStatus {
        Unreviewed,
        Verified,
        Flagged
    }

    struct ReviewRecord {
        ReviewStatus status;
        address reviewer;
        uint64 updatedAt;
        string note;
    }

    uint256 public constant MAX_BATCH = 50;

    mapping(address => bool) public reviewers;
    mapping(uint256 => ReviewRecord) public reviews;

    event ReviewerUpdated(address indexed reviewer, bool active);
    event BillVerified(uint256 indexed billId, address indexed reviewer, string note);
    event BillFlagged(uint256 indexed billId, address indexed reviewer, string reason);
    event BillReviewCleared(uint256 indexed billId, address indexed reviewer);

    error NotReviewer();
    error ZeroAddress();
    error InvalidBillId();
    error EmptyBatch();
    error BatchTooLarge(uint256 length);

    modifier onlyReviewer() {
        if (msg.sender != owner() && !reviewers[msg.sender]) revert NotReviewer();
        _;
    }

    constructor(address initialOwner) Ownable(initialOwner) {
        if (initialOwner == address(0)) revert ZeroAddress();
    }

    function setReviewer(address reviewer, bool active) external onlyOwner {
        if (reviewer == address(0)) revert ZeroAddress();
        reviewers[reviewer] = active;
        emit ReviewerUpdated(reviewer, active);
    }

    function verifyBill(uint256 billId, string calldata note) external onlyReviewer {
        _verify(billId, note);
    }

    function verifyBatch(uint256[] calldata billIds, string calldata note) external onlyReviewer {
        uint256 len = billIds.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH) revert BatchTooLarge(len);
        for (uint256 i = 0; i < len; ++i) {
            _verify(billIds[i], note);
        }
    }

    function flagBill(uint256 billId, string calldata reason) external onlyReviewer {
        if (billId == 0) revert InvalidBillId();
        reviews[billId] = ReviewRecord({
            status: ReviewStatus.Flagged,
            reviewer: msg.sender,
            updatedAt: uint64(block.timestamp),
            note: reason
        });
        emit BillFlagged(billId, msg.sender, reason);
    }

    function clearReview(uint256 billId) external onlyReviewer {
        if (billId == 0) revert InvalidBillId();
        delete reviews[billId];
        emit BillReviewCleared(billId, msg.sender);
    }

    function isVerified(uint256 billId) external view returns (bool) {
        return reviews[billId].status == ReviewStatus.Verified;
    }

    function isFlagged(uint256 billId) external view returns (bool) {
        return reviews[billId].status == ReviewStatus.Flagged;
    }

    function _verify(uint256 billId, string calldata note) internal {
        if (billId == 0) revert InvalidBillId();
        reviews[billId] = ReviewRecord({
            status: ReviewStatus.Verified,
            reviewer: msg.sender,
            updatedAt: uint64(block.timestamp),
            note: note
        });
        emit BillVerified(billId, msg.sender, note);
    }
}
