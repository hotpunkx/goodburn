# GoodBurn — Backend Complete Plan (Audited & Hardened)

> Stack: **$0/month** · Cloudflare Workers + Workers Static Assets (SPA + API) + D1 SQLite (DB & On-chain Cache) + R2 (Media) + Cron Triggers + Express dev server (local only)

---

## 🗺️ Architecture Overview

```
Browser / Mobile
      │
      ▼
┌──────────────────────────────────────────────────────────┐
│  Cloudflare Worker + Workers Static Assets (wrangler)    │
│  • Serves built React SPA (./dist) from the edge         │
│  • Routes /api/* first to workers/api.ts                 │
│  • Cron Trigger (*/2 * * * *) syncs Arc events into D1   │
│  • Optional Cloudflare Access (Zero Trust) on /api/admin │
└───────┬──────────────────────────┬───────────────────────┘
        │                          │
        ▼                          ▼
  ┌───────────┐              ┌───────────┐
  │   D1 DB   │              │  R2 Blob  │
  │  SQLite   │              │  Storage  │
  │ (5GB free)│              │(10GB free)│
  └───────────┘              └───────────┘
        │
        ▼
  Arc Network RPC (Testnet 5042002 + Mainnet 5042)
  • Event log verification (BillPaid / BillContribution / BillCreated)
```

**Local Dev:** Express server (`server/index.ts`) on port `3001` (`npm run server`) or `npx wrangler dev` (using Local Explorer at `/cdn-cgi/local/explorer`).

---

## 📋 Backend Routes & Parity Matrix (`workers/api.ts` + `server/index.ts`)

| Route | Purpose | Worker | Express |
|---|---|---|---|
| `GET /api/health` | Liveness check | ✅ | ✅ |
| `GET /api/ready?chainId=N` | Indexer readiness state | ✅ (D1) | ✅ (Memory) |
| `GET /api/bills?chainId=N` | Indexed on-chain bills | ✅ (D1 + RPC) | ✅ |
| `GET /api/activity?chainId=N` | Paid activity & leaderboard | ✅ (D1 + RPC) | ✅ |
| `POST /api/refresh?chainId=N` | Force on-chain sync | ✅ | ✅ |
| `POST /api/media/upload` | Image upload (max 5MB, JPEG/PNG/WebP/GIF) | ✅ (R2) | ✅ (Disk) |
| `GET /api/media/:key` | Serve media (`nosniff` + CSP sandbox) | ✅ (R2) | ✅ (Disk) |
| `POST /api/requests` | Off-chain bill draft | ✅ | ✅ |
| `GET /api/requests` | Verified public bills (camelCase, no `contactEmail`) | ✅ | ✅ |
| `PATCH /api/requests/:id/onchain` | Link `onchainBillId` + verify `BillCreated` log | ✅ | ✅ |
| `POST /api/requests/:id/pay` | Verify `BillPaid` / `BillContribution` log + replay guard | ✅ | ✅ |
| `GET /api/admin/nonce` | SIWE sign-in challenge nonce | ✅ (D1 `admin_nonces`) | ✅ (Memory) |
| `POST /api/admin/login` | Wallet signature (SIWE) or `ADMIN_SECRET` HMAC JWT | ✅ | ✅ |
| `GET /api/admin/requests` | All requests (admin auth required) | ✅ | ✅ |
| `POST /api/admin/requests/:id/verify` | Verify / mark manual paid / reject | ✅ | ✅ |
| `GET /api/profile/:address` | Read wallet profile | ✅ | ✅ |
| `PUT /api/profile` | Update profile (wallet signature verified) | ✅ | ✅ |
| `GET /api/bookmarks/:address` | Read wallet bookmarks | ✅ | ✅ |
| `POST /api/bookmarks/toggle` | Toggle bookmark (`0x...` validated) | ✅ | ✅ |
| `POST /api/review` | Pitch review scorer | ✅ | ✅ |
| `POST /api/onramp/session` | Mint Circle Onramp session (`CIRCLE_API_KEY`) | ✅ | ✅ |
| `POST /api/webhooks/circle` | Circle SCP webhook + optional Resend email | ✅ | ✅ |

---

## 🗄️ Database Schema (`server/schema.sql`)

- `requests` — Off-chain + linked on-chain bill metadata & fulfillment state
- `media_objects` — R2 / disk upload tracking
- `profiles` — Wallet profile metadata
- `bookmarks` — Saved bills per wallet
- `admin_nonces` — Stateless D1 challenge nonces for SIWE admin login
- `indexed_bills`, `indexed_activity`, `indexer_state` — D1 on-chain cache synced by Worker Cron + `/api/refresh`

---

## 🛡️ Security & Cloudflare Best Practices Applied

1. **On-Chain Log Verification (`server/onchainVerify.ts`):** `/pay` decodes `BillPaid` and `BillContribution` logs against the chain's GoodBurn contract, verifies `billId` & `payer`, derives exact USDC amount on-chain, and blocks `donorTxHash` replay. `/onchain` verifies `BillCreated` when `txHash` is supplied.
2. **Wallet Signature Auth on Profiles:** `PUT /api/profile` verifies `verifyProfileSignature()` (`GoodBurn Profile Update` + timestamp window). `ProfileDrawer.tsx` signs automatically when wallet is connected.
3. **Admin Endpoint Hardening:** `/api/admin/*` rejects wildcard CORS (`ALLOWED_ORIGIN` / same-origin only), supports D1-backed SIWE wallet login (`ADMIN_WALLETS` allowlist) + `ADMIN_SECRET`. For production, place Cloudflare Access Zero Trust in front of `/api/admin/*`.
4. **Workers Static Assets + Observability (`wrangler.jsonc`):** Configured `assets` (`directory: "./dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`), Cron Trigger (`*/2 * * * *`), and Workers Logs + Traces.
5. **Automated Test Suite (`npm run server:test`):** Covers health, media upload/serve, request validation & privacy, SIWE admin login, fake-tx rejection, profile signature verification, bookmarks, and encoded `BillPaid`/`BillCreated` log verification.

---

## 🚀 Cloudflare Deploy Checklist (`wrangler`)

```bash
# 1. Authenticate Wrangler (or sign in via Cloudflare MCP plugin)
npx wrangler login

# 2. Create D1 database & paste returned database_id into wrangler.jsonc
npx wrangler d1 create goodburn-db
npx wrangler d1 execute goodburn-db --remote --file=server/schema.sql

# 3. Create R2 bucket
npx wrangler r2 bucket create goodburn-media

# 4. Set required production secrets
npx wrangler secret put ADMIN_SECRET
npx wrangler secret put ADMIN_JWT_SECRET
# Optional:
# npx wrangler secret put ADMIN_WALLETS
# npx wrangler secret put CIRCLE_API_KEY
# npx wrangler secret put RESEND_API_KEY

# 5. Build frontend SPA & deploy Worker + Static Assets together
npm run build
npm run cf:deploy
```

---

## 🌐 Free Tier Summary

| Service | Free Limit | GoodBurn Usage |
|---------|-----------|----------------|
| Cloudflare Workers + Assets | 100,000 req/day | ✅ Free |
| D1 SQLite | 5 GB storage, 25M row reads/day | ✅ Free |
| R2 Storage | 10 GB, 1M Class A ops/month | ✅ Free |
| **Total cost** | **$0/month** | 🎉 |
