// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title GoodBurnEscrow — Timelocked USDC escrow for external-link donations with auto-refund
contract GoodBurnEscrow is Ownable, ReentrancyGuard {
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
    error InvalidFee();
    error InvalidState();
    error DeadlineNotReached();
    error NotAuthorized();

    constructor(
        address initialOwner,
        IERC20 _usdc,
        address _treasury,
        address _feeRecipient
    ) Ownable(initialOwner) {
        if (address(_usdc) == address(0) || _treasury == address(0) || _feeRecipient == address(0)) {
            revert ZeroAddress();
        }
        usdc = _usdc;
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
        if (_feeBps > 2000 || _fulfillWindow < 1 days) revert InvalidFee();
        treasury = _treasury;
        feeRecipient = _feeRecipient;
        feeBps = _feeBps;
        defaultFulfillWindow = _fulfillWindow;
        emit ConfigUpdated(_treasury, _feeRecipient, _feeBps, _fulfillWindow);
    }

    /// @notice Locks donor USDC in escrow until GoodBurn fulfills the external donation link.
    function lockForExternalBill(uint256 billId, uint256 grossAmount) external nonReentrant returns (uint256 escrowId) {
        if (grossAmount == 0) revert ZeroAmount();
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

    /// @notice Releases escrowed funds to treasury + feeRecipient after posting fulfillment proof.
    function releaseWithProof(uint256 escrowId, string calldata proofURI) external onlyOwner nonReentrant {
        EscrowRecord storage r = escrows[escrowId];
        if (r.status != EscrowStatus.Locked) revert InvalidState();

        r.status = EscrowStatus.Released;
        r.proofURI = proofURI;

        uint256 net = r.grossAmount - r.feeAmount;
        if (r.feeAmount > 0) usdc.safeTransfer(feeRecipient, r.feeAmount);
        if (net > 0) usdc.safeTransfer(treasury, net);

        emit EscrowReleased(escrowId, net, r.feeAmount, proofURI);
    }

    /// @notice Refunds full USDC to donor if fulfillment deadline expired without proof.
    function claimRefund(uint256 escrowId) external nonReentrant {
        EscrowRecord storage r = escrows[escrowId];
        if (r.status != EscrowStatus.Locked) revert InvalidState();
        if (msg.sender != r.donor && msg.sender != owner()) revert NotAuthorized();
        if (block.timestamp <= r.fulfillDeadline) revert DeadlineNotReached();

        r.status = EscrowStatus.Refunded;
        usdc.safeTransfer(r.donor, r.grossAmount);
        emit EscrowRefunded(escrowId, r.donor, r.grossAmount);
    }
}
