// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {GoodBurn} from "../GoodBurn.sol";

/// @notice Deploy the no-wallet bill contract with an interactive browser wallet.
/// Pass DEPLOYER_ADDRESS and --sender as the same public wallet address.
contract DeployExternalBillsBrowser is Script {
    address internal constant ARC_USDC = 0x3600000000000000000000000000000000000000;
    address internal constant TREASURY = 0x11039A5A31c2e1423bA926167303618fe996C69d;

    function run() external {
        address owner = vm.envAddress("DEPLOYER_ADDRESS");

        vm.startBroadcast(owner);
        GoodBurn bill = new GoodBurn(ARC_USDC, owner, 0, address(0));
        bill.setManualFee(0, TREASURY);
        vm.stopBroadcast();

        console2.log("GoodBurn external:", address(bill));
        console2.log("Owner:", owner);
        console2.log("Treasury:", bill.manualTreasury());
    }
}
