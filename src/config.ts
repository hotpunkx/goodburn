/**
 * wagmi configuration — Base Sepolia + Base Mainnet
 */

import { http, createConfig } from 'wagmi'
import { base, baseSepolia, mainnet } from 'wagmi/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'
import { encodeBuilderCodeSuffix } from './utils/builderCode'

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(baseSepolia.id, baseSepolia.rpcUrls.default.http[0])
registerChain(base.id,        base.rpcUrls.default.http[0])

export { base, baseSepolia }

export const BASE_SEPOLIA_CHAIN_ID = baseSepolia.id // 84532
export const BASE_MAINNET_CHAIN_ID = base.id        // 8453

// Backward-compatible aliases during migration
export const ARC_TESTNET_CHAIN_ID = BASE_SEPOLIA_CHAIN_ID
export const ARC_MAINNET_CHAIN_ID = BASE_MAINNET_CHAIN_ID
export const arcTestnet = baseSepolia
export const arcMainnet = base

export const config = createConfig({
  chains: [baseSepolia, base, mainnet],
  connectors: [injected()],
  dataSuffix: encodeBuilderCodeSuffix(),
  transports: {
    [baseSepolia.id]: http(),
    [base.id]:        http(),
    [mainnet.id]:     http(), // ENS resolution
  },
})
