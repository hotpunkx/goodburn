/**
 * useCCTPBridge — Full Circle CCTP v2 bridge hook via @circle-fin/app-kit + @circle-fin/adapter-viem-v2.
 *
 * Supports:
 * - Bidirectional bridging: Arc <-> Base, Ethereum, Arbitrum, Optimism, Avalanche, Polygon
 * - Automatic Testnet vs Mainnet chain sets based on active Arc network
 * - CCTP v2 Transfer Speed: FAST (~8-20s) or SLOW (Standard, ~15-19m)
 * - Fee estimation via kit.estimateBridge()
 * - Live step progress + retry via kit.retryBridge() when isRetryableError()
 */

import { useState, useCallback } from 'react'
import { useConnectorClient, useSwitchChain } from 'wagmi'
import { useEffectiveAccount } from './useDevAccount'
import {
  arcTestnet,
  baseSepolia,
  sepolia,
  arbitrumSepolia,
  optimismSepolia,
  avalancheFuji,
  polygonAmoy,
  base,
  mainnet as ethMainnet,
  arbitrum,
  optimism,
  avalanche,
  polygon,
} from 'viem/chains'
import type { Chain, EIP1193Provider } from 'viem'
import { isAddress, numberToHex } from 'viem'
import type { BridgeResult, BridgeStep as KitBridgeStep } from '@circle-fin/app-kit'
import { ARC_TESTNET_ID, ARC_MAINNET_ID, EXPLORER_BASE_BY_CHAIN, isArcChain } from '../contract'

export type CCTPChainKey =
  | 'Arc'
  | 'Arc_Testnet'
  | 'Base'
  | 'Base_Sepolia'
  | 'Ethereum'
  | 'Ethereum_Sepolia'
  | 'Arbitrum'
  | 'Arbitrum_Sepolia'
  | 'Optimism'
  | 'Optimism_Sepolia'
  | 'Avalanche'
  | 'Avalanche_Fuji'
  | 'Polygon'
  | 'Polygon_Amoy_Testnet'

export interface CCTPChainOption {
  id: number
  label: string
  viemChain: Chain
  kitChainKey: CCTPChainKey
  explorer: string
}

export const CCTP_TESTNET_CHAINS: CCTPChainOption[] = [
  { id: baseSepolia.id,     label: 'Base Sepolia',     viemChain: baseSepolia,     kitChainKey: 'Base_Sepolia',         explorer: 'https://sepolia.basescan.org' },
  { id: sepolia.id,         label: 'ETH Sepolia',      viemChain: sepolia,         kitChainKey: 'Ethereum_Sepolia',     explorer: 'https://sepolia.etherscan.io' },
  { id: arbitrumSepolia.id, label: 'Arbitrum Sepolia', viemChain: arbitrumSepolia, kitChainKey: 'Arbitrum_Sepolia',     explorer: 'https://sepolia.arbiscan.io' },
  { id: optimismSepolia.id, label: 'OP Sepolia',       viemChain: optimismSepolia, kitChainKey: 'Optimism_Sepolia',     explorer: 'https://sepolia-optimism.etherscan.io' },
  { id: avalancheFuji.id,   label: 'Avalanche Fuji',   viemChain: avalancheFuji,   kitChainKey: 'Avalanche_Fuji',       explorer: 'https://testnet.snowtrace.io' },
  { id: polygonAmoy.id,     label: 'Polygon Amoy',     viemChain: polygonAmoy,     kitChainKey: 'Polygon_Amoy_Testnet', explorer: 'https://amoy.polygonscan.com' },
]

export const CCTP_MAINNET_CHAINS: CCTPChainOption[] = [
  { id: base.id,       label: 'Base',         viemChain: base,       kitChainKey: 'Base',      explorer: 'https://basescan.org' },
  { id: ethMainnet.id, label: 'Ethereum',     viemChain: ethMainnet, kitChainKey: 'Ethereum',  explorer: 'https://etherscan.io' },
  { id: arbitrum.id,   label: 'Arbitrum One', viemChain: arbitrum,   kitChainKey: 'Arbitrum',  explorer: 'https://arbiscan.io' },
  { id: optimism.id,   label: 'Optimism',     viemChain: optimism,   kitChainKey: 'Optimism',  explorer: 'https://optimistic.etherscan.io' },
  { id: avalanche.id,  label: 'Avalanche',    viemChain: avalanche,  kitChainKey: 'Avalanche', explorer: 'https://snowtrace.io' },
  { id: polygon.id,    label: 'Polygon',      viemChain: polygon,    kitChainKey: 'Polygon',   explorer: 'https://polygonscan.com' },
]

