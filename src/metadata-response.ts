const MAX_METADATA_BYTES = 64 * 1024

export async function readBillMetadata(response: Response) {
  if (!response.body) return {}
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let json = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > MAX_METADATA_BYTES) return {}
      json += decoder.decode(chunk.value, { stream: true })
    }
    const data: unknown = JSON.parse(json + decoder.decode())
    if (!data || typeof data !== 'object') return {}
    const fields = data as Record<string, unknown>
    return {
      title: typeof fields.title === 'string' ? fields.title.slice(0, 240) : undefined,
      pitch: typeof fields.pitch === 'string' ? fields.pitch.slice(0, 280) : undefined,
      category: typeof fields.category === 'string' ? fields.category.slice(0, 64) : undefined,
      imageUrl: typeof fields.imageUrl === 'string' ? fields.imageUrl : undefined,
      coverText: typeof fields.coverText === 'string' ? fields.coverText.trim().slice(0, 120) : undefined,
    }
  } finally {
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export function resolveBillMetadataUrl(uri: string): string | undefined {
  if (!uri || uri.length > MAX_METADATA_BYTES * 3) return
  if (/^data:application\/json(?:;base64)?,/i.test(uri)) return uri
  try {
    const url = new URL(uri.startsWith('ipfs://') ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri)
    if (url.protocol !== 'https:' || url.username || url.password) return
    const host = url.hostname.toLowerCase()
    if (!host.includes('.') || host.endsWith('.') || host.endsWith('.local') || host.endsWith('.internal')) return
    if (/^[\d.]+$/.test(host)) return
    return url.href
  } catch {
    return
  }
}
