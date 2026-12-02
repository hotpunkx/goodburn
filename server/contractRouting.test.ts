import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveBillContract } from './contractRouting.ts'

const legacy = '0x1111111111111111111111111111111111111111'
const external = '0x2222222222222222222222222222222222222222'

test('legacy direct bill stays on its original contract', async () => {
  assert.equal(resolveBillContract({ payoutMode: 'direct', onchainContractAddress: null }, legacy), legacy)
})

test('new external bill targets its recorded contract', async () => {
  assert.equal(resolveBillContract({ payoutMode: 'external', onchainContractAddress: external }, legacy), external)
})

test('external bill without a recorded contract cannot be paid through the legacy contract', async () => {
  assert.throws(() => resolveBillContract({ payoutMode: 'external', onchainContractAddress: null }, legacy), /contract/i)
})

test('malformed stored contract address is rejected', async () => {
  assert.throws(() => resolveBillContract({ payoutMode: 'external', onchainContractAddress: 'bad' }, legacy), /contract/i)
})
