export function matchesImageType(bytes: Uint8Array, mime: string): boolean {
  const has = (signature: number[], offset = 0) =>
    signature.every((value, index) => bytes[offset + index] === value)

  switch (mime) {
    case 'image/jpeg': return has([0xff, 0xd8, 0xff])
    case 'image/png': return has([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    case 'image/gif': return has([71, 73, 70, 56, 55, 97]) || has([71, 73, 70, 56, 57, 97])
    case 'image/webp': return has([82, 73, 70, 70]) && has([87, 69, 66, 80], 8)
    default: return false
  }
}
