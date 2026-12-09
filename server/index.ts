/**
 * GoodBurn backend server
 *
 * Routes:
 *   GET  /api/health            — liveness check
 *   GET  /api/bills?chainId=N   — indexed bill list (from in-memory indexer)
 *   GET  /api/activity?chainId=N — indexed activity feed
 *   POST /api/review            — x402 Pitch Review (0.10 USDC via Gateway Nanopayments)
 *   POST /api/webhooks/circle   — Circle SCP event webhook
 *
 * Start: bun run server
 */

import express from 'express'
import crypto from 'crypto'
import { hashTrackingToken, matchesTrackingToken } from './requestTracking'
import { matchesImageType } from './imageType'
import { verifyMessage } from 'viem'
import { startIndexer, getBills, getActivity, isReady } from './indexer'
import {
  DEFAULT_TESTNET_CONTRACT,
  fetchTxReceipt,
  verifyCreatedReceiptLogs,
  verifyPaymentReceiptLogs,
  verifyProfileSignature,
} from './onchainVerify'
import {
  saveMediaFile,
  getMediaFile,
  createRequestRecord,
  findRequestRecord,
  hasDonorTxHash,
  linkOnchainBillRecord,
  recordDonorPayment,
  adminUpdateRequestRecord,
  listPublicRequests,
  toPublicRequest,
  listAdminRequests,
  getProfileRecord,
  upsertProfileRecord,
} from './localStore'

export const app = express()
const PORT = Number(process.env.PORT || 3001)

app.use(express.json({ limit: '8mb' }))
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  const e = err as { type?: string; status?: number; statusCode?: number } | null
  if (e && (e instanceof SyntaxError || e.type === 'entity.parse.failed' || e.status === 400 || e.statusCode === 400)) {
    res.status(400).json({ error: 'Invalid JSON body' })
    return
  }
  next(err)
})

// Start the chain indexer (runs in background, polls every 12s)
if (process.env.GOODBURN_DISABLE_INDEXER !== '1') {
  startIndexer()
}

// ── Health / ready ────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ts: Date.now() })
})

app.get('/api/ready', (req, res) => {
  const chainId = parseInt((req.query.chainId as string) || '84532', 10)
  res.json({ ready: isReady(chainId), chainId })
})

// ── Bills ─────────────────────────────────────────────────────────────────────
app.get('/api/bills', (req, res) => {
  const chainId = req.query.chainId ? Number(req.query.chainId) : undefined
  res.json(getBills(chainId))
})

// ── Activity / Leaderboard ────────────────────────────────────────────────────
app.get('/api/activity', (req, res) => {
  const chainId = req.query.chainId ? Number(req.query.chainId) : undefined
  res.json(getActivity(chainId))
})

// ── Force refresh ─────────────────────────────────────────────────────────────
// Called by the frontend after a successful createBill() tx so the new bill
// shows up without waiting for the next poll tick.


// ── x402 Pitch Review ─────────────────────────────────────────────────────────
function scorePitch(pitch: string): { score: number; verdict: string; tips: string[] } {
  const lower  = pitch.toLowerCase()
  const humor  = ['dog','cat','sock','pizza','emotionally','regret','accidentally','somehow','honestly','technically'].some(w => lower.includes(w)) ? 2 : 0
  const urgent = ['urgent','eviction','hospital','emergency','overdue','final notice','deadline'].some(w => lower.includes(w)) ? 2 : 0
  const clear  = pitch.trim().split(' ').length >= 8 ? 1 : 0
  const score  = Math.min(10, humor + urgent + clear + Math.floor(pitch.length / 40))
  const verdict = score >= 7 ? '🔥 Highly payable' : score >= 4 ? '👍 Decent chance' : '🥱 Needs work'
  const tips: string[] = []
  if (humor  === 0) tips.push('Add a funny detail — billionaires love absurdity.')
  if (urgent === 0) tips.push('Convey urgency — deadlines move wallets.')
  if (pitch.length < 60) tips.push('Expand your pitch — more context = more empathy.')
  return { score, verdict, tips }
}

