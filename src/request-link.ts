import { decodeEventLog, parseAbiItem } from 'viem'

const billCreatedEvent = parseAbiItem(
  'event BillCreated(uint256 indexed id, address indexed requester, address payoutAddress, uint256 amount, string metadataURI, uint256 deadline)',
)

export interface CreatedReceipt {
  status: string
  logs: readonly {
    address: string
    topics: readonly `0x${string}`[]
    data: `0x${string}`
  }[]
}

export async function linkCreatedRequest(options: {
  requestId: string
  txHash: `0x${string}`
  contractAddress: string
  requester: string
  receipt: CreatedReceipt
  fetcher?: typeof fetch
}): Promise<string> {
  const { requestId, txHash, contractAddress, requester, receipt, fetcher = fetch } = options
  if (receipt.status !== 'success') throw new Error('Bill creation transaction failed')

  let onchainBillId: string | null = null
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== contractAddress.toLowerCase()) continue
    try {
      const event = decodeEventLog({
        abi: [billCreatedEvent],
        topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        data: log.data,
      })
      if (event.eventName === 'BillCreated' && event.args.requester.toLowerCase() === requester.toLowerCase()) {
        onchainBillId = event.args.id.toString()
        break
      }
    } catch {
      // Ignore other events in the same transaction.
    }
  }
  if (!onchainBillId) throw new Error('Confirmed transaction has no matching BillCreated event')

  const response = await fetcher(`/api/requests/${encodeURIComponent(requestId)}/onchain`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ onchainBillId, txHash }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(payload?.error || `Could not link bill to request (HTTP ${response.status})`)
  }
  return onchainBillId
}

export async function recordPaidRequest(options: {
  requestId: string
  paidBy: string
  amountUsdc: string
  txHash: `0x${string}`
  fullPay: boolean
  assetAddress?: string
  assetSymbol?: string
  fetcher?: typeof fetch
}): Promise<void> {
  const { requestId, paidBy, amountUsdc, txHash, fullPay, assetAddress, assetSymbol, fetcher = fetch } = options
  const response = await fetcher(`/api/requests/${encodeURIComponent(requestId)}/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paidBy, amountUsdc, txHash, fullPay, assetAddress, assetSymbol }),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(payload?.error || `Could not record payment (HTTP ${response.status})`)
  }
}
