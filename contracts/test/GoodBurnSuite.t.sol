// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GoodBurnTestBase} from "./GoodBurn.Base.t.sol";
import {GoodBurnVerifier} from "../GoodBurnVerifier.sol";
import {GoodBurnAgent} from "../GoodBurnAgent.sol";
import {GoodBurnBadges} from "../GoodBurnBadges.sol";
import {GoodBurnEscrow} from "../GoodBurnEscrow.sol";
import {GoodBurnPaymaster} from "../GoodBurnPaymaster.sol";

contract GoodBurnSuiteTest is GoodBurnTestBase {
    GoodBurnVerifier internal verifier;
    GoodBurnAgent internal agent;
    GoodBurnBadges internal badges;
    GoodBurnEscrow internal escrow;
    GoodBurnPaymaster internal paymaster;

    uint256 internal gaslessPk = 0xA11CE;
    address internal gaslessUser;
    address internal reviewer = makeAddr("reviewer");
    address internal keeper = makeAddr("keeper");
    address internal treasury = makeAddr("treasury");
    address internal requester1 = alice;
    address internal requester2 = makeAddr("requester2");
    address internal payer1 = bob;
    address internal payer2 = carol;

    function setUp() public override {
        super.setUp();
        gaslessUser = vm.addr(gaslessPk);

        vm.startPrank(owner);
        verifier = new GoodBurnVerifier(owner);
        verifier.setReviewer(reviewer, true);

        agent = new GoodBurnAgent(owner, bill, verifier);
        agent.setExecutor(keeper, true);
        bill.setTrustedAgent(address(agent), true);

        badges = new GoodBurnBadges(owner);
        escrow = new GoodBurnEscrow(owner, bill, treasury, feeRecipient);
        bill.setTrustedEscrow(address(escrow), true);
        paymaster = new GoodBurnPaymaster(owner, bill);
        paymaster.setRelayer(keeper, true);
        bill.setTrustedPaymaster(address(paymaster), true);
        vm.stopPrank();
    }

    function test_Verifier_VerifyAndFlag() public {
        vm.prank(reviewer);
        verifier.verifyBill(1, "Invoice verified");
        assertTrue(verifier.isVerified(1));
        assertFalse(verifier.isFlagged(1));

        vm.prank(reviewer);
        verifier.flagBill(1, "Duplicate invoice");
        assertFalse(verifier.isVerified(1));
        assertTrue(verifier.isFlagged(1));
    }

    function test_Agent_AutoPayRespectsPolicyAndVerification() public {
        uint256 id = _createBillAs(requester1, 50e6);

        vm.prank(payer1);
        usdc.approve(address(agent), 500e6);

        vm.prank(payer1);
        agent.setPolicy(100e6, 150e6, true, true);

        // Should revert before verification
        vm.prank(keeper);
        vm.expectRevert(GoodBurnAgent.UnverifiedBill.selector);
        agent.executeAutoPay(payer1, id, "auto");

        // Verify and settle
        vm.prank(reviewer);
        verifier.verifyBill(id, "Valid medical bill");

        uint256 reqBefore = usdc.balanceOf(requester1);
        vm.prank(keeper);
        agent.executeAutoPay(payer1, id, "auto");
        assertEq(usdc.balanceOf(requester1) - reqBefore, 50e6);
    }

    function test_Agent_EnforcesDailyLimit() public {
        uint256 id1 = _createBillAs(requester1, 80e6);
        uint256 id2 = _createBillAs(requester2, 80e6);

        vm.prank(reviewer);
        verifier.verifyBill(id1, "ok");
        vm.prank(reviewer);
        verifier.verifyBill(id2, "ok");

        vm.prank(payer1);
        usdc.approve(address(agent), 500e6);
        vm.prank(payer1);
        agent.setPolicy(100e6, 120e6, true, true);

        vm.prank(keeper);
        agent.executeAutoPay(payer1, id1, "first");

        vm.prank(keeper);
        vm.expectRevert(GoodBurnAgent.ExceedsDailyLimit.selector);
        agent.executeAutoPay(payer1, id2, "over daily limit");
    }

    function test_Badges_SoulboundNonTransferable() public {
        vm.prank(owner);
        uint256 tokenId = badges.awardBadge(payer1, 1, "ipfs://badge/1");
        assertEq(badges.ownerOf(tokenId), payer1);
        assertTrue(badges.hasTier(payer1, 1));

        vm.prank(payer1);
        vm.expectRevert(GoodBurnBadges.SoulboundNonTransferable.selector);
        badges.transferFrom(payer1, payer2, tokenId);
    }

    function test_Escrow_ReleaseAndTimelockRefund() public {
        vm.startPrank(requester1);
        uint256 b1 = bill.createBill(100e6, "ipfs://ext1", block.timestamp + 14 days, address(0), true);
        uint256 b2 = bill.createBill(100e6, "ipfs://ext2", block.timestamp + 14 days, address(0), true);
        vm.stopPrank();

        vm.startPrank(payer1);
        usdc.approve(address(escrow), 300e6);
        uint256 e1 = escrow.lockForExternalBill(b1, 100e6);
        uint256 e2 = escrow.lockForExternalBill(b2, 100e6);
        vm.stopPrank();

        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 feeBefore = usdc.balanceOf(feeRecipient);
        vm.prank(owner);
        escrow.releaseWithProof(e1, "https://gofundme.com/proof/1");
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 90e6);
        assertEq(usdc.balanceOf(feeRecipient) - feeBefore, 10e6);
        assertEq(bill.manualFulfillmentProof(b1), "https://gofundme.com/proof/1");

        // After fulfill window expires, releaseWithProof reverts and donor can claimRefund
        vm.warp(block.timestamp + 8 days);
        vm.prank(owner);
        vm.expectRevert(GoodBurnEscrow.DeadlinePassed.selector);
        escrow.releaseWithProof(e2, "https://gofundme.com/late");

        uint256 donorBefore = usdc.balanceOf(payer1);
        vm.prank(payer1);
        escrow.claimRefund(e2);
        assertEq(usdc.balanceOf(payer1) - donorBefore, 100e6);
    }

    function test_Paymaster_GaslessSponsoredCreateBill() public {
        uint256 deadline = block.timestamp + 7 days;
        uint256 validUntil = block.timestamp + 1 hours;
        bytes32 domainSeparator = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("GoodBurnPaymaster"),
                keccak256("1"),
                block.chainid,
                address(paymaster)
            )
        );
        bytes32 structHash = keccak256(
            abi.encode(
                paymaster.SPONSOR_TYPEHASH(),
                gaslessUser,
                75e6,
                keccak256(bytes("ipfs://gasless-bill")),
                deadline,
                address(0),
                false,
                uint256(0),
                validUntil
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(gaslessPk, digest);
        bytes memory sig = abi.encodePacked(r, s, v);

        vm.prank(keeper);
        uint256 billId = paymaster.sponsorCreateBill(
            gaslessUser,
            75e6,
            "ipfs://gasless-bill",
            deadline,
            address(0),
            false,
            validUntil,
            sig
        );
        assertEq(bill.getBill(billId).payoutAddress, gaslessUser);
        assertEq(paymaster.nonces(gaslessUser), 1);
    }
}
