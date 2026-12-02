import { useState } from 'react'
import { X, Sparkles, BadgeCheck, ExternalLink, Share2, Check } from 'lucide-react'
import type { Bill } from '../types'
import { txUrl } from '../contract'

interface OnchainMatchModalProps {
  bill: Bill | null
  txHash?: string
  payerAddress?: string
  onClose: () => void
  onSendNote?: (note: string) => void
  onViewDonations?: () => void
}

const REACTIONS = ['👋', '✨', '🧡', '🙌']

export function OnchainMatchModal({
  bill,
  txHash,
  payerAddress,
  onClose,
  onSendNote,
  onViewDonations,
}: OnchainMatchModalProps) {
  const [note, setNote] = useState('')
  const [sentNote, setSentNote] = useState<string | null>(null)
  const [copiedProof, setCopiedProof] = useState(false)

  if (!bill) return null

  const amtUSD = Number(bill.amount) / 1e6
  const billImage =
    bill.imageUrl ||
    'https://images.unsplash.com/photo-1559136555-9303baea8ebd?q=80&w=600&auto=format&fit=crop'

  function handleCopyProof() {
    const url = typeof window !== 'undefined'
      ? `${window.location.origin}/?bill=${bill?.id?.toString() ?? ''}`
      : ''
    const summary = `Settled $${amtUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC on GoodBurn (Arc Blockchain) for "${bill?.title || `Bill #${bill?.id?.toString()}`}"${txHash ? ` · ${txUrl(txHash)}` : ''}${url ? ` · ${url}` : ''}`
    void navigator.clipboard?.writeText(summary)
    setCopiedProof(true)
    setTimeout(() => setCopiedProof(false), 2000)
  }

  function handleSend(text: string) {
    const trimmed = text.trim()
    if (!trimmed) return
    setSentNote(trimmed)
    setNote('')
    onSendNote?.(trimmed)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="On-chain donation verified"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(24, 23, 21, 0.72)',
        backdropFilter: 'blur(6px)',
        padding: 14,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 400,
          minHeight: 600,
          borderRadius: 16,
          overflow: 'hidden',
          background: '#f7f5ee',
          border: '2px solid #181715',
          boxShadow: '6px 6px 0 #181715',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '20px 20px 24px',
          color: '#181715',
        }}
      >
        {/* Layered Concentric Heart Backdrop in Editorial Sage/Butter/Terracotta */}
        <svg
          viewBox="0 0 400 340"
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: -12,
            left: '50%',
            transform: 'translateX(-50%)',
            width: '112%',
            pointerEvents: 'none',
          }}
        >
          <path
            d="M200 320 C200 320 20 205 20 98 C20 44 64 8 116 8 C154 8 184 28 200 54 C216 28 246 8 284 8 C336 8 380 44 380 98 C380 205 200 320 200 320 Z"
            fill="#c7dec9"
            stroke="#181715"
            strokeWidth="2"
          />
          <path
            d="M200 285 C200 285 60 192 60 108 C60 66 94 38 134 38 C164 38 188 54 200 74 C212 54 236 38 266 38 C306 38 340 66 340 108 C340 192 200 285 200 285 Z"
            fill="#edd89d"
            stroke="#181715"
            strokeWidth="2"
          />
          <path
            d="M200 248 C200 248 102 180 102 120 C102 89 126 68 154 68 C175 68 191 80 200 94 C209 80 225 68 246 68 C274 68 298 89 298 120 C298 180 200 248 200 248 Z"
            fill="#ea6a32"
            stroke="#181715"
            strokeWidth="2"
          />
        </svg>

        {/* Top Bar: Close X + On-Chain Verified Badge */}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verified screen"
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: '#ffffff',
              border: '1.5px solid #181715',
              boxShadow: '2px 2px 0 #181715',
              color: '#181715',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} strokeWidth={2.5} />
          </button>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: '#ffffff',
            border: '1.5px solid #181715',
            boxShadow: '2px 2px 0 #181715',
            borderRadius: 99,
            padding: '5px 12px',
            fontSize: 11.5,
            fontWeight: 700,
            color: '#181715',
          }}>
            <BadgeCheck size={14} color="#2b7a4b" />
            <span>On-Chain Verified</span>
          </div>
        </div>

        {/* Center Avatars + Editorial Display Typography */}
        <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            {/* Patron Avatar */}
            <div style={{
              width: 104,
              height: 104,
              borderRadius: '50%',
              border: '2px solid #181715',
              background: '#ffffff',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '3px 3px 0 #181715',
              transform: 'translateX(10px)',
              zIndex: 2,
            }}>
              <Sparkles size={38} color="#ea6a32" />
            </div>

            {/* Bill Avatar */}
            <div style={{
              width: 104,
              height: 104,
              borderRadius: '50%',
              border: '2px solid #181715',
              overflow: 'hidden',
              background: '#ede9de',
              boxShadow: '3px 3px 0 #181715',
              transform: 'translateX(-10px)',
              zIndex: 1,
            }}>
              <img src={billImage} alt={bill.title || 'Bill'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{
              font: '700 11px/1 var(--mono)',
              letterSpacing: '0.12em',
              color: '#181715',
              textTransform: 'uppercase',
            }}>
              IT&apos;S VERIFIED
            </div>
            <div style={{
              font: '700 44px/1 var(--serif)',
              fontStyle: 'italic',
              letterSpacing: '-0.03em',
              color: '#ea6a32',
              textShadow: '2px 2px 0 #181715',
              marginTop: 4,
            }}>
              Settled!
            </div>
          </div>

          <p style={{
            fontSize: 13.5,
            fontWeight: 500,
            color: '#3d3a34',
            marginTop: 12,
            lineHeight: 1.45,
          }}>
            You settled <b style={{ color: '#181715' }}>${amtUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC</b> for{' '}
            <b style={{ color: '#181715' }}>{bill.title || `Bill #${bill.id?.toString()}`}</b>
            {payerAddress ? ` · ${payerAddress.slice(0, 6)}…${payerAddress.slice(-4)}` : ''}
          </p>

          {txHash && (
            <a
              href={txUrl(txHash)}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                marginTop: 8,
                fontSize: 12,
                fontWeight: 700,
                color: '#181715',
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
              }}
            >
              <span>View Arc Blockchain receipt</span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* Bottom Input + Quick Reactions + Ledger CTA */}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {sentNote ? (
            <div style={{
              background: '#c7dec9',
              border: '1.5px solid #181715',
              borderRadius: 8,
              padding: '10px 14px',
              textAlign: 'center',
              fontSize: 13,
              fontWeight: 700,
            }}>
              Note sent: &ldquo;{sentNote}&rdquo;
            </div>
          ) : (
            <form
              onSubmit={e => { e.preventDefault(); handleSend(note) }}
              style={{
                display: 'flex',
                alignItems: 'center',
                background: '#ffffff',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '3px 6px 3px 12px',
                boxShadow: '2px 2px 0 #181715',
              }}
            >
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Say something nice"
                style={{
                  flex: 1,
                  border: 0,
                  outline: 'none',
                  background: 'transparent',
                  color: '#181715',
                  fontSize: 13.5,
                  minHeight: 36,
                }}
              />
              <button
                type="submit"
                style={{
                  border: 0,
                  background: 'transparent',
                  color: note.trim() ? '#ea6a32' : '#6b665c',
                  fontSize: 13.5,
                  fontWeight: 700,
                  padding: '6px 10px',
                  cursor: 'pointer',
                }}
              >
                Send
              </button>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {REACTIONS.map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSend(emoji)}
                style={{
                  height: 38,
                  borderRadius: 8,
                  background: '#ffffff',
                  border: '1.5px solid #181715',
                  boxShadow: '2px 2px 0 #181715',
                  fontSize: 17,
                  cursor: 'pointer',
                  display: 'grid',
                  placeItems: 'center',
                }}
                aria-label={`Send reaction ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handleCopyProof}
              style={{
                background: '#ffffff',
                color: '#181715',
                border: '1.5px solid #181715',
                boxShadow: '2px 2px 0 #181715',
                borderRadius: 8,
                padding: '12px 14px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}
            >
              {copiedProof ? <Check size={15} color="#2b7a4b" /> : <Share2 size={15} />}
              <span>{copiedProof ? 'Copied' : 'Share'}</span>
            </button>

            {onViewDonations && (
              <button
                type="button"
                onClick={onViewDonations}
                style={{
                  background: '#ea6a32',
                  color: '#181715',
                  border: '1.5px solid #181715',
                  boxShadow: '3px 3px 0 #181715',
                  borderRadius: 8,
                  padding: '12px 0',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                View All Donations
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
