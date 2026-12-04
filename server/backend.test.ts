/**
 * Automated integration & security tests for GoodBurn backend (Express + shared on-chain verifier).
 * Dispatches HTTP requests directly through the Express app in-memory (works in any sandbox/CI).
 * Run with: npm run server:test
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { Socket } from 'node:net'
import path from 'node:path'
import { encodeAbiParameters, encodeEventTopics, parseUnits } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

process.env.GOODBURN_DISABLE_INDEXER = '1'
process.env.GOODBURN_DISABLE_LISTEN = '1'
process.env.ADMIN_SECRET = 'test-admin-secret-123'
process.env.ADMIN_JWT_SECRET = 'test-jwt-secret-xyz'

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data')
const DB_PATH = path.join(DATA_DIR, 'db.json')
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads')

interface MockResponse {
  status: number
  headers: Record<string, string | string[] | undefined>
  bodyText: string
  bodyBuffer: Buffer
  json: <T = unknown>() => T
}

function invokeApp(
  app: http.RequestListener,
  method: string,
  url: string,
  opts: { headers?: Record<string, string>; body?: string } = {},
): Promise<MockResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket()
    const req = new http.IncomingMessage(socket)
    req.method = method
    req.url = url
    const bodyBuf = opts.body !== undefined ? Buffer.from(opts.body, 'utf-8') : undefined
    req.headers = {
      host: 'localhost',
      ...(bodyBuf ? { 'content-length': String(bodyBuf.byteLength) } : {}),
      ...Object.fromEntries(Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
    }

    const res = new http.ServerResponse(req)
    const chunks: Buffer[] = []
    const origWrite = res.write.bind(res)
    const origEnd = res.end.bind(res)

    // Capture response chunks cleanly without writing to an unconnected socket
    res.write = ((chunk: unknown, ..._rest: unknown[]) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
      return true
    }) as typeof res.write

    res.end = ((chunk?: unknown) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
      }
      const buf = Buffer.concat(chunks)
      const text = buf.toString('utf-8')
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        bodyText: text,
        bodyBuffer: buf,
        json: <T = unknown>() => JSON.parse(text) as T,
      })
      return res
    }) as typeof res.end

    // Handle res.sendFile() fallback if Express streams a file
    void origWrite
    void origEnd

    try {
      app(req, res)
      if (bodyBuf !== undefined) {
        req.push(bodyBuf)
      }
      req.push(null)
    } catch (err) {
      reject(err)
    }
  })
}

async function run() {
  const { app } = await import('./index')
  const {
    DEFAULT_TESTNET_CONTRACT,
    GOODBURN_EVENT_ABI,
    verifyCreatedReceiptLogs,
    verifyPaymentReceiptLogs,
    verifyProfileSignature,
  } = await import('./onchainVerify')

  const hadDb = fs.existsSync(DB_PATH)
  const prevDb = hadDb ? fs.readFileSync(DB_PATH, 'utf-8') : null
  const createdMediaKeys: string[] = []

  try {
    // 1. Health & Ready
    {
      const r = await invokeApp(app, 'GET', '/api/health')
      assert.equal(r.status, 200)
      assert.equal(r.json<{ ok: boolean }>().ok, true)

      const r2 = await invokeApp(app, 'GET', '/api/ready?chainId=5042002')
      assert.equal(r2.status, 200)
      assert.equal(r2.json<{ chainId: number }>().chainId, 5042002)
    }

    // 2. Malformed JSON returns 400 cleanly
    {
      const r = await invokeApp(app, 'POST', '/api/requests', {
        headers: { 'Content-Type': 'application/json' },
        body: '{bad-json',
      })
      assert.equal(r.status, 400)
    }

    // Metadata limits apply even without a Content-Length header.
    {
      const { readBillMetadata, resolveBillMetadataUrl } = await import('../src/metadata-response')
      const title = 'Example bill'
      const uri = 'data:application/json,' + encodeURIComponent(JSON.stringify({ title }))
      const resolved = resolveBillMetadataUrl(uri)
      assert.ok(resolved)
      assert.equal((await readBillMetadata(await fetch(resolved))).title, title)
      assert.deepEqual(await readBillMetadata(new Response(JSON.stringify({ title: 'x'.repeat(65536) }))), {})
    }

    // 3. Media upload + serve + validation
    {
      const png1x1 =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
      const up = await invokeApp(app, 'POST', '/api/media/upload', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: png1x1, uploader: '0x1111111111111111111111111111111111111111' }),
      })
      assert.equal(up.status, 201)
      const upJson = up.json<{ key: string; url: string }>()
      assert.ok(upJson.key.endsWith('.png'))
      createdMediaKeys.push(upJson.key)

      assert.equal(fs.existsSync(path.join(UPLOADS_DIR, upJson.key)), true)

      const badMime = await invokeApp(app, 'POST', '/api/media/upload', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }),
      })
      assert.equal(badMime.status, 400)
      const mismatched = await invokeApp(app, 'POST', '/api/media/upload', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: png1x1.replace('image/png', 'image/jpeg') }),
      })
      assert.equal(mismatched.status, 400)
    }

    // 4. Request creation + XSS/SSRF validation + privacy check
    let createdRequestId = ''
    {
      const badUrl = await invokeApp(app, 'POST', '/api/requests', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Bad link',
          pitch: 'Testing javascript url rejection',
          amountUsdc: '100',
          payoutMode: 'external',
          organization: 'Sample provider',
          externalUrl: 'javascript:alert(1)',
        }),
      })
      assert.equal(badUrl.status, 400)
      for (const missingField of ['organization', 'externalUrl'] as const) {
        const externalBill = {
          title: 'Example external bill', pitch: 'Example request for testing', amountUsdc: '25',
          payoutMode: 'external', organization: 'Example provider', externalUrl: 'https://example.com/bill',
          [missingField]: '  ',
        }
        const response = await invokeApp(app, 'POST', '/api/requests', {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(externalBill),
        })
        assert.equal(response.status, 400)
      }

      const cr = await invokeApp(app, 'POST', '/api/requests', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Vet surgery for Milo',
          pitch: 'Rescue dog swallowed a rubber ball, urgent clinic invoice due today.',
          category: 'Medical',
          amountUsdc: '340',
          requesterAddress: '0x2222222222222222222222222222222222222222',
          payoutAddress: '0x2222222222222222222222222222222222222222',
          contactEmail: 'private-secret@example.com',
          onchainBillId: '999',
          txHash: '0x' + 'ab'.repeat(32),
        }),
      })
      assert.equal(cr.status, 201)
      const created = cr.json<{ id: string; trackingToken: string; request: { onchainBillId: string | null; txHash: string | null } }>()
      createdRequestId = created.id
      assert.equal(created.request.onchainBillId, null, 'request creation must not trust a claimed chain ID')
      assert.equal(created.request.txHash, null, 'request creation must not trust a claimed transaction')

      const pubBefore = (await invokeApp(app, 'GET', '/api/requests?chainId=5042002')).json<{
        requests: Array<{ id: string }>
      }>()
      assert.equal(pubBefore.requests.some(r => r.id === createdRequestId), false)

      const statusUrl = `/api/requests/${createdRequestId}/status`
      assert.equal((await invokeApp(app, 'GET', statusUrl)).status, 404)
      const privateStatus = await invokeApp(app, 'GET', statusUrl, {
        headers: { Authorization: `Bearer ${created.trackingToken}` },
      })
      assert.equal(privateStatus.status, 200)
      const statusBody = privateStatus.json<Record<string, unknown>>()
      assert.equal(statusBody.verificationStatus, 'pending_review')
      assert.equal(statusBody.fulfillmentStatus, 'awaiting_donor')
      assert.equal('contactEmail' in statusBody, false)
      assert.equal('externalUrl' in statusBody, false)
      assert.equal('fulfillmentProof' in statusBody, false)
      assert.equal('title' in statusBody, false)
      assert.equal((await invokeApp(app, 'GET', '/api/requests/not-a-uuid/status')).status, 400)

      const unverifiedLink = await invokeApp(app, 'PATCH', `/api/requests/${createdRequestId}/onchain`, {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onchainBillId: '12' }),
      })
      assert.equal(unverifiedLink.status, 400, 'linking a request requires a verifiable transaction')
    }

    // 5. Admin nonce + secret rejection + SIWE wallet login + verify request
    {
      const badLogin = await invokeApp(app, 'POST', '/api/admin/login', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: 'wrong-secret' }),
      })
      assert.equal(badLogin.status, 403)

      const unauthAdmin = await invokeApp(app, 'GET', '/api/admin/requests')
      assert.equal(unauthAdmin.status, 401)

      const adminAccount = privateKeyToAccount(
        '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
      )
      const nonceRes = await invokeApp(app, 'GET', '/api/admin/nonce')
      assert.equal(nonceRes.status, 200)
      const { nonce, message } = nonceRes.json<{ nonce: string; message: string }>()
      const signature = await adminAccount.signMessage({ message })

      const loginRes = await invokeApp(app, 'POST', '/api/admin/login', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: adminAccount.address, nonce, signature }),
      })
      assert.equal(loginRes.status, 200)
      const { token } = loginRes.json<{ token: string }>()
      assert.ok(token.includes('.'))

      const verifyRes = await invokeApp(app, 'POST', `/api/admin/requests/${createdRequestId}/verify`, {
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'verify', adminNote: 'Reviewed in test' }),
      })
      assert.equal(verifyRes.status, 200)

      const pubAfter = (await invokeApp(app, 'GET', '/api/requests?chainId=5042002')).json<{
        requests: Array<Record<string, unknown>>
      }>()
      const found = pubAfter.requests.find(r => r.id === createdRequestId)
      assert.ok(found)
      assert.equal(found.contactEmail, undefined)
      assert.equal(found.adminNote, undefined)
      assert.equal('externalUrl' in found, false)
      assert.equal('fulfillmentProof' in found, false)
      assert.equal('verifiedBy' in found, false)
    }

    // 6. Fake txHash rejected by /pay (with mocked fetch returning null receipt)
    {
      const origFetch = globalThis.fetch
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch
      try {
        const fakePay = await invokeApp(app, 'POST', `/api/requests/${createdRequestId}/pay`, {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paidBy: '0x3333333333333333333333333333333333333333',
            amountUsdc: '340',
            txHash: '0x' + 'ab'.repeat(32),
          }),
        })
        assert.equal(fakePay.status, 409)
      } finally {
        globalThis.fetch = origFetch
      }
    }

    // 7. Profile signature verification (valid accepted, tampered rejected 401)
    {
      const userAccount = privateKeyToAccount(
        '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
      )
      const issuedAt = Date.now()
      const { profileUpdateMessage } = await import('../src/profile-signature')
      const profile = { moniker: 'Lazy Whale', bio: 'Clearing vet bills' }
      const msg = profileUpdateMessage(userAccount.address, issuedAt, profile)
      const signature = await userAccount.signMessage({ message: msg })

      assert.equal(await verifyProfileSignature({ address: userAccount.address, signature, issuedAt, profile }), true)

      const badPut = await invokeApp(app, 'PUT', '/api/profile', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: userAccount.address,
          moniker: 'Tampered',
          signature,
          issuedAt,
        }),
      })
      assert.equal(badPut.status, 401)

      const okPut = await invokeApp(app, 'PUT', '/api/profile', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: userAccount.address,
          moniker: 'Lazy Whale',
          bio: 'Clearing vet bills',
          signature,
          issuedAt,
        }),
      })
      assert.equal(okPut.status, 200)
      const replay = await invokeApp(app, 'PUT', '/api/profile', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: userAccount.address, ...profile, signature, issuedAt }),
      })
      assert.equal(replay.status, 409)

      const got = (await invokeApp(app, 'GET', `/api/profile/${userAccount.address}`)).json<{ moniker: string }>()
      assert.equal(got.moniker, 'Lazy Whale')
    }

    // 8. Bookmark sync is closed until it has wallet authentication
    {
      const wallet = '0x1111111111111111111111111111111111111111'
      const read = await invokeApp(app, 'GET', `/api/bookmarks/${wallet}`)
      assert.equal(read.status, 503)

      const write = await invokeApp(app, 'POST', '/api/bookmarks/toggle', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: wallet, billId: '7' }),
      })
      assert.equal(write.status, 503)
    }

    // 9. On-chain BillPaid & BillCreated log decoding tests (mocked receipt logs)
    {
      const payer = '0x3333333333333333333333333333333333333333'
      const requester = '0x2222222222222222222222222222222222222222'
      const topics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI,
        eventName: 'BillPaid',
        args: { id: 12n, payer, requester },
      })
      const data = encodeAbiParameters(
        [
          { type: 'uint256', name: 'amount' },
          { type: 'string', name: 'txNote' },
          { type: 'uint256', name: 'timestamp' },
        ],
        [parseUnits('340', 6), 'Happy pup!', 1764500000n],
      )

      const okPaid = verifyPaymentReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: topics as string[], data }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '12', expectedPayer: payer },
      )
      assert.equal(okPaid.ok, true)
      assert.equal(okPaid.amountUsdc, '340')
      assert.equal(okPaid.isFullPay, true)

      const contributionTopics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI,
        eventName: 'BillContribution',
        args: { id: 12n, contributor: payer },
      })
      const contributionData = encodeAbiParameters(
        [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }],
        [parseUnits('10', 6), parseUnits('30', 6), parseUnits('340', 6)],
      )
      const partial = verifyPaymentReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: contributionTopics as string[], data: contributionData }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '12', expectedPayer: payer },
      )
      assert.equal(partial.fundedUsdc, '30', 'use the chain cumulative funded amount to prevent replay inflation')

      const wrongBill = verifyPaymentReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: topics as string[], data }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '99', expectedPayer: payer },
      )
      assert.equal(wrongBill.ok, false)

      const missingBillBinding = verifyPaymentReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: topics as string[], data }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: null, expectedPayer: payer },
      )
      assert.equal(missingBillBinding.ok, false, 'payment must be tied to the stored bill ID')

      const missingContractBinding = verifyPaymentReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: topics as string[], data }] },
        { contractAddress: '', expectedBillId: '12', expectedPayer: payer },
      )
      assert.equal(missingContractBinding.ok, false, 'payment must be tied to the configured contract')

      const createdTopics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI,
        eventName: 'BillCreated',
        args: { id: 12n, requester },
      })
      const createdData = encodeAbiParameters(
        [
          { type: 'address', name: 'payoutAddress' },
          { type: 'uint256', name: 'amount' },
          { type: 'string', name: 'metadataURI' },
          { type: 'uint256', name: 'deadline' },
        ],
        [requester, parseUnits('340', 6), 'ipfs://demo', 1767000000n],
      )
      const okCreated = verifyCreatedReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics as string[], data: createdData }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '12', expectedRequester: requester, expectedAmountUsdc: '340' },
      )
      assert.equal(okCreated.ok, true)
      assert.equal(okCreated.billId, '12')

      const wrongRequester = verifyCreatedReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics as string[], data: createdData }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '12', expectedRequester: payer, expectedAmountUsdc: '340' },
      )
      assert.equal(wrongRequester.ok, false, 'bill creation must match the stored requester')

      const wrongAmount = verifyCreatedReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics as string[], data: createdData }] },
        { contractAddress: DEFAULT_TESTNET_CONTRACT, expectedBillId: '12', expectedRequester: requester, expectedAmountUsdc: '400' },
      )
      assert.equal(wrongAmount.ok, false, 'bill creation must match the requested amount')

      const missingCreatedContract = verifyCreatedReceiptLogs(
        { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics as string[], data: createdData }] },
        { contractAddress: '', expectedBillId: '12' },
      )
      assert.equal(missingCreatedContract.ok, false, 'bill creation must be tied to the configured contract')
    }

    // 10. Confirmed BillCreated transaction is linked to its D1 draft.
    {
      const { linkCreatedRequest, recordPaidRequest } = await import('../src/request-link')
      const requester = '0x2222222222222222222222222222222222222222'
      const txHash = `0x${'ab'.repeat(32)}` as `0x${string}`
      const topics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI,
        eventName: 'BillCreated',
        args: { id: 12n, requester },
      })
      const data = encodeAbiParameters(
        [
          { type: 'address', name: 'payoutAddress' },
          { type: 'uint256', name: 'amount' },
          { type: 'string', name: 'metadataURI' },
          { type: 'uint256', name: 'deadline' },
        ],
        [requester, parseUnits('340', 6), 'ipfs://demo', 1767000000n],
      )
      const receipt = {
        status: 'success',
        logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics, data }],
      }
      let called = false
      const linkedId = await linkCreatedRequest({
        requestId: 'draft-1',
        txHash,
        contractAddress: DEFAULT_TESTNET_CONTRACT,
        requester,
        receipt,
        fetcher: async (url, init) => {
          called = true
          assert.equal(url, '/api/requests/draft-1/onchain')
          assert.equal(init?.method, 'PATCH')
          assert.deepEqual(JSON.parse(String(init?.body)), { onchainBillId: '12', txHash })
          return new Response(JSON.stringify({ ok: true }), { status: 200 })
        },
      })
      assert.equal(called, true)
      assert.equal(linkedId, '12')

      await assert.rejects(() => linkCreatedRequest({
        requestId: 'draft-1', txHash, contractAddress: DEFAULT_TESTNET_CONTRACT, requester,
        receipt: { ...receipt, logs: [] }, fetcher: async () => { throw new Error('must not call API') },
      }), /BillCreated/)

      await assert.rejects(() => linkCreatedRequest({
        requestId: 'draft-1', txHash, contractAddress: DEFAULT_TESTNET_CONTRACT, requester,
        receipt, fetcher: async () => new Response(JSON.stringify({ error: 'Rejected' }), { status: 409 }),
      }), /Rejected/)

      await assert.rejects(() => recordPaidRequest({
        requestId: 'draft-1', paidBy: requester, amountUsdc: '340', txHash, fullPay: true,
        fetcher: async () => new Response(JSON.stringify({ error: 'Bill is not linked' }), { status: 409 }),
      }), /Bill is not linked/)
    }

    // 11. Request -> verified chain link -> verified donor payment through HTTP routes.
    {
      const { linkCreatedRequest, recordPaidRequest } = await import('../src/request-link')
      const requester = '0x4444444444444444444444444444444444444444'
      const payer = '0x5555555555555555555555555555555555555555'
      const createHash = `0x${'cd'.repeat(32)}` as `0x${string}`
      const payHash = `0x${'ef'.repeat(32)}` as `0x${string}`
      const createdTopics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI, eventName: 'BillCreated', args: { id: 77n, requester },
      })
      const createdData = encodeAbiParameters(
        [{ type: 'address' }, { type: 'uint256' }, { type: 'string' }, { type: 'uint256' }],
        [requester, parseUnits('25', 6), 'ipfs://test', 1798000000n],
      )
      const paidTopics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI, eventName: 'BillPaid', args: { id: 77n, payer, requester },
      })
      const paidData = encodeAbiParameters(
        [{ type: 'uint256' }, { type: 'string' }, { type: 'uint256' }],
        [parseUnits('25', 6), '', 1796000000n],
      )
      const partialHash = `0x${'ab'.repeat(32)}` as `0x${string}`
      const partialTopics = encodeEventTopics({
        abi: GOODBURN_EVENT_ABI, eventName: 'BillContribution', args: { id: 77n, contributor: payer },
      })
      const partialData = encodeAbiParameters(
        [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }],
        [parseUnits('0.000001', 6), parseUnits('0.000001', 6), parseUnits('25', 6)],
      )
      const receiptByHash = new Map<string, unknown>([
        [createHash, { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics, data: createdData }] }],
        [partialHash, { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: partialTopics, data: partialData }] }],
        [payHash, { status: '0x1', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: paidTopics, data: paidData }] }],
      ])
      const originalFetch = globalThis.fetch
      globalThis.fetch = (async (_url, init) => {
        const rpc = JSON.parse(String(init?.body)) as { params: string[] }
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: receiptByHash.get(rpc.params[0]) ?? null }))
      }) as typeof fetch
      try {
        const created = await invokeApp(app, 'POST', '/api/requests', {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Integration bill', pitch: 'A real request flow', category: 'Rent',
            amountUsdc: '25', requesterAddress: requester, payoutAddress: requester }),
        })
        assert.equal(created.status, 201)
        const requestId = created.json<{ id: string }>().id
        const routeFetch: typeof fetch = async (url, init) => {
          const route = await invokeApp(app, String(init?.method), String(url), {
            headers: { 'Content-Type': 'application/json' }, body: String(init?.body),
          })
          return new Response(route.bodyText, { status: route.status })
        }
        const billId = await linkCreatedRequest({
          requestId, txHash: createHash, contractAddress: DEFAULT_TESTNET_CONTRACT, requester,
          receipt: { status: 'success', logs: [{ address: DEFAULT_TESTNET_CONTRACT, topics: createdTopics, data: createdData }] },
          fetcher: routeFetch,
        })
        assert.equal(billId, '77')
        const partialPayment = { requestId: billId, paidBy: payer, amountUsdc: '0.000001', txHash: partialHash, fullPay: false, fetcher: routeFetch }
        await recordPaidRequest(partialPayment)
        const { findRequestRecord } = await import('./localStore')
        const partial = findRequestRecord(requestId)
        assert.equal(partial?.fundedUsdc, '0.000001')

        await recordPaidRequest({
          requestId: billId, paidBy: payer, amountUsdc: '25', txHash: payHash, fullPay: true,
          fetcher: routeFetch,
        })
        await assert.rejects(() => recordPaidRequest(partialPayment), /does not advance/)
        const paid = (await invokeApp(app, 'GET', `/api/requests?chainId=5042002`)).json<{
          requests: Array<{ id: string; onchainBillId: string; fundedUsdc: string; status: string }>
        }>().requests.find(r => r.id === requestId)
        assert.equal(paid?.onchainBillId, '77')
        assert.equal(paid?.fundedUsdc, '25')
        assert.equal(paid?.status, 'Paid')
      } finally {
        globalThis.fetch = originalFetch
      }
    }

    // 12. Only an approved, linked, open bill may enter the donor deck.
    {
      const { isDonorEligible } = await import('../src/donorEligibility')
      const base = { status: 'Open', requestId: 'draft-1', verificationStatus: 'verified', isOffchain: false } as const
      assert.equal(isDonorEligible(base), true)
      assert.equal(isDonorEligible({ ...base, verificationStatus: 'pending_review' }), false)
      assert.equal(isDonorEligible({ ...base, requestId: undefined }), false)
      assert.equal(isDonorEligible({ ...base, isOffchain: true }), false)
      assert.equal(isDonorEligible({ ...base, status: 'Paid' }), false)
    }

    console.log('ALL_12_BACKEND_TEST_SUITES_PASSED')
  } finally {
    for (const k of createdMediaKeys) {
      const f = path.join(UPLOADS_DIR, k)
      if (fs.existsSync(f)) fs.unlinkSync(f)
    }
    if (hadDb && prevDb !== null) {
      fs.writeFileSync(DB_PATH, prevDb, 'utf-8')
    } else if (fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH)
    }
  }
}

run().catch(err => {
  console.error('Backend test failed:', err)
  process.exit(1)
})
