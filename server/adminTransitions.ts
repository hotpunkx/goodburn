export interface AdminTransitionRow {
  payoutMode: 'direct' | 'external'
  onchainBillId: string | null
  txHash: string | null
  fulfillmentStatus: string
  donorTxHash: string | null
  fundedUsdc: string
  verificationStatus: string
}

export type AdminAction = 'verify' | 'mark_manual_paid' | 'reject'

export function validateAdminTransition(action: AdminAction, row: AdminTransitionRow, proof = ''): string | null {
  if (action === 'verify') {
    if (row.verificationStatus !== 'pending_review') return 'Request is not pending review'
    if (!row.onchainBillId || !row.txHash) return 'Confirmed on-chain bill link required before approval'
    return null
  }

  if (action === 'mark_manual_paid') {
    if (row.payoutMode !== 'external') return 'Manual payout applies only to external bills'
    if (row.verificationStatus !== 'verified') return 'Request must be approved before manual payout'
    if (!row.onchainBillId || !row.txHash || !row.donorTxHash || row.fulfillmentStatus !== 'donor_paid_pending_manual') {
      return 'Confirmed donor payment required before manual payout'
    }
    if (!proof.trim()) return 'Manual payout proof is required'
    return null
  }

  if (row.verificationStatus !== 'pending_review') return 'Request is not pending review'
  if (Number(row.fundedUsdc) !== 0 || row.donorTxHash) return 'Funded bill cannot be rejected'
  return null
}
