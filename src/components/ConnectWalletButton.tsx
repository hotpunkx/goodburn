import { ConnectKitButton } from 'connectkit'
import { WALLET_CONNECT_FROZEN } from '../hooks/useDevAccount'

export { WALLET_CONNECT_FROZEN }

/**
 * Renders ConnectKitButton in production, or a disabled placeholder button
 * when running in Vite development mode.
 */
export function ConnectWalletButton() {
  if (WALLET_CONNECT_FROZEN) {
    return (
      <button
        type="button"
        disabled
        title="Wallet connection is disabled in development mode"
        style={{
          background: 'var(--s2)',
          color: 'var(--mute)',
          border: '1px solid var(--line)',
          padding: '10px 18px',
          borderRadius: 12,
          fontWeight: 700,
          fontSize: 13,
          cursor: 'not-allowed',
          opacity: 0.65,
        }}
      >
        Connect Wallet (Dev)
      </button>
    )
  }

  return <ConnectKitButton />
}