let reviewHandler: express.RequestHandler = (_req, res) => {
  res.json({ error: 'x402 middleware not available — install @circle-fin/x402-batching' })
}

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createGatewayMiddleware } = require('@circle-fin/x402-batching') as {
    createGatewayMiddleware: (opts: unknown) => {
      require: (price: string, token: string, recipient: string) => express.RequestHandler
    }
  }
  const receiverAddress = process.env.VITE_GOODBURN_ADDRESS ?? '0x0000000000000000000000000000000000000000'
  const gateway = createGatewayMiddleware({ facilitatorUrl: 'https://gateway-api-testnet.circle.com' })
  reviewHandler = [
    gateway.require('0.10', 'USDC', receiverAddress),
    (req: express.Request, res: express.Response) => {
      const { pitch } = req.body as { pitch?: string }
      if (!pitch || typeof pitch !== 'string' || pitch.trim().length < 5) {
        res.status(400).json({ error: 'pitch is required (min 5 chars)' }); return
      }
      res.json({ pitch, ...scorePitch(pitch), poweredBy: 'GoodBurn Pitch Intelligence • 0.10 USDC' })
    },
  ] as unknown as express.RequestHandler
} catch { /* x402-batching not installed */ }

app.post('/api/review', reviewHandler)

// ── Circle Onramp session (Feature 4) ─────────────────────────────────────────
// Mints a short-lived onramp session using the Circle API key.
// The browser never sees the API key — it only gets the session token.
app.post('/api/onramp/session', async (req, res) => {
  const apiKey = process.env.CIRCLE_API_KEY
  if (!apiKey) { res.status(503).json({ error: 'CIRCLE_API_KEY not set' }); return }

  const { appUserId, destinationAddress } = req.body as { appUserId?: string; destinationAddress?: string }
  if (!appUserId || !destinationAddress) {
    res.status(400).json({ error: 'appUserId and destinationAddress are required' }); return
  }

  try {
    const widgetBaseUrl = process.env.VITE_ONRAMP_WIDGET_BASE_URL ?? 'https://onramp-sandbox.arc.io'
    const baseUrl       = widgetBaseUrl.includes('sandbox')
      ? 'https://api-test.circle.com'
      : 'https://api.circle.com'

    const sessionRes = await fetch(`${baseUrl}/v1/w3s/onramp/sessions`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body:    JSON.stringify({ appUserId, destinationAddress }),
    })
    if (!sessionRes.ok) {
      const err = await sessionRes.text()
      res.status(sessionRes.status).json({ error: err }); return
    }
    const data = await sessionRes.json() as { data?: { userToken?: string } }
    res.json({ sessionToken: data.data?.userToken ?? '', widgetBaseUrl })
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})



