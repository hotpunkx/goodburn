/**
 * ERC-8021 Base Builder Code Attribution Helper
 * Appends Base Builder Code calldata suffix for tx attribution on Base.
 * Marker: 0x80218021802180218021802180218021
 */

import type { Hex } from 'viem'

export const DEFAULT_BUILDER_CODE =
  (import.meta.env.VITE_BASE_BUILDER_CODE as string | undefined) || 'bc_atnafy3'

const ERC8021_MARKER = '80218021802180218021802180218021'

export function encodeBuilderCodeSuffix(code: string = DEFAULT_BUILDER_CODE): Hex {
  const clean = code.trim().slice(0, 32)
  const asciiHex = Array.from(new TextEncoder().encode(clean))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
  const lenByte = clean.length.toString(16).padStart(2, '0')
  const schemaByte = '00'
  return `0x${asciiHex}${lenByte}${schemaByte}${ERC8021_MARKER}` as Hex
}

export function appendBuilderCode(calldata: Hex, code: string = DEFAULT_BUILDER_CODE): Hex {
  const suffix = encodeBuilderCodeSuffix(code).slice(2)
  return `${calldata}${suffix}` as Hex
}
