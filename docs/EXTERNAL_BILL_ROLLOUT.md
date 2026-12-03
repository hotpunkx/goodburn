# External bill rollout

This branch preserves the existing v2 testnet contract and its open bills. External requests use a separate v3 contract only after an admin publishes them with a wallet transaction. The temporary treasury provided for bills with an external payment link is `0x11039A5A31c2e1423bA926167303618fe996C69d`. Requests without a bill are deferred.

## Arc Testnet deployment

- v3 contract: `0xF526a83895d111701d44F9fD2dEafB25Bf1530c0` ([explorer](https://explorer.testnet.arc.io/address/0xF526a83895d111701d44F9fD2dEafB25Bf1530c0)).
- Deployment transaction: `0xaaaccc1b9839a6ceee0a7113b8528f49a4e4f3c4482cd351bab4dcf33eac5bcf`; treasury setup: `0x69730f3b7bf6aac6ff715120533f89736357822923b39b3303105809dead70b5`. Both succeeded.
- On-chain reads confirmed owner and manual treasury `0x11039A5A31c2e1423bA926167303618fe996C69d`, `manualFeeBps() = 0`, and USDC `0x3600000000000000000000000000000000000000`.
- Production Cloudflare Worker has `GOODBURN_EXTERNAL_TESTNET_ADDRESS`; the variable deployment was Ready at 100%. The v2 address remains configured. Production D1 migration and both admin secrets are configured.
- A real external request, admin publication, approval, and donor payment still need live verification.

To deploy without a private key in the CLI, use `contracts/script/DeployExternalBillsBrowser.s.sol` with `DEPLOYER_ADDRESS` and `--sender` set to the same public wallet. Simulate first; then run with `--broadcast --browser --slow` and review both Arc Testnet wallet transactions at `http://127.0.0.1:9545`.

## Before deploying the Worker

1. From a wallet you control, deploy only `contracts/script/DeployExternalBills.s.sol` to Arc Testnet. The script reads `PRIVATE_KEY` from your **local environment**; never paste a key into chat, Git, or a Cloudflare variable. It deploys `GoodBurn` with zero fee and sets `manualTreasury` to the address above. Record the new contract address and owner address. The existing v2 contract remains at `0x628132116771354caab1d2c4385150a1c66ce15b`.
2. Read `owner()`, `manualTreasury()`, `manualFeeBps()`, and `usdc()` from the deployed contract. Expected treasury is the address above, manual fee is `0`, and USDC is `0x3600000000000000000000000000000000000000`.
3. Apply `server/migrations/0002_request_contract.sql` **once** to the existing `goodburn-db` D1 database using credentials for the Cloudflare account that owns database `53c1e94f-2fc1-4c14-bd42-3152a84aa98d`. Back up/inspect schema first. The Wrangler login on this machine was previously for a different account; do not run remote commands with it until the account is corrected. This migration adds a nullable contract address and a unique contract/bill index; it does not overwrite requests.
4. Add `GOODBURN_EXTERNAL_TESTNET_ADDRESS` with the verified v3 address to `wrangler.jsonc` `vars`. Keep the existing `BILLSWIPE_TESTNET_ADDRESS` unchanged. Configure `ADMIN_SECRET` and `ADMIN_JWT_SECRET` as Worker secrets in the owning Cloudflare account if absent. Do not commit secret values.
5. Deploy the reviewed Worker and React build. Confirm `/api/health` returns `ok`, admin sign-in succeeds, and a real external form submission appears once in the D1 admin queue as `pending_review` while staying absent from public `/api/requests`.
6. Connect an admin wallet on Arc Testnet. On a pending external request click **Publish on Arc**, confirm the transaction, then click **Approve**. The Worker verifies contract, amount, requester, treasury, metadata request ID, deadline, and `isExternalBill` before linking it. The approved request should appear once in the donor deck, while all four preexisting v2 bills remain available.
7. Pay with a separate donor wallet. Confirm USDC reaches treasury on Arc, `/api/requests/{id}/pay` records the verified receipt, and the card disappears. After paying the external link manually, enter a receipt URL or reference in the admin board and select **Mark Paid & Verify**.

The Worker never holds a deployer or admin private key. It fails closed when the v3 contract address or treasury is missing or mismatched. Production cannot be marked verified until steps 1–7 are observed on the live account.

The `codex/backend-flow` branch Preview uses separate `goodburn-preview-db` and `goodburn-media-preview` resources. Initialize the new Preview D1 with `server/schema.sql` before testing Preview API routes; do not point its bindings at production data.
