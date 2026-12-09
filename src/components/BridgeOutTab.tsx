/**
 * BridgeOutTab — Ultra-compact, flagship Circle CCTP v2 bridge widget.
 */

import { useState } from 'react'
import { ArrowUpDown, CheckCircle2, ExternalLink, RefreshCw, AlertCircle, Zap, Clock } from 'lucide-react'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { useCCTPBridge } from '../hooks/useCCTPBridge'
import type { CCTPChainOption, CCTPDirection, CCTPSpeed } from '../hooks/useCCTPBridge'
import { ConnectWalletButton } from './ConnectWalletButton'

const STEP_LABELS: Record<string, string> = {
  approve: 'Approve',
  burn: 'Burn',
  fetchAttestation: 'Attest',
  mint: 'Mint',
}

export function BridgeOutTab() {
  const {
    address,
    isConnected,
    isMainnet,
    peerChains,
    status,
    estimateFee,
    steps,
    error,
    canRetry,
    estimate,
    bridge,
    retry,
    reset,
  } = useCCTPBridge()

  const { display: balDisplay } = useUSDCBalance(address)

  const [direction, setDirection] = useState<CCTPDirection>('out')
  const [selectedPeer, setSelectedPeer] = useState<CCTPChainOption | null>(null)
  const [speed, setSpeed] = useState<CCTPSpeed>('FAST')
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')
  const [showRecipient, setShowRecipient] = useState(false)

  const effectivePeer =
    selectedPeer && peerChains.some(c => c.id === selectedPeer.id)
      ? selectedPeer
      : peerChains[0]

  const isBusy = status === 'estimating' || status === 'bridging'
  const canSubmit = isConnected && !!amount && parseFloat(amount) > 0 && !isBusy
  const arcLabel = isMainnet ? 'Base Mainnet' : 'Base Sepolia'

  if (!isConnected) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '72px 20px', gap: 20, textAlign: 'center' }}>
        <p style={{ font: '600 19px var(--serif)', color: 'var(--ink)' }}>Connect wallet to bridge USDC</p>
        <ConnectWalletButton />
      </div>
    )
  }

  const cardBox: React.CSSProperties = {
    background: 'var(--s2)',
    border: '1px solid var(--line)',
    borderRadius: 16,
    padding: '12px 14px',
  }

  const selectStyle: React.CSSProperties = {
    backgroundColor: 'var(--s1)',
    border: '1px solid var(--line)',
    borderRadius: 11,
    padding: '7px 32px 7px 11px',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--ink)',
    cursor: isBusy ? 'not-allowed' : 'pointer',
  }

  const actionLabel =
    status === 'estimating' ? 'Getting quote…' :
    status === 'bridging' ? 'Bridging USDC…' :
    status === 'done' ? 'Bridge Again' :
    status === 'error' ? 'Try Again' :
    'Bridge USDC'

  const renderPeerDropdown = () => (
    <select
      aria-label="Select chain"
      value={effectivePeer.id}
      disabled={isBusy}
      onChange={e => {
        const next = peerChains.find(c => c.id === Number(e.target.value))
        if (next) {
          reset()
          setSelectedPeer(next)
        }
      }}
      style={selectStyle}
    >
      {peerChains.map(c => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </select>
  )

  const renderArcBadge = () => (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        background: 'var(--s1)',
        border: '1px solid var(--line)',
        borderRadius: 10,
        padding: '7px 12px',
        fontSize: 13,
        fontWeight: 600,
        color: 'var(--ink)',
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--gold)' }} />
      {arcLabel}
    </div>
  )

  return (
    <div style={{ maxWidth: 920, margin: '8px auto 0', padding: '0 20px' }}>
      <div
        style={{
          background: 'var(--s1)',
          border: '1px solid var(--line)',
          borderRadius: 22,
          padding: 16,
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Top bar: Title + Speed segmented pill */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 style={{ font: '700 18px var(--serif)', color: 'var(--ink)' }}>Bridge</h2>
            <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.04em', color: 'var(--mute)', background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 99, padding: '2px 8px' }}>
              CCTP v2
            </span>
          </div>

          <div style={{ display: 'inline-flex', background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 99, padding: 2 }}>
            {([
              { id: 'FAST', label: 'Fast', icon: Zap },
              { id: 'SLOW', label: 'Std', icon: Clock },
            ] as const).map(({ id, label, icon: Icon }) => {
              const active = speed === id
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setSpeed(id)}
                  title={id === 'FAST' ? 'Fast (~8–20s)' : 'Standard (~15–19m, lowest fee)'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 10px',
                    borderRadius: 99,
                    border: 0,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: isBusy ? 'not-allowed' : 'pointer',
                    background: active ? 'var(--primary)' : 'transparent',
                    color: active ? 'var(--on-primary)' : 'var(--mute)',
                    transition: '.15s',
                  }}
                >
                  <Icon size={11} />
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Stacked From / Swap / To */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* FROM */}
          <div style={cardBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--mute)' }}>From</span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                {direction === 'out' ? `Base Bal: ${balDisplay}` : 'Native USDC'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              {direction === 'out' ? renderArcBadge() : renderPeerDropdown()}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flex: 1, justifyContent: 'flex-end' }}>
                <input
                  inputMode="decimal"
                  value={amount}
                  disabled={isBusy}
                  onChange={e => {
                    const v = e.target.value.replace(/[^0-9.]/g, '')
                    if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
                  }}
                  placeholder="0.00"
                  style={{
                    width: '100%',
                    textAlign: 'right',
                    background: 'transparent',
                    border: 'none',
                    font: '700 24px var(--serif)',
                    color: 'var(--ink)',
                    outline: 'none',
                  }}
                />
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mute)' }}>USDC</span>
              </div>
            </div>
          </div>

          {/* Swap Direction Button */}
          <button
            type="button"
            aria-label="Swap direction"
            disabled={isBusy}
            onClick={() => {
              reset()
              setDirection(d => (d === 'out' ? 'in' : 'out'))
            }}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 2,
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'var(--card)',
              border: '1px solid var(--line)',
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ink)',
              cursor: isBusy ? 'not-allowed' : 'pointer',
            }}
          >
            <ArrowUpDown size={14} />
          </button>

          {/* TO */}
          <div style={cardBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--mute)' }}>To</span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                {speed === 'FAST' ? '~8–20s' : '~15–19m'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              {direction === 'out' ? renderPeerDropdown() : renderArcBadge()}
              <div style={{ textAlign: 'right' }}>
                <span style={{ font: '700 20px var(--serif)', color: amount ? 'var(--ink)' : 'var(--mute)' }}>
                  {amount || '0.00'}
                </span>{' '}
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mute)' }}>USDC</span>
              </div>
            </div>
          </div>
        </div>

        {/* Meta Row: Custom Recipient + Quote */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 2px' }}>
          <button
            type="button"
            onClick={() => setShowRecipient(v => !v)}
            style={{ background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, color: 'var(--mute)', cursor: 'pointer' }}
          >
            {showRecipient ? '− Recipient' : '+ Recipient'}
          </button>

          {estimateFee ? (
            <span style={{ fontSize: 12, color: 'var(--mute)' }}>{estimateFee}</span>
          ) : amount && parseFloat(amount) > 0 && !isBusy ? (
            <button
              type="button"
              onClick={() => void estimate({ amount, direction, peerChain: effectivePeer, speed, recipient })}
              style={{ background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, color: 'var(--gold)', cursor: 'pointer' }}
            >
              Estimate fee
            </button>
          ) : (
            <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>1:1 Native USDC</span>
          )}
        </div>

        {showRecipient && (
          <input
            type="text"
            value={recipient}
            disabled={isBusy}
            onChange={e => setRecipient(e.target.value)}
            placeholder={`Recipient 0x… (default: ${address?.slice(0, 6)}…${address?.slice(-4)})`}
            style={{
              width: '100%',
              background: 'var(--s2)',
              border: '1px solid var(--line)',
              borderRadius: 12,
              padding: '9px 12px',
              fontSize: 12.5,
              color: 'var(--ink)',
              outline: 'none',
            }}
          />
        )}

        {/* Compact Step Pills (only visible during/after execution) */}
        {steps.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '8px 10px', background: 'var(--s2)', borderRadius: 12, border: '1px solid var(--line)' }}>
            {steps.map(s => (
              <div
                key={s.name}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: s.state === 'error' ? 'var(--danger)' : s.state === 'success' ? 'var(--ok)' : 'var(--mute)',
                }}
              >
                {s.state === 'success' ? (
                  <CheckCircle2 size={12} />
                ) : s.state === 'error' ? (
                  <AlertCircle size={12} />
                ) : null}
                <span>{STEP_LABELS[s.name] ?? s.name}</span>
                {s.explorerUrl && (
                  <a href={s.explorerUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--gold)', display: 'inline-flex' }}>
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        {error && (
          <p style={{ fontSize: 12.5, color: 'var(--danger)', textAlign: 'center', margin: 0 }}>{error}</p>
        )}

        {/* Primary CTA */}
        <div style={{ display: 'flex', gap: 8 }}>
          {canRetry && (
            <button
              type="button"
              onClick={() => void retry(direction, effectivePeer)}
              style={{
                flex: 1,
                background: 'var(--s2)',
                color: 'var(--ink)',
                border: '1px solid var(--line)',
                borderRadius: 14,
                padding: '12px 0',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <RefreshCw size={14} /> Retry
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (status === 'done' || status === 'error') {
                reset()
              } else {
                void bridge({ amount, direction, peerChain: effectivePeer, speed, recipient })
              }
            }}
            disabled={!canSubmit && status === 'idle'}
            style={{
              flex: 2,
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              border: 0,
              borderRadius: 14,
              padding: '13px 0',
              fontSize: 14.5,
              fontWeight: 700,
              cursor: !canSubmit && status === 'idle' ? 'not-allowed' : 'pointer',
              opacity: !canSubmit && status === 'idle' ? 0.45 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              transition: '.15s',
            }}
          >
            {isBusy && (
              <div style={{ width: 15, height: 15, border: '2px solid rgba(255,255,255,.3)', borderTopColor: 'var(--on-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            )}
            {actionLabel}
          </button>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}
