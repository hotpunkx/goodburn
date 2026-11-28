/**
 * GoodBurn / BillSwipe — Production Cloudflare Worker API
 * Uses Cloudflare D1 (SQLite, 5 GB Free) + Cloudflare R2 (10 GB Free, Zero Egress)
 * Types are generated in worker-configuration.d.ts via `npx wrangler types`.
 */

type WorkerEnv = Env & {
  MEDIA_PUBLIC_BASE_URL?: string
  ADMIN_SECRET?: string
  ADMIN_JWT_SECRET?: string
  ADMIN_WALLETS?: string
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

const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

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

async function verifyTxReceiptSucceeded(rpcUrl: string, txHash: string): Promise<boolean> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return false
  try {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getTransactionReceipt', params: [txHash] }),
    })
    if (!res.ok) return false
    const data = (await res.json()) as { result?: { status?: string } | null }
    return data.result?.status === '0x1'
  } catch {
    return false
  }
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)
    const path = url.pathname

    try {
      // Health
      if (path === '/api/health' && request.method === 'GET') {
        return json({ ok: true, runtime: 'cloudflare-worker', ts: Date.now() })
      }

      // Media Upload -> R2
      if (path === '/api/media/upload' && request.method === 'POST') {
        const contentType = request.headers.get('Content-Type') || ''
        let bytes: ArrayBuffer
        let mime = 'image/webp'
        let uploader = ''

        if (contentType.includes('multipart/form-data')) {
          const form = await request.formData()
          const file = form.get('file') as File | null
          uploader = String(form.get('uploader') || '').toLowerCase()
          if (!file) return json({ error: 'file field is required' }, 400)
          mime = file.type || 'image/webp'
          bytes = await file.arrayBuffer()
        } else {
          const body = await request.json() as { dataUrl?: string; uploader?: string }
          uploader = (body.uploader || '').toLowerCase()
          const match = body.dataUrl?.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
          if (!match) return json({ error: 'Invalid image dataUrl' }, 400)
          mime = match[1]
          const bin = atob(match[2])
          const arr = new Uint8Array(bin.length)
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
          bytes = arr.buffer
        }

        if (!ALLOWED_IMAGE_TYPES.has(mime)) {
          return json({ error: 'Only JPEG, PNG, WebP, and GIF images are allowed' }, 400)
        }
        if (bytes.byteLength > MAX_IMAGE_BYTES) {
          return json({ error: 'Image exceeds 5 MB limit' }, 413)
        }

        const ext = mime.split('/')[1].replace('jpeg', 'jpg')
        const key = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`

        await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } })
        await env.DB.prepare(
          'INSERT INTO media_objects (key, content_type, size_bytes, uploader_address, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(key, mime, bytes.byteLength, uploader, Date.now()).run()

        const publicUrl = env.MEDIA_PUBLIC_BASE_URL
          ? `${env.MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`
          : `/api/media/${key}`

        return json({ key, url: publicUrl, sizeBytes: bytes.byteLength, contentType: mime }, 201)
      }

      // Media Serve <- R2
      if (path.startsWith('/api/media/') && request.method === 'GET') {
        const key = path.slice('/api/media/'.length)
        if (!key || key.includes('..')) return json({ error: 'Invalid key' }, 400)
        const obj = await env.MEDIA.get(key)
        if (!obj) return json({ error: 'Not found' }, 404)
        return new Response(obj.body, {
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cache-Control': 'public, max-age=31536000, immutable',
            ...CORS_HEADERS,
          },
        })
      }

      // Create Request -> D1
      if (path === '/api/requests' && request.method === 'POST') {
        const body = await request.json() as Record<string, unknown>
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
        if (!isSafeHttpUrl(body.externalUrl)) return json({ error: 'Invalid externalUrl scheme (http/https only)' }, 400)
        if (!isSafeHttpUrl(body.imageUrl, true)) return json({ error: 'Invalid imageUrl scheme' }, 400)
        const chainIdNum = Number(body.chainId || 5042002)
        const deadlineNum = Number(body.deadline || Math.floor(Date.now() / 1000) + 30 * 86400)
        if (!Number.isFinite(chainIdNum) || !Number.isFinite(deadlineNum)) return json({ error: 'Invalid chainId or deadline' }, 400)

        const id = crypto.randomUUID()
        const now = Date.now()
        await env.DB.prepare(
          `INSERT INTO requests (
            id, chain_id, onchain_bill_id, tx_hash, requester_address, payout_address,
            payout_mode, external_url, title, pitch, category, amount_usdc, funded_usdc, deadline,
            image_key, image_url, applicant_type, organization, contact_email, funds_use,
            urgent, status, fulfillment_status, verification_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?, ?, ?, ?, 'Open', 'awaiting_donor', 'pending_review', ?, ?)`
        ).bind(
          id,
          Number(body.chainId || 5042002),
          body.onchainBillId ? String(body.onchainBillId) : null,
          body.txHash ? String(body.txHash) : null,
          requesterAddress,
          payoutAddress,
          payoutMode,
          body.externalUrl ? String(body.externalUrl).trim() : null,
          title,
          pitch,
          category,
          amountUsdc,
          Number(body.deadline || Math.floor(now / 1000) + 30 * 86400),
          body.imageKey ? String(body.imageKey) : null,
          body.imageUrl ? String(body.imageUrl) : null,
          String(body.applicantType || 'Individual'),
          body.organization ? String(body.organization) : null,
          body.contactEmail ? String(body.contactEmail) : null,
          body.fundsUse ? String(body.fundsUse) : null,
          body.urgent ? 1 : 0,
          now,
          now,
        ).run()

        return json({ id, status: 'Open' }, 201)
      }

      // Link onchainBillId
      if (path.startsWith('/api/requests/') && path.endsWith('/onchain') && request.method === 'PATCH') {
        const id = path.slice('/api/requests/'.length, -'/onchain'.length)
        const body = await request.json() as { onchainBillId?: string; txHash?: string }
        if (!body.onchainBillId) return json({ error: 'onchainBillId required' }, 400)
        await env.DB.prepare(
          'UPDATE requests SET onchain_bill_id = ?, tx_hash = COALESCE(?, tx_hash), updated_at = ? WHERE id = ?'
        ).bind(String(body.onchainBillId), body.txHash ?? null, Date.now(), id).run()
        return json({ ok: true })
      }

      // Record Donor Payment (verifies on-chain tx receipt; never downgrades verification_status)
      if (path.startsWith('/api/requests/') && path.endsWith('/pay') && request.method === 'POST') {
        const id = path.slice('/api/requests/'.length, -'/pay'.length)
        const body = await request.json() as { paidBy?: string; amountUsdc?: string; txHash?: string; fullPay?: boolean }
        if (!body.paidBy || !body.amountUsdc || !body.txHash) {
          return json({ error: 'paidBy, amountUsdc, and txHash are required' }, 400)
        }
        const added = Number(body.amountUsdc)
        if (!Number.isFinite(added) || added <= 0) return json({ error: 'Invalid positive amountUsdc' }, 400)
        const row = await env.DB.prepare('SELECT id, chain_id, payout_mode, amount_usdc, funded_usdc, verification_status FROM requests WHERE id = ? OR onchain_bill_id = ?')
          .bind(id, id).first<{ id: string; chain_id: number; payout_mode: string; amount_usdc: string; funded_usdc: string; verification_status: string }>()
        if (!row) return json({ error: 'Request not found' }, 404)

        const rpcUrl = row.chain_id === 5042
          ? (env.ARC_MAINNET_RPC || 'https://rpc.mainnet.arc.io')
          : (env.ARC_TESTNET_RPC || 'https://rpc.testnet.arc.io')
        const txOk = await verifyTxReceiptSucceeded(rpcUrl, body.txHash)
        if (!txOk) return json({ error: 'On-chain transaction receipt not confirmed' }, 409)

        const now = Date.now()
        const total = parseFloat(row.amount_usdc || '0') || 0
        const prev = parseFloat(row.funded_usdc || '0') || 0
        const isFull = body.fullPay !== false || (total > 0 && prev + added >= total)
        const nextFunded = String(body.fullPay !== false ? Math.max(total, prev + added) : prev + added)
        const nextFulfillment = isFull ? (row.payout_mode === 'external' ? 'donor_paid_pending_manual' : 'verified') : 'awaiting_donor'
        const nextStatus = isFull && row.payout_mode !== 'external' ? 'Paid' : 'Open'

        await env.DB.prepare(
          `UPDATE requests SET funded_usdc = ?, paid_by = ?, donor_tx_hash = COALESCE(?, donor_tx_hash),
           paid_at = ?, fulfillment_status = ?, status = ?, updated_at = ? WHERE id = ?`
        ).bind(nextFunded, body.paidBy.toLowerCase(), body.txHash, Math.floor(now / 1000), nextFulfillment, nextStatus, now, row.id).run()
        return json({ ok: true })
      }

      // List Public Requests (omits private contact_email)
      if (path === '/api/requests' && request.method === 'GET') {
        const chainId = Number(url.searchParams.get('chainId') || 5042002)
        const category = url.searchParams.get('category')
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)))
        const offset = Math.max(0, Number(url.searchParams.get('offset') || 0))

        let sql = `SELECT id, chain_id, onchain_bill_id, tx_hash, requester_address, payout_address,
                          payout_mode, external_url, title, pitch, category, amount_usdc, funded_usdc, deadline,
                          image_key, image_url, applicant_type, organization, funds_use, urgent,
                          status, fulfillment_status, verification_status, paid_by, donor_tx_hash, paid_at,
                          fulfillment_proof, created_at
                   FROM requests WHERE chain_id = ? AND verification_status = 'verified'`
        const binds: unknown[] = [chainId]
        if (category && category !== 'All') {
          sql += ' AND category = ?'
          binds.push(category)
        }
        sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
        binds.push(limit, offset)

        const res = await env.DB.prepare(sql).bind(...binds).all()
        return json({ requests: res.results, limit, offset })
      }

      // Admin Auth (Login + Protected Admin Endpoints)
      if (path === '/api/admin/login' && request.method === 'POST') {
        const body = await request.json() as { secret?: string }
        const expectedSecret = env.ADMIN_SECRET
        if (!expectedSecret) return json({ error: 'ADMIN_SECRET not configured on Worker' }, 503)
        if (!body.secret || !(await timingSafeEqualStr(body.secret, expectedSecret))) {
          return json({ error: 'Invalid admin secret' }, 403)
        }
        const jwtSecret = env.ADMIN_JWT_SECRET || expectedSecret
        const token = await signWorkerAdminToken(jwtSecret, 'admin-secret')
        return json({ token, adminId: 'admin-secret' })
      }

      if (path.startsWith('/api/admin/')) {
        const jwtSecret = env.ADMIN_JWT_SECRET || env.ADMIN_SECRET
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
            ? await env.DB.prepare(sql).bind(Number(chainId)).all()
            : await env.DB.prepare(sql).all()
          return json({ requests: res.results })
        }

        if (path.startsWith('/api/admin/requests/') && path.endsWith('/verify') && request.method === 'POST') {
          const id = path.slice('/api/admin/requests/'.length, -'/verify'.length)
          const body = await request.json() as { action?: string; fulfillmentProof?: string; adminNote?: string }
          if (!body.action || !['verify', 'mark_manual_paid', 'reject'].includes(body.action)) {
            return json({ error: 'Valid action required' }, 400)
          }
          const now = Date.now()
          const isReject = body.action === 'reject'
          const isManualPaid = body.action === 'mark_manual_paid'
          const verification = isReject ? 'rejected' : 'verified'
          const fulfillment = isReject ? 'rejected' : isManualPaid ? 'verified' : undefined
          const status = isReject ? 'Cancelled' : isManualPaid ? 'Paid' : undefined

          await env.DB.prepare(
            `UPDATE requests SET verification_status = ?,
             fulfillment_status = COALESCE(?, fulfillment_status),
             status = COALESCE(?, status),
             fulfillment_proof = COALESCE(?, fulfillment_proof),
             admin_note = COALESCE(?, admin_note),
             verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ?`
          ).bind(
            verification,
            fulfillment ?? null,
            status ?? null,
            body.fulfillmentProof?.trim() || null,
            body.adminNote?.trim() || null,
            adminSub,
            now,
            now,
            id,
          ).run()
          return json({ ok: true })
        }
      }

      // Profile GET / PUT
      if (path.startsWith('/api/profile/') && request.method === 'GET') {
        const address = path.slice('/api/profile/'.length).toLowerCase()
        const row = await env.DB.prepare('SELECT address, moniker, bio, avatar_url, social_handle, updated_at FROM profiles WHERE address = ?')
          .bind(address).first()
        return json(row ?? { address, moniker: '', bio: 'Private Philanthropist on Arc Network', avatar_url: '', social_handle: '' })
      }

      if (path === '/api/profile' && request.method === 'PUT') {
        const body = await request.json() as Record<string, string>
        const address = (body.address || '').toLowerCase()
        if (!/^0x[0-9a-f]{40}$/.test(address)) return json({ error: 'Valid wallet address required' }, 400)
        if (!isSafeHttpUrl(body.avatarUrl, true)) return json({ error: 'Invalid avatarUrl scheme' }, 400)
        const now = Date.now()
        await env.DB.prepare(
          `INSERT INTO profiles (address, moniker, bio, avatar_url, social_handle, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(address) DO UPDATE SET
             moniker = excluded.moniker,
             bio = excluded.bio,
             avatar_url = excluded.avatar_url,
             social_handle = excluded.social_handle,
             updated_at = excluded.updated_at`
        ).bind(
          address,
          (body.moniker || '').slice(0, 60),
          (body.bio || '').slice(0, 280),
          (body.avatarUrl || '').slice(0, 500),
          (body.socialHandle || '').slice(0, 80),
          now,
        ).run()
        return json({ ok: true, address, updatedAt: now })
      }

      // Bookmarks
      if (path.startsWith('/api/bookmarks/') && request.method === 'GET') {
        const address = path.slice('/api/bookmarks/'.length).toLowerCase()
        const rows = await env.DB.prepare('SELECT bill_id FROM bookmarks WHERE address = ? ORDER BY created_at DESC')
          .bind(address).all<{ bill_id: string }>()
        return json({ bookmarks: rows.results.map(r => r.bill_id) })
      }

      if (path === '/api/bookmarks/toggle' && request.method === 'POST') {
        const body = await request.json() as { address?: string; billId?: string }
        const address = (body.address || '').toLowerCase()
        const billId = String(body.billId || '')
        if (!address || !billId) return json({ error: 'address and billId required' }, 400)

        const existing = await env.DB.prepare('SELECT 1 FROM bookmarks WHERE address = ? AND bill_id = ?').bind(address, billId).first()
        if (existing) {
          await env.DB.prepare('DELETE FROM bookmarks WHERE address = ? AND bill_id = ?').bind(address, billId).run()
          return json({ bookmarked: false, billId })
        } else {
          await env.DB.prepare('INSERT INTO bookmarks (address, bill_id, created_at) VALUES (?, ?, ?)').bind(address, billId, Date.now()).run()
          return json({ bookmarked: true, billId })
        }
      }

      // Free Pitch Review
      if (path === '/api/review' && request.method === 'POST') {
        const body = await request.json() as { pitch?: string }
        const pitch = (body.pitch || '').trim()
        if (pitch.length < 5) return json({ error: 'pitch is required (min 5 chars)' }, 400)
        return json({ pitch, ...scorePitch(pitch), poweredBy: 'GoodBurn Pitch Intelligence • Free' })
      }

      return json({ error: 'Not found' }, 404)
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500)
    }
  },
}
