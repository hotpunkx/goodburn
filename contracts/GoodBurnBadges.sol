// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title GoodBurnBadges — Non-transferable Soulbound Impact Badges for GoodBurn Donors
contract GoodBurnBadges is ERC721, Ownable2Step {
    uint256 public nextTokenId = 1;

    mapping(address => bool) public minters;
    mapping(uint256 => uint8) public tierOf;
    mapping(address => mapping(uint8 => bool)) public hasTier;
    mapping(uint256 => string) private _tokenURIs;

    event MinterUpdated(address indexed minter, bool active);
    event BadgeAwarded(address indexed donor, uint256 indexed tokenId, uint8 indexed tier, string uri);
    event BadgeBurned(address indexed donor, uint256 indexed tokenId);

    error NotMinter();
    error NotBadgeOwner();
    error ZeroAddress();
    error EmptyURI();
    error AlreadyHasTier();
    error SoulboundNonTransferable();
    error InvalidTier();

    modifier onlyMinter() {
        if (msg.sender != owner() && !minters[msg.sender]) revert NotMinter();
        _;
    }

    constructor(address initialOwner) ERC721("GoodBurn Patron Badges", "GBBADGE") Ownable(initialOwner) {
        if (initialOwner == address(0)) revert ZeroAddress();
    }

    function setMinter(address minter, bool active) external onlyOwner {
        if (minter == address(0)) revert ZeroAddress();
        minters[minter] = active;
        emit MinterUpdated(minter, active);
    }

    function awardBadge(address donor, uint8 tier, string calldata uri) external onlyMinter returns (uint256 tokenId) {
        if (donor == address(0)) revert ZeroAddress();
        if (bytes(uri).length == 0) revert EmptyURI();
        if (tier == 0 || tier > 5) revert InvalidTier();
        if (hasTier[donor][tier]) revert AlreadyHasTier();

        tokenId = nextTokenId++;
        hasTier[donor][tier] = true;
        tierOf[tokenId] = tier;
        _tokenURIs[tokenId] = uri;

        _safeMint(donor, tokenId);
        emit BadgeAwarded(donor, tokenId, tier, uri);
    }

    /// @notice Allows a donor to burn their own soulbound badge if desired.
    function burn(uint256 tokenId) external {
        if (ownerOf(tokenId) != msg.sender) revert NotBadgeOwner();
        uint8 tier = tierOf[tokenId];
        hasTier[msg.sender][tier] = false;
        delete tierOf[tokenId];
        delete _tokenURIs[tokenId];
        _burn(tokenId);
        emit BadgeBurned(msg.sender, tokenId);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return _tokenURIs[tokenId];
    }

    /// @dev Enforces Soulbound behavior: only mint (from == 0) and burn (to == 0) are permitted.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert SoulboundNonTransferable();
        }
        return super._update(to, tokenId, auth);
    }
}
