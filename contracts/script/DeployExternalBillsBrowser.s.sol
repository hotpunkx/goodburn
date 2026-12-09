// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {GoodBurn} from "../GoodBurn.sol";

/// @notice Deploy the external-link bill contract on Base with an interactive browser wallet.
/// Pass DEPLOYER_ADDRESS and --sender as the same public wallet address.
contract DeployExternalBillsBrowser is Script {
    address internal constant BASE_SEPOLIA_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address internal constant BASE_MAINNET_USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    function run() external {
        address owner = vm.envAddress("DEPLOYER_ADDRESS");
        address usdcAddr = block.chainid == 8453 ? BASE_MAINNET_USDC : BASE_SEPOLIA_USDC;

        vm.startBroadcast(owner);
        GoodBurn bill = new GoodBurn(usdcAddr, owner, 0, address(0));
        bill.setManualFee(0, owner);
        vm.stopBroadcast();

        console2.log("GoodBurn external:", address(bill));
        console2.log("Owner:", owner);
        console2.log("Treasury:", bill.manualTreasury());
    }
}
