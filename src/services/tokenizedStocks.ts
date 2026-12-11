/**
 * Base Tokenized Stocks (B20) Service
 * Implements Base Docs guidelines:
 *  - GET https://api.coinbase.com/v1/tokenized-stocks
 *  - GET https://api.coinbase.com/v1/tokenized-stocks/corporate-actions
 *  - Key strictly by contract_address (never mutable ticker alone)
 *  - Enforce paused_features check (0 = TRANSFER) & Chainlink NAV staleness bounds
 *  - 0x AllowanceHolder v2 quote proxy via /api/stocks/quote
 */

import { parseAbi, type Address, type Hex, type PublicClient } from 'viem'
import { BASE_MAINNET_ID, USDC_ADDRESS_BY_CHAIN } from '../contract'

export interface TokenizedStock {
  contract_address: string
  symbol: string
  name: string
  decimals: number
  icon_url?: string
  total_supply?: number
  isin?: string
  adgm_isin?: string
  multiplier: number
  paused_features?: number[]
  nav_price?: number
  nav_price_updated_at?: string
  description?: string
  first_mint_date?: string
  feed?: string
}

export interface CorporateAction {
  id: string
  contract_address: string
  symbol: string
  description: string
  status: 'CORPORATE_ACTION_STATUS_ANNOUNCED' | 'CORPORATE_ACTION_STATUS_APPLIED' | string
  announced_at?: string
  applied_at?: string
  multiplier_before?: number
  multiplier_after?: number
}

export interface ZeroExQuote {
  liquidityAvailable: boolean
  buyAmount: string
  minBuyAmount: string
  sellAmount?: string
  issues: {
    allowance: null | { spender: Address }
    balance: null | { actual: string; expected: string }
    simulationIncomplete: boolean
  }
  transaction?: {
    to: Address
    data: Hex
    value: string | null
  }
}

export const TOKENIZED_STOCKS_API = 'https://api.coinbase.com/v1/tokenized-stocks'
export const CORPORATE_ACTIONS_API = 'https://api.coinbase.com/v1/tokenized-stocks/corporate-actions'

/** B20 PausableFeature enum bit ordinals */
export const B20_PAUSABLE = {
  TRANSFER: 0,
  MINT: 1,
  BURN: 2,
  SEIZE: 3,
} as const

/** Curated Base Mainnet tokenized stocks + Chainlink NAV feeds from Base Docs */
export const FALLBACK_TOKENIZED_STOCKS: TokenizedStock[] = [
  {
    symbol: 'AAPLc',
    name: 'Apple Inc.',
    contract_address: '0xb200000000000000000000C2e324d24d7eEcd1fb',
    feed: '0x787f13dEa48Db0897CbCDD985de77809D837F988',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 230.0,
    description: 'Tokenized Apple Inc. (AAPL) equity on Base',
  },
  {
    symbol: 'AMZNc',
    name: 'Amazon.com Inc.',
    contract_address: '0xb200000000000000000000d9192b6B456483C2E8',
    feed: '0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 210.0,
    description: 'Tokenized Amazon.com Inc. (AMZN) equity on Base',
  },
  {
    symbol: 'CRCLc',
    name: 'Circle Internet Group Inc.',
    contract_address: '0xB20000000000000000000019f6E7C675b73C2e4D',
    feed: '0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 85.0,
    description: 'Tokenized Circle Internet Group Inc. (CRCL) equity on Base',
  },
  {
    symbol: 'GOOGLc',
    name: 'Alphabet Inc.',
    contract_address: '0xb2000000000000000000002D0BA3164cc74f58B7',
    feed: '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 175.0,
    description: 'Tokenized Alphabet Inc. (GOOGL) equity on Base',
  },
  {
    symbol: 'METAc',
    name: 'Meta Platforms Inc.',
    contract_address: '0xb2000000000000000000008bC8786B856E61707C',
    feed: '0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 590.0,
    description: 'Tokenized Meta Platforms Inc. (META) equity on Base',
  },
  {
    symbol: 'MSFTc',
    name: 'Microsoft Corporation',
    contract_address: '0xB200000000000000000000Ab99cFa739E253872B',
    feed: '0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 420.0,
    description: 'Tokenized Microsoft Corporation (MSFT) equity on Base',
  },
  {
    symbol: 'NVDAc',
    name: 'NVIDIA Corporation',
    contract_address: '0xb20000000000000000000078ee7ce2fE4908108C',
    feed: '0x04689a41629776563E6822F76f2e57D148d28513',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 140.0,
    description: 'Tokenized NVIDIA Corporation (NVDA) equity on Base',
  },
  {
    symbol: 'TSLAc',
    name: 'Tesla Inc.',
    contract_address: '0xb2000000000000000000001e800a7f5189430cD0',
    feed: '0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4',
    decimals: 18,
    multiplier: 1.0,
    nav_price: 350.0,
    description: 'Tokenized Tesla Inc. (TSLA) equity on Base',
  },
  {
    symbol: 'ANTc',
    name: 'Anthropic, PBC',
    contract_address: '0xb20000000000000000000016e38FD364d271Ba28',
    feed: '0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA',
    decimals: 18,
    multiplier: 1.0,
    description: 'Tokenized Anthropic, PBC equity on Base',
  },
]

