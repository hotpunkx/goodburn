import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveSubmissionPolicy } from './request-submission-policy.ts'

test('direct settlement without a wallet cannot create a production draft under a fake requester', async () => {
  assert.deepEqual(resolveSubmissionPolicy({ payoutMode: 'direct', isConnected: false, isDevBypass: false }), {
    canSubmit: false, createsOnchainBill: false, success: 'wallet_required',
  })
})

test('no-wallet external bill is saved for admin review without claiming on-chain publication', async () => {
  assert.deepEqual(resolveSubmissionPolicy({ payoutMode: 'external', isConnected: false, isDevBypass: false }), {
    canSubmit: true, createsOnchainBill: false, success: 'pending_review',
  })
})

test('connected direct bill proceeds to its on-chain transaction', async () => {
  assert.deepEqual(resolveSubmissionPolicy({ payoutMode: 'direct', isConnected: true, isDevBypass: false }), {
    canSubmit: true, createsOnchainBill: true, success: 'onchain',
  })
})

test('local dev bypass stays local and never claims on-chain publication', async () => {
  assert.deepEqual(resolveSubmissionPolicy({ payoutMode: 'direct', isConnected: true, isDevBypass: true }), {
    canSubmit: true, createsOnchainBill: false, success: 'local',
  })
})
