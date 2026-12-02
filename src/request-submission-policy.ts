export interface SubmissionPolicyInput {
  payoutMode: 'direct' | 'external'
  isConnected: boolean
  isDevBypass: boolean
}

export function resolveSubmissionPolicy({ payoutMode, isConnected, isDevBypass }: SubmissionPolicyInput) {
  if (isDevBypass) return { canSubmit: true, createsOnchainBill: false, success: 'local' as const }
  if (payoutMode === 'external') return { canSubmit: true, createsOnchainBill: false, success: 'pending_review' as const }
  if (!isConnected) return { canSubmit: false, createsOnchainBill: false, success: 'wallet_required' as const }
  return { canSubmit: true, createsOnchainBill: true, success: 'onchain' as const }
}