export async function fetchTokenizedStocks(includeZeroSupply = false): Promise<TokenizedStock[]> {
  try {
    const res = await fetch(`${TOKENIZED_STOCKS_API}?include_zero_supply=${includeZeroSupply}&page_size=100`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json() as { tokens?: TokenizedStock[] }
    if (Array.isArray(data.tokens) && data.tokens.length > 0) {
      // Deduplicate by lowercase contract_address per B20 best practices
      const byAddress = new Map<string, TokenizedStock>()
      for (const token of data.tokens) {
        if (token.contract_address) {
          byAddress.set(token.contract_address.toLowerCase(), token)
        }
      }
      return Array.from(byAddress.values())
    }
    return FALLBACK_TOKENIZED_STOCKS
  } catch {
    return FALLBACK_TOKENIZED_STOCKS
  }
}

export async function fetchCorporateActions(ticker?: string): Promise<CorporateAction[]> {
  try {
    const qs = ticker ? `?ticker=${encodeURIComponent(ticker)}&page_size=25` : '?page_size=25'
    const res = await fetch(`${CORPORATE_ACTIONS_API}${qs}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return []
    const data = await res.json() as { corporate_actions?: CorporateAction[]; items?: CorporateAction[] }
    return data.corporate_actions ?? data.items ?? []
  } catch {
    return []
  }
}

export function isTransferPaused(stock: TokenizedStock): boolean {
  return Array.isArray(stock.paused_features) && stock.paused_features.includes(B20_PAUSABLE.TRANSFER)
}

export function isNavFresh(updatedAt?: string, maxAgeHours = 24): boolean {
  if (!updatedAt) return false
  const ageMs = Date.now() - new Date(updatedAt).getTime()
  return ageMs >= 0 && ageMs <= maxAgeHours * 3600 * 1000
}

export function tokensToShares(tokenUnits: number, multiplier = 1): number {
  return tokenUnits * (multiplier > 0 ? multiplier : 1)
}

export function getStockIconUrl(stock: TokenizedStock): string {
  return stock.icon_url || `${TOKENIZED_STOCKS_API}/images/${encodeURIComponent(stock.symbol)}.png`
}

export async function fetchStockSwapQuote(params: {
  sellToken: string
  buyToken: string
  sellAmount: string
  taker: string
  slippageBps?: number
}): Promise<{ ok: true; quote: ZeroExQuote } | { ok: false; error: string; configured?: boolean }> {
  try {
    const qs = new URLSearchParams({
      sellToken: params.sellToken,
      buyToken: params.buyToken,
      sellAmount: params.sellAmount,
      taker: params.taker,
      slippageBps: String(params.slippageBps ?? 50),
    })
    const res = await fetch(`/api/stocks/quote?${qs.toString()}`)
    const body = await res.json().catch(() => ({})) as ZeroExQuote & { error?: string; configured?: boolean }
    if (!res.ok) {
      return { ok: false, error: body.error || `0x quote error (HTTP ${res.status})`, configured: body.configured }
    }
    return { ok: true, quote: body }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Swap quote request failed' }
  }
}

const ERC20_APPROVE_ABI = parseAbi(['function approve(address spender, uint256 amount) returns (bool)'])

export async function executeZeroExSwap(params: {
  sellToken: `0x${string}`
  sellSymbol: string
  buyToken?: `0x${string}`
  buySymbol?: string
  sellAmount: string
  taker: `0x${string}`
  slippageBps?: number
  publicClient?: PublicClient
  writeContractAsync: (args: {
    address: `0x${string}`
    abi: typeof ERC20_APPROVE_ABI
    functionName: 'approve'
    args: [`0x${string}`, bigint]
  }) => Promise<`0x${string}`>
  sendTransactionAsync: (args: {
    to: `0x${string}`
    data: `0x${string}`
    value: bigint
  }) => Promise<`0x${string}`>
  onStatus?: (msg: string) => void
}): Promise<{ txHash: `0x${string}`; buyAmount: string }> {
  const buyToken = params.buyToken ?? USDC_ADDRESS_BY_CHAIN[BASE_MAINNET_ID]
  const buySymbol = params.buySymbol ?? 'USDC'
  params.onStatus?.('Fetching 0x AllowanceHolder v2 quote…')
  let q = await fetchStockSwapQuote({
    sellToken: params.sellToken,
    buyToken,
    sellAmount: params.sellAmount,
    taker: params.taker,
    slippageBps: params.slippageBps ?? 100,
  })
  if (!q.ok) throw new Error(q.error)
  if (!q.quote.liquidityAvailable) {
    throw new Error(`No Base 0x route currently available for ${params.sellSymbol} → ${buySymbol}`)
  }
  if (q.quote.issues.balance) {
    throw new Error(`Insufficient ${params.sellSymbol} balance in wallet`)
  }
  if (q.quote.issues.allowance && params.publicClient) {
    params.onStatus?.(`Approving ${params.sellSymbol} for 0x AllowanceHolder…`)
    const approveTx = await params.writeContractAsync({
      address: params.sellToken,
      abi: ERC20_APPROVE_ABI,
      functionName: 'approve',
      args: [q.quote.issues.allowance.spender, BigInt(params.sellAmount)],
    })
    await params.publicClient.waitForTransactionReceipt({ hash: approveTx })
    params.onStatus?.('Refreshing 0x firm quote after approval…')
    q = await fetchStockSwapQuote({
      sellToken: params.sellToken,
      buyToken,
      sellAmount: params.sellAmount,
      taker: params.taker,
      slippageBps: params.slippageBps ?? 100,
    })
    if (!q.ok) throw new Error(q.error)
  }
  if (q.quote.issues.allowance) throw new Error('Token allowance is still insufficient after approval')
  if (q.quote.issues.simulationIncomplete) throw new Error('0x could not complete route simulation')
  if (!q.quote.transaction) throw new Error('0x quote did not include executable transaction data')

  params.onStatus?.(`Swapping ${params.sellSymbol} → ${buySymbol} on Base…`)
  const txHash = await params.sendTransactionAsync({
    to: q.quote.transaction.to,
    data: q.quote.transaction.data,
    value: BigInt(q.quote.transaction.value ?? '0'),
  })
  if (params.publicClient) {
    await params.publicClient.waitForTransactionReceipt({ hash: txHash })
  }
  return { txHash, buyAmount: q.quote.buyAmount }
}

export const executeZeroExSwapToUsdc = executeZeroExSwap
