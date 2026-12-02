import type { Bill } from './types'

// The public request API supplies approval data; raw chain bills do not.
export function isDonorEligible(bill: Pick<Bill, 'status' | 'verificationStatus' | 'requestId' | 'isOffchain'>): boolean {
  return bill.status === 'Open'
    && bill.verificationStatus === 'verified'
    && Boolean(bill.requestId)
    && !bill.isOffchain
}