function isSafeHttpUrl(raw: unknown, allowRelativeMedia = false): boolean {
  if (raw == null || raw === '') return true
  const s = String(raw).trim()
  if (allowRelativeMedia && (s.startsWith('/api/media/') || /^data:image\/(png|jpeg|webp|gif);base64,/.test(s))) {
    return true
  }
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

function resolveChainVerifyConfig(chainId: number) {
  const isMainnet = chainId === 8453
  return {
    rpcUrl: isMainnet ? 'https://mainnet.base.org' : 'https://sepolia.base.org',
    contractAddress: isMainnet
      ? (process.env.VITE_GOODBURN_MAINNET_ADDRESS || '')
      : (process.env.VITE_GOODBURN_SEPOLIA_ADDRESS || process.env.VITE_GOODBURN_ADDRESS || DEFAULT_TESTNET_CONTRACT),
  }
}

// ── Circle SCP Webhook — Feature 8 ───────────────────────────────────────────
// Register this URL in Circle Console → Smart Contract Platform → Event Monitors.
app.post('/api/webhooks/circle', (_req, res) => {
  res.status(503).json({ error: 'Circle webhook is disabled until signature verification is configured' })
})

// ── Media Storage (Local disk -> maps 1:1 to Cloudflare R2 in production) ─────
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB

app.post('/api/media/upload', (req, res) => {
  try {
    const { dataUrl, uploader = '' } = req.body as { dataUrl?: string; uploader?: string }
    const match = dataUrl?.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
    if (!match) { res.status(400).json({ error: 'Invalid image dataUrl' }); return }
    const mime = match[1]
    if (!ALLOWED_IMAGE_TYPES.has(mime)) {
      res.status(400).json({ error: 'Only JPEG, PNG, WebP, and GIF images are allowed' }); return
    }
    const buf = Buffer.from(match[2], 'base64')
    if (buf.byteLength > MAX_IMAGE_BYTES) {
      res.status(413).json({ error: 'Image exceeds 5 MB limit' }); return
    }
    if (!matchesImageType(buf, mime)) {
      res.status(400).json({ error: 'Image bytes do not match the declared type' }); return
    }
    const saved = saveMediaFile(buf, mime, uploader)
    res.status(201).json(saved)
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'Upload failed' })
  }
})

app.get('/api/media/:key', (req, res) => {
  const media = getMediaFile(req.params.key)
  if (!media) { res.status(404).json({ error: 'Media not found' }); return }
  res.setHeader('Content-Type', media.contentType)
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  res.sendFile(media.filePath)
})

// ── Off-chain Requests (Local JSON -> maps 1:1 to Cloudflare D1 in production) ─
app.post('/api/requests', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>
    const title = String(body.title || '').trim()
    const pitch = String(body.pitch || '').trim()
    const payoutMode = body.payoutMode === 'external' ? 'external' : 'direct'
    const requesterAddress = String(body.requesterAddress || (payoutMode === 'external' ? 'external-requester' : '')).toLowerCase()
    if (!title || title.length > 120) { res.status(400).json({ error: 'Valid title is required (max 120 chars)' }); return }
    if (pitch.length > 280) { res.status(400).json({ error: 'Pitch max 280 chars' }); return }
    if (!requesterAddress) { res.status(400).json({ error: 'requesterAddress is required' }); return }
    if (payoutMode === 'external' && !String(body.externalUrl || '').trim()) {
      res.status(400).json({ error: 'externalUrl is required when payoutMode is external' }); return
    }
    if (payoutMode === 'external' && (typeof body.organization !== 'string' || !body.organization.trim())) {
      res.status(400).json({ error: 'Organization name is required for external bills' }); return
    }
    if (!isSafeHttpUrl(body.externalUrl)) { res.status(400).json({ error: 'Invalid externalUrl scheme (http/https only)' }); return }
    if (!isSafeHttpUrl(body.imageUrl, true)) { res.status(400).json({ error: 'Invalid imageUrl scheme' }); return }

    const trackingToken = crypto.randomUUID()
    const rec = createRequestRecord({
      trackingTokenHash: await hashTrackingToken(trackingToken),
      chainId: Number(body.chainId || 84532),
      onchainBillId: null,
      txHash: null,
      requesterAddress,
      payoutAddress: String(body.payoutAddress || '0x0000000000000000000000000000000000000000').toLowerCase(),
      payoutMode,
      externalUrl: body.externalUrl ? String(body.externalUrl).trim() : null,
      title,
      pitch,
      category: String(body.category || 'Other').trim(),
      amountUsdc: String(body.amountUsdc || '0').trim(),
      deadline: Number(body.deadline || Math.floor(Date.now() / 1000) + 30 * 86400),
      imageKey: body.imageKey ? String(body.imageKey) : null,
      imageUrl: body.imageUrl ? String(body.imageUrl) : null,
      applicantType: String(body.applicantType || 'Individual'),
      organization: body.organization ? String(body.organization) : null,
      contactEmail: body.contactEmail ? String(body.contactEmail) : null,
      fundsUse: body.fundsUse ? String(body.fundsUse) : null,
      urgent: Boolean(body.urgent),
    })
    res.status(201).json({ id: rec.id, trackingToken, status: rec.status, request: toPublicRequest(rec) })
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'Failed to save request' })
  }
})

