export function profileUpdateMessage(address: string, issuedAt: number, profile: {
  moniker?: string
  bio?: string
  avatarUrl?: string
  socialHandle?: string
}): string {
  const fields = JSON.stringify([
    profile.moniker ?? '',
    profile.bio ?? '',
    profile.avatarUrl ?? '',
    profile.socialHandle ?? '',
  ])
  return `GoodBurn Profile Update v2
Address: ${address.toLowerCase()}
Timestamp: ${issuedAt}
Fields: ${fields}`
}
