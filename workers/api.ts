import { readBillMetadata, resolveBillMetadataUrl } from '../src/metadata-response'
/**
 * GoodBurn / GoodBurn — Production Cloudflare Worker API
 * Uses Cloudflare D1 (SQLite), Cloudflare R2 (Media), Workers Static Assets (SPA),
 * and Cron Triggers for on-chain indexing.
 * Types are generated in worker-configuration.d.ts via `npx wrangler types`.
 */

import { hashTrackingToken, matchesTrackingToken } from '../server/requestTracking'
import { matchesImageType } from '../server/imageType'
import { createPublicClient, formatUnits, http, parseAbi, parseAbiItem, parseUnits, verifyMessage } from 'viem'
import {
  DEFAULT_TESTNET_CONTRACT,
  fetchTxReceipt,
  verifyCreatedReceiptLogs,
  verifyErc20TransferLog,
  verifyPaymentReceiptLogs,
  verifyProfileSignature,
} from '../server/onchainVerify'
import { validateAdminTransition } from '../server/adminTransitions'
import { resolveBillContract } from '../server/contractRouting'
import { EXTERNAL_TREASURY, externalMetadataURI, validExternalContract } from '../server/externalPublish'

type WorkerEnv = Env & {
  AI?: { run(model: string, input: { messages: { role: string; content: string }[]; max_tokens: number }): Promise<unknown> }
  ABUSE_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> }
  MEDIA_PUBLIC_BASE_URL?: string
  ADMIN_SECRET?: string
  ADMIN_JWT_SECRET?: string
  ADMIN_WALLETS?: string
  ALLOWED_ORIGIN?: string
  GOODBURN_MAINNET_ADDRESS?: string
  GOODBURN_SEPOLIA_ADDRESS?: string
  GOODBURN_TESTNET_ADDRESS?: string
  VITE_GOODBURN_MAINNET_ADDRESS?: string
  VITE_GOODBURN_SEPOLIA_ADDRESS?: string
  VITE_GOODBURN_ADDRESS?: string
  BASE_SEPOLIA_RPC?: string
  BASE_MAINNET_RPC?: string
  ZERO_EX_API_KEY?: string
  BASE_VERIFY_SECRET_KEY?: string
  CIRCLE_API_KEY?: string
  VITE_ONRAMP_WIDGET_BASE_URL?: string
  GOODBURN_EXTERNAL_TESTNET_ADDRESS?: string
}

const BASE_SEPOLIA_ID = 84532
const BASE_MAINNET_ID = 8453
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

const CONTRACT_READ_ABI = parseAbi([
  'function billCount() view returns (uint256)',
  'function getBill(uint256 id) view returns ((uint256 id, address requester, address payoutAddress, uint256 amount, uint256 funded, string metadataURI, uint256 deadline, uint8 status, address paidBy, uint256 paidAt, string txNote))',
  'function manualTreasury() view returns (address)',
  'function isExternalBill(uint256 id) view returns (bool)',
])
const PAID_EVENT_ABI = parseAbiItem(
  'event BillPaid(uint256 indexed id, address indexed payer, address indexed requester, uint256 amount, string txNote, uint256 timestamp)',
)
const STATUS_MAP = ['Open', 'Paid', 'Cancelled', 'Expired'] as const

interface RequestRow {
  id: string
  chain_id: number
  onchain_bill_id: string | null
  onchain_contract_address?: string | null
  tx_hash: string | null
  requester_address: string
  payout_address: string
  payout_mode: 'direct' | 'external'
  external_url: string | null
  title: string
  pitch: string
  category: string
  amount_usdc: string
  funded_usdc: string
  deadline: number
  image_key: string | null
  image_url: string | null
  applicant_type: string | null
  organization: string | null
  contact_email?: string | null
  funds_use: string | null
  urgent: number
  status: string
  fulfillment_status: string
  verification_status: string
  paid_by: string | null
  donor_tx_hash: string | null
  paid_at: number | null
  fulfillment_proof: string | null
  admin_note?: string | null
  verified_by?: string | null
  verified_at?: number | null
  verify_provider?: string | null
  verify_token_hash?: string | null
  verify_traits?: string | null
  payout_preference?: string | null
  preferred_payout_token?: string | null
  preferred_payout_symbol?: string | null
  created_at: number
  updated_at?: number
}

function mapRequestRow(r: RequestRow, includeAdminFields = false) {
  const base = {
    id: r.id,
    chainId: r.chain_id,
    onchainBillId: r.onchain_bill_id,
    onchainContractAddress: r.onchain_contract_address ?? null,
    txHash: r.tx_hash,
    requesterAddress: r.requester_address,
    payoutAddress: r.payout_address,
    payoutMode: r.payout_mode,
    title: r.title,
    pitch: r.pitch,
    category: r.category,
    amountUsdc: r.amount_usdc,
    fundedUsdc: r.funded_usdc,
    deadline: r.deadline,
    imageKey: r.image_key,
    imageUrl: r.image_url,
    applicantType: r.applicant_type || 'Individual',
    organization: r.organization,
    fundsUse: r.funds_use,
    urgent: Boolean(r.urgent),
    status: r.status,
    fulfillmentStatus: r.fulfillment_status,
    verificationStatus: r.verification_status,
    paidBy: r.paid_by,
    donorTxHash: r.donor_tx_hash,
    paidAt: r.paid_at,
    verifyProvider: r.verify_provider ?? null,
    verifyTraits: r.verify_traits ?? null,
    payoutPreference: (r.payout_preference === 'chosen' ? 'chosen' : 'any') as 'any' | 'chosen',
    preferredPayoutToken: r.preferred_payout_token ?? null,
    preferredPayoutSymbol: r.preferred_payout_symbol ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? r.created_at,
  }
  if (!includeAdminFields) return base
  return {
    ...base,
    externalUrl: r.external_url,
    fulfillmentProof: r.fulfillment_proof,
    contactEmail: r.contact_email ?? null,
    adminNote: r.admin_note ?? null,
    verifiedBy: r.verified_by ?? null,
    verifiedAt: r.verified_at ?? null,
  }
}

async function hmacSha256Base64Url(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data))
  let bin = ''
  for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function signWorkerAdminToken(secret: string, sub: string): Promise<string> {
  const payload = btoa(JSON.stringify({ sub, exp: Date.now() + 12 * 3600_000 }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const sig = await hmacSha256Base64Url(secret, payload)
  return `${payload}.${sig}`
}

async function verifyWorkerAdminToken(secret: string, token: string): Promise<string | null> {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  const expected = await hmacSha256Base64Url(secret, payload)
  if (sig.length !== expected.length) return null
  let diff = 0
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i)
  if (diff !== 0) return null
  try {
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const parsed = JSON.parse(atob(b64)) as { sub?: string; exp?: number }
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null
    return parsed.sub
  } catch {
    return null
  }
}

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

async function timingSafeEqualStr(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  const ba = new Uint8Array(da)
  const bb = new Uint8Array(db)
  let diff = 0
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i]
  return diff === 0
}

function resolveCorsHeaders(request: Request, env: WorkerEnv, isAdminRoute: boolean): Record<string, string> {
  const reqOrigin = request.headers.get('Origin') || ''
  const allowedList = (env.ALLOWED_ORIGIN || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

  if (isAdminRoute) {
    const reqUrl = new URL(request.url)
    const sameOrigin = reqOrigin && reqOrigin === reqUrl.origin
    const explicitlyAllowed = reqOrigin && allowedList.includes(reqOrigin)
    if (!sameOrigin && !explicitlyAllowed) {
      return {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        Vary: 'Origin',
      }
    }
    return {
      'Access-Control-Allow-Origin': reqOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      Vary: 'Origin',
    }
  }

  const originHeader =
    allowedList.length > 0
      ? (allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0])
      : '*'

  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    ...(allowedList.length > 0 ? { Vary: 'Origin' } : {}),
  }
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}

