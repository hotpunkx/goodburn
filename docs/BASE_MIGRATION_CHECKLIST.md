# GoodBurn on Base (Stocks Maxxing) — Resumable Master Checklist

> **Target Network:** Base Sepolia (`84532`) for testing → Base Mainnet (`8453`) for launch
> **Base Sepolia Contract:** `0xb01885C3933d58B39b75c7f0f28c1613320cE3B8`
> **Cloudflare D1 DB:** `goodburn-db` (`012de50b-f53f-4ce3-b193-ddd35fa93e8d`)
> **Cloudflare R2 Bucket:** `goodburn-media`
> **Competition Deadline:** December 12, 2026 at 23:59 UTC (Agentic Stock Finance track)

---

## Part 1: Complete Backend, Worker, D1 Schema & Hooks Base Migration
- [x] Create `server/migrations/0001_init.sql` (idempotent D1 bootstrap with `chain_id` default `84532`)
- [x] Create `server/migrations/0005_base_verify.sql` (Base Verify columns: `verify_provider`, `verify_token_hash`, `verify_traits`)
- [x] Update `server/schema.sql` (`chain_id DEFAULT 84532` + Base Verify columns)
- [x] Migrate `workers/api.ts` from `5042002`/`5042` Arc RPCs to Base Sepolia (`84532`) & Base Mainnet (`8453`) + `GOODBURN_SEPOLIA_ADDRESS`
- [x] Migrate `server/onchainVerify.ts`, `server/index.ts`, `server/indexer.ts` to Base Sepolia (`84532`) & `0xb01885C3933d58B39b75c7f0f28c1613320cE3B8`
- [x] Update `src/onchain-facts.ts`, `src/hooks/useGatewayPay.ts`, `src/hooks/useCCTPBridge.ts`, `src/hooks/useBills.ts` to Base Sepolia / Base Mainnet (no Arc destination chains)

## Part 2: Tokenized Stocks (B20) + 0x AllowanceHolder v2 Swap Proxy
- [x] Upgrade `src/services/tokenizedStocks.ts` (key by `contract_address`, corporate actions endpoint, `paused_features` guard, `isNavFresh`, share multiplier helpers)
- [x] Add `GET /api/stocks/price` and `GET /api/stocks/quote` in `workers/api.ts` (`chainId=8453`, `0x-version: v2`, server-side `env.ZERO_EX_API_KEY`)
- [x] Wire Tokenized Stock balance check + 0x Swap-to-USDC quote & AllowanceHolder approval flow into `src/components/PaySheet.tsx`

## Part 3: Base Verify (Sybil Resistance & Verified Badges)
- [x] Add `POST /api/verify/social` in `workers/api.ts` (`https://verify.base.dev/v1/base_verify_token` + `BASE_VERIFY_SECRET_KEY` + fallback status)
- [x] Add `src/services/baseVerify.ts` (SIWE EIP-4361 message builder with `urn:verify:provider:x` / `coinbase_one` resources)
- [x] Surface **Base Verified** badges & verification button in `UploadTab.tsx`, `SwipeCard.tsx`, `AdminTab.tsx`, and `AgentTab.tsx`

## Part 4: Agentic Stock Finance (Workers AI + GoodBurn Vault Execution)
- [x] Add `POST /api/agent/evaluate` in `workers/api.ts` using `env.AI` (`@cf/meta/llama-3.1-8b-instruct`) + Tokenized Stock momentum / corporate-action signals
- [x] Upgrade `src/components/AgentTab.tsx` with real `GoodBurn.sol` Vault balance, `deposit()`, `withdraw()`, `payFromVault()`, and `payBatchFromVault()` execution
- [x] Add ERC-8021 Base Builder Code helper (`src/utils/builderCode.ts`)

## Part 5: Ultra-Premium PC Desktop Redesign
- [x] Redesign `DonationsTab.tsx` (`maxWidth: 460` → responsive `1080px` PC layout)
- [x] Redesign `ExploreTab.tsx` (`maxWidth: 440` → responsive `1152px` 12-col PC Bento grid)
- [x] Polish `AdminTab.tsx` (1120px desktop review workbench + Base Verified badges)
- [x] Polish `AgentTab.tsx` (2-column command center: Stock Signals + Vault Controls on left, AI Decisions + Batch Execution on right)
- [x] Polish `BridgeOutTab.tsx`, `UploadTab.tsx`, `MyBillsTab.tsx`, `LeaderboardTab.tsx`, `WelcomeCover.tsx` (Base SVG mark)

## Part 6: Verification & Launch Actions (User Steps)
- [x] Verify `npx tsc --noEmit` & `npm run build` pass with 0 errors
- [x] Apply D1 migrations remotely: `npx wrangler d1 migrations apply goodburn-db --remote`
- [x] Set Cloudflare Worker secrets (`ADMIN_JWT_SECRET`, `ADMIN_WALLETS`, `ADMIN_SECRET`, optional `ZERO_EX_API_KEY`, `BASE_VERIFY_SECRET_KEY`)
- [x] Push to GitHub & verify live Cloudflare deploy
- [ ] Deploy `GoodBurn.sol` to Base Mainnet (`8453`) & submit to Stocks Maxxing before Dec 12, 23:59 UTC
