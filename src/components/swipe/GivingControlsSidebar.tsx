import { ArrowLeftRight, ChevronRight, DollarSign, Receipt, SlidersHorizontal, Wallet, Zap } from 'lucide-react'
import type { ActivityItem, Bill, Tab } from '../../types'

type GiftPreset = '25' | '100' | '500' | 'full'

interface GivingControlsSidebarProps {
  isConnected: boolean
  usdcDisplay: string
  currentCarouselBill: Bill | null
  giftPreset: GiftPreset
  onChangeGiftPreset: (preset: GiftPreset) => void
  selectedGiftUSD: number
  isExternalPayout: boolean
  feeUSD: number
  netToCauseUSD: number
  quickGive: boolean
  onToggleQuickGive: () => void
  latestAct: ActivityItem | undefined
  latestActTitle: string
  onSettleNow: (bill: Bill) => void
  onCrossChainPay?: (bill: Bill) => void
  onNavigate?: (tab: Tab) => void
}

export function GivingControlsSidebar({
  isConnected,
  usdcDisplay,
  currentCarouselBill,
  giftPreset,
  onChangeGiftPreset,
  selectedGiftUSD,
  isExternalPayout,
  feeUSD,
  netToCauseUSD,
  quickGive,
  onToggleQuickGive,
  latestAct,
  latestActTitle,
  onSettleNow,
  onCrossChainPay,
  onNavigate,
}: GivingControlsSidebarProps) {
  return (
    <aside className="grid gap-4" aria-label="Giving controls">
      {/* 1. Giving Balance Card */}
      <section className="gb-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700, fontFamily: 'var(--sans)', color: 'var(--text-primary)', margin: 0 }}>
            <Wallet size={16} color="var(--primary)" /> Giving balance
          </h2>
          <span
            style={{
              background: 'var(--accent-subtle)',
              border: '1px solid var(--border-strong)',
              borderRadius: 99,
              padding: '2px 10px',
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            Arc Blockchain
          </span>
        </div>
        <div style={{ font: '700 var(--text-balance)/1.1 var(--font-body)', letterSpacing: '-0.04em', marginTop: 10, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
          {isConnected ? usdcDisplay : '0.00'}{' '}
          <span style={{ fontSize: 14, fontFamily: 'var(--sans)', fontWeight: 600, color: 'var(--text-secondary)' }}>USDC</span>
        </div>
        <div className="gb-ticket-actions">
          <button
            type="button"
            onClick={() => {
              if (currentCarouselBill) onSettleNow(currentCarouselBill)
            }}
            disabled={!currentCarouselBill}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              minHeight: 40,
              borderRadius: 9,
              border: '1px solid var(--border-strong)',
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              fontWeight: 700,
              fontSize: 13,
              boxShadow: 'var(--shadow-sm)',
              cursor: currentCarouselBill ? 'pointer' : 'not-allowed',
              opacity: currentCarouselBill ? 1 : 0.55,
            }}
          >
            <DollarSign size={15} strokeWidth={2.5} /> Settle now
          </button>
          <button
            type="button"
            onClick={() => {
              if (currentCarouselBill && onCrossChainPay) onCrossChainPay(currentCarouselBill)
              else if (onNavigate) onNavigate('bridge')
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              minHeight: 40,
              borderRadius: 9,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface-raised)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: 13,
              boxShadow: 'var(--shadow-sm)',
              cursor: 'pointer',
            }}
          >
            <ArrowLeftRight size={14} /> Bridge
          </button>
        </div>
      </section>

      {/* 2. Gift Settings + Quick Give */}
      <section className="gb-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, fontFamily: 'var(--sans)', color: 'var(--text-primary)', margin: 0 }}>Gift settings</h2>
          <SlidersHorizontal size={15} color="var(--text-secondary)" />
        </div>

        <span style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
          Amount per gift
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 6 }}>
          {([
            { id: '25', label: '$25' },
            { id: '100', label: '$100' },
            { id: '500', label: '$500' },
            { id: 'full', label: 'Full' },
          ] as const).map(opt => {
            const active = giftPreset === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeGiftPreset(opt.id)}
                style={{
                  minHeight: 38,
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: active ? 'var(--accent-subtle)' : 'var(--surface-muted)',
                  color: 'var(--text-primary)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <dl style={{ display: 'grid', gap: 6, margin: '12px 0 0', fontSize: 12.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <dt style={{ color: 'var(--text-secondary)' }}>Gift amount</dt>
            <dd style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', margin: 0 }}>
              {selectedGiftUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC
            </dd>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <dt style={{ color: 'var(--text-secondary)' }}>
              Protocol fee{' '}
              <span style={{ background: 'var(--accent-subtle)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)', borderRadius: 5, padding: '0 5px', fontSize: 10, fontWeight: 700 }}>
                {isExternalPayout ? '10%' : '5%'}
              </span>
            </dt>
            <dd style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', margin: 0 }}>
              {feeUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC
            </dd>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(25,22,17,0.14)', paddingTop: 7 }}>
            <dt style={{ color: 'var(--primary)', fontWeight: 700 }}>To the cause</dt>
            <dd style={{ color: 'var(--primary)', fontWeight: 800, fontVariantNumeric: 'tabular-nums', margin: 0 }}>
              {netToCauseUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC
            </dd>
          </div>
        </dl>

        {/* Quick Give Toggle Row */}
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid rgba(25,22,17,0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--success-bg)', border: '1px solid var(--border-strong)', display: 'grid', placeItems: 'center' }}>
              <Zap size={13} color="var(--success)" />
            </span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Quick Give</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Give directly with one click</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={quickGive}
            aria-label="Toggle Quick Give"
            onClick={onToggleQuickGive}
            style={{
              width: 40,
              height: 24,
              borderRadius: 99,
              border: '1px solid var(--border-strong)',
              background: quickGive ? 'var(--success-bg)' : 'var(--surface-muted)',
              position: 'relative',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <span
              style={{
                position: 'absolute',
                top: 2,
                left: quickGive ? 18 : 2,
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: 'var(--text-primary)',
                transition: 'left .15s ease',
              }}
            />
          </button>
        </div>
      </section>

      {/* 3. Latest Gift Card */}
      <section className="gb-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, fontFamily: 'var(--sans)', color: 'var(--text-primary)', margin: 0 }}>Latest gift</h2>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('donations')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                background: 'none',
                border: 0,
                padding: 0,
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--primary)',
                cursor: 'pointer',
              }}
            >
              Activity <ChevronRight size={14} />
            </button>
          )}
        </div>
        {latestAct ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: 'var(--success-bg)',
                border: '1px solid var(--border-strong)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Receipt size={15} color="var(--success)" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {latestActTitle}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Paid on Arc</div>
            </div>
            <strong style={{ fontSize: 13, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
              ${(Number(latestAct.amount) / 1e6).toFixed(0)}
            </strong>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            <Receipt size={14} />
            <span>Your gift receipts will appear here.</span>
          </div>
        )}
      </section>
    </aside>
  )
}