app.get('/api/requests', (req, res) => {
  const chainId = Number(req.query.chainId || 84532)
  const category = req.query.category ? String(req.query.category) : undefined
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)))
  const offset = Math.max(0, Number(req.query.offset || 0))
  res.json({ requests: listPublicRequests(chainId, category, limit, offset), limit, offset })
})

app.get('/api/requests/:id/status', async (req, res) => {
  const id = req.params.id
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    res.status(400).json({ error: 'Invalid request ID' }); return
  }
  const row = findRequestRecord(id)
  if (!row) { res.status(404).json({ error: 'Request not found' }); return }
  res.setHeader('Cache-Control', 'no-store')
  if (row.trackingTokenHash && !await matchesTrackingToken(req.get('Authorization'), row.trackingTokenHash)) {
    res.status(404).json({ error: 'Request not found' }); return
  }
  res.json({ id: row.id, status: row.status, verificationStatus: row.verificationStatus,
    fulfillmentStatus: row.fulfillmentStatus, amountUsdc: row.amountUsdc, fundedUsdc: row.fundedUsdc,
    donorTxHash: row.donorTxHash })
})

app.patch('/api/requests/:id/onchain', async (req, res) => {
  const { onchainBillId, txHash } = req.body as { onchainBillId?: string; txHash?: string }
  if (!onchainBillId || !txHash) { res.status(400).json({ error: 'onchainBillId and txHash required' }); return }
  const existing = findRequestRecord(req.params.id)
  if (!existing) { res.status(404).json({ error: 'Request not found' }); return }
  const { rpcUrl, contractAddress } = resolveChainVerifyConfig(existing.chainId)
  const receipt = await fetchTxReceipt(rpcUrl, txHash)
  const verified = verifyCreatedReceiptLogs(receipt, {
    contractAddress,
    expectedBillId: String(onchainBillId),
    expectedRequester: existing.requesterAddress,
    expectedAmountUsdc: existing.amountUsdc,
  })
  if (!verified.ok) { res.status(409).json({ error: verified.reason || 'Invalid BillCreated tx' }); return }
  const updated = linkOnchainBillRecord(req.params.id, String(onchainBillId), txHash)
  if (!updated) { res.status(404).json({ error: 'Request not found' }); return }
  res.json({ ok: true, request: toPublicRequest(updated) })
})

app.post('/api/requests/:id/pay', async (req, res) => {
  const { paidBy, txHash } = req.body as { paidBy?: string; txHash?: string }
  if (!paidBy || !txHash) { res.status(400).json({ error: 'paidBy and txHash required' }); return }
  const existing = findRequestRecord(req.params.id)
  if (!existing) { res.status(404).json({ error: 'Request not found' }); return }

  if (existing.donorTxHash?.toLowerCase() === txHash.toLowerCase()) {
    res.json({ ok: true, idempotent: true, request: toPublicRequest(existing) }); return
  }
  if (hasDonorTxHash(txHash, existing.id)) {
    res.status(409).json({ error: 'Transaction hash already applied to another bill' }); return
  }

  const { rpcUrl, contractAddress } = resolveChainVerifyConfig(existing.chainId)
  const receipt = await fetchTxReceipt(rpcUrl, txHash)
  const verified = verifyPaymentReceiptLogs(receipt, {
    contractAddress,
    expectedBillId: existing.onchainBillId,
    expectedPayer: paidBy,
  })
  if (!verified.ok) { res.status(409).json({ error: verified.reason || 'On-chain payment event not verified' }); return }

  const updated = recordDonorPayment(existing.id, {
    paidBy: verified.payer || paidBy,
    fundedUsdc: verified.fundedUsdc,
    txHash,
    fullPay: verified.isFullPay === true,
  })
  if (!updated) { res.status(409).json({ error: 'Payment does not advance this bill on-chain' }); return }
  res.json({ ok: true, request: toPublicRequest(updated) })
})

