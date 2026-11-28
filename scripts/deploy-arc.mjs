/**
 * Deploy BillSwipe (and optionally GoodBurnEscrow) to Arc Testnet or Arc Mainnet using viem.
 *
 * Usage:
 *   node scripts/deploy-arc.mjs --network testnet
 *   node scripts/deploy-arc.mjs --network mainnet
 *   node scripts/deploy-arc.mjs --network testnet --escrow
 *
 * Env vars (.env or shell):
 *   DEPLOYER_PRIVATE_KEY=0x...
 *   FEE_BPS=0                  (optional, default 0)
 *   FEE_RECIPIENT=0x...        (optional, defaults to deployer)
 */

import fs from 'node:fs'
import path from 'node:path'
import { createPublicClient, createWalletClient, http, formatUnits } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const USDC_ADDRESS = '0x3600000000000000000000000000000000000000'

const CHAINS = {
  testnet: {
    id: 5042002,
    name: 'Arc Testnet',
    rpc: 'https://rpc.testnet.arc.io',
    explorer: 'https://explorer.testnet.arc.io',
  },
  mainnet: {
    id: 5042,
    name: 'Arc Mainnet',
    rpc: 'https://rpc.mainnet.arc.io',
    explorer: 'https://explorer.arc.io',
  },
}

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(envPath)) return
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

function loadArtifact(contractPath) {
  const full = path.resolve(process.cwd(), 'contracts', 'out', contractPath)
  if (!fs.existsSync(full)) {
    throw new Error(`Compiled artifact not found at ${full}. Run "forge build" first.`)
  }
  const json = JSON.parse(fs.readFileSync(full, 'utf-8'))
  const bytecode = json.bytecode?.object ?? json.bytecode
  if (!bytecode || !bytecode.startsWith('0x')) {
    throw new Error(`Invalid bytecode in ${full}`)
  }
  return { abi: json.abi, bytecode }
}

async function main() {
  loadDotEnv()

  const args = process.argv.slice(2)
  const netIdx = args.indexOf('--network')
  const networkKey = netIdx >= 0 ? args[netIdx + 1] : 'testnet'
  const deployEscrow = args.includes('--escrow')

  const chainCfg = CHAINS[networkKey]
  if (!chainCfg) {
    console.error('Invalid --network. Use "testnet" or "mainnet".')
    process.exit(1)
  }

  const pk = process.env.DEPLOYER_PRIVATE_KEY
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    console.error('Missing or invalid DEPLOYER_PRIVATE_KEY in environment / .env')
    process.exit(1)
  }

  const account = privateKeyToAccount(pk)
  const chain = {
    id: chainCfg.id,
    name: chainCfg.name,
    nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
    rpcUrls: { default: { http: [chainCfg.rpc] } },
  }

  const publicClient = createPublicClient({ chain, transport: http(chainCfg.rpc) })
  const walletClient = createWalletClient({ account, chain, transport: http(chainCfg.rpc) })

  const bal = await publicClient.getBalance({ address: account.address })
  console.log(`\nDeploying to ${chainCfg.name} (chainId ${chainCfg.id})`)
  console.log(`Deployer: ${account.address}`)
  console.log(`Gas balance: ${formatUnits(bal, 18)} USDC`)

  if (bal === 0n) {
    console.error('Deployer has 0 gas balance. Fund the wallet with USDC on Arc first.')
    process.exit(1)
  }

  const feeBps = BigInt(process.env.FEE_BPS || '0')
  const feeRecipient = process.env.FEE_RECIPIENT || account.address

  // 1. Deploy BillSwipe
  const billSwipe = loadArtifact('BillSwipe.sol/BillSwipe.json')
  console.log('\n[1/1] Deploying BillSwipe...')
  const hash = await walletClient.deployContract({
    abi: billSwipe.abi,
    bytecode: billSwipe.bytecode,
    args: [USDC_ADDRESS, account.address, feeBps, feeRecipient],
  })
  console.log(`Tx sent: ${chainCfg.explorer}/tx/${hash}`)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  console.log(`BillSwipe deployed at: ${receipt.contractAddress}`)
  console.log(`Explorer: ${chainCfg.explorer}/address/${receipt.contractAddress}`)

  if (networkKey === 'mainnet') {
    console.log(`\nAdd to .env:\nVITE_BILLSWIPE_MAINNET_ADDRESS=${receipt.contractAddress}`)
  } else {
    console.log(`\nAdd to .env:\nVITE_BILLSWIPE_ADDRESS=${receipt.contractAddress}`)
  }

  // 2. Optionally deploy GoodBurnEscrow
  if (deployEscrow) {
    const escrow = loadArtifact('GoodBurnEscrow.sol/GoodBurnEscrow.json')
    console.log('\n[2/2] Deploying GoodBurnEscrow...')
    const eHash = await walletClient.deployContract({
      abi: escrow.abi,
      bytecode: escrow.bytecode,
      args: [account.address, USDC_ADDRESS, feeRecipient, feeRecipient],
    })
    console.log(`Tx sent: ${chainCfg.explorer}/tx/${eHash}`)
    const eReceipt = await publicClient.waitForTransactionReceipt({ hash: eHash })
    console.log(`GoodBurnEscrow deployed at: ${eReceipt.contractAddress}`)
    console.log(`Explorer: ${chainCfg.explorer}/address/${eReceipt.contractAddress}`)
  }
}

main().catch((err) => {
  console.error('Deploy failed:', err)
  process.exit(1)
})
