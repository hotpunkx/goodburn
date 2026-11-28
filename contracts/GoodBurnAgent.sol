// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {GoodBurn} from "./GoodBurn.sol";
import {GoodBurnVerifier} from "./GoodBurnVerifier.sol";

/// @title GoodBurnAgent — Policy-guarded automated USDC bill settlement for donors
contract GoodBurnAgent is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct GivingPolicy {
        uint256 maxPerBill;
        uint256 dailyLimit;
        uint256 spentToday;
        uint64 windowStart;
        bool onlyVerified;
        bool active;
    }

    GoodBurn public immutable goodBurn;
    IERC20 public immutable usdc;
    GoodBurnVerifier public verifier;

    mapping(address => bool) public executors;
    mapping(address => GivingPolicy) public policies;

    event ExecutorUpdated(address indexed executor, bool active);
    event VerifierUpdated(address indexed verifier);
    event PolicyUpdated(address indexed donor, uint256 maxPerBill, uint256 dailyLimit, bool onlyVerified, bool active);
    event AutoSettled(address indexed donor, uint256 indexed billId, uint256 amount, address indexed executor);

    error ZeroAddress();
    error NotExecutor();
    error PolicyInactive();
    error UnverifiedBill();
    error BillNotOpen();
    error BillDeadlinePassed();
    error SelfPayNotAllowed();
    error ExceedsMaxPerBill();
    error ExceedsDailyLimit();

    modifier onlyExecutor() {
        if (msg.sender != owner() && !executors[msg.sender]) revert NotExecutor();
        _;
    }

    constructor(address initialOwner, GoodBurn _goodBurn, GoodBurnVerifier _verifier) Ownable(initialOwner) {
        if (initialOwner == address(0) || address(_goodBurn) == address(0)) revert ZeroAddress();
        goodBurn = _goodBurn;
        usdc = _goodBurn.usdc();
        verifier = _verifier;
    }

    function setExecutor(address executor, bool active) external onlyOwner {
        if (executor == address(0)) revert ZeroAddress();
        executors[executor] = active;
        emit ExecutorUpdated(executor, active);
    }

    function setVerifier(GoodBurnVerifier _verifier) external onlyOwner {
        verifier = _verifier;
        emit VerifierUpdated(address(_verifier));
    }

    /// @notice Donor configures automated giving limits. Donor must approve this contract for USDC.
    function setPolicy(
        uint256 maxPerBill,
        uint256 dailyLimit,
        bool onlyVerified,
        bool active
    ) external {
        GivingPolicy storage p = policies[msg.sender];
        p.maxPerBill = maxPerBill;
        p.dailyLimit = dailyLimit;
        p.onlyVerified = onlyVerified;
        p.active = active;
        if (p.windowStart == 0) {
            p.windowStart = uint64(block.timestamp);
        }
        emit PolicyUpdated(msg.sender, maxPerBill, dailyLimit, onlyVerified, active);
    }

    function pauseMyPolicy() external {
        GivingPolicy storage p = policies[msg.sender];
        p.active = false;
        emit PolicyUpdated(msg.sender, p.maxPerBill, p.dailyLimit, p.onlyVerified, false);
    }

    /// @notice Executes an automated settlement on behalf of a donor within their on-chain policy.
    function executeAutoPay(
        address donor,
        uint256 billId,
        string calldata txNote
    ) external onlyExecutor nonReentrant {
        if (donor == address(0)) revert ZeroAddress();
        GivingPolicy storage p = policies[donor];
        if (!p.active) revert PolicyInactive();

        if (p.onlyVerified) {
            if (address(verifier) == address(0) || !verifier.isVerified(billId)) {
                revert UnverifiedBill();
            }
        }

        GoodBurn.Bill memory b = goodBurn.getBill(billId);
        if (b.status != GoodBurn.BillStatus.Open) revert BillNotOpen();
        if (block.timestamp > b.deadline) revert BillDeadlinePassed();
        if (donor == b.payoutAddress) revert SelfPayNotAllowed();

        uint256 remaining = b.amount - b.funded;
        if (remaining > p.maxPerBill) revert ExceedsMaxPerBill();

        // Reset 24-hour rolling spending window if elapsed
        if (block.timestamp >= p.windowStart + 1 days) {
            p.windowStart = uint64(block.timestamp);
            p.spentToday = 0;
        }
        if (p.spentToday + remaining > p.dailyLimit) revert ExceedsDailyLimit();

        p.spentToday += remaining;

        usdc.safeTransferFrom(donor, address(this), remaining);
        usdc.forceApprove(address(goodBurn), remaining);
        goodBurn.payBillFor(donor, billId, txNote);

        emit AutoSettled(donor, billId, remaining, msg.sender);
    }
}
