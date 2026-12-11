/**
 * Edge-compatible on-chain receipt & event log verifier for GoodBurn / GoodBurn.
 * Works identically inside Cloudflare Workers and Node/Express.
 */

import { decodeEventLog, formatUnits, parseAbi, parseUnits, verifyMessage } from 'viem'

export const DEFAULT_TESTNET_CONTRACT = '0x27ef62de23e9Be6548b9F928E519646DD6ebF608'
export const USDC_DECIMALS = 6

export const GOODBURN_EVENT_ABI = parseAbi([
  'event BillCreated(uint256 indexed id, address indexed requester, address payoutAddress, uint256 amount, string metadataURI, uint256 deadline)',
  'event BillPaid(uint256 indexed id, address indexed payer, address indexed requester, uint256 amount, string txNote, uint256 timestamp)',
  'event BillContribution(uint256 indexed id, address indexed contributor, uint256 amount, uint256 funded, uint256 total)',
])

export interface RpcReceiptLog {
  address?: string
  logIndex?: string
  topics: string[]
  data: string
}

export interface RpcReceipt {
  status?: string
  transactionHash?: string
  logs?: RpcReceiptLog[]
}

export interface VerifiedPaymentResult {
  ok: boolean
  reason?: string
  billId?: string
  payer?: string
  amountUsdc?: string
  fundedUsdc?: string
  isFullPay?: boolean
  logIndex?: string
}

export interface VerifiedCreatedResult {
  ok: boolean
  reason?: string
  billId?: string
  requester?: string
  payoutAddress?: string
  metadataURI?: string
}

export async function fetchTxReceipt(rpcUrl: string, txHash: string): Promise<RpcReceipt | null> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return null
  try {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getTransactionReceipt',
        params: [txHash],
      }),
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { result?: RpcReceipt | null }
    return data.result ?? null
  } catch {
    return null
  }
}

/**
 * Decodes and verifies a BillPaid or BillContribution log inside a transaction receipt.
 */
export function verifyPaymentReceiptLogs(
  receipt: RpcReceipt | null,
  opts: {
    contractAddress?: string
    expectedBillId?: string | null
    expectedPayer?: string | null
  },
): VerifiedPaymentResult {
  if (!receipt || receipt.status !== '0x1') {
    return { ok: false, reason: 'On-chain transaction receipt not confirmed' }
  }

  const expectedContract = opts.contractAddress?.trim().toLowerCase()
  if (!expectedContract || !/^0x[0-9a-f]{40}$/.test(expectedContract)) {
    return { ok: false, reason: 'Payment contract is not configured' }
  }
  if (!opts.expectedBillId || !/^\d+$/.test(opts.expectedBillId)) {
    return { ok: false, reason: 'Request is not linked to an on-chain bill' }
  }
  const logs = receipt.logs ?? []

  for (const log of [...logs].reverse()) {
    if (expectedContract && log.address?.toLowerCase() !== expectedContract) {
      continue
    }
    if (!log.topics || log.topics.length === 0) continue

    try {
      const decoded = decodeEventLog({
        abi: GOODBURN_EVENT_ABI,
        topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        data: log.data as `0x${string}`,
      })

      if (decoded.eventName === 'BillPaid') {
        const billId = decoded.args.id.toString()
        const payer = decoded.args.payer.toLowerCase()
        if (opts.expectedBillId && billId !== opts.expectedBillId) continue
        if (opts.expectedPayer && payer !== opts.expectedPayer.toLowerCase()) {
          continue
        }
        return {
          ok: true,
          billId,
          logIndex: log.logIndex,
          payer,
          amountUsdc: formatUnits(decoded.args.amount, USDC_DECIMALS),
          isFullPay: true,
        }
      }

      if (decoded.eventName === 'BillContribution') {
        const billId = decoded.args.id.toString()
        const contributor = decoded.args.contributor.toLowerCase()
        if (opts.expectedBillId && billId !== opts.expectedBillId) continue
        if (opts.expectedPayer && contributor !== opts.expectedPayer.toLowerCase()) {
          continue
        }
        return {
          ok: true,
          billId,
          logIndex: log.logIndex,
          payer: contributor,
          amountUsdc: formatUnits(decoded.args.amount, USDC_DECIMALS),
          fundedUsdc: formatUnits(decoded.args.funded, USDC_DECIMALS),
          isFullPay: decoded.args.funded >= decoded.args.total,
        }
      }
    } catch {
      // Not a matching GoodBurn payment log — continue scanning receipt logs
    }
  }

  return { ok: false, reason: 'No matching GoodBurn payment event found in transaction logs' }
}

/**
 * Decodes and verifies a BillCreated log inside a transaction receipt.
 */
