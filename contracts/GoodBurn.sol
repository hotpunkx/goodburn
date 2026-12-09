// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title GoodBurn — Zero-custody & Vault-enabled USDC/Stock bill settlement on Base
contract GoodBurn is Ownable2Step, ReentrancyGuard, Pausable {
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
    /// @notice Sum of all donor vault balances held by this contract.
    uint256 public totalVaultBalance;

    /// @notice Approved Paymaster contracts allowed to create bills on behalf of gasless requesters.
    mapping(address => bool) public trustedPaymasters;
    /// @notice Approved Agent contracts allowed to settle bills on behalf of donors.
    mapping(address => bool) public trustedAgents;
    /// @notice Approved Escrow contracts allowed to settle external bills upon proof release.
    mapping(address => bool) public trustedEscrows;
    /// @notice Optional preferred payout token (e.g. Base B20 Tokenized Stock) declared by requester.
    mapping(uint256 => address) public preferredPayoutToken;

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
    error BillDeadlinePassed(uint256 id);
    error BillAlreadyPartiallyFunded(uint256 id);
    error InvalidPayoutAddress();
    error SelfPayNotAllowed();
    error OverpayNotAllowed(uint256 remaining);
    error FeeTooHigh(uint256 feeBps);
    error InvalidFeeRecipient();
    error ZeroAddress();
    error MetadataURIEmpty();
    error EmptyProof();
    error EmptyBatch();
    error BatchTooLarge(uint256 length);
    error InsufficientVaultBalance(uint256 available, uint256 required);
    error NotExternalBill(uint256 id);
    error NotTrustedPaymaster();
    error NotTrustedAgent();
    error NotTrustedEscrow();
    error RenounceBlockedWhilePaused();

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
    event TrustedPaymasterUpdated(address indexed paymaster, bool active);
    event TrustedAgentUpdated(address indexed agent, bool active);
    event TrustedEscrowUpdated(address indexed escrow, bool active);
    event BillPayoutTokenSet(uint256 indexed id, address indexed token);

    /// @notice Creates a new GoodBurn contract.
    /// @param _usdc Official USDC ERC-20 token address on Base.
    /// @param _owner Initial admin/owner address (2-step ownership transfer).
    /// @param _feeBps Direct-wallet fee in bps (e.g. 500 = 5%, max 1000 = 10%).
    /// @param _feeRecipient Recipient of protocol fees (required if _feeBps > 0).
    constructor(address _usdc, address _owner, uint256 _feeBps, address _feeRecipient) Ownable(_owner) {
        if (_usdc == address(0) || _owner == address(0)) revert ZeroAddress();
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
        return _createBill(msg.sender, amount, metadataURI, deadline, payoutAddress, false);
    }

    /// @notice Creates a new bill request, optionally flagged as an external donation link.
    function createBill(
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink
    ) external whenNotPaused returns (uint256 billId) {
        return _createBill(msg.sender, amount, metadataURI, deadline, payoutAddress, isExternalLink);
    }

    /// @notice Creates a bill on behalf of a gasless requester via an approved Paymaster.
    function createBillFor(
        address requester,
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink
    ) external whenNotPaused returns (uint256 billId) {
        if (!trustedPaymasters[msg.sender]) revert NotTrustedPaymaster();
        if (requester == address(0)) revert ZeroAddress();
        return _createBill(requester, amount, metadataURI, deadline, payoutAddress, isExternalLink);
    }

    function _createBill(
        address requester,
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink
    ) internal returns (uint256 billId) {
        if (amount == 0) revert AmountIsZero();
        if (bytes(metadataURI).length == 0) revert MetadataURIEmpty();
        if (deadline <= block.timestamp) revert DeadlineMustBeFuture();
        if (openBillCount[requester] >= MAX_OPEN_BILLS) revert TooManyOpenBills(requester);

        if (isExternalLink) {
            payoutAddress = manualTreasury;
        } else if (payoutAddress == address(0)) {
            payoutAddress = requester;
        } else if (payoutAddress == address(this)) {
            revert InvalidPayoutAddress();
        }

        billId = ++billCount;
        bills[billId] = Bill({
            id: billId,
            requester: requester,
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

        openBillCount[requester] += 1;

        emit BillCreated(billId, requester, payoutAddress, amount, metadataURI, deadline);
    }

    /// @notice Pays the remaining amount of an open bill in one transaction from wallet.
    function payBill(uint256 id, string calldata txNote) external nonReentrant whenNotPaused {
        _settleBillFromWallet(id, msg.sender, msg.sender, txNote);
    }

    /// @notice Pays an open bill on behalf of a donor via an approved Agent (pulling USDC from msg.sender).
    function payBillFor(address donor, uint256 id, string calldata txNote) external nonReentrant whenNotPaused {
        if (!trustedAgents[msg.sender]) revert NotTrustedAgent();
        if (donor == address(0)) revert ZeroAddress();
        _settleBillFromWallet(id, msg.sender, donor, txNote);
    }

    /// @notice Pays multiple open bills in a single transaction from wallet.
    function payBatch(uint256[] calldata ids, string calldata txNote) external nonReentrant whenNotPaused {
        uint256 len = ids.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len);

        for (uint256 i = 0; i < len; ++i) {
            _settleBillFromWallet(ids[i], msg.sender, msg.sender, txNote);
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
        address recipient = _effectiveFeeRecipient(isExternalBill[id]);
        _collectPayment(msg.sender, bill.payoutAddress, recipient, amount, fee);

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
        totalVaultBalance += amount;
        emit VaultDeposited(msg.sender, amount, donorBalance[msg.sender]);
    }

    /// @notice Withdraws unused USDC from the caller's personal GoodBurn Vault (always unpaused).
    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert AmountIsZero();
        uint256 bal = donorBalance[msg.sender];
        if (bal < amount) revert InsufficientVaultBalance(bal, amount);
        donorBalance[msg.sender] = bal - amount;
        totalVaultBalance -= amount;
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

    // ── External Link Fulfillment Proof & Admin ──────────────────────────────

    /// @notice Records proof after the GoodBurn team manually pays an external-link bill.
    function markManualFulfilled(uint256 id, string calldata proofURI) external onlyOwner {
        _requireBillExists(id);
        if (!isExternalBill[id]) revert NotExternalBill(id);
        if (bytes(proofURI).length == 0) revert EmptyProof();
        manualFulfillmentProof[id] = proofURI;
        emit ManualBillFulfilled(id, proofURI);
    }

    /// @notice Sets an optional preferred Base Tokenized Stock / ERC-20 payout token for an open bill.
    function setPreferredPayoutToken(uint256 id, address token) external {
        Bill storage bill = _requireOpenBill(id);
        if (msg.sender != bill.requester) revert NotRequester(id);
        preferredPayoutToken[id] = token;
        emit BillPayoutTokenSet(id, token);
    }

    /// @notice Emits an event to indicate a bill was passed.
    function passBill(uint256 id) external {
        _requireBillExists(id);
        emit BillPassed(id, msg.sender, block.timestamp);
    }

    /// @notice Cancels an open, unfunded bill. Callable only by the bill requester.
    function cancelBill(uint256 id) external {
        _requireBillExists(id);
        Bill storage bill = bills[id];
        if (bill.status != BillStatus.Open) revert BillNotOpen(id);
        if (msg.sender != bill.requester) revert NotRequester(id);
        if (bill.funded > 0) revert BillAlreadyPartiallyFunded(id);

        bill.status = BillStatus.Cancelled;
        _decrementOpenBillCount(bill.requester);

        emit BillCancelled(id, bill.requester);
    }

    /// @notice Marks an open bill as expired if its deadline has passed.
    function markExpired(uint256 id) external {
        _requireBillExists(id);
        Bill storage bill = bills[id];
        if (bill.status != BillStatus.Open) revert BillNotOpen(id);
        if (block.timestamp <= bill.deadline) revert DeadlineMustBeFuture();

        bill.status = BillStatus.Expired;
        _decrementOpenBillCount(bill.requester);

        emit BillExpired(id);
    }

    /// @notice Synchronizes an external bill as Paid when released from a trusted GoodBurnEscrow.
    function markEscrowFulfilled(uint256 id, address donor, string calldata proofURI) external {
        if (!trustedEscrows[msg.sender]) revert NotTrustedEscrow();
        if (donor == address(0)) revert ZeroAddress();
        if (bytes(proofURI).length == 0) revert EmptyProof();
        Bill storage bill = _requireOpenBill(id);
        if (!isExternalBill[id]) revert NotExternalBill(id);

        bill.funded = bill.amount;
        bill.status = BillStatus.Paid;
        bill.paidBy = donor;
        bill.paidAt = block.timestamp;
        manualFulfillmentProof[id] = proofURI;
        _decrementOpenBillCount(bill.requester);

        emit ManualBillFulfilled(id, proofURI);
        emit BillPaid(id, donor, bill.requester, bill.amount, "", block.timestamp);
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

    function setTrustedPaymaster(address paymaster, bool active) external onlyOwner {
        if (paymaster == address(0)) revert ZeroAddress();
        trustedPaymasters[paymaster] = active;
        emit TrustedPaymasterUpdated(paymaster, active);
    }

    function setTrustedAgent(address agent, bool active) external onlyOwner {
        if (agent == address(0)) revert ZeroAddress();
        trustedAgents[agent] = active;
        emit TrustedAgentUpdated(agent, active);
    }

    function setTrustedEscrow(address escrow, bool active) external onlyOwner {
        if (escrow == address(0)) revert ZeroAddress();
        trustedEscrows[escrow] = active;
        emit TrustedEscrowUpdated(escrow, active);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function renounceOwnership() public override onlyOwner {
        if (paused()) revert RenounceBlockedWhilePaused();
        super.renounceOwnership();
    }

    function getBill(uint256 id) external view returns (Bill memory) {
        _requireBillExists(id);
        return bills[id];
    }

    function getOpenBillCount(address user) external view returns (uint256) {
        return openBillCount[user];
    }

    function _settleBillFromWallet(
        uint256 id,
        address tokenSource,
        address attributedDonor,
        string calldata txNote
    ) internal {
        Bill storage bill = _requireOpenBill(id);
        if (attributedDonor == bill.payoutAddress) revert SelfPayNotAllowed();

        uint256 remaining = bill.amount - bill.funded;
        uint256 activeBps = isExternalBill[id] ? manualFeeBps : feeBps;
        uint256 fee = (remaining * activeBps) / 10_000;
        address recipient = _effectiveFeeRecipient(isExternalBill[id]);

        _collectPayment(tokenSource, bill.payoutAddress, recipient, remaining, fee);

        bill.funded = bill.amount;
        bill.status = BillStatus.Paid;
        bill.paidBy = attributedDonor;
        bill.paidAt = block.timestamp;
        bill.txNote = txNote;

        _decrementOpenBillCount(bill.requester);

        emit BillPaid(id, attributedDonor, bill.requester, bill.amount, txNote, block.timestamp);
    }

    function _settleBillFromVault(uint256 id, address payer, string calldata txNote) internal {
        Bill storage bill = _requireOpenBill(id);
        if (payer == bill.payoutAddress) revert SelfPayNotAllowed();

        uint256 remaining = bill.amount - bill.funded;
        uint256 bal = donorBalance[payer];
        if (bal < remaining) revert InsufficientVaultBalance(bal, remaining);

        donorBalance[payer] = bal - remaining;
        totalVaultBalance -= remaining;

        uint256 activeBps = isExternalBill[id] ? manualFeeBps : feeBps;
        uint256 fee = (remaining * activeBps) / 10_000;
        address recipient = _effectiveFeeRecipient(isExternalBill[id]);
        _distributeFromContract(bill.payoutAddress, recipient, remaining, fee);

        bill.funded = bill.amount;
        bill.status = BillStatus.Paid;
        bill.paidBy = payer;
        bill.paidAt = block.timestamp;
        bill.txNote = txNote;

        _decrementOpenBillCount(bill.requester);

        emit BillPaid(id, payer, bill.requester, bill.amount, txNote, block.timestamp);
    }

    function _effectiveFeeRecipient(bool isExt) internal view returns (address) {
        if (feeRecipient != address(0)) return feeRecipient;
        return isExt ? manualTreasury : address(0);
    }

    function _requireBillExists(uint256 id) internal view {
        if (id == 0 || id > billCount) revert BillNotFound(id);
    }

    function _requireOpenBill(uint256 id) internal view returns (Bill storage bill) {
        _requireBillExists(id);
        bill = bills[id];
        if (bill.status != BillStatus.Open) revert BillNotOpen(id);
        if (block.timestamp > bill.deadline) revert BillDeadlinePassed(id);
    }

    function _decrementOpenBillCount(address requester) internal {
        uint256 current = openBillCount[requester];
        if (current > 0) {
            openBillCount[requester] = current - 1;
        }
    }

    function _collectPayment(
        address tokenSource,
        address payoutAddress,
        address recipient,
        uint256 grossAmount,
        uint256 fee
    ) internal {
        if (fee == 0 || recipient == address(0) || recipient == payoutAddress) {
            usdc.safeTransferFrom(tokenSource, payoutAddress, grossAmount);
            return;
        }

        uint256 netAmount = grossAmount - fee;
        usdc.safeTransferFrom(tokenSource, payoutAddress, netAmount);
        usdc.safeTransferFrom(tokenSource, recipient, fee);
    }

    function _distributeFromContract(
        address payoutAddress,
        address recipient,
        uint256 grossAmount,
        uint256 fee
    ) internal {
        if (fee == 0 || recipient == address(0) || recipient == payoutAddress) {
            usdc.safeTransfer(payoutAddress, grossAmount);
            return;
        }

        uint256 netAmount = grossAmount - fee;
        usdc.safeTransfer(payoutAddress, netAmount);
        usdc.safeTransfer(recipient, fee);
    }
}
