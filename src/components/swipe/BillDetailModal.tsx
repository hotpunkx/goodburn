import { ArrowLeftRight, BadgeCheck, Bookmark, ChevronDown, Clock, Layers, Tag, Wallet } from 'lucide-react'
import type { Bill } from '../../types'
import type { Slide } from '../ui/card-deck-carousel'
import { PaySheet } from '../PaySheet'

interface BillDetailModalProps {
  bill: Bill
  slide: Slide
  payBill: Bill | null
  onCollapse: () => void
  onToggleBookmark: () => void
  onSetPayBill: (bill: Bill | null) => void
  onPaySuccess: () => void
  onCrossChainPay?: (bill: Bill) => void
  onSwapPay?: (bill: Bill) => void
  onForwardPay?: (bill: Bill) => void
}

export function BillDetailModal({
  bill,
  slide,
  payBill,
  onCollapse,
  onToggleBookmark,
  onSetPayBill,
  onPaySuccess,
  onCrossChainPay,
  onSwapPay,
  onForwardPay,
}: BillDetailModalProps) {
  const hasPhoto = Boolean(slide.image)
  const fundedPct = slide.amountUSD && slide.amountUSD > 0
    ? Math.min(100, Math.round(((slide.fundedUSD ?? 0) / slide.amountUSD) * 100))
    : 0

  return (
    <div style={{ maxWidth: 440, margin: '0 auto', width: '100%', paddingBottom: 16 }}>
      <div style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '4 / 4.2',
        borderRadius: 24,
        overflow: 'hidden',
        border: '1px solid var(--line2)',
        boxShadow: 'var(--shadow-lg)',
        background: hasPhoto ? 'var(--card)' : 'var(--surface)',
      }}>
        {slide.image && (
          <img
            src={slide.image}
            alt={slide.title || 'Bill'}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        <div style={{
          position: 'absolute', inset: 0, padding: 18,
          display: 'flex', flexDirection: 'column', justifyContent: hasPhoto ? 'flex-end' : 'center',
          background: hasPhoto ? 'linear-gradient(180deg, rgba(12,13,18,0.12) 0%, rgba(12,13,18,0.2) 55%, rgba(10,11,15,0.88) 95%)' : 'transparent',
        }}>
          {!hasPhoto && (
            <button
              type="button"
              onClick={onCollapse}
              style={{ position: 'absolute', top: 16, right: 16, width: 36, height: 36, borderRadius: '50%', background: 'var(--surface-raised)', border: '1px solid var(--border)', color: 'var(--text-primary)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              aria-label="Collapse bill details"
            >
              <ChevronDown size={18} />
            </button>
          )}
          {hasPhoto ? (
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ font: '700 32px/1 var(--sans)', fontVariantNumeric: 'tabular-nums', color: '#ffffff' }}>
                    ${(slide.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 6 })}
                  </span>
                  {bill.verificationStatus === 'verified' && <BadgeCheck size={19} color="var(--success)" aria-label="Verified" />}
                </div>
                <p style={{ font: '600 16px/1.3 var(--sans)', color: '#f8fafc', marginTop: 4 }}>{slide.title}</p>
              </div>
              <button
                type="button"
                onClick={onCollapse}
                style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(18,19,24,0.68)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                aria-label="Collapse bill details"
              >
                <ChevronDown size={18} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 14, paddingTop: 28 }}>
              <span style={{ color: 'var(--primary)', font: '700 12px/1.4 var(--font-body)' }}>{slide.category || 'Request'}</span>
              <h2 style={{ color: 'var(--text-primary)', font: '500 clamp(34px, 9vw, 44px)/1.04 var(--font-display)', letterSpacing: '-.025em', overflowWrap: 'anywhere' }}>{slide.title}</h2>
              {slide.caption && <p style={{ color: 'var(--text-secondary)', font: '400 14px/1.55 var(--font-body)' }}>{slide.caption}</p>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)' }}>
                <span style={{ font: '700 22px/1.2 var(--font-body)', fontVariantNumeric: 'tabular-nums' }}>${(slide.fundedUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                <span style={{ color: 'var(--text-secondary)', font: '500 13px/1.4 var(--font-body)' }}>of ${(slide.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} raised</span>
                {bill.verificationStatus === 'verified' && <BadgeCheck size={17} color="var(--success)" aria-label="Verified" />}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 12 }}>
        {[
          { label: 'Amount', value: `$${(slide.amountUSD ?? 0).toLocaleString()}` },
          { label: 'Funded', value: `${fundedPct}%` },
          { label: 'Deadline', value: slide.deadlineText || 'Open' },
          { label: 'Bill', value: `#${slide.billId}` },
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16,
            padding: '10px 8px', textAlign: 'center', boxShadow: 'var(--shadow-sm)',
          }}>
            <span style={{ display: 'block', fontSize: 10, color: 'var(--mute)', fontWeight: 500 }}>{stat.label}</span>
            <b style={{ display: 'block', fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)', marginTop: 2 }}>{stat.value}</b>
          </div>
        ))}
      </div>

      <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 20, padding: '16px 18px', marginTop: 12, boxShadow: 'var(--shadow-sm)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h4 style={{ font: '700 15px var(--sans)', color: 'var(--ink)' }}>About this bill</h4>
          <button
            type="button"
            onClick={onToggleBookmark}
            style={{ background: 'none', border: 0, color: slide.isBookmarked ? 'var(--gold)' : 'var(--mute)', cursor: 'pointer', padding: 2 }}
            aria-label="Bookmark bill"
          >
            <Bookmark size={16} fill={slide.isBookmarked ? 'var(--gold)' : 'none'} />
          </button>
        </div>
        <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--ink2)' }}>{slide.caption}</p>
      </div>

      <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 20, padding: '16px 18px', marginTop: 10, boxShadow: 'var(--shadow-sm)' }}>
        <h4 style={{ font: '700 15px var(--sans)', color: 'var(--ink)', marginBottom: 10 }}>More details</h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
            <Tag size={13} color="var(--gold)" /> {slide.category || 'Invoice'}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
            <Layers size={13} color="var(--ok)" /> Arc Blockchain USDC
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
            <Clock size={13} color="var(--mute)" /> {slide.deadlineText}
          </span>
          {slide.requester && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--ink2)' }}>
              <Wallet size={13} color="var(--gold)" /> {slide.requester.slice(0, 6)}…{slide.requester.slice(-4)}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button
          type="button"
          onClick={() => onSetPayBill(bill)}
          style={{
            flex: 1, height: 48, borderRadius: 99, border: 0,
            background: 'var(--primary)', color: 'var(--on-primary)',
            font: '700 14px var(--sans)', cursor: 'pointer', boxShadow: 'var(--shadow-md)',
          }}
        >
          Settle ${(slide.amountUSD ?? 0).toLocaleString()} USDC
        </button>
        {onCrossChainPay && (
          <button
            type="button"
            onClick={() => onCrossChainPay(bill)}
            style={{
              height: 48, padding: '0 18px', borderRadius: 99,
              border: '1px solid var(--line2)', background: 'transparent', color: 'var(--ink)',
              font: '600 13px var(--sans)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            <ArrowLeftRight size={15} />
            <span>Bridge</span>
          </button>
        )}
      </div>

      <PaySheet
        bill={payBill}
        onClose={() => onSetPayBill(null)}
        onSuccess={onPaySuccess}
        onSwapPay={onSwapPay ? (b) => { onSetPayBill(null); setTimeout(() => onSwapPay(b), 320) } : undefined}
        onForwardPay={onForwardPay ? (b) => { onSetPayBill(null); setTimeout(() => onForwardPay(b), 320) } : undefined}
      />
    </div>
  )
}
