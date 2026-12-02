export const EXTERNAL_TREASURY = '0x11039A5A31c2e1423bA926167303618fe996C69d' as const

export function externalMetadataURI(row: {
  id: string
}): string {
  return `data:application/json,${encodeURIComponent(JSON.stringify({
    requestId: row.id,
  }))}`
}

export function validExternalContract(address: string | undefined): address is `0x${string}` {
  return Boolean(address && /^0x[0-9a-fA-F]{40}$/.test(address))
}
