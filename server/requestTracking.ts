export async function hashTrackingToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function matchesTrackingToken(header: string | null | undefined, expectedHash: string): Promise<boolean> {
  const token = /^Bearer ([0-9a-f-]{36})$/i.exec(header || '')?.[1]
  return Boolean(token && await hashTrackingToken(token) === expectedHash)
}
