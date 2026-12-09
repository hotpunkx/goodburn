/**
 * Base Verify (Social & Attribute Verification) Frontend Service
 * Builds an EIP-4361 SIWE message with Base Verify resource URNs and
 * verifies via Cloudflare Worker POST /api/verify/social.
 */

export type BaseVerifyProvider = 'x' | 'coinbase' | 'coinbase_one' | 'instagram' | 'tiktok'

export interface BaseVerifyResult {
  verified: boolean
  provider?: BaseVerifyProvider
  traits?: string
  tokenHash?: string | null
  redirectUrl?: string
  error?: string
  configured?: boolean
}

export function buildBaseVerifySiweMessage(params: {
  address: string
  provider: BaseVerifyProvider
  action?: string
  minFollowers?: number
  chainId?: number
}): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://goodburn.pages.dev'
  const domain = typeof window !== 'undefined' ? window.location.hostname : 'goodburn.pages.dev'
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')
  const issuedAt = new Date().toISOString()
  const expirationTime = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString()
  const action = params.action || 'submit_bill'

  const resources = [
    `urn:verify:provider:${params.provider}`,
    ...(params.provider === 'x' ? ['urn:verify:provider:x:verified:eq:true'] : []),
    ...(params.provider === 'x' && params.minFollowers ? [`urn:verify:provider:x:followers:gte:${params.minFollowers}`] : []),
    `urn:verify:action:${action}`,
  ]

  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    params.address,
    '',
    `Verify your ${params.provider} account for GoodBurn on Base`,
    '',
    `URI: ${origin}`,
    'Version: 1',
    `Chain ID: ${params.chainId ?? 8453}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expirationTime}`,
    'Resources:',
    ...resources.map(r => `- ${r}`),
  ].join('\n')
}

export async function verifySocialAccountWithWorker(params: {
  address: string
  provider: BaseVerifyProvider
  message: string
  signature: string
  traits?: string
}): Promise<BaseVerifyResult> {
  try {
    const res = await fetch('/api/verify/social', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })
    const data = await res.json().catch(() => ({})) as BaseVerifyResult
    if (!res.ok) {
      return {
        verified: false,
        error: data.error || `Base Verify error (HTTP ${res.status})`,
        redirectUrl: data.redirectUrl,
        configured: data.configured,
      }
    }
    return data
  } catch (err) {
    return {
      verified: false,
      error: err instanceof Error ? err.message : 'Base Verify request failed',
    }
  }
}
