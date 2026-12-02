import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeAbiParameters, encodeEventTopics, parseUnits } from 'viem'
import { GOODBURN_EVENT_ABI, verifyCreatedReceiptLogs } from './onchainVerify.ts'

const contract = '0x1111111111111111111111111111111111111111'
const requester = '0x2222222222222222222222222222222222222222'
const treasury = '0x11039A5A31c2e1423bA926167303618fe996C69d'
const wrongPayout = '0x3333333333333333333333333333333333333333'

function receipt(payoutAddress: string) {
  return {
    status: '0x1',
    logs: [{
      address: contract,
      topics: encodeEventTopics({ abi: GOODBURN_EVENT_ABI, eventName: 'BillCreated', args: { id: 8n, requester } }) as string[],
      data: encodeAbiParameters(
        [{ type: 'address' }, { type: 'uint256' }, { type: 'string' }, { type: 'uint256' }],
        [payoutAddress as `0x${string}`, parseUnits('5', 6), 'ipfs://bill', 1798000000n],
      ),
    }],
  }
}

test('external bill creation must pay the configured treasury', () => {
  const options = {
    contractAddress: contract, expectedBillId: '8', expectedRequester: requester,
    expectedAmountUsdc: '5', expectedPayoutAddress: treasury,
  }
  assert.equal(verifyCreatedReceiptLogs(receipt(treasury), options).ok, true)
  assert.equal(verifyCreatedReceiptLogs(receipt(wrongPayout), options).ok, false)
})

test('external bill creation must link the exact D1 request metadata', () => {
  const options = {
    contractAddress: contract, expectedBillId: '8', expectedRequester: requester,
    expectedAmountUsdc: '5', expectedPayoutAddress: treasury,
    expectedMetadataURI: 'ipfs://bill',
  }
  assert.equal(verifyCreatedReceiptLogs(receipt(treasury), options).ok, true)
  assert.equal(verifyCreatedReceiptLogs(receipt(treasury), { ...options, expectedMetadataURI: 'ipfs://another-bill' }).ok, false)
})
