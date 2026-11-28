// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {GoodBurnTestBase} from "./GoodBurn.Base.t.sol";
import {GoodBurn} from "../GoodBurn.sol";

contract BillSwipeV3FeaturesTest is GoodBurnTestBase {
    address internal manualTreasury = makeAddr("manualTreasury");
    address internal requester1 = alice;
    address internal requester2 = carol;
    address internal payer1 = bob;

    function setUp() public override {
        super.setUp();
        vm.startPrank(owner);
        bill.setFee(500, feeRecipient); // 5% direct fee
        bill.setManualFee(1000, manualTreasury); // 10% external-link manual fee
        vm.stopPrank();
    }

    function test_DirectFee_FivePercent() public {
        uint256 id = _createBillAs(requester1, 100e6);
        uint256 reqBefore = usdc.balanceOf(requester1);
        uint256 feeBefore = usdc.balanceOf(feeRecipient);

        vm.prank(payer1);
        bill.payBill(id, "5% fee check");

        assertEq(usdc.balanceOf(requester1) - reqBefore, 95e6);
        assertEq(usdc.balanceOf(feeRecipient) - feeBefore, 5e6);
    }

    function test_ExternalLink_TenPercentAndProof() public {
        vm.prank(requester1);
        uint256 id = bill.createBill(200e6, "ipfs://ext", block.timestamp + 7 days, address(0), true);

        assertTrue(bill.isExternalBill(id));
        assertEq(bill.getBill(id).payoutAddress, manualTreasury);

        uint256 treasuryBefore = usdc.balanceOf(manualTreasury);
        uint256 feeBefore = usdc.balanceOf(feeRecipient);

        vm.prank(payer1);
        bill.payBill(id, "external link");

        assertEq(usdc.balanceOf(manualTreasury) - treasuryBefore, 180e6);
        assertEq(usdc.balanceOf(feeRecipient) - feeBefore, 20e6);

        vm.prank(owner);
        bill.markManualFulfilled(id, "https://gofundme.com/receipt/123");
        assertEq(bill.manualFulfillmentProof(id), "https://gofundme.com/receipt/123");
    }

    function test_PayBatch_SingleTransaction() public {
        uint256 id1 = _createBillAs(requester1, 100e6);
        uint256 id2 = _createBillAs(requester2, 200e6);

        uint256[] memory ids = new uint256[](2);
        ids[0] = id1;
        ids[1] = id2;

        uint256 req1Before = usdc.balanceOf(requester1);
        uint256 req2Before = usdc.balanceOf(requester2);
        uint256 feeBefore = usdc.balanceOf(feeRecipient);

        vm.prank(payer1);
        bill.payBatch(ids, "batch settle");

        assertEq(usdc.balanceOf(requester1) - req1Before, 95e6);
        assertEq(usdc.balanceOf(requester2) - req2Before, 190e6);
        assertEq(usdc.balanceOf(feeRecipient) - feeBefore, 15e6);
        assertEq(uint8(bill.getBill(id1).status), uint8(GoodBurn.BillStatus.Paid));
        assertEq(uint8(bill.getBill(id2).status), uint8(GoodBurn.BillStatus.Paid));
    }

    function test_Vault_DepositWithdrawAndBatchPay() public {
        vm.startPrank(payer1);
        bill.deposit(500e6);
        assertEq(bill.donorBalance(payer1), 500e6);

        bill.withdraw(100e6);
        assertEq(bill.donorBalance(payer1), 400e6);
        vm.stopPrank();

        uint256 id1 = _createBillAs(requester1, 100e6);
        uint256 id2 = _createBillAs(requester2, 100e6);
        uint256[] memory ids = new uint256[](2);
        ids[0] = id1;
        ids[1] = id2;

        vm.prank(payer1);
        bill.payBatchFromVault(ids, "paid from vault");

        assertEq(bill.donorBalance(payer1), 200e6);
        assertEq(uint8(bill.getBill(id1).status), uint8(GoodBurn.BillStatus.Paid));
        assertEq(uint8(bill.getBill(id2).status), uint8(GoodBurn.BillStatus.Paid));
    }
}
