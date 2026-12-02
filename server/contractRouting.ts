export function resolveBillContract(
  row: { payoutMode: 'direct' | 'external'; onchainContractAddress: string | null },
  legacyContract: string,
): string {
  const address = row.onchainContractAddress || (row.payoutMode === 'direct' ? legacyContract : '')
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error('Bill contract is not configured')
  return address
}
