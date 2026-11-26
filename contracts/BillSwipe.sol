// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title GoodBurn (BillSwipe) — Zero-custody & Vault-enabled USDC bill settlement on Arc
contract BillSwipe is Ownable, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    enum BillStatus {
        Open,
        Paid,
        Cancelled,
        Expired
    }

    struct Bill {
        uint256 id;
        address requester;
        address payoutAddress;
        uint256 amount;
        uint256 funded;
        string metadataURI;
        uint256 deadline;
        BillStatus status;
        address paidBy;
        uint256 paidAt;
        string txNote;
    }

    mapping(uint256 => Bill) public bills;
    uint256 public billCount;
    mapping(address => uint256) public openBillCount;

    /// @notice True when the bill has no requester wallet and is settled manually by the GoodBurn team.
    mapping(uint256 => bool) public isExternalBill;
    /// @notice Proof URI recorded by the GoodBurn team after fulfilling an external-link bill.
    mapping(uint256 => string) public manualFulfillmentProof;
    /// @notice Pre-funded USDC vault balance per donor (withdrawable anytime).
    mapping(address => uint256) public donorBalance;

    uint256 public constant MAX_OPEN_BILLS = 5;
    uint256 public constant MAX_FEE_BPS = 1000; // 10.00%
    uint256 public constant MAX_BATCH_SIZE = 20;

    uint256 public feeBps;
    uint256 public manualFeeBps = 1000; // 10% default for external-link manual payouts
    address public feeRecipient;
    address public manualTreasury;
    IERC20 public immutable usdc;

    error BillNotFound(uint256 id);
    error BillNotOpen(uint256 id);
    error NotRequester(uint256 id);
    error TooManyOpenBills(address requester);
    error AmountIsZero();
    error DeadlineMustBeFuture();
    error SelfPayNotAllowed();
    error OverpayNotAllowed(uint256 remaining);
    error FeeTooHigh(uint256 feeBps);
    error InvalidFeeRecipient();
    error ZeroAddress();
    error MetadataURIEmpty();
    error EmptyBatch();
    error BatchTooLarge(uint256 length);
    error InsufficientVaultBalance(uint256 available, uint256 required);
    error NotExternalBill(uint256 id);

    event BillCreated(
        uint256 indexed id,
        address indexed requester,
        address payoutAddress,
        uint256 amount,
        string metadataURI,
        uint256 deadline
    );
    event BillPaid(
        uint256 indexed id,
        address indexed payer,
        address indexed requester,
        uint256 amount,
        string txNote,
        uint256 timestamp
    );
    event BillContribution(uint256 indexed id, address indexed contributor, uint256 amount, uint256 funded, uint256 total);
    event BillPassed(uint256 indexed id, address indexed passer, uint256 timestamp);
    event BillCancelled(uint256 indexed id, address indexed requester);
    event BillExpired(uint256 indexed id);
    event FeeUpdated(uint256 feeBps, address feeRecipient);
    event ManualFeeUpdated(uint256 manualFeeBps, address manualTreasury);
    event ManualBillFulfilled(uint256 indexed id, string proofURI);
    event VaultDeposited(address indexed donor, uint256 amount, uint256 newBalance);
    event VaultWithdrawn(address indexed donor, uint256 amount, uint256 newBalance);

    /// @notice Creates a new GoodBurn / BillSwipe contract.
    constructor(address _usdc, address _owner, uint256 _feeBps, address _feeRecipient) Ownable(_owner) {
        if (_usdc == address(0)) revert ZeroAddress();
        if (_feeBps > MAX_FEE_BPS) revert FeeTooHigh(_feeBps);
        if (_feeBps > 0 && _feeRecipient == address(0)) revert InvalidFeeRecipient();

        usdc = IERC20(_usdc);
        feeBps = _feeBps;
        feeRecipient = _feeRecipient;
        manualTreasury = _feeRecipient != address(0) ? _feeRecipient : _owner;
    }

    /// @notice Creates a new bill request (4-arg backwards-compatible overload).
    function createBill(
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress
    ) external whenNotPaused returns (uint256 billId) {
        return _createBill(amount, metadataURI, deadline, payoutAddress, false);
    }

    /// @notice Creates a new bill request, optionally flagged as an external donation link (10% manual fee).
    function createBill(
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink
    ) external whenNotPaused returns (uint256 billId) {
        return _createBill(amount, metadataURI, deadline, payoutAddress, isExternalLink);
    }

    function _createBill(
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink
    ) internal returns (uint256 billId) {
        if (amount == 0) revert AmountIsZero();
        if (bytes(metadataURI).length == 0) revert MetadataURIEmpty();
        if (deadline <= block.timestamp) revert DeadlineMustBeFuture();
        if (openBillCount[msg.sender] >= MAX_OPEN_BILLS) revert TooManyOpenBills(msg.sender);

        if (isExternalLink) {
            payoutAddress = manualTreasury;
        } else if (payoutAddress == address(0)) {
            payoutAddress = msg.sender;
        }

        billId = ++billCount;
        bills[billId] = Bill({
            id: billId,
            requester: msg.sender,
            payoutAddress: payoutAddress,
            amount: amount,
            funded: 0,
            metadataURI: metadataURI,
            deadline: deadline,
            status: BillStatus.Open,
            paidBy: address(0),
            paidAt: 0,
            txNote: ""
        });

        if (isExternalLink) {
            isExternalBill[billId] = true;
        }

        openBillCount[msg.sender] += 1;

        emit BillCreated(billId, msg.sender, payoutAddress, amount, metadataURI, deadline);
    }

    /// @notice Pays the remaining amount of an open bill in one transaction from wallet.
    function payBill(uint256 id, string calldata txNote) external nonReentrant whenNotPaused {
        _settleBillFromWallet(id, msg.sender, txNote);
    }

    /// @notice Pays multiple open bills in a single transaction from wallet.
    function payBatch(uint256[] calldata ids, string calldata txNote) external nonReentrant whenNotPaused {
        uint256 len = ids.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len);

        for (uint256 i = 0; i < len; ++i) {
            _settleBillFromWallet(ids[i], msg.sender, txNote);
        }
    }

    /// @notice Contributes a partial or full remaining amount to an open bill.
    function contribute(uint256 id, uint256 amount, string calldata txNote) external nonReentrant whenNotPaused {
        Bill storage bill = _requireOpenBill(id);

        if (msg.sender == bill.payoutAddress) revert SelfPayNotAllowed();
        if (amount == 0) revert AmountIsZero();

        uint256 remaining = bill.amount - bill.funded;
        if (amount > remaining) revert OverpayNotAllowed(remaining);

        uint256 activeBps = isExternalBill[id] ? manualFeeBps : feeBps;
        uint256 fee = (amount * activeBps) / 10_000;
        _collectPayment(msg.sender, bill.payoutAddress, amount, fee);

        bill.funded += amount;

        emit BillContribution(id, msg.sender, amount, bill.funded, bill.amount);

        if (bill.funded >= bill.amount) {
            bill.status = BillStatus.Paid;
            bill.paidBy = msg.sender;
            bill.paidAt = block.timestamp;
            bill.txNote = txNote;

            _decrementOpenBillCount(bill.requester);

            emit BillPaid(id, msg.sender, bill.requester, bill.amount, txNote, block.timestamp);
        }
    }

    // ── Donor Pre-Funded Vault ───────────────────────────────────────────────

    /// @notice Deposits USDC into the caller's personal GoodBurn Vault for instant 1-sign payments.
    function deposit(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert AmountIsZero();
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        donorBalance[msg.sender] += amount;
        emit VaultDeposited(msg.sender, amount, donorBalance[msg.sender]);
    }

    /// @notice Withdraws unused USDC from the caller's personal GoodBurn Vault.
    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert AmountIsZero();
        uint256 bal = donorBalance[msg.sender];
        if (bal < amount) revert InsufficientVaultBalance(bal, amount);
        donorBalance[msg.sender] = bal - amount;
        usdc.safeTransfer(msg.sender, amount);
        emit VaultWithdrawn(msg.sender, amount, donorBalance[msg.sender]);
    }

    /// @notice Pays a single open bill using pre-deposited Vault balance (no ERC-20 approve needed).
    function payFromVault(uint256 id, string calldata txNote) external nonReentrant whenNotPaused {
        _settleBillFromVault(id, msg.sender, txNote);
    }

    /// @notice Pays multiple open bills in one transaction using pre-deposited Vault balance.
    function payBatchFromVault(uint256[] calldata ids, string calldata txNote) external nonReentrant whenNotPaused {
        uint256 len = ids.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len);

        for (uint256 i = 0; i < len; ++i) {
            _settleBillFromVault(ids[i], msg.sender, txNote);
        }
    }

    // ── External Link Fulfillment Proof ──────────────────────────────────────

    /// @notice Records proof after the GoodBurn team manually pays an external-link bill.
    function markManualFulfilled(uint256 id, string calldata proofURI) external onlyOwner {
        _requireBillExists(id);
        if (!isExternalBill[id]) revert NotExternalBill(id);
        manualFulfillmentProof[id] = proofURI;
        emit ManualBillFulfilled(id, proofURI);
    }

    /// @notice Emits an event to indicate a bill was passed.
    function passBill(uint256 id) external {
        _requireBillExists(id);
        emit BillPassed(id, msg.sender, block.timestamp);
    }

    /// @notice Cancels an open bill. Callable only by the bill requester.
    function cancelBill(uint256 id) external {
        Bill storage bill = _requireOpenBill(id);
        if (msg.sender != bill.requester) revert NotRequester(id);

        bill.status = BillStatus.Cancelled;
        _decrementOpenBillCount(bill.requester);

        emit BillCancelled(id, bill.requester);
    }

    /// @notice Marks an open bill as expired if its deadline has passed.
    function markExpired(uint256 id) external {
        Bill storage bill = _requireOpenBill(id);
        if (block.timestamp <= bill.deadline) revert DeadlineMustBeFuture();

        bill.status = BillStatus.Expired;
        _decrementOpenBillCount(bill.requester);

        emit BillExpired(id);
    }

    /// @notice Updates direct-wallet protocol fee settings (e.g. 500 = 5%).
    function setFee(uint256 newFeeBps, address newFeeRecipient) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps);
        if (newFeeBps > 0 && newFeeRecipient == address(0)) revert InvalidFeeRecipient();

        feeBps = newFeeBps;
        feeRecipient = newFeeRecipient;

        emit FeeUpdated(newFeeBps, newFeeRecipient);
    }

    /// @notice Updates manual external-link fee settings (e.g. 1000 = 10%) and team treasury.
    function setManualFee(uint256 newManualFeeBps, address newManualTreasury) external onlyOwner {
        if (newManualFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newManualFeeBps);
        if (newManualTreasury == address(0)) revert ZeroAddress();

        manualFeeBps = newManualFeeBps;
        manualTreasury = newManualTreasury;

        emit ManualFeeUpdated(newManualFeeBps, newManualTreasury);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function renounceOwnership() public override onlyOwner {
        if (paused()) revert("BillSwipe: renounce blocked while paused");
        super.renounceOwnership();
    }

    function getBill(uint256 id) external view returns (Bill memory) {
        _requireBillExists(id);
        return bills[id];
    }

    function getOpenBillCount(address user) external view returns (uint256) {
        return openBillCount[user];
    }

    function _settleBillFromWallet(uint256 id, address payer, string calldata txNote) internal {
        Bill storage bill = _requireOpenBill(id);
        if (payer == bill.payoutAddress) revert SelfPayNotAllowed();

        uint256 remaining = bill.amount - bill.funded;
        uint256 activeBps = isExternalBill[id] ? manualFeeBps : feeBps;
        uint256 fee = (remaining * activeBps) / 10_000;

        _collectPayment(payer, bill.payoutAddress, remaining, fee);

        bill.funded = bill.amount;
        bill.status = BillStatus.Paid;
        bill.paidBy = payer;
        bill.paidAt = block.timestamp;
        bill.txNote = txNote;

        _decrementOpenBillCount(bill.requester);

        emit BillPaid(id, payer, bill.requester, bill.amount, txNote, block.timestamp);
    }

    function _settleBillFromVault(uint256 id, address payer, string calldata txNote) internal {
        Bill storage bill = _requireOpenBill(id);
        if (payer == bill.payoutAddress) revert SelfPayNotAllowed();

        uint256 remaining = bill.amount - bill.funded;
        uint256 bal = donorBalance[payer];
        if (bal < remaining) revert InsufficientVaultBalance(bal, remaining);

        donorBalance[payer] = bal - remaining;

        uint256 activeBps = isExternalBill[id] ? manualFeeBps : feeBps;
        uint256 fee = (remaining * activeBps) / 10_000;
        _distributeFromContract(bill.payoutAddress, remaining, fee);

        bill.funded = bill.amount;
        bill.status = BillStatus.Paid;
        bill.paidBy = payer;
        bill.paidAt = block.timestamp;
        bill.txNote = txNote;

        _decrementOpenBillCount(bill.requester);

        emit BillPaid(id, payer, bill.requester, bill.amount, txNote, block.timestamp);
    }

    function _requireBillExists(uint256 id) internal view {
        if (id == 0 || id > billCount) revert BillNotFound(id);
    }

    function _requireOpenBill(uint256 id) internal view returns (Bill storage bill) {
        _requireBillExists(id);
        bill = bills[id];
        if (bill.status != BillStatus.Open) revert BillNotOpen(id);
    }

    function _decrementOpenBillCount(address requester) internal {
        uint256 current = openBillCount[requester];
        if (current > 0) {
            openBillCount[requester] = current - 1;
        }
    }

    function _collectPayment(address payer, address payoutAddress, uint256 grossAmount, uint256 fee) internal {
        if (fee == 0 || feeRecipient == address(0) || feeRecipient == payoutAddress) {
            usdc.safeTransferFrom(payer, payoutAddress, grossAmount);
            return;
        }

        uint256 netAmount = grossAmount - fee;
        usdc.safeTransferFrom(payer, payoutAddress, netAmount);
        usdc.safeTransferFrom(payer, feeRecipient, fee);
    }

    function _distributeFromContract(address payoutAddress, uint256 grossAmount, uint256 fee) internal {
        if (fee == 0 || feeRecipient == address(0) || feeRecipient == payoutAddress) {
            usdc.safeTransfer(payoutAddress, grossAmount);
            return;
        }

        uint256 netAmount = grossAmount - fee;
        usdc.safeTransfer(payoutAddress, netAmount);
        usdc.safeTransfer(feeRecipient, fee);
    }
}
