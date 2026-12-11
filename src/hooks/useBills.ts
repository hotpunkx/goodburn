import { readBillMetadata, resolveBillMetadataUrl } from '../metadata-response'
/**
 * useBillEvents — fetches bills and activity from the backend REST API
 * instead of calling RPC directly. The backend indexer handles all on-chain
 * polling so the frontend never hits RPC rate limits.
 *
 * useBillCount / useBill — kept for direct contract reads (e.g. post-tx checks)
 * but these are rarely called from UI; the list comes from the indexer.
 */

import { useReadContract, useAccount } from 'wagmi'
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPublicClient, http, parseUnits } from 'viem'
import { arcTestnet, arcMainnet } from '../config'
import { GOODBURN_ABI, getGoodBurnAddress, ARC_TESTNET_ID, ARC_MAINNET_ID, isArcChain, USDC_DECIMALS } from '../contract'
import type { Bill, BillStatus, ActivityItem, LeaderEntry } from '../types'
import type { IndexedBill, IndexedActivity } from '../../server/indexer'
import type { StoredRequest } from '../../server/localStore'

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? ''

// ── Chain helpers ─────────────────────────────────────────────────────────────

function useArcChainId(): typeof ARC_TESTNET_ID | typeof ARC_MAINNET_ID {
  const { chainId } = useAccount()
  return isArcChain(chainId) ? chainId : ARC_MAINNET_ID
}

// ── Direct contract reads (kept for post-tx verification) ─────────────────────

export function useBillCount() {
  const chainId = useArcChainId()
  return useReadContract({ address: getGoodBurnAddress(chainId), abi: GOODBURN_ABI, functionName: 'billCount', chainId })
}

export function useBill(id: bigint | undefined) {
  const chainId = useArcChainId()
  return useReadContract({
    address: getGoodBurnAddress(chainId), abi: GOODBURN_ABI, functionName: 'getBill',
    args: id ? [id] : undefined, chainId, query: { enabled: id != null && id > 0n },
  })
}

// ── REST → Bill type conversion ───────────────────────────────────────────────

const STATUS_MAP: BillStatus[] = ['Open', 'Paid', 'Cancelled', 'Expired']

function safeBigInt(val: unknown, fallback: bigint = 0n): bigint {
  if (typeof val === 'bigint') return val
  if (val == null) return fallback
  try {
    return BigInt(val as string | number)
  } catch {
    return fallback
  }
}

function fromIndexed(b: IndexedBill): Bill {
  return {
    id:            safeBigInt(b?.id),
    requester:     b?.requester ?? '',
    payoutAddress: b?.payoutAddress ?? b?.requester ?? '',   // back-compat: old bills w/o field
    amount:        safeBigInt(b?.amount),
    funded:        safeBigInt(b?.funded),
    metadataURI:   b?.metadataURI ?? '',
    deadline:      safeBigInt(b?.deadline),
    status:        (STATUS_MAP.includes(b?.status) ? b.status : 'Open'),
    paidBy:        b?.paidBy ?? '',
    paidAt:        safeBigInt(b?.paidAt),
    txNote:        b?.txNote ?? '',
    title:         b?.title,
    pitch:         b?.pitch,
    category:      b?.category,
    imageUrl:      b?.imageUrl,
  }
}

function fromIndexedActivity(a: IndexedActivity): ActivityItem {
  return {
    billId:    safeBigInt(a?.billId),
    payer:     a?.payer ?? '',
    requester: a?.requester ?? '',
    amount:    safeBigInt(a?.amount),
    txNote:    a?.txNote ?? '',
    timestamp: safeBigInt(a?.timestamp),
    txHash:    a?.txHash ?? '',
  }
}

async function fetchMetadata(uri: string): Promise<Partial<Bill>> {
  if (!uri || uri.startsWith('\x00')) return {}
  try {
    const url = resolveBillMetadataUrl(uri)
    if (!url) return {}
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'error' })
    return res.ok ? await readBillMetadata(res) : {}
  } catch {
    return {}
  }
}

async function fetchDirectFromChain(chainId: number): Promise<{ bills: Bill[]; activity: ActivityItem[] } | null> {
  const chain = chainId === ARC_MAINNET_ID ? arcMainnet : arcTestnet
  const client = createPublicClient({ chain, transport: http() })
  const address = getGoodBurnAddress(chainId)
  if (!address || address === '0x' || address.length < 10) return { bills: [], activity: [] }

  try {
    const countRaw = await client.readContract({
      address,
      abi: GOODBURN_ABI,
      functionName: 'billCount',
    }) as bigint
    const count = Number(countRaw)
    const bills: Bill[] = []

    for (let i = count; i >= 1; i--) {
      try {
        const r = await client.readContract({
          address,
          abi: GOODBURN_ABI,
          functionName: 'getBill',
          args: [BigInt(i)],
        }) as {
          id: bigint; requester: string; payoutAddress: string; amount: bigint; funded: bigint
          metadataURI: string; deadline: bigint; status: number
          paidBy: string; paidAt: bigint; txNote: string
        }

        const meta = await fetchMetadata(r.metadataURI)
        bills.push({
          id:            r.id,
          requester:     r.requester,
          payoutAddress: r.payoutAddress ?? r.requester,
          amount:        r.amount,
          funded:        r.funded,
          metadataURI:   r.metadataURI,
          deadline:      r.deadline,
          status:        (STATUS_MAP[r.status] ?? 'Open'),
          paidBy:        r.paidBy,
          paidAt:        r.paidAt,
          txNote:        r.txNote,
          title:         meta.title,
          pitch:         meta.pitch,
          category:      meta.category,
          imageUrl:      meta.imageUrl,
          coverText:     meta.coverText,
        })
      } catch (err) {
        console.warn(`[onchain-fallback] Error reading bill ${i}:`, err)
      }
    }

    return { bills, activity: [] }
  } catch (e) {
    console.warn('[onchain-fallback] RPC read error:', e)
    return null
  }
}

