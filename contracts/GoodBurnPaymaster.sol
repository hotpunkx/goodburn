// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {BillSwipe} from "./BillSwipe.sol";

/// @title GoodBurnPaymaster — EIP-712 gasless relayer sponsor for new GoodBurn requesters
contract GoodBurnPaymaster is EIP712, Ownable, ReentrancyGuard {
    bytes32 public constant SPONSOR_TYPEHASH = keccak256(
        "SponsorCreateBill(address requester,uint256 amount,bytes32 metadataHash,uint256 deadline,address payoutAddress,bool isExternalLink,uint256 nonce,uint256 validUntil)"
    );

    BillSwipe public immutable billSwipe;
    mapping(address => bool) public relayers;
    mapping(address => uint256) public nonces;
    mapping(address => uint256) public sponsoredCount;
    uint256 public maxSponsoredPerUser = 5;

    event RelayerUpdated(address indexed relayer, bool active);
    event MaxSponsoredUpdated(uint256 maxPerUser);
    event SponsoredBillCreated(address indexed requester, uint256 indexed billId, address indexed relayer);

    error ZeroAddress();
    error NotRelayer();
    error SignatureExpired();
    error InvalidSignature();
    error SponsorQuotaExceeded();

    modifier onlyRelayer() {
        if (msg.sender != owner() && !relayers[msg.sender]) revert NotRelayer();
        _;
    }

    constructor(address initialOwner, BillSwipe _billSwipe)
        EIP712("GoodBurnPaymaster", "1")
        Ownable(initialOwner)
    {
        if (address(_billSwipe) == address(0)) revert ZeroAddress();
        billSwipe = _billSwipe;
    }

    function setRelayer(address relayer, bool active) external onlyOwner {
        if (relayer == address(0)) revert ZeroAddress();
        relayers[relayer] = active;
        emit RelayerUpdated(relayer, active);
    }

    function setMaxSponsoredPerUser(uint256 maxPerUser) external onlyOwner {
        maxSponsoredPerUser = maxPerUser;
        emit MaxSponsoredUpdated(maxPerUser);
    }

    /// @notice Submits a bill on behalf of a gasless requester who signed an EIP-712 intent.
    function sponsorCreateBill(
        address requester,
        uint256 amount,
        string calldata metadataURI,
        uint256 deadline,
        address payoutAddress,
        bool isExternalLink,
        uint256 validUntil,
        bytes calldata signature
    ) external onlyRelayer nonReentrant returns (uint256 billId) {
        if (requester == address(0)) revert ZeroAddress();
        if (block.timestamp > validUntil) revert SignatureExpired();
        if (sponsoredCount[requester] >= maxSponsoredPerUser) revert SponsorQuotaExceeded();

        uint256 currentNonce = nonces[requester];
        bytes32 structHash = keccak256(
            abi.encode(
                SPONSOR_TYPEHASH,
                requester,
                amount,
                keccak256(bytes(metadataURI)),
                deadline,
                payoutAddress,
                isExternalLink,
                currentNonce,
                validUntil
            )
        );
        address signer = ECDSA.recover(_hashTypedDataV4(structHash), signature);
        if (signer != requester) revert InvalidSignature();

        nonces[requester] = currentNonce + 1;
        sponsoredCount[requester] += 1;

        address effectivePayout = (!isExternalLink && payoutAddress == address(0)) ? requester : payoutAddress;
        billId = billSwipe.createBill(amount, metadataURI, deadline, effectivePayout, isExternalLink);

        emit SponsoredBillCreated(requester, billId, msg.sender);
    }
}