const ALL_EVM_CHAINS: Chain[] = [
  arcTestnet,
  baseSepolia,
  sepolia,
  arbitrumSepolia,
  optimismSepolia,
  avalancheFuji,
  polygonAmoy,
  base,
  ethMainnet,
  arbitrum,
  optimism,
  avalanche,
  polygon,
]

const isUnrecognized = (error: unknown) => {
  const e = error as { code?: number; data?: { originalError?: { code?: number } } }
  return e?.code === 4902 || e?.data?.originalError?.code === 4902
}

function withAddChainFallback(provider: EIP1193Provider): EIP1193Provider {
  const send = provider.request.bind(provider) as (args: { method: string; params?: unknown }) => Promise<unknown>
  const request = (async (args: { method: string; params?: unknown }) => {
    try {
      return await send(args)
    } catch (error) {
      if (args.method !== 'wallet_switchEthereumChain' || !isUnrecognized(error)) throw error
      const [{ chainId }] = args.params as [{ chainId: string }]
      const chain = ALL_EVM_CHAINS.find(c => c.id === Number(chainId))
      if (!chain) throw error
      await send({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: numberToHex(chain.id),
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [...chain.rpcUrls.default.http],
          blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
        }],
      })
      return send(args)
    }
  }) as EIP1193Provider['request']

  return new Proxy(provider, {
    get(target, prop) {
      if (prop === 'request') return request
      const value = Reflect.get(target, prop, target) as unknown
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
    },
  })
}

export type CCTPDirection = 'out' | 'in'
export type CCTPSpeed = 'FAST' | 'SLOW'
export type BridgeUIStatus = 'idle' | 'estimating' | 'bridging' | 'done' | 'error'

export interface BridgeStepInfo {
  name: string
  state: 'pending' | 'success' | 'error' | 'noop'
  txHash?: string
  explorerUrl?: string
  errorMessage?: string
}