// ── Admin Auth (SIWE Wallet Signature + HMAC Token) ───────────────────────────
const ADMIN_TOKEN_SECRET = process.env.ADMIN_JWT_SECRET
const ADMIN_WALLETS = new Set(
  (process.env.ADMIN_WALLETS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean),
)
const pendingNonces = new Map<string, number>()

function signAdminToken(adminId: string): string {
  if (!ADMIN_TOKEN_SECRET) throw new Error('Admin authentication is not configured')
  const payload = Buffer.from(JSON.stringify({ sub: adminId, exp: Date.now() + 12 * 3600_000 })).toString('base64url')
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

function verifyAdminToken(token: string): string | null {
  if (!ADMIN_TOKEN_SECRET) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  const expected = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url')
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as { sub?: string; exp?: number }
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null
    return parsed.sub
  } catch {
    return null
  }
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const adminSub = token ? verifyAdminToken(token) : null
  if (!adminSub) {
    res.status(401).json({ error: 'Admin authentication required' })
    return
  }
  ;(req as express.Request & { adminId?: string }).adminId = adminSub
  next()
}

app.get('/api/admin/nonce', (_req, res) => {
  const now = Date.now()
  for (const [k, exp] of pendingNonces.entries()) {
    if (exp < now) pendingNonces.delete(k)
  }
  if (pendingNonces.size >= 500) {
    const oldest = pendingNonces.keys().next().value
    if (oldest) pendingNonces.delete(oldest)
  }
  const nonce = crypto.randomBytes(16).toString('hex')
  pendingNonces.set(nonce, now + 5 * 60_000)
  const message = `GoodBurn Admin Sign-In\nNonce: ${nonce}`
  res.json({ nonce, message })
})

app.post('/api/admin/login', async (req, res) => {
  const { address, signature, nonce, secret } = req.body as {
    address?: string; signature?: `0x${string}`; nonce?: string; secret?: string
  }

  // Option A: Admin secret login (constant-time digest compare)
  if (!ADMIN_TOKEN_SECRET) { res.status(503).json({ error: 'Admin authentication is not configured' }); return }
  const expectedSecret = process.env.ADMIN_SECRET
  if (secret) {
    if (!expectedSecret) { res.status(503).json({ error: 'Admin passkey login is not configured' }); return }
    const h1 = crypto.createHash('sha256').update(secret).digest()
    const h2 = crypto.createHash('sha256').update(expectedSecret).digest()
    if (!crypto.timingSafeEqual(h1, h2)) {
      res.status(403).json({ error: 'Invalid admin secret' }); return
    }
    res.json({ token: signAdminToken('admin-secret'), adminId: 'admin-secret' })
    return
  }

  // Option B: Wallet signature (SIWE-style, gasless)
  if (!address || !signature || !nonce) {
    res.status(400).json({ error: 'address, signature, and nonce are required' }); return
  }
  const exp = pendingNonces.get(nonce)
  if (!exp || exp < Date.now()) {
    res.status(401).json({ error: 'Nonce expired or invalid' }); return
  }
  pendingNonces.delete(nonce)

  const norm = address.toLowerCase()
  if (ADMIN_WALLETS.size > 0 && !ADMIN_WALLETS.has(norm)) {
    res.status(403).json({ error: 'Wallet is not in ADMIN_WALLETS allowlist' }); return
  }

  const message = `GoodBurn Admin Sign-In\nNonce: ${nonce}`
  const ok = await verifyMessage({ address: address as `0x${string}`, message, signature }).catch(() => false)
  if (!ok) {
    res.status(401).json({ error: 'Invalid wallet signature' }); return
  }

  res.json({ token: signAdminToken(norm), adminId: norm })
})

