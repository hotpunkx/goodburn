# GoodBurn — Agentic Stock Finance on Base

**Upload real-world bills. Settle them with USDC or Coinbase B20 Tokenized Stocks — autonomously via Workers AI & onchain Donor Vaults on Base.**

- **Live App:** https://goodburn.hotpunkx.workers.dev
- **Base Mainnet (`8453`) Contract:** `0x27ef62de23e9Be6548b9F928E519646DD6ebF608` ([Verified on BaseScan](https://basescan.org/address/0x27ef62de23e9Be6548b9F928E519646DD6ebF608))
- **Base Sepolia (`84532`) Contract:** `0x27ef62de23e9Be6548b9F928E519646DD6ebF608` ([BaseScan Sepolia](https://sepolia.basescan.org/address/0x27ef62de23e9Be6548b9F928E519646DD6ebF608))
- **ERC-8021 Builder Code:** `bc_atnafy3`

---

## Agentic Stock Finance Capabilities

1. **Tokenized Stock-to-USDC Settlement (`PaySheet.tsx` + 0x AllowanceHolder v2)**
   - Donors can pay or contribute to any verified bill using **Coinbase B20 Tokenized Stocks** (`AAPLc`, `AMZNc`, `CRCLc`, `GOOGLc`, `METAc`, `MSFTc`, `NVDAc`, `TSLAc`, `ANTc`) on Base Mainnet (`8453`).
   - Checks `paused_features` (`TRANSFER = 0`) and Chainlink NAV staleness before quoting via `0x` AllowanceHolder v2 (`/api/stocks/quote`), swaps to Base USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`), and settles directly onchain.

2. **Autonomous Stock-Yield Agent & Onchain Donor Vault (`AgentTab.tsx`)**
   - **Stock-to-Vault Funding:** 1-click swap of B20 tokenized stock surplus into Base USDC and deposit into `GoodBurn.sol`'s onchain Donor Vault (`deposit()`).
   - **Mandate & Reserve Floor Guardrails:** Enforces a strict **Vault Reserve Floor** (minimum protected USDC balance), per-bill cap, daily spending cap, category inclusion/exclusion, and B20 `TRANSFER` pause safety checks. The agent refuses to queue or settle any batch that breaches the reserve floor.
   - **Workers AI Underwriting (`env.AI`):** Evaluates verified open bills deterministically (sorted by verification status and AI score) and settles approved batches in one transaction (`payBatchFromVault()`).

3. **Full-Stack Cloudflare Workers + D1 + R2 Backend**
   - **Cloudflare D1 (`goodburn-db`):** Stores bill requests, verification states, and onchain indexer state synced every 2 minutes via Cron (`*/2 * * * *`) for both Base Mainnet (`8453`) and Base Sepolia (`84532`).
   - **Cloudflare R2 (`goodburn-media`):** Stores uploaded bill receipts and proof images.
   - **Admin Review & Sync (`AdminTab.tsx`):** Wallet-authenticated admin approval flow before bills appear in the donor swipe deck.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Chains | Base Mainnet (`8453`) & Base Sepolia (`84532`) |
| Token | Base USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` / Sepolia `0x036CbD53842c5426634e7929541eC2318f3dCF7e`) |
| Smart Contract | Solidity 0.8.28, OpenZeppelin 5.6.1, Foundry (`GoodBurn.sol` — direct pay, contribute, Donor Vault, `trustedAgents`) |
| Tokenized Stocks | Coinbase B20 API (`/v1/tokenized-stocks` + `/corporate-actions`) + `0x` AllowanceHolder v2 |
| Attribution | ERC-8021 Base Builder Code (`bc_atnafy3`) wired globally via wagmi `dataSuffix` |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, wagmi v2, viem v2, ConnectKit |
| Backend | Cloudflare Workers, D1, R2, Workers AI, Rate Limiting, Cron Triggers |

---

## Build, Test & Deploy

```bash
# Typecheck & production build
npx tsc --noEmit && npm run build

# Foundry contract tests
forge test

# Deploy to Cloudflare Workers
npx wrangler deploy
```

### Required Cloudflare Worker Secrets
- `ADMIN_JWT_SECRET` — Admin session signing
- `ADMIN_SECRET` — Admin API secret
- `ADMIN_WALLETS` — Comma-separated admin wallet addresses
- `ZERO_EX_API_KEY` — 0x AllowanceHolder v2 API key for Base Mainnet (`8453`) swaps