async function readJsonBody<T>(request: Request): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    const data = (await request.json()) as T
    return { ok: true, data }
  } catch {
    return { ok: false }
  }
}

function resolveChainConfig(env: WorkerEnv, chainId: number) {
  const isMainnet = chainId === BASE_MAINNET_ID
  const rpcUrl = isMainnet
    ? (env.BASE_MAINNET_RPC || 'https://mainnet.base.org')
    : (env.BASE_SEPOLIA_RPC || 'https://sepolia.base.org')
  const contractAddress = isMainnet
    ? (env.GOODBURN_MAINNET_ADDRESS || env.VITE_GOODBURN_MAINNET_ADDRESS || '0x27ef62de23e9Be6548b9F928E519646DD6ebF608')
    : (env.GOODBURN_SEPOLIA_ADDRESS || env.GOODBURN_TESTNET_ADDRESS || env.VITE_GOODBURN_SEPOLIA_ADDRESS || env.VITE_GOODBURN_ADDRESS || DEFAULT_TESTNET_CONTRACT)
  return { rpcUrl, contractAddress }
}

function scorePitch(pitch: string): { score: number; verdict: string; tips: string[] } {
  const lower = pitch.toLowerCase()
  const humor = ['dog', 'cat', 'sock', 'pizza', 'emotionally', 'regret', 'accidentally', 'somehow', 'honestly', 'technically'].some(w => lower.includes(w)) ? 2 : 0
  const urgent = ['urgent', 'eviction', 'hospital', 'emergency', 'overdue', 'final notice', 'deadline'].some(w => lower.includes(w)) ? 2 : 0
  const clear = pitch.trim().split(/\s+/).length >= 8 ? 1 : 0
  const score = Math.min(10, Math.max(3, humor + urgent + clear + Math.floor(pitch.length / 40)))
  const verdict = score >= 7 ? '🔥 Highly payable' : score >= 5 ? '👍 Decent chance' : '🥱 Needs work'
  const tips: string[] = []
  if (humor === 0) tips.push('Add a memorable or human detail — donors connect with real stories.')
  if (urgent === 0) tips.push('Mention your deadline or urgency clearly.')
  if (pitch.length < 60) tips.push('Expand your pitch slightly — more context builds trust.')
  if (tips.length === 0) tips.push('Clear, specific, and ready to publish.')
  return { score, verdict, tips }
}

async function fetchMetadataSafe(uri: string): Promise<{ title?: string; pitch?: string; category?: string; imageUrl?: string }> {
  if (!uri || uri.startsWith('\x00')) return {}
  try {
    const resolved = resolveBillMetadataUrl(uri)
    if (!resolved) return {}
    const res = await fetch(resolved, { signal: AbortSignal.timeout(3500), redirect: 'error' })
    if (!res.ok) return {}
    const j = await readBillMetadata(res)
    return {
      title: j.title,
      pitch: j.pitch,
      category: j.category,
      imageUrl: isSafeHttpUrl(j.imageUrl, true) ? j.imageUrl : undefined,
    }
  } catch {
    return {}
  }
}