export function verifyCreatedReceiptLogs(
  receipt: RpcReceipt | null,
  opts: {
    contractAddress?: string
    expectedBillId?: string | null
    expectedRequester?: string | null
    expectedAmountUsdc?: string | null
    expectedPayoutAddress?: string | null
    expectedMetadataURI?: string | null
  },
): VerifiedCreatedResult {
  if (!receipt || receipt.status !== '0x1') {
    return { ok: false, reason: 'On-chain transaction receipt not confirmed' }
  }

  const expectedContract = opts.contractAddress?.trim().toLowerCase()
  if (!expectedContract || !/^0x[0-9a-f]{40}$/.test(expectedContract)) {
    return { ok: false, reason: 'Bill contract is not configured' }
  }
  if (!opts.expectedBillId || !/^\d+$/.test(opts.expectedBillId)) {
    return { ok: false, reason: 'On-chain bill ID is required' }
  }
  const expectedRequester = opts.expectedRequester?.trim().toLowerCase()
  if (!expectedRequester || !/^0x[0-9a-f]{40}$/.test(expectedRequester)) {
    return { ok: false, reason: 'Request owner is not configured' }
  }
  const expectedPayout = opts.expectedPayoutAddress?.trim().toLowerCase()
  if (opts.expectedPayoutAddress && (!expectedPayout || !/^0x[0-9a-f]{40}$/.test(expectedPayout))) {
    return { ok: false, reason: 'Bill payout address is invalid' }
  }
  let expectedAmount: bigint
  try {
    expectedAmount = parseUnits(opts.expectedAmountUsdc || '', USDC_DECIMALS)
    if (expectedAmount <= 0n) throw new Error('Invalid amount')
  } catch {
    return { ok: false, reason: 'Requested amount is invalid' }
  }
  for (const log of receipt.logs ?? []) {
    if (expectedContract && log.address?.toLowerCase() !== expectedContract) continue
    if (!log.topics || log.topics.length === 0) continue
    try {
      const decoded = decodeEventLog({
        abi: GOODBURN_EVENT_ABI,
        topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        data: log.data as `0x${string}`,
      })
      if (decoded.eventName === 'BillCreated') {
        const billId = decoded.args.id.toString()
        if (opts.expectedBillId && billId !== opts.expectedBillId) continue
        if (decoded.args.requester.toLowerCase() !== expectedRequester) continue
        if (decoded.args.amount !== expectedAmount) continue
        if (expectedPayout && decoded.args.payoutAddress.toLowerCase() !== expectedPayout) continue
        if (opts.expectedMetadataURI && decoded.args.metadataURI !== opts.expectedMetadataURI) continue
        return {
          ok: true,
          billId,
          requester: decoded.args.requester.toLowerCase(),
          payoutAddress: decoded.args.payoutAddress.toLowerCase(),
          metadataURI: decoded.args.metadataURI,
        }
      }
    } catch {
      // ignore non-matching log
    }
  }

  return { ok: false, reason: 'No matching BillCreated event found in transaction logs' }
}

export function verifyErc20TransferLog(
  receipt: RpcReceipt | null,
  opts: { tokenAddress: string; expectedFrom: string; expectedTo: string },
): { ok: boolean; reason?: string; logIndex?: string; valueRaw?: string } {
  if (!receipt || receipt.status !== '0x1') {
    return { ok: false, reason: 'Transaction was not confirmed on-chain' }
  }
  const transferAbi = parseAbi([
    'event Transfer(address indexed from, address indexed to, uint256 value)',
  ])
  const token = opts.tokenAddress.toLowerCase()
  const from = opts.expectedFrom.toLowerCase()
  const to = opts.expectedTo.toLowerCase()
  for (const log of receipt.logs ?? []) {
    if (log.address?.toLowerCase() !== token) continue
    if (!log.topics || log.topics.length < 3) continue
    try {
      const decoded = decodeEventLog({
        abi: transferAbi,
        topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        data: log.data as `0x${string}`,
      })
      if (
        decoded.eventName === 'Transfer' &&
        decoded.args.from.toLowerCase() === from &&
        decoded.args.to.toLowerCase() === to &&
        decoded.args.value > 0n
      ) {
        return {
          ok: true,
          logIndex: log.logIndex ?? '0x0',
          valueRaw: decoded.args.value.toString(),
        }
      }
    } catch {
      // ignore unrelated logs
    }
  }
  return { ok: false, reason: 'No matching ERC-20 Transfer event to payout address found' }
}

import { profileUpdateMessage } from '../src/profile-signature'

export async function verifyProfileSignature(opts: {
  address: string
  signature: `0x${string}`
  issuedAt: number
  maxAgeMs?: number
  profile: Parameters<typeof profileUpdateMessage>[2]
}): Promise<boolean> {
  const age = Math.abs(Date.now() - opts.issuedAt)
  if (!Number.isSafeInteger(opts.issuedAt) || age > (opts.maxAgeMs ?? 5 * 60_000)) {
    return false
  }
  const message = profileUpdateMessage(opts.address, opts.issuedAt, opts.profile)
  return verifyMessage({
    address: opts.address as `0x${string}`,
    message,
    signature: opts.signature,
  }).catch(() => false)
}
