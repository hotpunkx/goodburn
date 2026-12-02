import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXTERNAL_TREASURY, externalMetadataURI, validExternalContract } from './externalPublish.ts'

test('external publication commits only the D1 request ID to on-chain metadata', () => {
  const uri = externalMetadataURI({ id: 'request-123' })
  assert.equal(JSON.parse(decodeURIComponent(uri.slice('data:application/json,'.length))).requestId, 'request-123')
  assert.ok(uri.length < 100)
})

test('external contract configuration requires a full address', () => {
  assert.equal(validExternalContract(undefined), false)
  assert.equal(validExternalContract('0x1234'), false)
  assert.equal(validExternalContract(EXTERNAL_TREASURY), true)
})