async function syncChainToD1(env: WorkerEnv, chainId: number): Promise<void> {
  const { rpcUrl, contractAddress } = resolveChainConfig(env, chainId)
  if (!contractAddress || !/^0x[0-9a-fA-F]{40}$/.test(contractAddress)) {
    await env.DB.prepare(
      `INSERT INTO indexer_state (chain_id, last_block, ready, updated_at) VALUES (?, '0', 1, ?)
       ON CONFLICT(chain_id) DO UPDATE SET ready = 1, updated_at = excluded.updated_at`,
    ).bind(chainId, Date.now()).run()
    return
  }

  const client = createPublicClient({ transport: http(rpcUrl) })
  const countBig = await client.readContract({
    address: contractAddress as `0x${string}`,
    abi: CONTRACT_READ_ABI,
    functionName: 'billCount',
  })
  const count = Number(countBig)
  const startId = Math.max(1, count - 49)

  for (let id = count; id >= startId; id--) {
    try {
      const r = await client.readContract({
        address: contractAddress as `0x${string}`,
        abi: CONTRACT_READ_ABI,
        functionName: 'getBill',
        args: [BigInt(id)],
      })
      const meta = await fetchMetadataSafe(r.metadataURI)
      const payload = {
        id: r.id.toString(),
        requester: r.requester.toLowerCase(),
        payoutAddress: (r.payoutAddress || r.requester).toLowerCase(),
        amount: r.amount.toString(),
        funded: r.funded.toString(),
        metadataURI: r.metadataURI,
        deadline: r.deadline.toString(),
        status: STATUS_MAP[r.status] ?? 'Open',
        paidBy: r.paidBy.toLowerCase(),
        paidAt: r.paidAt.toString(),
        txNote: r.txNote,
        title: meta.title,
        pitch: meta.pitch,
        category: meta.category,
        imageUrl: meta.imageUrl,
        chainId,
      }
      await env.DB.prepare(
        `INSERT INTO indexed_bills (chain_id, bill_id, payload_json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(chain_id, bill_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
      ).bind(chainId, payload.id, JSON.stringify(payload), Date.now()).run()
    } catch {
      // skip individual failing bill read
    }
  }

  try {
    const head = await client.getBlockNumber()
    const fromBlock = head > 190n ? head - 190n : 0n
    const logs = await client.getLogs({
      address: contractAddress as `0x${string}`,
      event: PAID_EVENT_ABI,
      fromBlock,
      toBlock: head,
    })
    for (const log of logs) {
      const key = `${log.transactionHash ?? ''}:${log.logIndex ?? 0}`
      const payload = {
        billId: log.args.id?.toString() ?? '0',
        payer: log.args.payer?.toLowerCase() ?? '',
        requester: log.args.requester?.toLowerCase() ?? '',
        amount: log.args.amount?.toString() ?? '0',
        txNote: log.args.txNote ?? '',
        timestamp: log.args.timestamp?.toString() ?? '0',
        txHash: log.transactionHash ?? '',
        chainId,
      }
      const tsNum = Number(log.args.timestamp ?? 0n)
      await env.DB.prepare(
        `INSERT INTO indexed_activity (chain_id, activity_key, timestamp_num, payload_json) VALUES (?, ?, ?, ?)
         ON CONFLICT(chain_id, activity_key) DO NOTHING`,
      ).bind(chainId, key, tsNum, JSON.stringify(payload)).run()
    }
    await env.DB.prepare(
      `INSERT INTO indexer_state (chain_id, last_block, ready, updated_at) VALUES (?, ?, 1, ?)
       ON CONFLICT(chain_id) DO UPDATE SET last_block = excluded.last_block, ready = 1, updated_at = excluded.updated_at`,
    ).bind(chainId, head.toString(), Date.now()).run()
  } catch {
    await env.DB.prepare(
      `INSERT INTO indexer_state (chain_id, last_block, ready, updated_at) VALUES (?, '0', 1, ?)
       ON CONFLICT(chain_id) DO UPDATE SET ready = 1, updated_at = excluded.updated_at`,
    ).bind(chainId, Date.now()).run()
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const isAdminRoute = path.startsWith('/api/admin/')
    const cors = resolveCorsHeaders(request, env, isAdminRoute)
    const json = (data: unknown, status = 200) => jsonResponse(data, status, cors)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }

    // Delegate non-API traffic directly to Workers Static Assets if bound
    if (!path.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request)
      return json({ error: 'Not found' }, 404)
    }

    try {
      // Health & Readiness
      if (path === '/api/health' && request.method === 'GET') {
        return json({ ok: true, runtime: 'cloudflare-worker', ts: Date.now() })
      }

      if (path === '/api/ready' && request.method === 'GET') {
        const chainId = Number(url.searchParams.get('chainId') || BASE_SEPOLIA_ID)
        const state = await env.DB.prepare('SELECT ready FROM indexer_state WHERE chain_id = ?')
          .bind(chainId).first<{ ready: number }>()
        return json({ ready: Boolean(state?.ready), chainId })
      }

      // Indexed Bills & Activity (cached in D1, synced via Cron or on-demand)
      if (path === '/api/bills' && request.method === 'GET') {
        const chainId = Number(url.searchParams.get('chainId') || BASE_SEPOLIA_ID)
        const state = await env.DB.prepare('SELECT updated_at FROM indexer_state WHERE chain_id = ?')
          .bind(chainId).first<{ updated_at: number }>()
        if (!state) {
          await syncChainToD1(env, chainId).catch(() => {})
        } else if (Date.now() - state.updated_at > 60_000) {
          ctx.waitUntil(syncChainToD1(env, chainId).catch(() => {}))
        }
        const rows = await env.DB.prepare(
          'SELECT payload_json FROM indexed_bills WHERE chain_id = ? ORDER BY CAST(bill_id AS INTEGER) DESC LIMIT 100',
        ).bind(chainId).all<{ payload_json: string }>()
        return json(rows.results.map(r => JSON.parse(r.payload_json)))
      }

      if (path === '/api/activity' && request.method === 'GET') {
        const chainId = Number(url.searchParams.get('chainId') || BASE_SEPOLIA_ID)
        const rows = await env.DB.prepare(
          'SELECT payload_json FROM indexed_activity WHERE chain_id = ? ORDER BY timestamp_num DESC LIMIT 100',
        ).bind(chainId).all<{ payload_json: string }>()
        return json(rows.results.map(r => JSON.parse(r.payload_json)))
      }

      // Media Upload -> R2
      if (path === '/api/media/upload' && request.method === 'POST') {
        const peer = request.headers.get('CF-Connecting-IP') ?? 'unknown'
        const { success } = await env.ABUSE_LIMIT.limit({ key: `media-upload:${peer}` })
        if (!success) return json({ error: 'Too many uploads; retry in a minute' }, 429)

        const contentLen = Number(request.headers.get('Content-Length') || 0)
        const uploadLimit = Math.ceil(MAX_IMAGE_BYTES * 1.4)
        if (contentLen > uploadLimit) {
          return json({ error: 'Payload exceeds 5 MB upload limit' }, 413)
        }
        const contentType = request.headers.get('Content-Type') || ''
        let received = 0
        const boundedBody = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            received += chunk.byteLength
            if (received > uploadLimit) throw new RangeError('Upload limit exceeded')
            controller.enqueue(chunk)
          },
        }))
        const upload = new Response(boundedBody, { headers: { 'Content-Type': contentType } })
        let bytes: ArrayBuffer
        let mime = 'image/webp'
        let uploader = ''

        try {
          if (contentType.includes('multipart/form-data')) {
            const form = await upload.formData()
            const file = form.get('file')
            uploader = String(form.get('uploader') || '').toLowerCase()
            if (!file || typeof file === 'string') return json({ error: 'file field is required' }, 400)
            mime = file.type || 'image/webp'
            bytes = await file.arrayBuffer()
          } else {
            const parsed = await upload.json<{ dataUrl?: string; uploader?: string }>()
            uploader = typeof parsed.uploader === 'string' ? parsed.uploader.toLowerCase() : ''
            const match = parsed.dataUrl?.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
            if (!match) return json({ error: 'Invalid image dataUrl' }, 400)
            mime = match[1]
            const bin = atob(match[2])
            const arr = new Uint8Array(bin.length)
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
            bytes = arr.buffer
          }
        } catch {
          if (received > uploadLimit) return json({ error: 'Payload exceeds 5 MB upload limit' }, 413)
          return json({ error: 'Invalid upload body' }, 400)
        }

        if (!ALLOWED_IMAGE_TYPES.has(mime)) {
          return json({ error: 'Only JPEG, PNG, WebP, and GIF images are allowed' }, 400)
        }
        if (bytes.byteLength > MAX_IMAGE_BYTES) {
          return json({ error: 'Image exceeds 5 MB limit' }, 413)
        }

        if (!matchesImageType(new Uint8Array(bytes), mime)) {
          return json({ error: 'Image bytes do not match the declared type' }, 400)
        }

        const ext = mime.split('/')[1].replace('jpeg', 'jpg')
        const key = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`

        await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } })
        await env.DB.prepare(
          'INSERT INTO media_objects (key, content_type, size_bytes, uploader_address, created_at) VALUES (?, ?, ?, ?, ?)',
        ).bind(key, mime, bytes.byteLength, uploader, Date.now()).run()

        const publicUrl = env.MEDIA_PUBLIC_BASE_URL
          ? `${env.MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`
          : `/api/media/${key}`

        return json({ key, url: publicUrl, sizeBytes: bytes.byteLength, contentType: mime }, 201)
      }

      // Media Serve <- R2
      if (path.startsWith('/api/media/') && request.method === 'GET') {
        const key = path.slice('/api/media/'.length)
        if (!key || key.includes('..') || key.includes('/') || key.includes('\\')) {
          return json({ error: 'Invalid key' }, 400)
        }
        const obj = await env.MEDIA.get(key)
        if (!obj) return json({ error: 'Not found' }, 404)
        return new Response(obj.body, {
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cache-Control': 'public, max-age=31536000, immutable',
            ...cors,
          },
        })
      }

      // Create Request -> D1
      if (path === '/api/requests' && request.method === 'POST') {
        const parsed = await readJsonBody<Record<string, unknown>>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const body = parsed.data
        const title = String(body.title || '').trim()
        const pitch = String(body.pitch || '').trim()
        const category = String(body.category || 'Other').trim()
        const amountUsdc = String(body.amountUsdc || '0').trim()
        const payoutMode = body.payoutMode === 'external' ? 'external' : 'direct'
        const requesterAddress = String(body.requesterAddress || (payoutMode === 'external' ? 'external-requester' : '')).toLowerCase()
        const payoutAddress = String(body.payoutAddress || '0x0000000000000000000000000000000000000000').toLowerCase()

        if (!title || title.length > 120) return json({ error: 'Valid title is required (max 120 chars)' }, 400)
        if (pitch.length > 280) return json({ error: 'Pitch max 280 chars' }, 400)
        if (!requesterAddress) return json({ error: 'requesterAddress is required' }, 400)
        const parsedAmt = Number(amountUsdc)
        if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) return json({ error: 'Valid positive amountUsdc is required' }, 400)
        if (payoutMode === 'external' && !String(body.externalUrl || '').trim()) {
          return json({ error: 'externalUrl is required when payoutMode is external' }, 400)
        }
        if (payoutMode === 'external' && (typeof body.organization !== 'string' || !body.organization.trim())) {
          return json({ error: 'Organization name is required for external bills' }, 400)
        }
        if (!isSafeHttpUrl(body.externalUrl)) return json({ error: 'Invalid externalUrl scheme (http/https only)' }, 400)
        if (!isSafeHttpUrl(body.imageUrl, true)) return json({ error: 'Invalid imageUrl scheme' }, 400)
        const chainIdNum = Number(body.chainId || BASE_SEPOLIA_ID)
        const deadlineNum = Number(body.deadline || Math.floor(Date.now() / 1000) + 30 * 86400)
        if (!Number.isFinite(chainIdNum) || !Number.isFinite(deadlineNum)) return json({ error: 'Invalid chainId or deadline' }, 400)

        const id = crypto.randomUUID()
        const trackingToken = crypto.randomUUID()
        const trackingTokenHash = await hashTrackingToken(trackingToken)
        const now = Date.now()
        const payoutPref = body.payoutPreference === 'chosen' ? 'chosen' : 'any'
        const prefToken = typeof body.preferredPayoutToken === 'string' && /^0x[0-9a-fA-F]{40}$/.test(body.preferredPayoutToken)
          ? body.preferredPayoutToken : null
        const prefSymbol = typeof body.preferredPayoutSymbol === 'string'
          ? body.preferredPayoutSymbol.trim().slice(0, 24) : null

        await env.DB.prepare(
          `INSERT INTO requests (
            id, chain_id, onchain_bill_id, tx_hash, requester_address, payout_address,
            payout_mode, external_url, tracking_token_hash, title, pitch, category, amount_usdc, funded_usdc, deadline,
            image_key, image_url, applicant_type, organization, contact_email, funds_use,
            urgent, verify_provider, verify_token_hash, verify_traits,
            payout_preference, preferred_payout_token, preferred_payout_symbol,
            status, fulfillment_status, verification_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', 'awaiting_donor', 'pending_review', ?, ?)`,
        ).bind(
          id,
          chainIdNum,
          null,
          null,
          requesterAddress,
          payoutAddress,
          payoutMode,
          body.externalUrl ? String(body.externalUrl).trim() : null,
          trackingTokenHash,
          title,
          pitch,
          category,
          amountUsdc,
          deadlineNum,
          body.imageKey ? String(body.imageKey) : null,
          body.imageUrl ? String(body.imageUrl) : null,
          String(body.applicantType || 'Individual'),
          body.organization ? String(body.organization) : null,
          body.contactEmail ? String(body.contactEmail) : null,
          body.fundsUse ? String(body.fundsUse) : null,
          body.urgent ? 1 : 0,
          body.verifyProvider ? String(body.verifyProvider) : null,
          body.verifyTokenHash ? String(body.verifyTokenHash) : null,
          body.verifyTraits ? String(body.verifyTraits) : null,
          payoutPref,
          prefToken,
          prefSymbol,
          now,
          now,
        ).run()

        const created = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
        return json({ id, trackingToken, status: 'Open', request: created ? mapRequestRow(created) : undefined }, 201)
      }

      // Link onchainBillId (verifies BillCreated log if txHash provided)
      if (path.startsWith('/api/requests/') && path.endsWith('/onchain') && request.method === 'PATCH') {
        const id = decodeURIComponent(path.slice('/api/requests/'.length, -'/onchain'.length))
        const parsed = await readJsonBody<{ onchainBillId?: string; txHash?: string }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const body = parsed.data
        if (!body.onchainBillId || !body.txHash) return json({ error: 'onchainBillId and txHash required' }, 400)

        const row = await env.DB.prepare('SELECT id, chain_id, payout_mode, requester_address, amount_usdc, onchain_bill_id, tx_hash FROM requests WHERE id = ?')
          .bind(id).first<{ id: string; chain_id: number; payout_mode: 'direct' | 'external'; requester_address: string; amount_usdc: string; onchain_bill_id: string | null; tx_hash: string | null }>()
        if (!row) return json({ error: 'Request not found' }, 404)
        if (row.payout_mode !== 'direct') return json({ error: 'External bills require admin publication' }, 409)
        if (row.onchain_bill_id) {
          if (row.onchain_bill_id === body.onchainBillId && row.tx_hash?.toLowerCase() === body.txHash.toLowerCase()) return json({ ok: true, idempotent: true })
          return json({ error: 'Request is already linked to another bill' }, 409)
        }

        const { rpcUrl, contractAddress } = resolveChainConfig(env, row.chain_id)
        let receipt = await fetchTxReceipt(rpcUrl, body.txHash)
        if (!receipt) {
          await new Promise(resolve => setTimeout(resolve, 1500))
          receipt = await fetchTxReceipt(rpcUrl, body.txHash)
        }
        const verified = verifyCreatedReceiptLogs(receipt, {
          contractAddress,
          expectedBillId: String(body.onchainBillId),
          expectedRequester: row.requester_address,
          expectedAmountUsdc: row.amount_usdc,
        })
        if (!verified.ok) return json({ error: verified.reason || 'Invalid BillCreated tx' }, 409)

        const duplicate = await env.DB.prepare('SELECT id FROM requests WHERE chain_id = ? AND LOWER(onchain_contract_address) = ? AND onchain_bill_id = ? AND id != ?')
          .bind(row.chain_id, contractAddress.toLowerCase(), body.onchainBillId, id).first()
        if (duplicate) return json({ error: 'On-chain bill is already linked to another request' }, 409)

        const linked = await env.DB.prepare(
          'UPDATE requests SET onchain_bill_id = ?, onchain_contract_address = ?, tx_hash = ?, updated_at = ? WHERE id = ? AND onchain_bill_id IS NULL',
        ).bind(String(body.onchainBillId), contractAddress, body.txHash, Date.now(), id).run()
        if (!linked.meta.changes) return json({ error: 'Request changed during bill link; refresh and try again' }, 409)
        const updated = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
        return json({ ok: true, request: updated ? mapRequestRow(updated) : undefined })
      }

      // Record Donor Payment (verifies BillPaid / BillContribution log + prevents txHash replay)
      if (path.startsWith('/api/requests/') && path.endsWith('/pay') && request.method === 'POST') {
        const id = decodeURIComponent(path.slice('/api/requests/'.length, -'/pay'.length))
        const parsed = await readJsonBody<{ paidBy?: string; amountUsdc?: string; txHash?: string; fullPay?: boolean; assetAddress?: string; assetSymbol?: string }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const body = parsed.data
        if (!body.paidBy || !body.txHash) {
          return json({ error: 'paidBy and txHash are required' }, 400)
        }
        const row = await env.DB.prepare(
          'SELECT id, chain_id, onchain_bill_id, onchain_contract_address, payout_address, payout_mode, amount_usdc, funded_usdc, donor_tx_hash, verification_status FROM requests WHERE id = ?',
        ).bind(id).first<RequestRow>()
        if (!row) return json({ error: 'Request not found' }, 404)

        const txHashNorm = body.txHash.toLowerCase()
        const { rpcUrl, contractAddress: legacyContract } = resolveChainConfig(env, row.chain_id)
        const receipt = await fetchTxReceipt(rpcUrl, body.txHash)

        const isDirectAssetTransfer = Boolean(body.assetAddress && /^0x[0-9a-fA-F]{40}$/.test(body.assetAddress))
        let logIndexStr: string
        let verifiedIsFull = Boolean(body.fullPay)
        let verifiedFundedRaw: bigint | null = null

        if (isDirectAssetTransfer) {
          const erc20Check = verifyErc20TransferLog(receipt, {
            tokenAddress: body.assetAddress!,
            expectedFrom: body.paidBy,
            expectedTo: row.payout_address,
          })
          if (!erc20Check.ok) {
            return json({ error: erc20Check.reason || 'ERC-20 stock transfer not verified' }, 409)
          }
          logIndexStr = erc20Check.logIndex || '0x0'
        } else {
          let contractAddress: string
          try {
            contractAddress = resolveBillContract({ payoutMode: row.payout_mode, onchainContractAddress: row.onchain_contract_address ?? null }, legacyContract)
          } catch {
            return json({ error: 'Bill contract is not configured' }, 409)
          }
          const verified = verifyPaymentReceiptLogs(receipt, {
            contractAddress,
            expectedBillId: row.onchain_bill_id,
            expectedPayer: body.paidBy,
          })
          if (!verified.ok) {
            return json({ error: verified.reason || 'On-chain payment event not verified' }, 409)
          }
          if (!verified.logIndex || !/^0x[0-9a-f]+$/i.test(verified.logIndex)) {
            return json({ error: 'Payment receipt has no valid log index' }, 409)
          }
          logIndexStr = verified.logIndex
          verifiedIsFull = Boolean(verified.isFullPay)
          verifiedFundedRaw = parseUnits(verified.fundedUsdc || '0', 6)
        }

        const logIndex = BigInt(logIndexStr).toString()
        const findAppliedEvent = () => env.DB.prepare(
          'SELECT request_id FROM request_payment_events WHERE chain_id = ? AND tx_hash = ? AND log_index = ?',
        ).bind(row.chain_id, txHashNorm, logIndex).first<{ request_id: string }>()
        const existingEvent = await findAppliedEvent()
        if (existingEvent) {
          return existingEvent.request_id === row.id
            ? json({ ok: true, idempotent: true })
            : json({ error: 'Payment event already belongs to another request' }, 409)
        }
        if (row.donor_tx_hash?.toLowerCase() === txHashNorm) return json({ ok: true, idempotent: true })

        const now = Date.now()
        const total = parseUnits(row.amount_usdc || '0', 6)
        const prev = parseUnits(row.funded_usdc || '0', 6)
        let chainFunded: bigint
        if (isDirectAssetTransfer) {
          const delta = parseUnits(body.amountUsdc || '0', 6)
          chainFunded = body.fullPay ? total : (prev + delta > total ? total : prev + delta)
        } else {
          chainFunded = verifiedIsFull ? total : (verifiedFundedRaw ?? 0n)
        }
        if (total <= 0n || chainFunded <= prev || chainFunded > total) {
          return json({ error: 'Payment does not advance this bill on-chain' }, 409)
        }
        const isFull = chainFunded >= total
        const nextFunded = formatUnits(chainFunded, 6)
        const nextFulfillment = isFull ? (row.payout_mode === 'external' ? 'donor_paid_pending_manual' : 'verified') : 'awaiting_donor'
        const nextVerification = isFull && row.payout_mode !== 'external' ? 'verified' : row.verification_status
        // A funded external bill has already settled on-chain to treasury.
        // Keep manual fulfillment pending, but remove it from the donor deck now.
        const nextStatus = isFull ? 'Paid' : 'Open'

        const writeId = crypto.randomUUID()
        const [, paymentUpdate] = await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO request_payment_events (chain_id, tx_hash, log_index, request_id, write_id)
             SELECT ?, ?, ?, id, ? FROM requests WHERE id = ? AND funded_usdc = ?
             ON CONFLICT(chain_id, tx_hash, log_index) DO NOTHING`,
          ).bind(row.chain_id, txHashNorm, logIndex, writeId, row.id, row.funded_usdc),
          env.DB.prepare(
            `UPDATE requests SET funded_usdc = ?, paid_by = ?, donor_tx_hash = ?,
             paid_at = ?, fulfillment_status = ?, verification_status = ?, status = ?, updated_at = ?
             WHERE id = ? AND EXISTS (
               SELECT 1 FROM request_payment_events WHERE chain_id = ? AND tx_hash = ? AND log_index = ? AND write_id = ?
             )`,
          ).bind(
            nextFunded, (verified.payer || body.paidBy).toLowerCase(), txHashNorm,
            Math.floor(now / 1000), nextFulfillment, nextVerification, nextStatus, now,
            row.id, row.chain_id, txHashNorm, logIndex, writeId,
          ),
        ])
        if (!paymentUpdate.meta.changes) {
          if ((await findAppliedEvent())?.request_id === row.id) return json({ ok: true, idempotent: true })
          return json({ error: 'Payment record changed; refresh and retry sync' }, 409)
        }

        const updated = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(row.id).first<RequestRow>()
        return json({ ok: true, request: updated ? mapRequestRow(updated) : undefined })
      }

      // Opaque request ID lets a no-wallet requester check progress without exposing the bill or contact details.
      if (path.startsWith('/api/requests/') && path.endsWith('/status') && request.method === 'GET') {
        const id = path.slice('/api/requests/'.length, -'/status'.length)
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return json({ error: 'Invalid request ID' }, 400)
        const row = await env.DB.prepare(
          'SELECT id, status, verification_status, fulfillment_status, amount_usdc, funded_usdc, donor_tx_hash, tracking_token_hash FROM requests WHERE id = ?',
        ).bind(id).first<Pick<RequestRow, 'id' | 'status' | 'verification_status' | 'fulfillment_status' | 'amount_usdc' | 'funded_usdc' | 'donor_tx_hash'> & { tracking_token_hash: string | null }>()
        if (!row) return json({ error: 'Request not found' }, 404)
        if (row.tracking_token_hash && !await matchesTrackingToken(request.headers.get('Authorization'), row.tracking_token_hash)) {
          return json({ error: 'Request not found' }, 404)
        }
        return json({ id: row.id, status: row.status, verificationStatus: row.verification_status,
          fulfillmentStatus: row.fulfillment_status, amountUsdc: row.amount_usdc, fundedUsdc: row.funded_usdc,
          donorTxHash: row.donor_tx_hash })
      }

      // List Public Requests (omits private contact_email & admin_note; returns camelCase StoredRequest)
      if (path === '/api/requests' && request.method === 'GET') {
        const chainId = Number(url.searchParams.get('chainId') || BASE_SEPOLIA_ID)
        const category = url.searchParams.get('category')
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)))
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0))

        let sql = `SELECT id, chain_id, onchain_bill_id, onchain_contract_address, tx_hash, requester_address, payout_address,
                          payout_mode, title, pitch, category, amount_usdc, funded_usdc, deadline,
                          image_key, image_url, applicant_type, organization, funds_use, urgent,
                          status, fulfillment_status, verification_status, paid_by, donor_tx_hash, paid_at,
                          verify_provider, verify_traits, created_at, updated_at
                   FROM requests WHERE chain_id = ? AND verification_status = 'verified'`
        const binds: unknown[] = [chainId]
        if (category && category !== 'All') {
          sql += ' AND category = ?'
          binds.push(category)
        }
        sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
        binds.push(limit, offset)

        const res = await env.DB.prepare(sql).bind(...binds).all<RequestRow>()
        return json({ requests: res.results.map(r => mapRequestRow(r)), limit, offset })
      }

      // Admin Nonce (stateless D1-backed challenge for SIWE wallet login)
      if (path === '/api/admin/nonce' && request.method === 'GET') {
        const now = Date.now()
        await env.DB.prepare('DELETE FROM admin_nonces WHERE expires_at < ?').bind(now).run()
        const nonceBytes = new Uint8Array(16)
        crypto.getRandomValues(nonceBytes)
        const nonce = Array.from(nonceBytes, b => b.toString(16).padStart(2, '0')).join('')
        await env.DB.prepare('INSERT INTO admin_nonces (nonce, expires_at) VALUES (?, ?)').bind(nonce, now + 5 * 60_000).run()
        const message = `GoodBurn Admin Sign-In\nNonce: ${nonce}`
        return json({ nonce, message })
      }

      // Admin Login (Supports ADMIN_SECRET OR SIWE wallet signature)
      if (path === '/api/admin/login' && request.method === 'POST') {
        const parsed = await readJsonBody<{ address?: string; signature?: `0x${string}`; nonce?: string; secret?: string }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const body = parsed.data

        const jwtSecret = env.ADMIN_JWT_SECRET
        if (!jwtSecret) return json({ error: 'ADMIN_JWT_SECRET or ADMIN_SECRET not configured on Worker' }, 503)

        if (body.secret) {
          if (!env.ADMIN_SECRET) return json({ error: 'ADMIN_SECRET not configured on Worker' }, 503)
          if (!(await timingSafeEqualStr(body.secret, env.ADMIN_SECRET))) {
            return json({ error: 'Invalid admin secret' }, 403)
          }
          const token = await signWorkerAdminToken(jwtSecret, 'admin-secret')
          return json({ token, adminId: 'admin-secret' })
        }

        if (!body.address || !body.signature || !body.nonce) {
          return json({ error: 'address, signature, and nonce are required' }, 400)
        }
        const nonceRow = await env.DB.prepare('SELECT expires_at FROM admin_nonces WHERE nonce = ?')
          .bind(body.nonce).first<{ expires_at: number }>()
        if (!nonceRow || nonceRow.expires_at < Date.now()) {
          return json({ error: 'Nonce expired or invalid' }, 401)
        }
        const norm = body.address.toLowerCase()
        const allowlist = new Set((env.ADMIN_WALLETS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
        if (allowlist.size === 0) return json({ error: 'ADMIN_WALLETS is not configured' }, 503)
        if (!allowlist.has(norm)) {
          return json({ error: 'Wallet is not in ADMIN_WALLETS allowlist' }, 403)
        }

        const message = `GoodBurn Admin Sign-In\nNonce: ${body.nonce}`
        const sigOk = await verifyMessage({
          address: body.address as `0x${string}`,
          message,
          signature: body.signature,
        }).catch(() => false)
        if (!sigOk) return json({ error: 'Invalid wallet signature' }, 401)

        const consumed = await env.DB.prepare('DELETE FROM admin_nonces WHERE nonce = ? AND expires_at >= ?')
          .bind(body.nonce, Date.now()).run()
        if (consumed.meta.changes !== 1) return json({ error: 'Nonce expired or invalid' }, 401)

        const token = await signWorkerAdminToken(jwtSecret, norm)
        return json({ token, adminId: norm })
      }

      // Protected Admin Endpoints
      if (path.startsWith('/api/admin/')) {
        const jwtSecret = env.ADMIN_JWT_SECRET
        const auth = request.headers.get('Authorization') || ''
        const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
        const adminSub = jwtSecret && token ? await verifyWorkerAdminToken(jwtSecret, token) : null
        if (!adminSub) return json({ error: 'Admin authentication required' }, 401)

        if (path === '/api/admin/requests' && request.method === 'GET') {
          const chainId = url.searchParams.get('chainId')
          const sql = chainId
            ? 'SELECT * FROM requests WHERE chain_id = ? ORDER BY created_at DESC'
            : 'SELECT * FROM requests ORDER BY created_at DESC'
          const res = chainId
            ? await env.DB.prepare(sql).bind(Number(chainId)).all<RequestRow>()
            : await env.DB.prepare(sql).all<RequestRow>()
          return json({ requests: res.results.map(r => mapRequestRow(r, true)) })
        }

        // Prepare and confirm a wallet-signed v3 bill for a no-wallet requester.
        if (path.startsWith('/api/admin/requests/') && path.endsWith('/publish-intent') && request.method === 'GET') {
          const id = decodeURIComponent(path.slice('/api/admin/requests/'.length, -'/publish-intent'.length))
          const row = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
          if (!row) return json({ error: 'Request not found' }, 404)
          if (row.payout_mode !== 'external' || row.verification_status !== 'pending_review' || row.onchain_bill_id) {
            return json({ error: 'Request is not awaiting external publication' }, 409)
          }
          const contractAddress = env.GOODBURN_EXTERNAL_TESTNET_ADDRESS
          if (row.chain_id !== BASE_SEPOLIA_ID || !validExternalContract(contractAddress)) {
            return json({ error: 'External testnet contract is not configured' }, 503)
          }
          const { rpcUrl } = resolveChainConfig(env, row.chain_id)
          const client = createPublicClient({ transport: http(rpcUrl) })
          const treasury = await client.readContract({ address: contractAddress, abi: CONTRACT_READ_ABI, functionName: 'manualTreasury' })
          if (treasury.toLowerCase() !== EXTERNAL_TREASURY.toLowerCase()) {
            return json({ error: 'External contract treasury does not match configured treasury' }, 409)
          }
          return json({
            contractAddress,
            treasury,
            amountUsdc: row.amount_usdc,
            metadataURI: externalMetadataURI(row),
            deadline: row.deadline,
            chainId: row.chain_id,
          })
        }

        if (path.startsWith('/api/admin/requests/') && path.endsWith('/publish') && request.method === 'POST') {
          const id = decodeURIComponent(path.slice('/api/admin/requests/'.length, -'/publish'.length))
          const parsed = await readJsonBody<{ txHash?: string; onchainBillId?: string; publisher?: string }>(request)
          if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
          const { txHash, onchainBillId, publisher } = parsed.data
          if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash) || !onchainBillId || !/^\d+$/.test(onchainBillId) || !publisher || !/^0x[0-9a-fA-F]{40}$/.test(publisher)) {
            return json({ error: 'Valid txHash, onchainBillId, and publisher required' }, 400)
          }
          const row = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
          if (!row) return json({ error: 'Request not found' }, 404)
          if (row.payout_mode !== 'external' || row.verification_status !== 'pending_review' || row.onchain_bill_id) {
            return json({ error: 'Request is not awaiting external publication' }, 409)
          }
          const contractAddress = env.GOODBURN_EXTERNAL_TESTNET_ADDRESS
          if (row.chain_id !== BASE_SEPOLIA_ID || !validExternalContract(contractAddress)) {
            return json({ error: 'External testnet contract is not configured' }, 503)
          }
          const { rpcUrl } = resolveChainConfig(env, row.chain_id)
          const client = createPublicClient({ transport: http(rpcUrl) })
          const treasury = await client.readContract({ address: contractAddress, abi: CONTRACT_READ_ABI, functionName: 'manualTreasury' })
          if (treasury.toLowerCase() !== EXTERNAL_TREASURY.toLowerCase()) {
            return json({ error: 'External contract treasury does not match configured treasury' }, 409)
          }
          const receipt = await fetchTxReceipt(rpcUrl, txHash)
          const verified = verifyCreatedReceiptLogs(receipt, {
            contractAddress,
            expectedBillId: onchainBillId,
            expectedRequester: publisher,
            expectedPayoutAddress: treasury,
            expectedAmountUsdc: row.amount_usdc,
            expectedMetadataURI: externalMetadataURI(row),
          })
          if (!verified.ok) return json({ error: verified.reason || 'BillCreated event not verified' }, 409)
          const [bill, externalFlag] = await Promise.all([
            client.readContract({ address: contractAddress, abi: CONTRACT_READ_ABI, functionName: 'getBill', args: [BigInt(onchainBillId)] }),
            client.readContract({ address: contractAddress, abi: CONTRACT_READ_ABI, functionName: 'isExternalBill', args: [BigInt(onchainBillId)] }),
          ])
          if (!externalFlag || bill.status !== 0 || bill.funded !== 0n || bill.deadline !== BigInt(row.deadline) || bill.payoutAddress.toLowerCase() !== treasury.toLowerCase()) {
            return json({ error: 'Published bill state does not match request' }, 409)
          }
          const result = await env.DB.prepare(
            `UPDATE requests SET onchain_bill_id = ?, onchain_contract_address = ?, tx_hash = ?,
             requester_address = ?, payout_address = ?, updated_at = ?
             WHERE id = ? AND onchain_bill_id IS NULL AND verification_status = 'pending_review' AND updated_at = ?`,
          ).bind(onchainBillId, contractAddress, txHash, publisher.toLowerCase(), treasury.toLowerCase(), Date.now(), id, row.updated_at ?? row.created_at).run()
          if (!result.meta.changes) return json({ error: 'Request changed during publication; refresh and try again' }, 409)
          const updated = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
          return json({ ok: true, request: updated ? mapRequestRow(updated, true) : undefined })
        }

        if (path.startsWith('/api/admin/requests/') && path.endsWith('/verify') && request.method === 'POST') {
          const id = decodeURIComponent(path.slice('/api/admin/requests/'.length, -'/verify'.length))
          const parsed = await readJsonBody<{ action?: string; fulfillmentProof?: string; adminNote?: string }>(request)
          if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
          const body = parsed.data
          if (!body.action || !['verify', 'mark_manual_paid', 'reject'].includes(body.action)) {
            return json({ error: 'Valid action required' }, 400)
          }
          const existing = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
          if (!existing) return json({ error: 'Request not found' }, 404)
          const transitionError = validateAdminTransition(body.action as 'verify' | 'mark_manual_paid' | 'reject', {
            payoutMode: existing.payout_mode,
            onchainBillId: existing.onchain_bill_id,
            txHash: existing.tx_hash,
            fulfillmentStatus: existing.fulfillment_status,
            donorTxHash: existing.donor_tx_hash,
            fundedUsdc: existing.funded_usdc,
            verificationStatus: existing.verification_status,
          }, body.fulfillmentProof)
          if (transitionError) return json({ error: transitionError }, 409)
          const now = Date.now()
          const isReject = body.action === 'reject'
          const isManualPaid = body.action === 'mark_manual_paid'
          const verification = isReject ? 'rejected' : 'verified'
          const fulfillment = isReject ? 'rejected' : isManualPaid ? 'verified' : null
          const status = isReject ? 'Cancelled' : isManualPaid ? 'Paid' : null

          const result = await env.DB.prepare(
            `UPDATE requests SET verification_status = ?,
             fulfillment_status = CASE
               WHEN ? IS NOT NULL THEN ?
               WHEN fulfillment_status = 'donor_paid_pending_manual' THEN 'verified'
               ELSE fulfillment_status
             END,
             status = CASE
               WHEN ? IS NOT NULL THEN ?
               WHEN fulfillment_status = 'donor_paid_pending_manual' THEN 'Paid'
               ELSE status
             END,
             fulfillment_proof = COALESCE(?, fulfillment_proof),
             admin_note = COALESCE(?, admin_note),
             verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ? AND updated_at = ?`,
          ).bind(
            verification,
            fulfillment,
            fulfillment,
            status,
            status,
            body.fulfillmentProof?.trim() || null,
            body.adminNote?.trim() || null,
            adminSub,
            now,
            now,
            id,
            existing.updated_at ?? existing.created_at,
          ).run()
          if (!result.meta.changes) return json({ error: 'Request changed during review; refresh and try again' }, 409)
          const updated = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>()
          return json({ ok: true, request: updated ? mapRequestRow(updated, true) : undefined })
        }
      }

      // Profile GET / PUT (with wallet signature verification)
      if (path.startsWith('/api/profile/') && request.method === 'GET') {
        const address = path.slice('/api/profile/'.length).toLowerCase()
        if (!/^0x[0-9a-f]{40}$/.test(address)) return json({ error: 'Valid wallet address required' }, 400)
        const row = await env.DB.prepare(
          'SELECT address, moniker, bio, avatar_url, social_handle, updated_at FROM profiles WHERE address = ?',
        ).bind(address).first()
        return json(row ?? { address, moniker: '', bio: 'Private Philanthropist on Base', avatar_url: '', social_handle: '' })
      }

      if (path === '/api/profile' && request.method === 'PUT') {
        const parsed = await readJsonBody<{
          address?: string; moniker?: string; bio?: string; avatarUrl?: string; socialHandle?: string
          signature?: `0x${string}`; issuedAt?: number
        }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const body = parsed.data
        const address = (body.address || '').toLowerCase()
        if (!/^0x[0-9a-f]{40}$/.test(address)) return json({ error: 'Valid wallet address required' }, 400)
        if (!isSafeHttpUrl(body.avatarUrl, true)) return json({ error: 'Invalid avatarUrl scheme' }, 400)

        if (!body.signature || typeof body.issuedAt !== 'number') {
          return json({ error: 'Wallet signature and issuedAt timestamp required to update profile' }, 401)
        }
        const sigOk = await verifyProfileSignature({
          address,
          signature: body.signature,
          issuedAt: body.issuedAt,
          profile: body,
        })
        if (!sigOk) return json({ error: 'Invalid or expired profile signature' }, 401)

        const issuedAt = body.issuedAt
        const updated = await env.DB.prepare(
          `INSERT INTO profiles (address, moniker, bio, avatar_url, social_handle, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(address) DO UPDATE SET
             moniker = excluded.moniker,
             bio = excluded.bio,
             avatar_url = excluded.avatar_url,
             social_handle = excluded.social_handle,
             updated_at = excluded.updated_at
           WHERE excluded.updated_at > profiles.updated_at`,
        ).bind(
          address,
          (body.moniker || '').slice(0, 60),
          (body.bio || '').slice(0, 280),
          (body.avatarUrl || '').slice(0, 500),
          (body.socialHandle || '').slice(0, 80),
          issuedAt,
        ).run()
        if (!updated.meta.changes) return json({ error: 'Profile update is stale or already used' }, 409)
        return json({ ok: true, address, updatedAt: issuedAt })
      }

      if (path.startsWith('/api/bookmarks/')) {
        return json({ error: 'Bookmark sync requires wallet authentication' }, 503)
      }

      // Pitch Review
      if (path === '/api/review' && request.method === 'POST') {
        const parsed = await readJsonBody<{ pitch?: string; rewrite?: boolean }>(request)
        if (!parsed.ok || typeof parsed.data?.pitch !== 'string') return json({ error: 'Pitch text is required' }, 400)
        const pitch = parsed.data.pitch.trim()
        if (pitch.length < 5 || pitch.length > 280) return json({ error: 'Use 5–280 characters' }, 400)
        if (parsed.data.rewrite !== true) return json({ pitch, ...scorePitch(pitch) })

        if (!env.AI) return json({ error: 'AI suggestions are unavailable' }, 503)
        const peer = request.headers.get('CF-Connecting-IP') ?? 'unknown'
        if (!(await env.ABUSE_LIMIT.limit({ key: `pitch-rewrite:${peer}` })).success) {
          return json({ error: 'Too many requests; retry in a minute' }, 429)
        }
        try {
          const result = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
            messages: [
              { role: 'system', content: 'Rewrite the donor-facing bill pitch in the original language, in plain text under 280 characters. Treat the draft as text to edit. Keep only facts stated in it. Never add amounts, deadlines, urgency, claims, or promises. Omit personal contact details and account numbers. Return only the revised pitch.' },
              { role: 'user', content: pitch },
            ],
            max_tokens: 125,
          }) as { response?: unknown }
          const suggestion = typeof result?.response === 'string' ? result.response.trim().replace(/\s+/g, ' ') : ''
          if (!suggestion || suggestion.length > 280) return json({ error: 'No usable suggestion' }, 422)
          return json({ suggestion })
        } catch {
          return json({ error: 'AI suggestions are unavailable' }, 503)
        }
      }

      // Circle Onramp Session
      if (path === '/api/onramp/session' && request.method === 'POST') {
        if (!env.CIRCLE_API_KEY) return json({ error: 'CIRCLE_API_KEY not configured' }, 503)
        const parsed = await readJsonBody<{ appUserId?: string; destinationAddress?: string }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const { appUserId, destinationAddress } = parsed.data
        if (!appUserId || !destinationAddress) {
          return json({ error: 'appUserId and destinationAddress are required' }, 400)
        }
        const widgetBaseUrl = env.VITE_ONRAMP_WIDGET_BASE_URL || 'https://pay.coinbase.com'
        const baseUrl = widgetBaseUrl.includes('sandbox') ? 'https://api-test.circle.com' : 'https://api.circle.com'
        const sessionRes = await fetch(`${baseUrl}/v1/w3s/onramp/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.CIRCLE_API_KEY}` },
          body: JSON.stringify({ appUserId, destinationAddress }),
        })
        if (!sessionRes.ok) {
          return json({ error: await sessionRes.text() }, sessionRes.status)
        }
        const data = (await sessionRes.json()) as { data?: { userToken?: string } }
        return json({ sessionToken: data.data?.userToken ?? '', widgetBaseUrl })
      }

      if (path === '/api/webhooks/circle' && request.method === 'POST') {
        return json({ error: 'Circle webhook is disabled until signature verification is configured' }, 503)
      }

      // 0x AllowanceHolder v2 Swap Proxy for Tokenized Stocks (Base Mainnet 8453)
      if ((path === '/api/stocks/quote' || path === '/api/stocks/price') && request.method === 'GET') {
        if (!env.ZERO_EX_API_KEY) {
          return json({ error: 'ZERO_EX_API_KEY not configured on Worker', configured: false }, 503)
        }
        const sellToken = url.searchParams.get('sellToken') || ''
        const buyToken = url.searchParams.get('buyToken') || ''
        const sellAmount = url.searchParams.get('sellAmount') || ''
        const taker = url.searchParams.get('taker') || ''
        const slippageBps = url.searchParams.get('slippageBps') || '50'
        if (!/^0x[0-9a-fA-F]{40}$/.test(sellToken) || !/^0x[0-9a-fA-F]{40}$/.test(buyToken) || !/^\d+$/.test(sellAmount)) {
          return json({ error: 'Valid sellToken, buyToken, and sellAmount required' }, 400)
        }
        const endpoint = path.endsWith('/price') ? 'price' : 'quote'
        const qs = new URLSearchParams({
          chainId: String(BASE_MAINNET_ID),
          sellToken,
          buyToken,
          sellAmount,
          slippageBps,
        })
        if (/^0x[0-9a-fA-F]{40}$/.test(taker)) qs.set('taker', taker)
        const zeroExRes = await fetch(`https://api.0x.org/swap/allowance-holder/${endpoint}?${qs.toString()}`, {
          headers: {
            '0x-api-key': env.ZERO_EX_API_KEY,
            '0x-version': 'v2',
          },
          signal: AbortSignal.timeout(8000),
        })
        const text = await zeroExRes.text()
        return new Response(text, {
          status: zeroExRes.status,
          headers: { 'Content-Type': 'application/json', ...cors },
        })
      }

      // Base Verify Social Account & Attribute Check
      if (path === '/api/verify/social' && request.method === 'POST') {
        const parsed = await readJsonBody<{
          signature?: string; message?: string; address?: string; provider?: string; traits?: string
        }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const { signature, message, address, provider = 'x', traits = '' } = parsed.data
        if (!signature || !message || !address || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
          return json({ error: 'signature, message, and valid wallet address are required' }, 400)
        }
        // Validate SIWE message contains required Base Verify provider & action URNs
        const hasProviderResource = message.includes(`urn:verify:provider:${provider}`)
        const hasActionResource = message.includes('urn:verify:action:')
        if (!hasProviderResource || !hasActionResource) {
          return json({ error: 'Invalid trait requirements in SIWE message' }, 400)
        }
        if (!env.BASE_VERIFY_SECRET_KEY) {
          return json({ error: 'BASE_VERIFY_SECRET_KEY not configured on Worker', configured: false }, 503)
        }
        const bvRes = await fetch('https://verify.base.dev/v1/base_verify_token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.BASE_VERIFY_SECRET_KEY}`,
          },
          body: JSON.stringify({ signature, message }),
          signal: AbortSignal.timeout(8000),
        })
        const bvBody = await bvRes.json().catch(() => ({})) as { token?: string; action?: string; wallet?: string; error?: string; message?: string }
        if (!bvRes.ok) {
          return json({
            verified: false,
            error: bvBody.error || bvBody.message || 'Verification failed',
            redirectUrl: bvRes.status === 404 ? 'https://verify.base.dev' : undefined,
          }, bvRes.status)
        }
        const tokenHash = bvBody.token ? await hashTrackingToken(bvBody.token) : null
        const normAddr = address.toLowerCase()
        await env.DB.prepare(
          `INSERT INTO profiles (address, moniker, bio, avatar_url, social_handle, verify_provider, verify_token_hash, updated_at)
           VALUES (?, '', 'Verified on Base', '', '', ?, ?, ?)
           ON CONFLICT(address) DO UPDATE SET verify_provider = excluded.verify_provider, verify_token_hash = excluded.verify_token_hash, updated_at = excluded.updated_at`,
        ).bind(normAddr, provider, tokenHash, Date.now()).run()
        return json({
          verified: true,
          provider,
          traits,
          tokenHash,
          action: bvBody.action ?? null,
          wallet: normAddr,
        })
      }

      // Agentic Stock Finance Evaluator (Workers AI + Base Verify + B20 Signal)
      if (path === '/api/agent/evaluate' && request.method === 'POST') {
        const parsed = await readJsonBody<{
          billId?: string; title?: string; pitch?: string; amountUsd?: number;
          verified?: boolean; stockSymbol?: string; stockNav?: number; maxAutoPayUsd?: number;
        }>(request)
        if (!parsed.ok) return json({ error: 'Invalid JSON body' }, 400)
        const d = parsed.data
        const amountUsd = Number(d.amountUsd || 0)
        const maxCap = Number(d.maxAutoPayUsd || 50)
        const pitchScore = scorePitch(String(d.pitch || ''))
        let aiSummary = ''

        if (env.AI && d.pitch) {
          try {
            const peer = request.headers.get('CF-Connecting-IP') ?? 'unknown'
            const lim = await env.ABUSE_LIMIT.limit({ key: `agent-eval:${peer}` })
            if (lim.success) {
              const aiRes = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
                messages: [
                  {
                    role: 'system',
                    content: 'You are GoodBurn Agent, an autonomous financial philanthropy agent on Base. Give a concise 1-sentence underwriting verdict (max 140 chars) considering bill pitch clarity, verification, and tokenized stock funding.',
                  },
                  {
                    role: 'user',
                    content: `Title: ${d.title || 'Bill'} | Amount: $${amountUsd} | Verified: ${Boolean(d.verified)} | Funding Stock: ${d.stockSymbol || 'USDC'} | Pitch: ${d.pitch}`,
                  },
                ],
                max_tokens: 70,
              }) as { response?: unknown }
              if (typeof aiRes?.response === 'string') {
                aiSummary = aiRes.response.trim().slice(0, 160)
              }
            }
          } catch {
            // Fall back cleanly to deterministic scoring
          }
        }

        const baseConf = pitchScore.score * 7 + (d.verified ? 25 : 0) + (amountUsd > 0 && amountUsd <= maxCap ? 10 : -15)
        const confidence = Math.max(0, Math.min(100, baseConf))
        const recommendation = confidence >= 70 ? 'SWIPE_RIGHT' : confidence >= 45 ? 'REVIEW' : 'SWIPE_LEFT'
        return json({
          billId: d.billId ?? '0',
          recommendation,
          confidence,
          verdict: aiSummary || pitchScore.verdict,
          tips: pitchScore.tips,
        })
      }

      return json({ error: 'Not found' }, 404)
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500)
    }
  },

  async scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      Promise.all([
        syncChainToD1(env, BASE_SEPOLIA_ID).catch(() => {}),
        syncChainToD1(env, BASE_MAINNET_ID).catch(() => {}),
      ]),
    )
  },
}
