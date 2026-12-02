import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const origin = process.env.GOODBURN_TEST_ORIGIN || 'http://localhost:8788'
const secret = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
  .split(/\r?\n/).find(line => line.startsWith('ADMIN_SECRET='))?.slice('ADMIN_SECRET='.length)
assert.ok(secret, 'local test admin secret is missing')

async function json(path, init) {
  const response = await fetch(new URL(path, origin), init)
  const body = await response.json().catch(() => null)
  return { status: response.status, body }
}

const health = await json('/api/health')
assert.equal(health.status, 200)
assert.equal(health.body?.ok, true)

const title = `Local integration ${crypto.randomUUID()}`
const created = await json('/api/requests', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    chainId: 5042002,
    requesterAddress: 'external-requester',
    payoutAddress: '0x0000000000000000000000000000000000000000',
    payoutMode: 'external',
    externalUrl: 'https://example.org/bill',
    title, pitch: 'Local integration test only', category: 'Utilities',
    amountUsdc: '5', deadline: Math.floor(Date.now() / 1000) + 86400,
  }),
})
assert.equal(created.status, 201)
assert.ok(created.body?.id)
assert.equal(created.body?.request?.verificationStatus, 'pending_review')

const publicRows = await json('/api/requests?chainId=5042002')
assert.equal(publicRows.status, 200)
assert.equal(publicRows.body?.requests?.some(row => row.id === created.body.id), false)

const login = await json('/api/admin/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ secret }),
})
assert.equal(login.status, 200)
assert.ok(login.body?.token)
const adminHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.body.token}` }
const queue = await json('/api/admin/requests', { headers: adminHeaders })
assert.equal(queue.status, 200)
assert.equal(queue.body?.requests?.some(row => row.id === created.body.id), true)

const intent = await json(`/api/admin/requests/${created.body.id}/publish-intent`, { headers: adminHeaders })
assert.equal(intent.status, 503, 'external publish must stay closed until a verified v3 contract is configured')

for (const action of ['verify', 'mark_manual_paid']) {
  const denied = await json(`/api/admin/requests/${created.body.id}/verify`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ action, fulfillmentProof: 'local test proof' }),
  })
  assert.equal(denied.status, 409, `${action} must be denied before an on-chain bill or donor payment`)
}

const rejected = await json(`/api/admin/requests/${created.body.id}/verify`, {
  method: 'POST', headers: adminHeaders, body: JSON.stringify({ action: 'reject' }),
})
assert.equal(rejected.status, 200)
assert.equal(rejected.body?.request?.verificationStatus, 'rejected')

const reopen = await json(`/api/admin/requests/${created.body.id}/verify`, {
  method: 'POST', headers: adminHeaders, body: JSON.stringify({ action: 'verify' }),
})
assert.equal(reopen.status, 409)

process.stdout.write('PASS: local D1 insert, pending privacy, admin queue, publish gate, unsafe transition guards, rejection\n')
