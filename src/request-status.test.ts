import assert from 'node:assert/strict'
import { test } from 'node:test'
import { externalBillStage, readTrackedRequests, saveTrackedRequest } from './request-status.ts'

test('external bill is not called paid until manual receipt is verified', () => {
  assert.equal(externalBillStage({ verificationStatus: 'pending_review', fulfillmentStatus: 'awaiting_donor' }), 'pending_review')
  assert.equal(externalBillStage({ verificationStatus: 'verified', fulfillmentStatus: 'awaiting_donor' }), 'live')
  assert.equal(externalBillStage({ verificationStatus: 'verified', fulfillmentStatus: 'donor_paid_pending_manual', status: 'Paid' }), 'funded')
  assert.equal(externalBillStage({ verificationStatus: 'verified', fulfillmentStatus: 'verified', status: 'Paid' }), 'paid')
  assert.equal(externalBillStage({ verificationStatus: 'rejected', fulfillmentStatus: 'rejected' }), 'rejected')
})

test('request tracking keeps opaque IDs and removes duplicates', () => {
  const id = 'e88a3d57-6acc-4d59-b39d-ea5b2c6fb237'
  let value: string | null = null
  const storage = { getItem: () => value, setItem: (_key: string, next: string) => { value = next } }
  saveTrackedRequest(storage, { id, title: 'Rent bill' })
  saveTrackedRequest(storage, { id, title: 'Rent bill' })
  assert.deepEqual(readTrackedRequests(storage), [{ id, title: 'Rent bill' }])
  assert.deepEqual(readTrackedRequests({ getItem: () => 'bad json' }), [])
})
