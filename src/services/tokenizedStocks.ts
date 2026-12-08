/**
 * Base Tokenized Stocks (B20) Service
 * Fetches live Coinbase-issued tokenized stocks on Base from:
 * https://api.coinbase.com/v1/tokenized-stocks
 */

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

export const TOKENIZED_STOCKS_API = 'https://api.coinbase.com/v1/tokenized-stocks'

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
    const res = await fetch(`${TOKENIZED_STOCKS_API}?include_zero_supply=${includeZeroSupply}&page_size=50`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (Array.isArray(data.tokens) && data.tokens.length > 0) {
      return data.tokens
    }
    return FALLBACK_TOKENIZED_STOCKS
  } catch {
    return FALLBACK_TOKENIZED_STOCKS
  }
}

export function isNavFresh(updatedAt?: string, maxAgeHours = 24): boolean {
  if (!updatedAt) return false
  const ageMs = Date.now() - new Date(updatedAt).getTime()
  return ageMs >= 0 && ageMs <= maxAgeHours * 3600 * 1000
}