// ── Main hook ─────────────────────────────────────────────────────────────────

function fromDbRequest(r: StoredRequest, idx: number): Bill {
  const amt = (() => {
    try { return parseUnits(r.amountUsdc || '0', USDC_DECIMALS) } catch { return 0n }
  })()
  const funded = (() => {
    try { return parseUnits(r.fundedUsdc || '0', USDC_DECIMALS) } catch { return 0n }
  })()
  const syntheticId = r.onchainBillId ? safeBigInt(r.onchainBillId) : BigInt(900_000 + idx)
  return {
    id:                 syntheticId,
    requester:          r.requesterAddress,
    payoutAddress:      r.payoutAddress || '0x0000000000000000000000000000000000000000',
    amount:             amt,
    funded,
    metadataURI:        '',
    deadline:           BigInt(r.deadline || 0),
    status:             (STATUS_MAP.includes(r.status as BillStatus) ? (r.status as BillStatus) : 'Open'),
    paidBy:             r.paidBy ?? '',
    paidAt:             BigInt(r.paidAt || 0),
    txNote:             '',
    title:              r.title,
    pitch:              r.pitch,
    category:           r.category,
    imageUrl:           r.imageUrl ?? undefined,
    requestId:          r.id,
    contractAddress:    r.onchainContractAddress && /^0x[0-9a-fA-F]{40}$/.test(r.onchainContractAddress)
      ? r.onchainContractAddress as `0x${string}` : undefined,
    payoutMode:         r.payoutMode,
    externalUrl:        r.externalUrl ?? undefined,
    verificationStatus: r.verificationStatus,
    fulfillmentStatus:  r.fulfillmentStatus,
    fulfillmentProof:   r.fulfillmentProof ?? undefined,
    verifyProvider:     (r as StoredRequest & { verifyProvider?: string | null }).verifyProvider ?? null,
    verifyTraits:       (r as StoredRequest & { verifyTraits?: string | null }).verifyTraits ?? null,
    payoutPreference:   r.payoutPreference ?? 'any',
    preferredPayoutToken: r.preferredPayoutToken ?? null,
    preferredPayoutSymbol: r.preferredPayoutSymbol ?? null,
    isOffchain:         !r.onchainBillId,
    txHash:             r.donorTxHash ?? r.txHash ?? undefined,
  }
}

function mergeChainAndDbBills(chainBills: Bill[], dbRequests: StoredRequest[]): Bill[] {
  const byOnchainId = new Map<string, StoredRequest>()
  const offchainOnly: Bill[] = []

  dbRequests.forEach((r, idx) => {
    // The indexer reads the legacy v2 contract. External v3 IDs start again at 1,
    // so they must never be joined to v2 rows by numeric ID alone.
    if (r.onchainBillId && r.payoutMode === 'external') {
      if (r.verificationStatus !== 'rejected') offchainOnly.push(fromDbRequest(r, idx))
    } else if (r.onchainBillId) {
      byOnchainId.set(r.onchainBillId, r)
    } else if (r.verificationStatus !== 'rejected') {
      offchainOnly.push(fromDbRequest(r, idx))
    }
  })

  const enrichedChain = chainBills
    .map(b => {
      const match = byOnchainId.get(b.id.toString())
      if (!match) return b
      if (match.verificationStatus === 'rejected') return null
      return {
        ...b,
        title:              b.title?.trim() || match.title?.trim(),
        pitch:              b.pitch?.trim() || match.pitch?.trim(),
        category:           b.category?.trim() || match.category?.trim(),
        imageUrl:           b.imageUrl || match.imageUrl || undefined,
        coverText:          b.coverText || undefined,
        requestId:          match.id,
        contractAddress:    match.onchainContractAddress && /^0x[0-9a-fA-F]{40}$/.test(match.onchainContractAddress)
          ? match.onchainContractAddress as `0x${string}` : undefined,
        payoutMode:         match.payoutMode,
        externalUrl:        match.externalUrl ?? undefined,
        verificationStatus: match.verificationStatus,
        fulfillmentStatus:  match.fulfillmentStatus,
        fulfillmentProof:   match.fulfillmentProof ?? undefined,
        verifyProvider:     (match as StoredRequest & { verifyProvider?: string | null }).verifyProvider ?? null,
        verifyTraits:       (match as StoredRequest & { verifyTraits?: string | null }).verifyTraits ?? null,
        payoutPreference:   match.payoutPreference ?? 'any',
        preferredPayoutToken: match.preferredPayoutToken ?? null,
        preferredPayoutSymbol: match.preferredPayoutSymbol ?? null,
        status:             match.fulfillmentStatus === 'verified' && match.status === 'Paid' ? ('Paid' as BillStatus) : b.status,
      }
    })
    .filter((b): b is Bill => b !== null)

  return [...offchainOnly, ...enrichedChain]
}

