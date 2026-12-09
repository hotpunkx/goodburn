/**
 * GoodBurn contract config — Base Sepolia + Arc Mainnet
 * Built with Arc Studio
 *
 * Mainnet deploy: set VITE_GOODBURN_MAINNET_ADDRESS in .env, then deploy
 * GoodBurn.sol to Arc Mainnet (chain ID 5042) from your own wallet.
 */
import artifact from '../contracts/out/GoodBurn.sol/GoodBurn.json'
import { requireChain, buildTxExplorerUrl, buildAddressExplorerUrl } from './onchain-facts'

const V3_EXTRA_ABI = [
  {
    type: 'function',
    name: 'createBill',
    inputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'metadataURI', type: 'string' },
      { name: 'deadline', type: 'uint256' },
      { name: 'payoutAddress', type: 'address' },
      { name: 'isExternalLink', type: 'bool' },
    ],
    outputs: [{ name: 'billId', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'payBatch',
    inputs: [
      { name: 'ids', type: 'uint256[]' },
      { name: 'txNote', type: 'string' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'deposit',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'withdraw',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'payFromVault',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'txNote', type: 'string' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'payBatchFromVault',
    inputs: [
      { name: 'ids', type: 'uint256[]' },
      { name: 'txNote', type: 'string' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'donorBalance',
    inputs: [{ name: '', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isExternalBill',
    inputs: [{ name: '', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'manualFulfillmentProof',
    inputs: [{ name: '', type: 'uint256' }],
    outputs: [{ name: '', type: 'string' }],
    stateMutability: 'view',
  },
] as const

export const GOODBURN_ABI = [...artifact.abi, ...V3_EXTRA_ABI]

// ── Chain IDs (Base Sepolia + Base Mainnet) ────────────────────────────────
export const BASE_SEPOLIA_ID = 84532
export const BASE_MAINNET_ID = 8453
export const BASE_CHAIN_IDS  = [BASE_SEPOLIA_ID, BASE_MAINNET_ID] as const
export type  BaseChainId     = typeof BASE_CHAIN_IDS[number]

// Backward-compatible aliases
export const ARC_TESTNET_ID = BASE_SEPOLIA_ID
export const ARC_MAINNET_ID = BASE_MAINNET_ID
export const ARC_CHAIN_IDS  = BASE_CHAIN_IDS
export type  ArcChainId     = BaseChainId

// ── USDC addresses per chain (Base) ────────────────────────────────────────
export const USDC_DECIMALS = 6

export const USDC_ADDRESS_BY_CHAIN: Record<BaseChainId, `0x${string}`> = {
  [BASE_SEPOLIA_ID]: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  [BASE_MAINNET_ID]: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
}

/** Convenience re-export for hooks that only care about testnet */
export const USDC_ADDRESS = USDC_ADDRESS_BY_CHAIN[BASE_SEPOLIA_ID]

// ── Contract addresses per chain ───────────────────────────────────────────
// Set VITE_GOODBURN_SEPOLIA_ADDRESS and VITE_GOODBURN_MAINNET_ADDRESS in .env
const TESTNET_CONTRACT = (import.meta.env.VITE_GOODBURN_SEPOLIA_ADDRESS ?? '0xb01885C3933d58B39b75c7f0f28c1613320cE3B8') as `0x${string}`
const MAINNET_CONTRACT = (import.meta.env.VITE_GOODBURN_MAINNET_ADDRESS ?? '') as `0x${string}`

export const GOODBURN_ADDRESS_BY_CHAIN: Record<ArcChainId, `0x${string}`> = {
  [ARC_TESTNET_ID]: TESTNET_CONTRACT,
  [ARC_MAINNET_ID]: MAINNET_CONTRACT,
}

/** Convenience: testnet address (unchanged) */
export const GOODBURN_ADDRESS = TESTNET_CONTRACT

/** Returns the contract address for the active chain, or '' if mainnet not configured. */
export function getGoodBurnAddress(chainId: number): `0x${string}` {
  if (chainId === ARC_MAINNET_ID) return MAINNET_CONTRACT
  return TESTNET_CONTRACT
}

/** Returns true when the given chain ID is a supported Arc chain. */
export function isArcChain(chainId: number | undefined): chainId is ArcChainId {
  return chainId === ARC_TESTNET_ID || chainId === ARC_MAINNET_ID
}

/** Returns true when mainnet contract address has been configured. */
export function isMainnetReady(): boolean {
  return MAINNET_CONTRACT.length > 0 && MAINNET_CONTRACT !== '0x'
}

// ── Explorer helpers ────────────────────────────────────────────────────────
export const EXPLORER_BASE_BY_CHAIN: Record<BaseChainId, string> = {
  [BASE_SEPOLIA_ID]: 'https://sepolia.basescan.org',
  [BASE_MAINNET_ID]: 'https://basescan.org',
}

export const EXPLORER_BASE = EXPLORER_BASE_BY_CHAIN[BASE_SEPOLIA_ID]

export function txUrl(hash: string, chainId: number = BASE_SEPOLIA_ID) {
  const base = EXPLORER_BASE_BY_CHAIN[chainId as BaseChainId] ?? EXPLORER_BASE
  return `${base}/tx/${hash}`
}

export function addressUrl(addr: string, chainId: number = BASE_SEPOLIA_ID) {
  const base = EXPLORER_BASE_BY_CHAIN[chainId as BaseChainId] ?? EXPLORER_BASE
  return `${base}/address/${addr}`
}

export function formatAddress(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}
