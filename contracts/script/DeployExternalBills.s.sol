// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {GoodBurn} from "../GoodBurn.sol";

/// @notice Deploys only the v3 contract used for no-wallet external-link bills.
/// Existing v2 bills and their contract remain untouched.
contract DeployExternalBills is Script {
    address internal constant ARC_USDC = 0x3600000000000000000000000000000000000000;
    address internal constant TREASURY = 0x11039A5A31c2e1423bA926167303618fe996C69d;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(deployerKey);

        vm.startBroadcast(deployerKey);
        GoodBurn bill = new GoodBurn(ARC_USDC, owner, 0, address(0));
        // The entire external donation goes to the user-provided treasury.
        bill.setManualFee(0, TREASURY);
        vm.stopBroadcast();

        console2.log("GoodBurn external:", address(bill));
        console2.log("Owner:", owner);
        console2.log("Treasury:", bill.manualTreasury());
    }
}