const POLL_MS = 8_000   // poll the backend every 8 s (much cheaper than RPC)

export function useBillEvents() {
  const chainId = useArcChainId()

  const [bills,       setBills]       = useState<Bill[]>([])
  const [activity,    setActivity]    = useState<ActivityItem[]>([])
  const [leaderboard, setLeaderboard] = useState<LeaderEntry[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [loading,     setLoading]     = useState(true)
  const [syncing,     setSyncing]     = useState(true)  // true while indexer initial load is running

  const abortRef = useRef<AbortController | null>(null)

  // Poll /api/ready until the indexer finishes its initial billCount load
  useEffect(() => {
    let cancelled = false
    const check = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/ready?chainId=${chainId}`, { signal: AbortSignal.timeout(2500) })
        if (!res.ok) {
          if (!cancelled) setSyncing(false)
          return
        }
        const { ready } = await res.json() as { ready: boolean }
        if (!cancelled) setSyncing(!ready)
      } catch {
        // Backend not running locally -> switch off syncing spinner
        if (!cancelled) setSyncing(false)
      }
    }
    void check()
    const id = setInterval(() => { void check() }, 3000)
    return () => { cancelled = true; clearInterval(id) }
  }, [chainId])

  const fetchAll = useCallback(async (signal?: AbortSignal, clearFirst = false) => {
    if (clearFirst) {
      setBills([]); setActivity([]); setLeaderboard([])
      setLoadFailed(false)
      setLoading(true)
    }
    try {
      const [billsRes, actRes, reqRes] = await Promise.all([
        fetch(`${API_BASE}/api/bills?chainId=${chainId}`,    { signal }),
        fetch(`${API_BASE}/api/activity?chainId=${chainId}`, { signal }),
        fetch(`${API_BASE}/api/requests?chainId=${chainId}`, { signal }).catch(() => null),
      ])
      if (!billsRes.ok || !actRes.ok) throw new Error('backend unavailable')

      const rawBills:    IndexedBill[]     = await billsRes.json() as IndexedBill[]
      const rawActivity: IndexedActivity[] = await actRes.json()   as IndexedActivity[]
      const rawRequests: StoredRequest[]   = reqRes && reqRes.ok
        ? ((await reqRes.json() as { requests?: StoredRequest[] }).requests ?? [])
        : []

      const convertedBills    = mergeChainAndDbBills(rawBills.map(fromIndexed), rawRequests)
      const convertedActivity = rawActivity.map(fromIndexedActivity)

      if (signal?.aborted) return
      setLoadFailed(!reqRes?.ok)
      setBills(convertedBills)
      setActivity(convertedActivity)
      setSyncing(false)

      // Build leaderboard from activity
      const payerMap = new Map<string, { totalPaid: bigint; billCount: number; lastPaidAt: number }>()
      for (const item of convertedActivity) {
        const existing = payerMap.get(item.payer) ?? { totalPaid: 0n, billCount: 0, lastPaidAt: 0 }
        payerMap.set(item.payer, {
          totalPaid:  existing.totalPaid + item.amount,
          billCount:  existing.billCount + 1,
          lastPaidAt: Math.max(existing.lastPaidAt, Number(item.timestamp)),
        })
      }
      setLeaderboard(
        Array.from(payerMap.entries())
          .map(([address, v]) => ({ address, ...v }))
          .sort((a, b) => Number(b.totalPaid - a.totalPaid))
      )
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
      // Fallback to direct on-chain reading
      const fallback = await fetchDirectFromChain(chainId)
      if (signal?.aborted) return
      setLoadFailed(true)
      if (fallback) {
        setBills(fallback.bills)
        setActivity(fallback.activity)
      }
      setSyncing(false)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [chainId])

  // Re-fetch immediately when chain switches, then poll on an interval.
  // All state updates happen inside fetchAll *after* the async fetch resolves,
  // never synchronously during the effect body.
  /* eslint-disable react/set-state-in-effect */
  useEffect(() => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    void fetchAll(ctrl.signal, true)
    const id = setInterval(() => { void fetchAll(ctrl.signal) }, POLL_MS)
    return () => { clearInterval(id); ctrl.abort() }
  }, [fetchAll])
  /* eslint-enable react/set-state-in-effect */

  // Refetch cached data without starting an indexer job.
  const refetch = useCallback(async () => {
    setLoading(true)
    setSyncing(true)
    await fetchAll(abortRef.current?.signal)
  }, [fetchAll])

  return { bills, activity, leaderboard, loading, loadFailed, syncing, refetch, chainId }
}
