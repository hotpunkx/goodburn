// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GoodBurn} from "../GoodBurn.sol";
import {GoodBurnVerifier} from "../GoodBurnVerifier.sol";
import {GoodBurnEscrow} from "../GoodBurnEscrow.sol";
import {GoodBurnAgent} from "../GoodBurnAgent.sol";
import {GoodBurnBadges} from "../GoodBurnBadges.sol";
import {GoodBurnPaymaster} from "../GoodBurnPaymaster.sol";

/// @title DeployGoodBurnSuite — Deploys the full GoodBurn contract suite on Arc Testnet or Arc Mainnet
contract DeployGoodBurnSuite is Script {
    // Official Arc USDC ERC-20 address (identical on Arc Testnet 5042002 and Arc Mainnet 5042)
    address internal constant ARC_USDC = 0x3600000000000000000000000000000000000000;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(deployerKey);
        address usdcAddr = vm.envOr("USDC_ADDRESS", ARC_USDC);

        vm.startBroadcast(deployerKey);

        GoodBurn goodBurn = new GoodBurn(usdcAddr, owner, 500, owner); // 5% direct settlement fee
        goodBurn.setManualFee(1000, owner); // 10% external-link manual fee

        GoodBurnVerifier verifier = new GoodBurnVerifier(owner);
        GoodBurnEscrow escrow = new GoodBurnEscrow(owner, goodBurn, owner, owner);
        GoodBurnAgent agent = new GoodBurnAgent(owner, goodBurn, verifier);
        GoodBurnBadges badges = new GoodBurnBadges(owner);
        GoodBurnPaymaster paymaster = new GoodBurnPaymaster(owner, goodBurn);

        goodBurn.setTrustedAgent(address(agent), true);
        goodBurn.setTrustedPaymaster(address(paymaster), true);
        goodBurn.setTrustedEscrow(address(escrow), true);

        vm.stopBroadcast();

        console2.log("Owner / Treasury:", owner);
        console2.log("GoodBurn:        ", address(goodBurn));
        console2.log("GoodBurnVerifier:", address(verifier));
        console2.log("GoodBurnEscrow:  ", address(escrow));
        console2.log("GoodBurnAgent:   ", address(agent));
        console2.log("GoodBurnBadges:  ", address(badges));
        console2.log("GoodBurnPaymaster:", address(paymaster));
    }
}
