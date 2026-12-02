import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateAdminTransition } from './adminTransitions.ts'

const draft = {
  payoutMode: 'direct' as const,
  onchainBillId: null as string | null,
  txHash: null as string | null,
  fulfillmentStatus: 'awaiting_donor',
  donorTxHash: null as string | null,
  fundedUsdc: '0',
  verificationStatus: 'pending_review',
}

test('approval requires a verified on-chain bill link', async () => {
  assert.match(validateAdminTransition('verify', draft) ?? '', /on-chain/i)
  assert.equal(validateAdminTransition('verify', { ...draft, onchainBillId: '7', txHash: `0x${'a'.repeat(64)}` }), null)
})

test('manual payout requires completed donor payment and evidence', async () => {
  const linked = { ...draft, payoutMode: 'external' as const, onchainBillId: '7', txHash: `0x${'a'.repeat(64)}`, verificationStatus: 'verified' }
  assert.match(validateAdminTransition('mark_manual_paid', linked, 'receipt') ?? '', /donor/i)
  const paid = { ...linked, verificationStatus: 'verified', fulfillmentStatus: 'donor_paid_pending_manual', donorTxHash: `0x${'b'.repeat(64)}`, fundedUsdc: '5' }
  assert.match(validateAdminTransition('mark_manual_paid', paid) ?? '', /proof/i)
  assert.equal(validateAdminTransition('mark_manual_paid', paid, 'https://example.com/receipt'), null)
  assert.match(validateAdminTransition('mark_manual_paid', { ...paid, verificationStatus: 'pending_review' }, 'receipt') ?? '', /approved/i)
})

test('funded request cannot be rejected after donor settlement', async () => {
  assert.equal(validateAdminTransition('reject', draft), null)
  assert.match(validateAdminTransition('reject', { ...draft, fundedUsdc: '1' }) ?? '', /funded/i)
})

test('review decisions cannot reopen a rejected or already approved request', () => {
  const linked = { ...draft, onchainBillId: '7', txHash: `0x${'a'.repeat(64)}` }
  assert.match(validateAdminTransition('verify', { ...linked, verificationStatus: 'rejected' }) ?? '', /pending review/i)
  assert.match(validateAdminTransition('reject', { ...linked, verificationStatus: 'verified' }) ?? '', /pending review/i)
})
