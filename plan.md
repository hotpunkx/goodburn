# GoodBurn on Base: Deep Technical Report, Brainstorming & A-to-Z Plan (Stocks Maxxing Edition)

> **Event Deadline:** Base **Stocks Maxxing Season** runs **Nov 13 – Dec 12, 2026**, with final project submissions due **December 12, 2026 at 23:59 UTC** ([Base Stocks Maxxing](https://docs.base.org/) / `@buildonbase`).

---

## 1. Executive Synthesis of the 5 Base Resources

### A. Stocks Maxxing Campaign (`x.com/buildonbase/status/2120841565950062839`)

- **Tracks & Pools:**
  - **Agentic Stock Finance ($21,000+)** — _Primary fit for GoodBurn_: Autonomous agents that research, earn, or trade around tokenized stocks in novel ways.
  - **Programmable Stock Markets ($23,000+)** — Custom portfolios, indexes, structured products, financing tools, prediction markets.
  - **Meme & Community Economies ($61,000+)** + **Build-in-Public ($6,000)**.
- **Submission Gate:** Live tokenized-stock feature/product on Base, a public demo video posted on X tagging `@buildonbase`, and the official Stocks Maxxing submission form.

### B. Tokenized Stocks SDK & DeFi (`sdks/tokenized-stocks/overview`, `integrate-defi/list-tokenized-stocks`, `integrate-trading`)

Coinbase-issued tokenized equities on Base follow the **B20 (`IB20Asset`)** standard (upgraded in Base's _Cobalt_ & _Denim_ 200ms block upgrades):

- **REST Discovery & Metadata (`https://api.coinbase.com`):**
  - `GET /v1/tokenized-stocks` — paginated (`page_size` up to 500, `page_token`, `include_zero_supply`). Returns `contract_address`, `symbol`, `name`, `decimals`, `icon_url`, `total_supply`, `isin`, `adgm_isin`, `multiplier`, `paused_features`, `nav_price`, `nav_price_updated_at`, `first_mint_date`.
  - `GET /v1/tokenized-stocks/corporate-actions?ticker=...` — live dividend/split announcements (`CORPORATE_ACTION_STATUS_ANNOUNCED` / `APPLIED`, `multiplier_before`, `multiplier_after`).
  - `GET /v1/tokenized-stocks/images/{symbol}.png` & `/prospectus/{ticker}.pdf` — official token icons and ADGM prospectuses (HTTP `302` redirects).
- **Mandatory B20 Engineering Rules:**
  1. **Key strictly by `contract_address`, never ticker/symbol** (onchain metadata is mutable). Watch `B20Created` (`0xfd9bf2730513a1709722ff379a0844dfd8f997d600693c2bcc659e188bbdba0d`) for new listings.
  2. **Check `paused_features` before signing**: `0 = TRANSFER`, `1 = MINT`, `2 = BURN`, `3 = SEIZE` (`15` = all paused). Block UX actions if `TRANSFER` (`0`) is paused.
  3. **Use `multiplier` (`IB20Asset.uiMultiplier()`) for share math**: `total_supply * multiplier` converts token units to underlying equity shares.
  4. **Treat `nav_price` as reference-only with staleness bounds**: Chainlink feeds stop updating outside US market hours. Never execute a swap at `nav_price`—always quote execution via **0x AllowanceHolder v2**.
  5. **0x Swap Integration (`integrate-trading`)**:
     - Request indicative price, then firm quote via `GET https://api.0x.org/swap/allowance-holder/quote?chainId=8453&sellToken=...&buyToken=...&sellAmount=...&taker=...&slippageBps=50` with headers `0x-version: v2` and `0x-api-key` (**server-side only in Cloudflare Worker secrets!**).
     - Approve **only** `issues.allowance.spender` (never approve the 0x Settler contract).

### C. Assign User Attributes (`build-on-base/assign-user-attributes` → Base Verify)

Base Verify solves **Sybil resistance** and **policy gating** without storing user PII:

- **Backend Flow (`https://verify.base.dev/v1/base_verify_token`):**
  1. Frontend builds an EIP-4361 SIWE message with trait URNs in `resources`, e.g.:
     - `urn:verify:provider:x`
     - `urn:verify:provider:x:verified:eq:true`
     - `urn:verify:provider:x:followers:gte:100`
     - `urn:verify:action:submit_bill`
  2. Wallet signs the SIWE message and sends `{ signature, message, address }` to our Cloudflare Worker.
  3. Worker validates expected traits and calls `POST https://verify.base.dev/v1/base_verify_token` with `Authorization: Bearer <BASE_VERIFY_SECRET_KEY>`.
  4. Returns `{ token, action, wallet }` where `token` is deterministic per `(real-world account, action)` — same human across 10 wallets gets the same `token` (`404` redirects to `https://verify.base.dev`; `400` means account lacks required traits).
- **Onchain Flow (`SignerRegistry.verifyVerification`):**
  - For Solidity-level enforcement (`verifyVerification(user, identityHash, expiration, signature)`), Base Verify signs a short-lived EIP-712 payload bound to `msg.sender` (consumer contract policy).

### D. Builder Stack & Base Ecosystem Primitives (`get-started/builder-stack`, `base-earn`, `builder-codes`)

- **RPC Constraint:** Public Base endpoints (`mainnet.base.org`, `sepolia.base.org`) are **HTTP-only**—no `eth_subscribe` WebSockets. Use a Builder Stack partner (Alchemy / QuickNode / Blockmachine / CDP Node) if we upgrade from polling to real-time log streams or hit `getLogs` rate limits.
- **Builder Codes (ERC-8021):** Appending our Base Builder Code suffix (`ox/erc8021` or `wallet_sendCalls` capabilities) attributes all GoodBurn txs on Base for Builder Grant eligibility.
- **Base Earn API (`https://api.base.org/earn/v1/lend/*`):** Optional Morpho / Upshift yield vaults on Base where donors can park idle USDC and route yield into bills.

---

## 2. Deep Codebase Audit: Current State vs. Remaining Arc Couplings

While the frontend wagmi config (`src/config.ts`), contract config (`src/contract.ts`), `AgentTab.tsx` B20 selector, and `wrangler.jsonc` D1 binding were moved to Base Sepolia (`84532`, deployed at `0xb01885C3933d58B39b75c7f0f28c1613320cE3B8`), a deep backend and contract scan found **6 critical gaps**:

| Component / File                                                                                                                                                                                                                                                      | Current State                                                                                                                                                 | Exact Gap to Fix                                                                                                                                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [workers/api.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/workers/api.ts)                                                                                                                                                                                         | `ARC_TESTNET_ID = 5042002`, `ARC_MAINNET_ID = 5042`, `rpc.testnet.arc.io`                                                                                     | Cloudflare Worker D1 indexer, cron (`*/2 * * * *`), and `/api/requests` receipt verifier reject Base chains (`84532` / `8453`) and query Arc RPCs.                            |
| [server/onchainVerify.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/server/onchainVerify.ts), [server/index.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/server/index.ts), [server/indexer.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/server/indexer.ts) | Hardcoded `5042002`, `5042`, and old contract `0x628132116771354caab1d2c4385150a1c66ce15b`                                                                    | Shared verification & local backend still point to Arc.                                                                                                                       |
| [server/migrations/](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/server/migrations/0002_request_contract.sql)                                                                                                                                                        | Migrations `0002`–`0004` present locally                                                                                                                      | Not yet applied to remote Cloudflare D1 (`012de50b-f53f-4ce3-b193-ddd35fa93e8d`), and `0001` base schema check + Base Verify columns needed.                                  |
| [src/onchain-facts.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/src/onchain-facts.ts)                                                                                                                                                                             | Lines 62–103 define Arc Testnet/Mainnet as primary chains                                                                                                     | Still carries `arc.io` URLs and `0x36000...` USDC.                                                                                                                            |
| [src/hooks/useGatewayPay.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/src/hooks/useGatewayPay.ts), [src/hooks/useCCTPBridge.ts](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/src/hooks/useCCTPBridge.ts)                                                          | Destination hardcoded to Arc (`arcTestnet` / `arcMainnet`)                                                                                                    | Must route cross-chain USDC payments into **Base (`8453` / `84532`, CCTP Domain `6`)** instead of Arc.                                                                        |
| [contracts/GoodBurn.sol](file:///d:/DevDark/ARC%20DEV/goodburn%20BASE/contracts/GoodBurn.sol)                                                                                                                                                                         | Single `IERC20 public immutable usdc`; **already has** `trustedAgents`, `payBillFor(donor, id, txNote)`, `deposit()`, `payFromVault()`, `payBatchFromVault()` | Great agent primitives exist! Needs either a `0x` Stock-to-USDC client/router swap flow in `PaySheet` + trusted Agent wallet execution, and optional `SignerRegistry` gating. |

---

## 3. Brainstorming: Winning Product Concept for "Stocks Maxxing"

To stand out in **Agentic Stock Finance** ($21k+ pool), GoodBurn becomes **"Burn Gains, Not Principal"** — an autonomous stock-powered micro-philanthropy & bill-settlement engine on Base:

```mermaid
flowchart LR
    R["Requester (Base Verify: X / Coinbase One)"] -->|"Uploads Bill + Proof to R2 + D1"| CF["Cloudflare Worker + D1 + Admin Review"]
    CF -->|"Approved Verified Bills"| DECK["Donor Swipe Deck + AI Agent"]
    ST["Coinbase Tokenized Stocks API + Corporate Actions"] -->|"NAV + Multiplier + Paused Check"| AG["GoodBurn AI Agent (Workers AI + Cron)"]
    BE["Base Earn Vault (Optional Yield)"] --> AG
    AG -->|"Evaluates Bill + Stock Gain Signal"| OX["0x AllowanceHolder v2 Swap (AAPLc / CRCLc -> USDC)"]
    OX -->|"USDC Settlement"| SC["GoodBurn.sol on Base (payBill / payFromVault / payBillFor)"]
    SC -->|"Direct USDC or Optional Stock Payout"| R
```

### Three Flagship Capabilities

1. **Pay Any Bill Using Tokenized Stocks (`PaySheet.tsx` + `/api/stocks/quote`)**
   - Donors hold `AAPLc`, `AMZNc`, `CRCLc`, `GOOGLc`, `METAc`, `MSFTc`.
   - `PaySheet` reads their B20 ERC-20 balances, verifies `!paused_features.includes(0)` and `isNavFresh()`, fetches a live **0x AllowanceHolder v2** quote (`Stock -> USDC`) via Cloudflare Worker proxy, displays the Chainlink NAV vs. 0x execution rate, swaps to USDC, and settles `payBill()`.
   - _Bonus:_ Requesters can optionally tag a preferred payout stock (`AAPLc`, `CRCLc`) so after USDC arrives, a 1-click "Invest My Relief" swap puts it into equities.
2. **Autonomous Stock-Momentum & Corporate-Action Agent (`AgentTab.tsx` + Workers AI `env.AI` + `GoodBurn.sol` Vault)**
   - **Real Signal Triggers:** Watches `GET /v1/tokenized-stocks` + `GET /v1/tokenized-stocks/corporate-actions` for positive NAV delta or dividend `multiplier` increases (`CORPORATE_ACTION_STATUS_APPLIED`).
   - **AI Triage:** Cloudflare Workers AI (`env.AI`) scores open, Admin-approved, **Base Verify**-attested bills in D1 (legitimacy + urgency + humor).
   - **Real Onchain Settlement:** Donor deposits USDC (or swapped stock proceeds) into `GoodBurn.sol`'s pre-funded Vault (`deposit()`), and either executes 1-click `payBatchFromVault(ids)` or delegates to a `trustedAgents` backend signer (`payBillFor` / `payFromVault`).
3. **Sybil-Resistant Verified Humans (`Base Verify` + Admin Sync)**
   - Requesters prove their X account (e.g., account verified or followers threshold) or Coinbase One status via SIWE → `/api/verify/social` → `https://verify.base.dev/v1/base_verify_token`.
   - Deterministic `token` is stored as `identity_token` in D1 so one human can't spam bills across multiple wallets, and Admin + AI Agent see a **"Base Verified"** trust badge.

---

## 4. A-to-Z Implementation Roadmap

1. **Phase 1 — Total Arc Eradication & Cloudflare D1/R2 Sync**
   - Migrate `workers/api.ts`, `server/onchainVerify.ts`, `server/index.ts`, `server/indexer.ts`, `src/onchain-facts.ts`, `useGatewayPay.ts`, and `useCCTPBridge.ts` from `5042002`/`5042` to Base Sepolia (`84532`) & Base Mainnet (`8453`) + Base USDC + Base Sepolia contract (`0xb01885C3933d58B39b75c7f0f28c1613320cE3B8`).
   - Create `goodburn-media` R2 bucket + apply D1 migrations (`npx wrangler d1 migrations apply goodburn-db --remote`) so Upload → R2 → D1 → Admin Approval → Donor Swipe Deck works end-to-end.
2. **Phase 2 — Live Tokenized Stocks + 0x AllowanceHolder v2 Swap**
   - Upgrade `src/services/tokenizedStocks.ts` to index by `contract_address`, fetch corporate actions (`/corporate-actions`), check `paused_features` (`TRANSFER = 0`), and show Coinbase token icons.
   - Add `/api/stocks/quote` and `/api/stocks/price` in `workers/api.ts` using `env.ZERO_EX_API_KEY`.
   - Wire "Pay with Tokenized Stock" directly into `PaySheet.tsx` (with strict `issues.allowance.spender` approval).
3. **Phase 3 — Base Verify Integration**
   - Add SIWE verification helper on frontend + `/api/verify/social` in `workers/api.ts` calling `https://verify.base.dev/v1/base_verify_token`.
   - Add D1 migration `0005_base_verify.sql` (`verify_provider`, `verify_token_hash`, `verify_traits`) and render **Base Verified** badges in `UploadTab`, `AdminTab`, `SwipeCard`, and `AgentTab`.
4. **Phase 4 — Real Agentic Execution (Workers AI + GoodBurn Vault)**
   - Add `/api/agent/evaluate` in `workers/api.ts` using `env.AI` + corporate-action triggers.
   - Wire `AgentTab.tsx` to real `deposit()`, `payFromVault()`, and `payBatchFromVault()` on `GoodBurn.sol`, plus ERC-8021 Builder Code attribution.
5. **Phase 5 — Base Mainnet Launch & Stocks Maxxing Submission (Before Dec 12, 23:59 UTC)**
   - Deploy `GoodBurn.sol` to Base Mainnet (`8453`) with Base Mainnet USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`).
   - Set Cloudflare secrets (`ZERO_EX_API_KEY`, `BASE_VERIFY_SECRET_KEY`, `ADMIN_SECRET` / `ADMIN_WALLETS`, `GOODBURN_MAINNET_ADDRESS`).
   - Record 60–90s demo video, publish on X tagging `@buildonbase`, and submit the Stocks Maxxing form.

---

## 5. What I Need From You ("Ki Ki Lagbe")

- **Secrets / API Keys:**
  - `ZERO_EX_API_KEY` (0x Dashboard — required for live Base Mainnet Stock ↔ USDC swap quotes).
  - `BASE_VERIFY_SECRET_KEY` (Base Verify / CDP — required for live X/Coinbase verification; we can build a graceful fallback/mock if you don't have it yet).
  - `ADMIN_WALLETS` / `ADMIN_SECRET` (for `workers/api.ts` admin endpoints in production).
  - _(Optional)_ Builder Stack RPC URL (Alchemy / QuickNode Base Mainnet HTTP/WS URL).
- **Onchain Assets (for Mainnet launch):**
  - ~`0.003 ETH` on Base Mainnet (`8453`) to deploy `GoodBurn.sol`.
  - ~$5–$10 of Base `USDC` + fractional tokenized stock (`AAPLc` or `CRCLc`) to record live Mainnet txs for the demo video.
- **One-Time Cloudflare Setup:**
  - Confirm `goodburn-media` R2 bucket is created and run D1 migrations (`npx wrangler d1 migrations apply goodburn-db --remote`).