export function useCCTPBridge() {
  const { address, isConnected, chainId: walletChainId } = useEffectiveAccount()
  const { data: connectorClient } = useConnectorClient()
  const { switchChainAsync } = useSwitchChain()

  const isMainnet = isArcChain(walletChainId) && walletChainId === ARC_MAINNET_ID
  const arcChainId = isMainnet ? ARC_MAINNET_ID : ARC_TESTNET_ID
  const arcKitChain: CCTPChainKey = isMainnet ? 'Arc' : 'Arc_Testnet'
  const arcExplorer = EXPLORER_BASE_BY_CHAIN[arcChainId]
  const peerChains = isMainnet ? CCTP_MAINNET_CHAINS : CCTP_TESTNET_CHAINS

  const [status, setStatus] = useState<BridgeUIStatus>('idle')
  const [estimateFee, setEstimateFee] = useState<string | null>(null)
  const [steps, setSteps] = useState<BridgeStepInfo[]>([])
  const [error, setError] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [lastResult, setLastResult] = useState<BridgeResult | null>(null)

  const mapResultSteps = useCallback((
    kitSteps: KitBridgeStep[],
    direction: CCTPDirection,
    peerChain: CCTPChainOption,
  ): BridgeStepInfo[] => {
    const srcExplorer = direction === 'out' ? arcExplorer : peerChain.explorer
    const dstExplorer = direction === 'out' ? peerChain.explorer : arcExplorer

    return kitSteps.map(s => {
      const isDest = s.name === 'mint'
      const explorer = isDest ? dstExplorer : srcExplorer
      return {
        name: s.name,
        state: s.state,
        txHash: s.txHash,
        explorerUrl: s.txHash ? `${explorer}/tx/${s.txHash}` : undefined,
        errorMessage: s.errorMessage,
      }
    })
  }, [arcExplorer])

  const getAdapter = useCallback(async () => {
    const provider = window.ethereum as EIP1193Provider | undefined
    if (!provider) throw new Error('No injected wallet provider found')
    const wrappedProvider = withAddChainFallback(provider)
    const [{ AppKit, isRetryableError }, { createViemAdapterFromProvider }] = await Promise.all([
      import('@circle-fin/app-kit'),
      import('@circle-fin/adapter-viem-v2'),
    ])
    const kit = new AppKit()
    const adapter = await createViemAdapterFromProvider({ provider: wrappedProvider })
    return { kit, adapter, isRetryableError }
  }, [])

  const estimate = useCallback(async (opts: {
    amount: string
    direction: CCTPDirection
    peerChain: CCTPChainOption
    speed: CCTPSpeed
    recipient?: string
  }) => {
    if (!opts.amount || parseFloat(opts.amount) <= 0) return null
    setStatus('estimating')
    setError(null)
    try {
      const { kit, adapter } = await getAdapter()
      const fromChain = opts.direction === 'out' ? arcKitChain : opts.peerChain.kitChainKey
      const toChain = opts.direction === 'out' ? opts.peerChain.kitChainKey : arcKitChain
      const validRecipient = opts.recipient && isAddress(opts.recipient.trim()) ? opts.recipient.trim() : undefined

      const est = await kit.estimateBridge({
        token: 'USDC',
        from: { adapter, chain: fromChain },
        to: validRecipient
          ? { adapter, chain: toChain, recipientAddress: validRecipient }
          : { adapter, chain: toChain },
        amount: opts.amount,
        config: { transferSpeed: opts.speed },
      })

      const providerFee = est?.fees?.find(f => f.type === 'provider')?.amount ?? est?.fees?.[0]?.amount
      const feeText = providerFee ? `~${providerFee} USDC fee` : 'Fee quote ready'
      setEstimateFee(feeText)
      setStatus('idle')
      return feeText
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setEstimateFee(null)
      setError(msg)
      setStatus('error')
      return null
    }
  }, [arcKitChain, getAdapter])

  const bridge = useCallback(async (opts: {
    amount: string
    direction: CCTPDirection
    peerChain: CCTPChainOption
    speed: CCTPSpeed
    recipient?: string
  }) => {
    if (!connectorClient || !address || !opts.amount) return
    setError(null)
    setCanRetry(false)
    setSteps([])

    const fromChainId = opts.direction === 'out' ? arcChainId : opts.peerChain.id
    const fromChain = opts.direction === 'out' ? arcKitChain : opts.peerChain.kitChainKey
    const toChain = opts.direction === 'out' ? opts.peerChain.kitChainKey : arcKitChain
    const validRecipient = opts.recipient && isAddress(opts.recipient.trim()) ? opts.recipient.trim() : undefined

    if (opts.recipient?.trim() && !validRecipient) {
      setError('Invalid recipient address.')
      setStatus('error')
      return
    }

    try {
      await switchChainAsync({ chainId: fromChainId })
      const { kit, adapter, isRetryableError } = await getAdapter()

      setStatus('estimating')
      try {
        const est = await kit.estimateBridge({
          token: 'USDC',
          from: { adapter, chain: fromChain },
          to: validRecipient
            ? { adapter, chain: toChain, recipientAddress: validRecipient }
            : { adapter, chain: toChain },
          amount: opts.amount,
          config: { transferSpeed: opts.speed },
        })
        const providerFee = est?.fees?.find(f => f.type === 'provider')?.amount ?? est?.fees?.[0]?.amount
        if (providerFee) setEstimateFee(`~${providerFee} USDC fee`)
      } catch {
        // Estimate is optional; continue to bridge execution
      }

      setStatus('bridging')
      const result = await kit.bridge({
        token: 'USDC',
        from: { adapter, chain: fromChain },
        to: validRecipient
          ? { adapter, chain: toChain, recipientAddress: validRecipient }
          : { adapter, chain: toChain },
        amount: opts.amount,
        config: { transferSpeed: opts.speed },
      })

      setLastResult(result)
      setSteps(mapResultSteps(result.steps, opts.direction, opts.peerChain))

      if (result.state === 'error') {
        const failed = result.steps.find(s => s.state === 'error')
        const retryable = Boolean(failed?.error && isRetryableError(failed.error))
        setCanRetry(retryable)
        setError(failed?.errorMessage ?? 'CCTP transfer failed on a step.')
        setStatus('error')
        return
      }

      setStatus('done')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg.includes('User rejected') ? 'Transaction cancelled.' : msg)
      setStatus('error')
    }
  }, [address, arcChainId, arcKitChain, connectorClient, getAdapter, mapResultSteps, switchChainAsync])

  const retry = useCallback(async (direction: CCTPDirection, peerChain: CCTPChainOption) => {
    if (!lastResult) return
    setError(null)
    setStatus('bridging')
    try {
      const { kit, adapter, isRetryableError } = await getAdapter()
      const retried = await kit.retryBridge(lastResult, { from: adapter, to: adapter })
      setLastResult(retried)
      setSteps(mapResultSteps(retried.steps, direction, peerChain))

      if (retried.state === 'error') {
        const failed = retried.steps.find(s => s.state === 'error')
        setCanRetry(Boolean(failed?.error && isRetryableError(failed.error)))
        setError(failed?.errorMessage ?? 'Retry failed.')
        setStatus('error')
        return
      }

      setCanRetry(false)
      setStatus('done')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      setStatus('error')
    }
  }, [getAdapter, lastResult, mapResultSteps])

  const reset = useCallback(() => {
    setStatus('idle')
    setEstimateFee(null)
    setSteps([])
    setError(null)
    setCanRetry(false)
    setLastResult(null)
  }, [])

  return {
    address,
    isConnected,
    isMainnet,
    arcChainId,
    peerChains,
    status,
    estimateFee,
    steps,
    error,
    canRetry,
    estimate,
    bridge,
    retry,
    reset,
  }
}
