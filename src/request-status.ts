export const TRACKED_REQUESTS_KEY = 'goodburn-external-requests-v1'

export interface TrackedRequest { id: string; title: string; token?: string }
export interface RequestStatus {
  id: string
  status: string
  verificationStatus: string
  fulfillmentStatus: string
  amountUsdc: string
  fundedUsdc: string
  donorTxHash: string | null
  fulfillmentProof: string | null
}

interface StorageReader { getItem(key: string): string | null }
interface StorageWriter extends StorageReader { setItem(key: string, value: string): void }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function validRequestId(id: string): boolean { return UUID.test(id) }

export function readTrackedRequests(storage: StorageReader): TrackedRequest[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(TRACKED_REQUESTS_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((r): r is TrackedRequest =>
      typeof r?.id === 'string' && validRequestId(r.id) && typeof r?.title === 'string',
    ).slice(0, 50) : []
  } catch { return [] }
}

export function saveTrackedRequest(storage: StorageWriter, request: TrackedRequest): void {
  if (!validRequestId(request.id)) return
  const current = readTrackedRequests(storage)
  const token = request.token ?? current.find(r => r.id === request.id)?.token
  const next = [{ ...request, token }, ...current.filter(r => r.id !== request.id)].slice(0, 50)
  storage.setItem(TRACKED_REQUESTS_KEY, JSON.stringify(next))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('goodburn:requests-changed'))
}

export type ExternalBillStage = 'pending_review' | 'live' | 'funded' | 'paid' | 'rejected'
export function externalBillStage(request: Pick<RequestStatus, 'verificationStatus' | 'fulfillmentStatus'> & { status?: string }): ExternalBillStage {
  if (request.verificationStatus === 'rejected' || request.fulfillmentStatus === 'rejected') return 'rejected'
  if (request.fulfillmentStatus === 'verified' && request.status === 'Paid') return 'paid'
  if (request.fulfillmentStatus === 'donor_paid_pending_manual') return 'funded'
  if (request.verificationStatus === 'verified') return 'live'
  return 'pending_review'
}

export const EXTERNAL_STAGE_LABEL: Record<ExternalBillStage, string> = {
  pending_review: 'Pending admin review',
  live: 'Approved · live on donor deck',
  funded: 'Donor funded · bill payment pending',
  paid: 'Bill paid · receipt available',
  rejected: 'Request rejected',
}