// ── Admin Dashboard APIs (Protected) ──────────────────────────────────────────
app.get('/api/admin/requests', requireAdmin, (req, res) => {
  const chainId = req.query.chainId ? Number(req.query.chainId) : undefined
  res.json({ requests: listAdminRequests(chainId) })
})

app.post('/api/admin/requests/:id/verify', requireAdmin, (req, res) => {
  const { action, fulfillmentProof, adminNote } = req.body as {
    action?: 'verify' | 'mark_manual_paid' | 'reject'
    fulfillmentProof?: string
    adminNote?: string
  }
  if (!action || !['verify', 'mark_manual_paid', 'reject'].includes(action)) {
    res.status(400).json({ error: 'Valid action (verify | mark_manual_paid | reject) required' }); return
  }
  const adminId = (req as express.Request & { adminId?: string }).adminId || 'admin'
  const updated = adminUpdateRequestRecord(req.params.id, { action, fulfillmentProof, adminNote, verifiedBy: adminId })
  if (!updated) { res.status(404).json({ error: 'Request not found' }); return }
  res.json({ ok: true, request: toPublicRequest(updated) })
})

// ── Profiles & Bookmarks ──────────────────────────────────────────────────────
app.get('/api/profile/:address', (req, res) => {
  const address = req.params.address.toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(address)) { res.status(400).json({ error: 'Valid wallet address required' }); return }
  res.json(getProfileRecord(address))
})

app.put('/api/profile', async (req, res) => {
  const body = req.body as {
    address?: string; moniker?: string; bio?: string; avatarUrl?: string; socialHandle?: string
    signature?: `0x${string}`; issuedAt?: number
  }
  const address = (body.address || '').toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(address)) { res.status(400).json({ error: 'Valid wallet address required' }); return }
  if (!isSafeHttpUrl(body.avatarUrl, true)) { res.status(400).json({ error: 'Invalid avatarUrl scheme' }); return }

  if (!body.signature || typeof body.issuedAt !== 'number') {
    res.status(401).json({ error: 'Wallet signature and issuedAt timestamp required' }); return
  }
  const sigOk = await verifyProfileSignature({ address, signature: body.signature, issuedAt: body.issuedAt, profile: body })
  if (!sigOk) { res.status(401).json({ error: 'Invalid or expired profile signature' }); return }

  const saved = upsertProfileRecord({
    address,
    moniker: (body.moniker || '').slice(0, 60),
    bio: (body.bio || '').slice(0, 280),
    avatarUrl: (body.avatarUrl || '').slice(0, 500),
    socialHandle: (body.socialHandle || '').slice(0, 80),
    updatedAt: body.issuedAt,
  })
  if (!saved) { res.status(409).json({ error: 'Profile update is stale or already used' }); return }
  res.json({ ok: true, profile: saved })
})

app.use('/api/bookmarks', (_req, res) => {
  res.status(503).json({ error: 'Bookmark sync requires wallet authentication' })
})

if (process.env.GOODBURN_DISABLE_LISTEN !== '1') {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`[server] GoodBurn backend on http://localhost:${PORT}`)
    console.log(`         POST /api/media/upload  (Local disk -> R2 ready)`)
    console.log(`         GET  /api/media/:key`)
    console.log(`         POST /api/requests      (Local JSON -> D1 ready)`)
    console.log(`         GET  /api/requests`)
    console.log(`         GET  /api/profile/:address & PUT /api/profile`)
    console.log(`         GET  /api/bills?chainId=84532`)
    console.log(`         GET  /api/activity?chainId=84532`)
    console.log(`         GET  /api/ready?chainId=84532`)
    console.log(`         POST /api/onramp/session`)
    console.log(`         POST /api/review`)
    console.log(`         POST /api/webhooks/circle`)
  })
}
