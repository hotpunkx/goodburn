# GoodBurn Whitepaper

**Autonomous Stock-Powered Micro-Philanthropy & Real-World Bill Settlement on Base**

* **Version:** 2.0 (Base Mainnet Edition)
* **Date:** December 2026
* **Live Application:** [https://goodburn.hotpunkx.workers.dev](https://goodburn.hotpunkx.workers.dev)
* **Primary Network:** Base Mainnet (Chain ID `8453`) · Fallback/Staging: Base Sepolia (`84532`)
* **Smart Contract (`GoodBurn.sol`):** [`0x27ef62de23e9Be6548b9F928E519646DD6ebF608`](https://basescan.org/address/0x27ef62de23e9Be6548b9F928E519646DD6ebF608) (Source Verified — Exact Match on BaseScan)
* **ERC-8021 Base Builder Code:** `bc_atnafy3`

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement](#2-problem-statement)
3. [The GoodBurn Solution](#3-the-goodburn-solution)
4. [System Architecture](#4-system-architecture)
5. [Smart Contract Specification (`GoodBurn.sol`)](#5-smart-contract-specification-goodburnsol)
6. [Tokenized Stocks (B20) & Auto-Trade Settlement Engine](#6-tokenized-stocks-b20--auto-trade-settlement-engine)
7. [Agentic Stock Finance: Workers AI & Donor Vaults](#7-agentic-stock-finance-workers-ai--donor-vaults)
8. [Flexible Payout Preferences: Any vs. Chosen Asset](#8-flexible-payout-preferences-any-vs-chosen-asset)
9. [Cloudflare Edge Backend, D1 Indexing & Media Storage](#9-cloudflare-edge-backend-d1-indexing--media-storage)
10. [Security Model, Guardrails & Anti-Abuse](#10-security-model-guardrails--anti-abuse)
11. [Deployment & Verification Registry](#11-deployment--verification-registry)
12. [Roadmap](#12-roadmap)

---

## 1. Executive Summary

Millions of people face immediate, concrete financial obligations—rent, medical copays, groceries, utilities, and education expenses—while onchain capital increasingly sits in yield-bearing stablecoins and **tokenized public equities** on Base. Traditional charitable platforms suffer from slow settlement, opaque custodial intermediaries, high platform fees, and rigid payment rails that cannot accept equities or execute autonomous underwriting.

**GoodBurn** bridges real-world bill relief with **Agentic Stock Finance on Base**. Requesters submit verified real-world bills with a concise 280-character pitch and optional supporting media. Donors—human benefactors or autonomous AI agents—browse a swipe-based discovery deck or configure an AI-underwritten **Donor Vault**, settling bills in **Base USDC** or **Coinbase B20 Tokenized Stocks** (`AAPLc`, `CRCLc`, `NVDAc`, `MSFTc`, `TSLAc`, `AMZNc`, `GOOGLc`, `METAc`, `ANTc`).

When a requester specifies a preferred asset (**Any** vs. **Chosen**), GoodBurn automatically routes the settlement: direct 1-click transfer when assets match or `Any` is accepted, or real-time **0x AllowanceHolder v2** execution to convert the donor's stock or USDC into the requester's chosen asset. Every onchain transaction carries GoodBurn's official **ERC-8021 Base Builder Code (`bc_atnafy3`)**.

---

## 2. Problem Statement

1. **Idle Onchain Equity & Friction in Real-World Giving:** Holders of tokenized equities on Base (`AAPLc`, `NVDAc`, `CRCLc`, etc.) cannot easily deploy small, fractional stock surpluses (e.g., `$20` of `AAPLc`) to pay someone else's real-world bill without manually exiting positions, bridging, or using centralized off-ramps.
2. **Custodial Opacity & Overhead:** Conventional crowdfunding and relief platforms hold funds in custodial accounts, take multi-day settlement windows, and charge high administrative fees.
3. **Requester-Donor Asset Mismatch:** A donor may want to donate `$20` in tokenized Apple stock, while a requester may specifically need `USDC` to pay rent—or vice versa, a requester may want to receive tokenized equities directly.
4. **Lack of Guardrailed Agentic Execution:** Existing AI donation or treasury bots lack hard onchain/offchain constraints—such as protected **Reserve Floors**, **B20 transfer-pause checks**, **category exclusions**, and **human/admin verification gates**—before moving capital.

---

## 3. The GoodBurn Solution

GoodBurn combines four core pillars on Base Mainnet (`8453`):

* **Direct, Zero-Custody & Vault-Enabled Settlement:** Direct bill payments (`payBill` and `contribute`) route USDC straight from payer to `bill.payoutAddress` with **0% default protocol fee** (`feeBps = 0`), while the built-in **Donor Vault** (`deposit`, `withdraw`, `payFromVault`, `payBatchFromVault`) enables pre-funded, batch-settled agentic philanthropy.
* **Tokenized Stock Payments (Coinbase B20 + 0x v2):** Donors can fund bills or top up their Donor Vault using any supported Coinbase B20 tokenized equity, with automatic `paused_features` (`TRANSFER`) checks, Chainlink NAV staleness awareness, and live **0x AllowanceHolder v2** execution.
* **Any vs. Chosen Payout Routing:** Requesters choose whether to accept **Any** asset (USDC or any B20 stock sent directly) or a **Chosen** asset (`USDC` or a specific stock like `CRCLc`), triggering automatic 0x conversion when donor and requester assets differ.
* **Cloudflare Edge + Workers AI Governance:** Every request is stored in **Cloudflare D1**, media receipts live in **Cloudflare R2**, **Workers AI** scores and ranks open bills deterministically under strict mandate guardrails, and an **Admin Review** gate ensures only verified bills appear in the donor deck.

---

## 4. System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 18 + Vite + wagmi v2 + viem v2)"]
        UP["UploadTab (Requester: Any vs Chosen)"]
        SW["SwipeTab & PaySheet (Donor: USDC or B20 Stock)"]
        AG["AgentTab (Workers AI + Mandate + Donor Vault)"]
        AD["AdminTab (Wallet-Auth Review & Approval)"]
    end

    subgraph Edge["Cloudflare Workers Edge (workers/api.ts)"]
        D1[("Cloudflare D1 (goodburn-db)")]
        R2[("Cloudflare R2 (goodburn-media)")]
        AI["Workers AI (env.AI Underwriting)"]
        CRON["Cron Sync (*/2 * * * *)"]
        OXPROXY["0x v2 Proxy (/api/stocks/quote)"]
    end

    subgraph Base["Base Mainnet (Chain ID 8453)"]
        SC["GoodBurn.sol (0x27ef...bF608)"]
        USDC["Base USDC (0x8335...2913)"]
        B20["Coinbase B20 Stocks (AAPLc, CRCLc, NVDAc...)"]
        OX["0x AllowanceHolder v2 Settler"]
    end

    UP -->|"Bill Metadata + Image"| R2
    UP -->|"createBill() + ERC-8021 bc_atnafy3"| SC
    UP -->|"POST /api/requests + PATCH /onchain"| D1
    AD -->|"Signed Admin Approval"| D1
    CRON -->|"Sync BillCreated / BillPaid Logs"| D1
    AG -->|"Evaluate Verified Bills"| AI
    SW -->|"Quote Stock Swap"| OXPROXY
    AG -->|"Fund Vault from Stock"| OXPROXY
    OXPROXY --> OX
    OX -->|"Swapped USDC / Chosen Stock"| SC
    SW -->|"payBill / contribute / Direct B20 Transfer"| Base
    AG -->|"payBatchFromVault()"| SC
```

---

## 5. Smart Contract Specification (`GoodBurn.sol`)

`GoodBurn.sol` is compiled with **Solidity `0.8.28`** (`evm_version = "cancun"`, `optimizer_runs = 200`, `via_ir = true`) using **OpenZeppelin Contracts `5.6.1`** (`Ownable2Step`, `ReentrancyGuard`, `Pausable`, `SafeERC20`).

### 5.1 Core Constants & Guardrails

| Constant / Parameter | Value | Purpose |
| :--- | :--- | :--- |
| `MAX_OPEN_BILLS` | `5` | Maximum concurrent open bills per requester address (anti-spam) |
| `MAX_FEE_BPS` | `1000` (`10.00%`) | Hard protocol fee ceiling; live `feeBps` defaults to `0` (`0%`) |
| `manualFeeBps` | `1000` (`10.00%`) | Default fee for externally fulfilled off-chain bills |
| `MAX_BATCH_SIZE` | `20` | Maximum bills settled in a single `payBatch` / `payBatchFromVault` call |
| `renounceOwnership()` | Blocked while paused | Prevents accidental permanent admin lock when contract is paused |

### 5.2 Key Contract Capabilities

* **Bill Lifecycle:** `createBill(amount, metadataURI, deadline, payoutAddress)`, `cancelBill(id)` (only when `funded == 0`), `markExpired(id)`, and `passBill(id)`.
* **Direct & Split Funding:** `payBill(id, txNote)` settles the exact remaining balance (`bill.amount - bill.funded`); `contribute(id, amount, txNote)` enables partial crowd-funding. **Self-pay** (`msg.sender == bill.requester`) and **overpay** are strictly reverted (`SelfPayNotAllowed`, `OverpayNotAllowed`).
* **Onchain Donor Vault:**
  * `deposit(amount)` & `withdraw(amount)` manage `donorBalance[msg.sender]` and `totalVaultBalance`.
  * `payFromVault(id, amount, txNote)` and `payBatchFromVault(ids[], txNote)` settle approved bills directly from the donor's vault balance without repeated ERC-20 approvals.
* **Agentic & Protocol Extensions:**
  * `trustedAgents` + `payBillFor(donor, id, txNote)` allow authorized agent signers to execute settlements within pre-approved allowances.
  * `trustedPaymasters` and `trustedEscrows` support gasless requester onboarding and escrow-backed external bill fulfillment.
  * `preferredPayoutToken[id]` + `setPreferredPayoutToken(id, token)` allow requesters to declare a preferred Base B20 Tokenized Stock onchain.

### 5.3 Test Coverage

The Foundry suite (`contracts/test/GoodBurn.*.t.sol`) covers unit, fuzz, and invariant tests across **7 test suites (100 tests)**.

---

## 6. Tokenized Stocks (B20) & Auto-Trade Settlement Engine

GoodBurn integrates Coinbase's **B20 (`IB20Asset`)** tokenized equities on Base Mainnet (`8453`) via `src/services/tokenizedStocks.ts` and `src/components/StockLogo.tsx`:

### 6.1 Supported Base Mainnet Tokenized Equities

| Symbol | Equity | Base Mainnet Contract (`contract_address`) |
| :--- | :--- | :--- |
| `AAPLc` | Apple Inc. | `0xb2000000000000000000009064352815dD5508F9` |
| `AMZNc` | Amazon.com, Inc. | `0xb200000000000000000000d9C21a0D6412EeC3E0` |
| `CRCLc` | Circle Internet Group | `0xb2000000000000000000001e341016270e9bC848` |
| `GOOGLc` | Alphabet Inc. | `0xb200000000000000000000B3796191D6bFE9f607` |
| `METAc` | Meta Platforms Inc. | `0xb200000000000000000000b318C7a4E1c475f9C3` |
| `MSFTc` | Microsoft Corporation | `0xB200000000000000000000Ab99cFa739E253872B` |
| `NVDAc` | NVIDIA Corporation | `0xb20000000000000000000078ee7ce2fE4908108C` |
| `TSLAc` | Tesla Inc. | `0xb2000000000000000000001e800a7f5189430cD0` |
| `ANTc` | Anthropic, PBC | `0xb20000000000000000000016e38FD364d271Ba28` |

### 6.2 Mandatory B20 Engineering & Safety Rules

1. **Address-Keyed Registry:** Stocks are keyed strictly by lowercase `contract_address` rather than mutable ticker symbols.
2. **Transfer-Pause Protection:** Before quoting or signing, `isTransferPaused(stock)` inspects `paused_features` for bit `0` (`TRANSFER`). Paused equities are disabled in both `AgentTab` and `PaySheet`.
3. **Chainlink NAV Reference vs. 0x Execution:** `nav_price` and `nav_price_updated_at` are surfaced as reference indicators (`NAV Live` / `NAV Ref`), while all swaps execute against live **0x AllowanceHolder v2** firm quotes (`/api/stocks/quote`, `chainId=8453`, `0x-version: v2`).
4. **Scoped Allowances:** Token approvals are granted strictly to `issues.allowance.spender` returned by 0x, followed by a mandatory post-approval firm re-quote and `simulationIncomplete` check before transaction submission.
5. **Official Visual Identity:** Every stock reference renders its official Coinbase PNG icon (`/v1/tokenized-stocks/images/{symbol}.png`) via `<StockLogo />` with an automatic monogram fallback.

---

## 7. Agentic Stock Finance: Workers AI & Donor Vaults

The **Agent Command Center** (`src/components/AgentTab.tsx` + `src/services/billAgent.ts`) implements an auditable, guardrail-enforced **Research → Mandate → Stock-to-Vault → Batch Settlement** loop:

1. **Stock Signals & Corporate Actions Monitor:** Fetches live B20 metadata and `/v1/tokenized-stocks/corporate-actions` so donors see active equity prices, multipliers, and dividend/split events.
2. **Stock-to-Vault Funding (`Fund via {Symbol} (0x)`):** Donors can convert any selected B20 stock surplus directly into Base USDC via `executeZeroExSwap()` and deposit it into `GoodBurn.sol`'s Donor Vault in one guided flow.
3. **Deterministic Workers AI Underwriting (`/api/agent/evaluate`):**
   * Evaluates un-scored, admin-verified open bills in deterministic priority order (verified first, smallest remaining amount first—no random selection).
   * Combines D1 verification status, Base Verify social attributes, pitch clarity, and per-bill caps with **Cloudflare Workers AI (`env.AI`)** reasoning, ranking candidates by score.
4. **Hard Mandate Guardrails (Non-Overridable Constraints):**
   * **Vault Reserve Floor (`reserveFloor`):** Protects a user-defined minimum USDC reserve (default `$10`). Both the AI evaluator and `handleExecuteApprovedBatch()` refuse any settlement that would drop the vault below `reserveFloor`, displaying **Protected Reserve** vs. **Spendable Surplus**.
   * **Per-Bill & Daily Caps (`maxPerBill`, `dailyBudget`):** Blocks bills exceeding single-bill or daily limits.
   * **Category Inclusion & Exclusion:** Donors can focus on a specific category or exclude a category entirely.
   * **B20 Transfer Safety Gate:** Blocks stock-funded execution if the selected B20 equity has `TRANSFER` paused.

---

## 8. Flexible Payout Preferences: Any vs. Chosen Asset

To solve requester-donor asset mismatch without forcing a contract redeployment, GoodBurn supports per-bill payout preferences (`server/migrations/0006_payout_preference.sql`):

```mermaid
flowchart LR
    REQ["Requester (UploadTab)"] -->|"Picks Receive Mode"| PREF{"Any vs Chosen"}
    PREF -->|"Any (USDC or Stock)"| ANY["Direct Transfer / payBill (No Swap)"]
    PREF -->|"Chosen: USDC"| TO_USDC["Donor Stock -> 0x Swap -> GoodBurn.payBill()"]
    PREF -->|"Chosen: Stock X (e.g. CRCLc)"| CHECK{"Donor Asset == Stock X?"}
    CHECK -->|"Yes"| DIRECT_X["1-Click ERC-20 Transfer of Stock X"]
    CHECK -->|"No (USDC or Stock Y)"| SWAP_X["0x Auto-Trade -> ERC-20 Transfer of Stock X"]
```

* **Backend Verification (`POST /api/requests/:id/pay`):**
  * For USDC settlements through `GoodBurn.sol`, `verifyPaymentReceiptLogs()` verifies `BillPaid` / `BillContribution` events on-chain.
  * For direct or auto-traded B20 stock settlements to `bill.payoutAddress`, `verifyErc20TransferLog()` verifies the ERC-20 `Transfer(from, payoutAddress, value)` log directly against Base Mainnet RPC and prevents `tx_hash + log_index` replay via `request_payment_events`.

---

## 9. Cloudflare Edge Backend, D1 Indexing & Media Storage

GoodBurn runs as a unified full-stack application on **Cloudflare Workers** (`workers/api.ts`, `wrangler.jsonc`):

* **Workers Static Assets:** Serves the React + Vite SPA from `./dist`, routing `/api/*` to the Worker first.
* **Cloudflare D1 (`goodburn-db`):** Stores `requests`, `indexed_bills`, `indexed_activity`, `indexer_state`, `request_payment_events`, `media_objects`, and `profiles` across 6 versioned SQL migrations (`0001`–`0006`).
* **Cloudflare R2 (`goodburn-media`):** Stores uploaded bill receipt/proof images (up to 5 MB; JPEG, PNG, WebP, GIF) with magic-byte validation (`matchesImageType`).
* **Cron On-Chain Sync (`*/2 * * * *`):** Synchronizes `BillCreated` and `BillPaid` events from Base Mainnet (`8453`) and Base Sepolia (`84532`) into D1 within Base public RPC block-range limits (`190`-block windows), plus automatic RPC-lag retry during `PATCH /api/requests/:id/onchain`.
* **Rate Limiting (`ABUSE_LIMIT`):** Enforces Worker-level rate limits (`12 requests / 60s`) and keeps sensitive keys (`ZERO_EX_API_KEY`, `ADMIN_JWT_SECRET`, `ADMIN_SECRET`, `ADMIN_WALLETS`) strictly in Cloudflare Worker Secrets.

---

## 10. Security Model, Guardrails & Anti-Abuse

* **Non-Custodial Core + Isolated Vault Accounting:** Direct payments never touch contract storage; vault deposits are tracked strictly per `donorBalance[address]` and `totalVaultBalance` under `ReentrancyGuard`.
* **2-Step Admin Ownership (`Ownable2Step`):** Prevents accidental ownership transfer; `renounceOwnership()` is blocked while `paused()`.
* **Strict Admin Moderation Gate:** Newly created bills remain hidden (`pending_review`) until both (1) on-chain confirmation is verified in D1 (`onchain_bill_id` + `tx_hash`) and (2) an authorized admin wallet (`ADMIN_WALLETS`) signs approval.
* **Replay & Double-Spend Protection:** Payment confirmations enforce unique `(chain_id, tx_hash, log_index)` keys in `request_payment_events`.
* **Client-Side Key Isolation:** All `0x` API keys and admin signing secrets remain server-side in Cloudflare Worker secrets—never bundled into the frontend.

---

## 11. Deployment & Verification Registry

| Component | Network / Platform | Identifier / Endpoint |
| :--- | :--- | :--- |
| **GoodBurn Smart Contract** | Base Mainnet (`8453`) | `0x27ef62de23e9Be6548b9F928E519646DD6ebF608` |
| **Base Mainnet USDC** | Base Mainnet (`8453`) | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| **GoodBurn Smart Contract** | Base Sepolia (`84532`) | `0x27ef62de23e9Be6548b9F928E519646DD6ebF608` |
| **Live Web App & API** | Cloudflare Workers | `https://goodburn.hotpunkx.workers.dev` |
| **D1 Database** | Cloudflare D1 | `goodburn-db` (`012de50b-f53f-4ce3-b193-ddd35fa93e8d`) |
| **R2 Media Bucket** | Cloudflare R2 | `goodburn-media` |
| **ERC-8021 Builder Code** | Base (`base.dev`) | `bc_atnafy3` |

---

## 12. Roadmap

1. **Autonomous Cron Settlement (`trustedAgents`):** Enable signed backend Worker execution via `GoodBurn.payBillFor()` so pre-authorized Donor Vaults can settle top-scoring bills on a schedule without manual batch clicks.
2. **Base Smart Wallet Passkeys & Spend Permissions:** Integrate `coinbaseWallet` (`smartWalletOnly`) and Base Spend Permissions for seedless FaceID/TouchID onboarding and gas-sponsored micro-giving.
3. **Base Earn Yield Routing:** Route idle Donor Vault USDC into synchronous Base Earn vaults (e.g., Morpho `steakUSDC`) so donors can **"Burn Yield, Not Principal"**—automatically donating accrued APY to verified bills.
4. **Dedicated Production RPC Streams:** Upgrade from public HTTP polling to WebSocket `newHeads` / CDP Node streams for sub-second confirmation indexing.
