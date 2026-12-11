/**
 * PasskeyWalletTab — Frozen / Coming Soon (Base Smart Wallet Passkeys & Spend Permissions)
 */
import { Lock, ShieldCheck, Sparkles } from 'lucide-react'

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: 'var(--s1)', border: '1px solid var(--line)',
      borderRadius: 18, padding: '18px 18px', backdropFilter: 'blur(12px)',
      ...style,
    }}>
      {children}
    </div>
  )
}

export function PasskeyWalletTab() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 680, margin: '0 auto', paddingBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <h2 style={{ font: '700 var(--text-h1)/1.15 var(--font-body)', margin: 0 }}>Passkey Vault &amp; Wallets</h2>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '5px 12px', borderRadius: 99, fontSize: 11.5, fontWeight: 700,
          background: 'rgba(233,200,128,.14)', border: '1px solid rgba(233,200,128,.4)', color: 'var(--gold)',
        }}>
          <Sparkles size={12} /> Coming Soon on Base
        </span>
      </div>

      <p style={{ color: 'var(--mute)', fontSize: 14, margin: 0 }}>
        Seedless Passkey Smart Wallets &amp; Spend Permissions on Base Mainnet (8453) — temporarily frozen while we complete Base Account integration.
      </p>

      <Card style={{ opacity: 0.72, position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ font: '600 var(--text-h3)/1.3 var(--font-body)', margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Lock size={16} /> Base Passkey Vault
          </h3>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Frozen · Coming Soon
          </span>
        </div>

        <p style={{ fontSize: 13, color: 'var(--mute)', lineHeight: 1.65, marginBottom: 14 }}>
          Create a seedless Base Smart Wallet with FaceID / TouchID Passkeys and grant capped Spend Permissions to your GoodBurn AI Agent.
        </p>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            disabled
            style={{
              flex: 1, background: 'var(--s2)', color: 'var(--mute)', border: '1px solid var(--line)',
              borderRadius: 14, padding: '12px 0', fontWeight: 700, fontSize: 13.5, cursor: 'not-allowed', opacity: 0.65,
            }}
          >
            Register Passkey (Coming Soon)
          </button>
          <button
            type="button"
            disabled
            style={{
              flex: 1, background: 'var(--s2)', color: 'var(--mute)', border: '1px solid var(--line)',
              borderRadius: 14, padding: '12px 0', fontWeight: 700, fontSize: 13.5, cursor: 'not-allowed', opacity: 0.65,
            }}
          >
            Login with Passkey (Coming Soon)
          </button>
        </div>
      </Card>

      <Card style={{ opacity: 0.72 }}>
        <h3 style={{ font: '600 var(--text-h3)/1.3 var(--font-body)', marginBottom: 8, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={16} /> Active Today on Base Mainnet
        </h3>
        <p style={{ fontSize: 13, color: 'var(--mute)', lineHeight: 1.65, margin: 0 }}>
          Use your connected Base Mainnet wallet (MetaMask, Coinbase Wallet, Rabby, or Rainbow) in <strong>Swipe</strong>, <strong>Agent Vault</strong>, and <strong>Upload</strong> tabs right now.
        </p>
      </Card>
    </div>
  )
}
