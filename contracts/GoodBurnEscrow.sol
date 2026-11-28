// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {GoodBurn} from "./GoodBurn.sol";

/// @title GoodBurnEscrow — Timelocked USDC escrow for external-link donations with guaranteed auto-refund
contract GoodBurnEscrow is Ownable2Step, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    enum EscrowStatus {
        Locked,
        Released,
        Refunded
    }

    struct EscrowRecord {
        uint256 billId;
        address donor;
        uint256 grossAmount;
        uint256 feeAmount;
        uint64 fulfillDeadline;
        EscrowStatus status;
        string proofURI;
    }

    uint256 public constant MAX_FEE_BPS = 2000; // 20% hard cap

    GoodBurn public immutable goodBurn;
    IERC20 public immutable usdc;
    address public treasury;
    address public feeRecipient;
    uint256 public feeBps = 1000; // 10% manual fulfillment fee
    uint64 public defaultFulfillWindow = 7 days;

    uint256 public escrowCount;
    mapping(uint256 => EscrowRecord) public escrows;

    event EscrowLocked(uint256 indexed escrowId, uint256 indexed billId, address indexed donor, uint256 grossAmount, uint64 fulfillDeadline);
    event EscrowReleased(uint256 indexed escrowId, uint256 netToTreasury, uint256 feeAmount, string proofURI);
    event EscrowRefunded(uint256 indexed escrowId, address indexed donor, uint256 amount);
    event ConfigUpdated(address treasury, address feeRecipient, uint256 feeBps, uint64 fulfillWindow);

    error ZeroAddress();
    error ZeroAmount();
    error InvalidBillId();
    error NotExternalBill();
    error BillNotOpen();
    error BillExpired();
    error AmountMismatch();
    error InvalidFee();
    error InvalidState();
    error EmptyProof();
    error DeadlineNotReached();
    error DeadlinePassed();
    error NotAuthorized();

    constructor(
        address initialOwner,
        GoodBurn _goodBurn,
        address _treasury,
        address _feeRecipient
    ) Ownable(initialOwner) {
        if (initialOwner == address(0) || address(_goodBurn) == address(0) || _treasury == address(0) || _feeRecipient == address(0)) {
            revert ZeroAddress();
        }
        goodBurn = _goodBurn;
        usdc = _goodBurn.usdc();
        treasury = _treasury;
        feeRecipient = _feeRecipient;
    }

    function setConfig(
        address _treasury,
        address _feeRecipient,
        uint256 _feeBps,
        uint64 _fulfillWindow
    ) external onlyOwner {
        if (_treasury == address(0) || _feeRecipient == address(0)) revert ZeroAddress();
        if (_feeBps > MAX_FEE_BPS || _fulfillWindow < 1 days) revert InvalidFee();
        treasury = _treasury;
        feeRecipient = _feeRecipient;
        feeBps = _feeBps;
        defaultFulfillWindow = _fulfillWindow;
        emit ConfigUpdated(_treasury, _feeRecipient, _feeBps, _fulfillWindow);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Locks donor USDC in escrow for a valid open external-link GoodBurn bill.
    function lockForExternalBill(uint256 billId, uint256 grossAmount) external nonReentrant whenNotPaused returns (uint256 escrowId) {
        if (billId == 0) revert InvalidBillId();
        if (grossAmount == 0) revert ZeroAmount();
        if (!goodBurn.isExternalBill(billId)) revert NotExternalBill();

        GoodBurn.Bill memory b = goodBurn.getBill(billId);
        if (b.status != GoodBurn.BillStatus.Open) revert BillNotOpen();
        if (block.timestamp > b.deadline) revert BillExpired();
        if (grossAmount != b.amount - b.funded) revert AmountMismatch();

        uint256 fee = (grossAmount * feeBps) / 10_000;
        uint64 deadline = uint64(block.timestamp) + defaultFulfillWindow;

        escrowId = ++escrowCount;
        escrows[escrowId] = EscrowRecord({
            billId: billId,
            donor: msg.sender,
            grossAmount: grossAmount,
            feeAmount: fee,
            fulfillDeadline: deadline,
            status: EscrowStatus.Locked,
            proofURI: ""
        });

        usdc.safeTransferFrom(msg.sender, address(this), grossAmount);
        emit EscrowLocked(escrowId, billId, msg.sender, grossAmount, deadline);
    }

    /// @notice Releases escrowed funds before fulfillDeadline after posting non-empty fulfillment proof, and marks the GoodBurn bill Paid.
    function releaseWithProof(uint256 escrowId, string calldata proofURI) external onlyOwner nonReentrant {
        if (escrowId == 0 || escrowId > escrowCount) revert InvalidState();
        EscrowRecord storage r = escrows[escrowId];
        if (r.status != EscrowStatus.Locked) revert InvalidState();
        if (block.timestamp > r.fulfillDeadline) revert DeadlinePassed();
        if (bytes(proofURI).length == 0) revert EmptyProof();

        r.status = EscrowStatus.Released;
        r.proofURI = proofURI;

        uint256 net = r.grossAmount - r.feeAmount;
        if (r.feeAmount > 0) usdc.safeTransfer(feeRecipient, r.feeAmount);
        if (net > 0) usdc.safeTransfer(treasury, net);

        goodBurn.markEscrowFulfilled(r.billId, r.donor, proofURI);
        emit EscrowReleased(escrowId, net, r.feeAmount, proofURI);
    }

    /// @notice Refunds full USDC to donor if fulfillment deadline expired without proof (never paused).
    function claimRefund(uint256 escrowId) external nonReentrant {
        if (escrowId == 0 || escrowId > escrowCount) revert InvalidState();
        EscrowRecord storage r = escrows[escrowId];
        if (r.status != EscrowStatus.Locked) revert InvalidState();
        if (msg.sender != r.donor && msg.sender != owner()) revert NotAuthorized();
        if (block.timestamp <= r.fulfillDeadline) revert DeadlineNotReached();

        r.status = EscrowStatus.Refunded;
        usdc.safeTransfer(r.donor, r.grossAmount);
        emit EscrowRefunded(escrowId, r.donor, r.grossAmount);
    }
}
