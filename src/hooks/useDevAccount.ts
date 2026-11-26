import { useAccount } from 'wagmi'
import { ARC_TESTNET_ID } from '../contract'

export const WALLET_CONNECT_FROZEN = import.meta.env.DEV
export const DEV_WALLET_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as const

/**
 * Returns the connected wagmi account, or a simulated dev account when
 * running in Vite development mode so all app tabs are accessible without a wallet.
 */
export function useEffectiveAccount() {
  const account = useAccount()

  if (WALLET_CONNECT_FROZEN && !account.isConnected) {
    return {
      ...account,
      address: DEV_WALLET_ADDRESS,
      chainId: ARC_TESTNET_ID,
      isConnected: true as const,
      isDevBypass: true,
    }
  }

  return {
    ...account,
    isDevBypass: false,
  }
}
