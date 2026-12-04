import { useState, useCallback, useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Star,
  Flame,
  RotateCcw,
  X,
  ArrowUp,
  ChevronDown,
  SlidersHorizontal,
  Zap,
  Send,
  DollarSign,
  Check,
  BadgeCheck,
  ArrowLeftRight,
  Clock,
  Wallet,
  Tag,
  Layers,
  Bookmark,
  ArrowUpRight,
  ChevronRight,
  Receipt,
  Heart,
} from 'lucide-react'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { ConnectWalletButton } from './ConnectWalletButton'
import { PaySheet } from './PaySheet'
import CardDeckCarousel, { type Slide, type CardDeckControls } from './ui/card-deck-carousel'
import './goodburn-discover.css'
import type { ActivityItem, Bill, Category, Tab } from '../types'
import { CATEGORIES } from '../types'
import { isDonorEligible } from '../donorEligibility'

interface SwipeTabProps {
  bills:            Bill[]
  loading:          boolean
  loadFailed:       boolean
  refetch:          () => void
  initialFilter?:   Category | 'All'
  focusBillId?:     string | null
  onPaySuccess?:    (bill?: Bill) => void
  onCrossChainPay?: (bill: Bill) => void
  onSwapPay?:       (bill: Bill) => void
  onForwardPay?:    (bill: Bill) => void
  activity?:        ActivityItem[]
  billsOpen?:       number
  onNavigate?:      (tab: Tab) => void
  isMobileFrame?:   boolean
}

type FilterOption = 'All' | 'Starred' | Category

const billKey = (bill: Bill) => bill.requestId ?? `${bill.contractAddress ?? 'legacy'}:${bill.id.toString()}`

function formatDeadlineDays(deadline: bigint | undefined): string {
  if (!deadline || deadline === 0n) return 'Open'
  const diffDays = Math.max(0, Math.ceil((Number(deadline) - Date.now() / 1000) / 86400))
  return diffDays === 0 ? 'Due today' : `${diffDays}d left`
}

export function SwipeTab({
  bills,
  loading,
  loadFailed,
  refetch,
  initialFilter = 'All',
  focusBillId,
  onPaySuccess,
  onCrossChainPay,
  onSwapPay,
  onForwardPay,
  activity = [],
  billsOpen,
  onNavigate,
  isMobileFrame = false,
}: SwipeTabProps) {
  const { isConnected, address } = useEffectiveAccount()
  const { display: usdcDisplay } = useUSDCBalance(address)
  const [giftPreset,     setGiftPreset]     = useState<'25' | '100' | '500' | 'full'>('full')
  const [queue,          setQueue]          = useState<Bill[]>([])
  const [payBill,        setPayBill]        = useState<Bill | null>(null)
  const [filter,         setFilter]         = useState<FilterOption>(initialFilter)

  useEffect(() => {
    setFilter(initialFilter)
  }, [initialFilter])
  const [maxFilter,      setMaxFilter]      = useState('')
  const [carouselIndex,  setCarouselIndex]  = useState(0)
  const reduceMotion = useReducedMotion()
  const [filterOpen,     setFilterOpen]     = useState(false)
  const [expandedDetail, setExpandedDetail] = useState(false)
  const [quickGive,      setQuickGive]      = useState(false)
  const [pcFilterOpen,   setPcFilterOpen]   = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const [bookmarks, setBookmarks] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('billswipe_bookmarks')
      return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>()
    } catch {
      return new Set<string>()
    }
  })

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false)
      }
    }
    if (filterOpen) {
      document.addEventListener('mousedown', handleClickOutside)
  return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [filterOpen])

  const toggleBookmark = useCallback((billId: bigint | string | undefined | null) => {
    if (billId == null) return
    const idStr = billId.toString()
    setBookmarks(prev => {
      const next = new Set(prev)
      if (next.has(idStr)) next.delete(idStr)
      else next.add(idStr)
      try { localStorage.setItem('billswipe_bookmarks', JSON.stringify(Array.from(next))) } catch {}
      return next
    })
    if ('vibrate' in navigator) {
      try { navigator.vibrate(10) } catch {}
    }
  }, [])

  useEffect(() => {
    const approvedBills = (bills ?? []).filter(isDonorEligible)
    const approvedById = new Map(approvedBills.map(b => [billKey(b), b]))

    setQueue(prev => {
      const kept = prev.flatMap(b => {
        const current = approvedById.get(billKey(b))
        return current ? [current] : []
      })
      const knownIds = new Set(kept.map(billKey))
      const newItems = approvedBills.filter(b => !knownIds.has(billKey(b)))
      return [...kept, ...newItems.reverse()]
    })
  }, [bills])

  // Filtered deck from the active queue (prioritizing focusBillId from ?bill= deep-link)
  const deck = queue
    .filter(b => {
      if (!b || b.id == null) return false
      const idStr = billKey(b)
      if (filter === 'Starred') {
        if (!bookmarks.has(idStr)) return false
      } else if (filter !== 'All') {
        if (b.category !== filter) return false
      }
      if (maxFilter && parseFloat(maxFilter) > 0) {
        try {
          const amtUSD = Number(b.amount) / 1e6
          if (amtUSD > parseFloat(maxFilter)) return false
        } catch {
          return true
        }
      }
      return true
    })
    .sort((a, b) => {
      if (!focusBillId) return 0
      if (billKey(a) === focusBillId || a.id.toString() === focusBillId) return -1
      if (billKey(b) === focusBillId || b.id.toString() === focusBillId) return 1
      return 0
    })

  const resetFilters = () => { setFilter('All'); setMaxFilter('') }
  const emptyState = loadFailed
    ? { title: 'Couldn’t load requests', detail: 'Check your connection and try again.', action: 'Try again', onAction: refetch }
    : filter === 'Starred'
      ? { title: 'No starred requests here', detail: 'Star a request to save it for later, or browse all open requests.', action: 'Browse requests', onAction: resetFilters }
      : filter !== 'All' || Number(maxFilter) > 0
        ? { title: 'No matching requests', detail: 'Clear your filters to see all open requests.', action: 'Clear filters', onAction: resetFilters }
        : { title: 'No open requests', detail: 'New requests will appear here after review.', action: 'Check again', onAction: refetch }

  const billSlides: Slide[] = deck.map((b, i) => {
    const amtUSD = Number(b.amount) / 1e6
    const category = b.category?.trim() || undefined
    const palettes: ('dawn' | 'alpine' | 'dusk' | 'mist')[] = ['dawn', 'alpine', 'dusk', 'mist']
    return {
      image: b.imageUrl || undefined,
      noImage: !b.imageUrl,
      title: b.title?.trim() || (category ? `${category} bill` : `Bill #${b.id}`),
      caption: b.pitch?.trim() || 'This bill is open for funding on Arc.',
      palette: palettes[i % palettes.length],
      seed: Number((b.id ?? 1n) % 100n) + 1,
      category,
      amountUSD: amtUSD,
      billId: b.id.toString(),
      requester: b.requester,
      isBookmarked: bookmarks.has(billKey(b)),
      fundedUSD: b.funded != null ? Number(b.funded) / 1e6 : 0,
      deadlineText: formatDeadlineDays(b.deadline),
      rawBill: b,
    }
  })

  const currentSlide = billSlides.length > 0 ? billSlides[carouselIndex % billSlides.length] : null
  const currentCarouselBill = currentSlide?.rawBill as Bill | undefined

  function handlePaySuccess() {
    const settled = payBill ?? undefined
    if (payBill && payBill.id != null) {
      const idStr = billKey(payBill)
      setQueue(prev => prev.filter(item => billKey(item) !== idStr))
      setPayBill(null)
      setExpandedDetail(false)
    }
    onPaySuccess?.(settled)
    void refetch()
  }

  if (!isConnected) {
  return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', gap: 24, textAlign: 'center' }}>
        <p style={{ font: '600 20px var(--serif)' }}>Connect your wallet to start swiping</p>
        <ConnectWalletButton />
      </div>
    )
  }

  // ── Reference-Matched In-Card Overlay ────────────────────────────────────
  const renderCardOverlay = (sl: Slide, index: number, _isTop: boolean) => {
    const fundedPct = sl.amountUSD && sl.amountUSD > 0
      ? Math.min(100, Math.round(((sl.fundedUSD ?? 0) / sl.amountUSD) * 100))
      : 0

    const deadlineSec = sl.rawBill?.deadline ? Number(sl.rawBill.deadline) : 0
    const hoursLeft = deadlineSec > 0 ? Math.ceil((deadlineSec - Date.now() / 1000) / 3600) : 999
    const isEndingSoon = hoursLeft > 0 && hoursLeft <= 48

    const money = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
    const goal = sl.amountUSD ?? 0
    const raised = sl.fundedUSD ?? 0
    const matchPills = sl.noImage
      ? [sl.category || 'Request', sl.rawBill?.payoutMode === 'external' ? 'External bill' : 'Direct wallet', sl.deadlineText || 'Open']
      : [sl.category || 'Invoice', sl.caption ? 'Has Pitch' : 'On-Chain', `$${goal.toLocaleString()} USDC`, sl.deadlineText || 'Open']

  return (
      <div className={`cd-overlay${sl.noImage ? ' cd-overlay--text-led' : ''}`}>
        {/* Top Segmented Dash Progress Bar + Ending Soon Ribbon */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          <div style={{ display: 'flex', gap: 4, width: '100%', paddingTop: 2 }}>
            {billSlides.slice(0, 8).map((_, dashIdx) => (
              <div
                key={dashIdx}
                style={{
                  flex: 1,
                  height: 3,
                  borderRadius: 99,
                  background: dashIdx === (index % Math.min(billSlides.length, 8))
                    ? (sl.noImage ? 'var(--primary)' : '#ffffff')
                    : (sl.noImage ? 'var(--border)' : 'rgba(255, 255, 255, 0.32)'),
                }}
              />
            ))}
          </div>

          {isEndingSoon && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: hoursLeft <= 12 ? 'var(--primary)' : 'var(--accent-subtle)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-sm)',
                borderRadius: 99,
                padding: '3px 10px',
                fontSize: 11,
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
              }}>
                <Clock size={11} strokeWidth={2.5} />
                <span>Ending soon · {hoursLeft}h left</span>
              </span>
            </div>
          )}
        </div>

        {/* Bottom Content Area (Tap-Zone opens Full Bill Detail View) */}
        <div
          className={sl.noImage ? 'cd-text-led-content' : undefined}
          onClick={() => setExpandedDetail(true)}
          role="button"
          tabIndex={0}
          onKeyDown={e => { if (e.key === 'Enter') setExpandedDetail(true) }}
          style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', cursor: 'pointer', pointerEvents: 'auto' }}
        >
          {/* Row 1: Title + Amount + Up-Arrow Expand Button */}
          <div style={{ display: 'flex', flexDirection: sl.noImage ? 'column' : 'row', alignItems: sl.noImage ? 'stretch' : 'flex-end', justifyContent: 'space-between', gap: sl.noImage ? 12 : 10 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', flexDirection: sl.noImage ? 'column' : 'row', alignItems: sl.noImage ? 'flex-start' : 'baseline', gap: sl.noImage ? 12 : 8 }}>
                <h3 style={{
                  font: sl.noImage ? '500 clamp(30px, 6vw, 38px)/1.06 var(--font-display)' : '700 clamp(22px, 5vw, 26px)/1.12 var(--sans)',
                  color: sl.noImage ? 'var(--text-primary)' : '#ffffff',
                  margin: 0,
                  whiteSpace: sl.noImage ? 'normal' : 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textShadow: sl.noImage ? 'none' : '0 2px 12px rgba(0,0,0,0.75)',
                  display: sl.noImage ? '-webkit-box' : 'block',
                  WebkitBoxOrient: sl.noImage ? 'vertical' : undefined,
                  WebkitLineClamp: sl.noImage ? 3 : undefined,
                }}>
                  {sl.title}
                </h3>
                <span style={{
                  font: sl.noImage ? '700 16px/1.4 var(--font-body)' : '600 clamp(18px, 4vw, 22px)/1 var(--sans)',
                  fontVariantNumeric: 'tabular-nums',
                  color: sl.noImage ? 'var(--text-secondary)' : 'rgba(255,255,255,0.92)',
                  flexShrink: 0,
                }}>
                  {sl.noImage ? `${money(raised)} of ${money(goal)} raised` : `${money(goal)} USDC`}
                </span>
              </div>

              {sl.noImage && sl.caption && <p className="cd-text-led-pitch">{sl.caption}</p>}

              {/* Partial Funding Progress Bar Inside Card */}
              <div style={{ marginTop: 6 }}>
                <div style={{
                  height: 6,
                  width: '100%',
                  background: sl.noImage ? 'var(--surface-muted)' : 'rgba(247, 245, 238, 0.28)',
                  border: sl.noImage ? '0' : '1px solid var(--border-strong)',
                  borderRadius: 99,
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%',
                    width: `${fundedPct}%`,
                    background: 'var(--primary)',
                    transition: 'width .35s ease',
                  }} />
                </div>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 6, marginTop: 4,
                  fontSize: 11.5, fontWeight: 600, color: sl.noImage ? 'var(--text-secondary)' : 'rgba(255,255,255,0.9)',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  <SlidersHorizontal size={11} />
                <span>{sl.noImage ? `${fundedPct}% funded` : `Bill #${sl.billId} · ${fundedPct}% funded · Arc Blockchain`}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); setExpandedDetail(true) }}
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: sl.noImage ? 'var(--surface-raised)' : 'rgba(20, 22, 28, 0.72)',
                backdropFilter: 'blur(10px)',
                border: sl.noImage ? '1px solid var(--border)' : '1px solid rgba(255,255,255,0.22)',
                color: sl.noImage ? 'var(--text-primary)' : '#ffffff',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
                pointerEvents: 'auto',
                flexShrink: 0,
              }}
              aria-label="Open bill details"
              title="View full bill"
            >
              <ArrowUp size={16} strokeWidth={2.2} />
            </button>
          </div>

          {/* Row 3: Editorial Print Tag Pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
            {matchPills.map(label => (
              <span
                key={label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  background: sl.noImage ? 'var(--surface-raised)' : 'var(--background)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 99,
                  padding: '3px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                }}
              >
                <span>{label}</span>
                <Check size={11} strokeWidth={2.8} color="var(--primary)" />
              </span>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // ── Editorial Print 5 Action Buttons Overlapping Bottom of Card ──
  const renderActions = (currSlide: Slide | null, controls: CardDeckControls) => {
    if (!currSlide || !currSlide.rawBill) return null
    const currentBill = currSlide.rawBill as Bill
    const isBookmarked = bookmarks.has(billKey(currentBill))

    const actionCircle = (size: number, bg = 'var(--surface)'): React.CSSProperties => ({
      width: size,
      height: size,
      borderRadius: '50%',
      background: bg,
      border: '1px solid var(--border-strong)',
      display: 'grid',
      placeItems: 'center',
      cursor: 'pointer',
    })

  return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 11,
        width: '100%',
        marginTop: -28,
        position: 'relative',
        zIndex: 25,
      }}>
        {/* 1. Rewind */}
        <button
          type="button"
          className="deck-action-btn"
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(10) } catch {} }
            controls.pullBack()
          }}
          style={{ ...actionCircle(46, 'var(--surface-muted)'), color: 'var(--text-primary)' }}
          aria-label="Rewind"
          title="Rewind"
        >
          <RotateCcw size={18} strokeWidth={2.2} />
        </button>

        {/* 2. Pass (Crisp White + Ink X) */}
        <button
          type="button"
          className="deck-action-btn deck-action-btn--lg"
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(12) } catch {} }
            controls.throwLeft()
          }}
          style={{ ...actionCircle(54, 'var(--surface)'), color: 'var(--text-secondary)' }}
          aria-label="Pass"
          title="Pass"
        >
          <X size={24} strokeWidth={2.8} />
        </button>

        {/* 3. Star / Bookmark (Butter Yellow) */}
        <button
          type="button"
          className="deck-action-btn"
          onClick={() => {
            toggleBookmark(billKey(currentBill))
          }}
          style={{
            ...actionCircle(46, isBookmarked ? 'var(--accent-subtle)' : 'var(--surface)'),
            color: 'var(--text-primary)',
          }}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Star bill'}
          title="Star Bill"
        >
          <Star size={19} strokeWidth={2.2} fill={isBookmarked ? 'var(--primary)' : 'none'} />
        </button>

        {/* 4. Settle / Pay (Burnt Terracotta Hero Circle) */}
        <button
          type="button"
          className="deck-action-btn deck-action-btn--lg"
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(18) } catch {} }
            setPayBill(currentBill)
          }}
          style={{ ...actionCircle(72, 'var(--primary)'), color: 'var(--on-primary)' }}
          aria-label="Settle bill"
          title={`Settle $${(Number(currentBill.amount) / 1e6).toFixed(0)} USDC`}
        >
          <DollarSign size={25} strokeWidth={2.8} />
        </button>

        {/* 5. Bridge / Quick Pay (Sage Mint Circle) */}
        <button
          type="button"
          className="deck-action-btn"
          onClick={() => {
            if (onCrossChainPay) onCrossChainPay(currentBill)
            else setPayBill(currentBill)
          }}
          style={{ ...actionCircle(46, 'var(--success-bg)'), color: 'var(--text-primary)' }}
          aria-label="Cross-chain bridge pay"
          title="Cross-Chain Bridge / Partial Pay"
        >
          <Zap size={18} strokeWidth={2.3} />
        </button>
      </div>
    )
  }

  // ── Expanded Full Bill Detail View ───────────────────────────────────────
  if (expandedDetail && currentSlide && currentCarouselBill) {
    const hasPhoto = Boolean(currentSlide.image)
    const fundedPct = currentSlide.amountUSD && currentSlide.amountUSD > 0
      ? Math.min(100, Math.round(((currentSlide.fundedUSD ?? 0) / currentSlide.amountUSD) * 100))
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
          {currentSlide.image && (
            <img
              src={currentSlide.image}
              alt={currentSlide.title || 'Bill'}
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
                onClick={() => setExpandedDetail(false)}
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
                      ${(currentSlide.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 6 })}
                    </span>
                    {currentCarouselBill.verificationStatus === 'verified' && <BadgeCheck size={19} color="var(--success)" aria-label="Verified" />}
                  </div>
                  <p style={{ font: '600 16px/1.3 var(--sans)', color: '#f8fafc', marginTop: 4 }}>{currentSlide.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedDetail(false)}
                  style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(18,19,24,0.68)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                  aria-label="Collapse bill details"
                >
                  <ChevronDown size={18} />
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14, paddingTop: 28 }}>
                <span style={{ color: 'var(--primary)', font: '700 12px/1.4 var(--font-body)' }}>{currentSlide.category || 'Request'}</span>
                <h2 style={{ color: 'var(--text-primary)', font: '500 clamp(34px, 9vw, 44px)/1.04 var(--font-display)', letterSpacing: '-.025em', overflowWrap: 'anywhere' }}>{currentSlide.title}</h2>
                {currentSlide.caption && <p style={{ color: 'var(--text-secondary)', font: '400 14px/1.55 var(--font-body)' }}>{currentSlide.caption}</p>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)' }}>
                  <span style={{ font: '700 22px/1.2 var(--font-body)', fontVariantNumeric: 'tabular-nums' }}>${(currentSlide.fundedUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                  <span style={{ color: 'var(--text-secondary)', font: '500 13px/1.4 var(--font-body)' }}>of ${(currentSlide.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} raised</span>
                  {currentCarouselBill.verificationStatus === 'verified' && <BadgeCheck size={17} color="var(--success)" aria-label="Verified" />}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 12 }}>
          {[
            { label: 'Amount', value: `$${(currentSlide.amountUSD ?? 0).toLocaleString()}` },
            { label: 'Funded', value: `${fundedPct}%` },
            { label: 'Deadline', value: currentSlide.deadlineText || 'Open' },
            { label: 'Bill', value: `#${currentSlide.billId}` },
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
              onClick={() => { if (currentCarouselBill) toggleBookmark(billKey(currentCarouselBill)) }}
              style={{ background: 'none', border: 0, color: currentSlide.isBookmarked ? 'var(--gold)' : 'var(--mute)', cursor: 'pointer', padding: 2 }}
              aria-label="Bookmark bill"
            >
              <Bookmark size={16} fill={currentSlide.isBookmarked ? 'var(--gold)' : 'none'} />
            </button>
          </div>
          <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--ink2)' }}>{currentSlide.caption}</p>
        </div>

        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 20, padding: '16px 18px', marginTop: 10, boxShadow: 'var(--shadow-sm)' }}>
          <h4 style={{ font: '700 15px var(--sans)', color: 'var(--ink)', marginBottom: 10 }}>More details</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
              <Tag size={13} color="var(--gold)" /> {currentSlide.category || 'Invoice'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
              <Layers size={13} color="var(--ok)" /> Arc Blockchain USDC
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, color: 'var(--ink2)' }}>
              <Clock size={13} color="var(--mute)" /> {currentSlide.deadlineText}
            </span>
            {currentSlide.requester && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--ink2)' }}>
                <Wallet size={13} color="var(--gold)" /> {currentSlide.requester.slice(0, 6)}…{currentSlide.requester.slice(-4)}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button
            type="button"
            onClick={() => setPayBill(currentCarouselBill)}
            style={{
              flex: 1, height: 48, borderRadius: 99, border: 0,
              background: 'var(--primary)', color: 'var(--on-primary)',
              font: '700 14px var(--sans)', cursor: 'pointer', boxShadow: 'var(--shadow-md)',
            }}
          >
            Settle ${(currentSlide.amountUSD ?? 0).toLocaleString()} USDC
          </button>
          {onCrossChainPay && (
            <button
              type="button"
              onClick={() => onCrossChainPay(currentCarouselBill)}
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
          onClose={() => setPayBill(null)}
          onSuccess={handlePaySuccess}
          onSwapPay={onSwapPay ? (b) => { setPayBill(null); setTimeout(() => onSwapPay(b), 320) } : undefined}
          onForwardPay={onForwardPay ? (b) => { setPayBill(null); setTimeout(() => onForwardPay(b), 320) } : undefined}
        />
      </div>
    )
  }

  const topTabs: { id: FilterOption; label: string }[] = [
    { id: 'All', label: 'For You' },
    { id: 'Starred', label: 'Starred' },
    ...CATEGORIES.map(c => ({ id: c as FilterOption, label: c })),
  ]

  const activeBillRemainingUSD = currentCarouselBill
    ? Math.max(0, Number(currentCarouselBill.amount - currentCarouselBill.funded) / 1e6)
    : 0
  const selectedGiftUSD = giftPreset === 'full' ? activeBillRemainingUSD : Number(giftPreset)
  const isExternalPayout = currentCarouselBill?.payoutAddress === '0x0000000000000000000000000000000000000000'
  const feeUSD = isExternalPayout ? selectedGiftUSD * 0.1 : selectedGiftUSD * 0.05
  const netToCauseUSD = Math.max(0, selectedGiftUSD - feeUSD)
  const latestAct = activity[0]
  const latestActTitle = latestAct
    ? (bills.find(b => b.id === latestAct.billId)?.title || `Bill #${latestAct.billId.toString()}`)
    : ''

  const renderDeckSkeleton = (cdH: string, cdW: string, aspect = '3 / 4.1', ar = 3 / 4.1) => (
    <div
      aria-busy="true"
      aria-label="Loading open requests"
      style={{
        width: '100%',
        height: cdH,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '6px 4px 0',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: cdW,
          aspectRatio: aspect,
          maxHeight: `calc(${cdH} * 0.88)`,
          maxWidth: `calc(${cdH} * 0.88 * ${ar})`,
          background: 'linear-gradient(160deg, #24211d 0%, #181715 100%)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 22,
          boxShadow: '0 22px 54px -14px rgba(0,0,0,0.28)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div style={{ width: 32, height: 32, border: '2.5px solid rgba(255,255,255,0.16)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'rgba(247,245,238,0.7)', letterSpacing: '0.01em' }}>
          Loading open bills…
        </span>
      </div>
      <div style={{ height: 28 }} aria-hidden="true" />
    </div>
  )

  return (
    <div
      className={isMobileFrame ? 'max-w-[440px] mx-auto w-full pb-1.5' : 'w-full pb-1.5'}
      tabIndex={0}
    >
      {/* ── PC Wide-Card Discover Workbench (matches reference setup in GoodBurn theme) ── */}
      {!isMobileFrame && (
        <div className="hidden lg:block gb-discover-stage max-w-[1040px] mx-auto w-full">
          {/* Header Row: Discover + Filter Pills */}
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <h1 style={{ font: '700 var(--text-h1)/1.15 var(--font-body)', letterSpacing: '-0.04em', color: 'var(--text-primary)', margin: 0 }}>
                Discover
              </h1>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 6 }}>
                Find a cause worth funding.
              </p>
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                aria-pressed={filter === 'All'}
                onClick={() => setFilter('All')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 99,
                  border: '1px solid var(--border-strong)',
                  background: filter === 'All' ? 'var(--accent-subtle)' : 'var(--surface-raised)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: filter === 'All' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                <Zap size={13} /> For you
              </button>
              <button
                type="button"
                aria-pressed={filter === 'Starred'}
                onClick={() => setFilter('Starred')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 99,
                  border: '1px solid var(--border-strong)',
                  background: filter === 'Starred' ? 'var(--accent-subtle)' : 'var(--surface-raised)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: filter === 'Starred' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                <Star size={13} /> Starred
              </button>
              <button
                type="button"
                onClick={() => setPcFilterOpen(o => !o)}
                aria-label="Filter categories and max amount"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid var(--border-strong)',
                  background: (filter !== 'All' && filter !== 'Starred') || maxFilter ? 'var(--primary)' : 'var(--surface)',
                  color: 'var(--text-primary)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <SlidersHorizontal size={15} />
              </button>

              {pcFilterOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 42,
                    right: 0,
                    zIndex: 50,
                    width: 260,
                    background: 'var(--card)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 14,
                    padding: 14,
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Category</span>
                    {(filter !== 'All' || maxFilter) && (
                      <button
                        type="button"
                        onClick={() => { setFilter('All'); setMaxFilter('') }}
                        style={{ background: 'none', border: 0, color: 'var(--primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
                    {CATEGORIES.map(c => {
                      const active = filter === c
  return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => { setFilter(c); setPcFilterOpen(false) }}
                          style={{
                            padding: '4px 9px',
                            borderRadius: 6,
                            border: '1px solid var(--border-strong)',
                            background: active ? 'var(--primary)' : 'var(--bg)',
                            color: 'var(--text-primary)',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {c}
                        </button>
                      )
                    })}
                  </div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                    Max USDC
                  </label>
                  <input
                    type="number"
                    value={maxFilter}
                    onChange={e => setMaxFilter(e.target.value)}
                    placeholder="Any amount"
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border-strong)',
                      background: 'var(--bg)',
                      fontSize: 12.5,
                      color: 'var(--ink)',
                      outline: 'none',
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 2-Column Stage: Tinder-like Swipe Deck + 3-Card Right Stack */}
          <div className="grid grid-cols-[minmax(280px,1fr)_minmax(290px,365px)] gap-7 items-start">
            {/* Left Column: Tinder-like Swipeable CardDeckCarousel */}
            <div className="max-w-[420px] mx-auto w-full min-w-0">
              {loading ? renderDeckSkeleton('clamp(440px, 60dvh, 560px)', 'min(100%, 400px)') : deck.length === 0 ? (
                <div
                  style={{
                    height: 470,
                    background: 'var(--card)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 18,
                    boxShadow: 'var(--shadow-sm)',
                    padding: 28,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    gap: 12,
                  }}
                >
                  <img
                    src="/goodburn/welcome/goodburn-wayfinder.webp"
                    alt=""
                    aria-hidden="true"
                    style={{ display: 'block', width: 'min(100%, 280px)', maxHeight: 170, objectFit: 'contain', borderRadius: 14, boxShadow: 'var(--shadow-sm)' }}
                  />
                  <h3 style={{ font: '600 var(--text-h3)/1.3 var(--font-body)', color: 'var(--ink)' }}>
                    {emptyState.title}
                  </h3>
                  <p style={{ fontSize: 13, color: 'var(--mute)', maxWidth: 260 }}>
                    {emptyState.detail}
                  </p>
                  <button
                    type="button"
                    onClick={emptyState.onAction}
                    style={{
                      background: 'var(--primary)',
                      color: 'var(--on-primary)',
                      border: '1px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-sm)',
                      borderRadius: 99,
                      padding: '8px 20px',
                      minHeight: 44,
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {emptyState.action}
                  </button>
                </div>
              ) : (
                <CardDeckCarousel
                  slides={billSlides}
                  height="clamp(440px, 60dvh, 560px)"
                  cardWidth="min(100%, var(--swipe-card-width))"
                  aspect="3 / 4.1"
                  scatter={0}
                  autoplay={0}
                  background="transparent"
                  ink="var(--ink)"
                  hideMeta={true}
                  disableDrag={false}
                  onChange={setCarouselIndex}
                  renderCardOverlay={renderCardOverlay}
                  renderActions={renderActions}
                />
              )}
            </div>

            {/* Right Column: 3-Card Stack (Giving balance, Gift settings + Quick Give, Latest gift) */}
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
                      if (currentCarouselBill) setPayBill(currentCarouselBill)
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
                        onClick={() => setGiftPreset(opt.id)}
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
                    onClick={() => setQuickGive(v => !v)}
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
          </div>
        </div>
      )}

      {/* Mobile Discover */}
      <div className={isMobileFrame ? 'block' : 'lg:hidden'}>
      <div className="mobile-discover">
      <header className="mobile-discover-intro">
        <h1 className="heading-1">Find your next good deed.</h1>
        <span>Discover causes worth giving to.</span>
      </header>
      {/* ── Reference Top Bar: [Sliders] [For You | Category | Category ...] [Zap] ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 4,
          position: 'relative',
        }}
        ref={filterRef}
      >
        {/* Left: Max $ Filter Toggle */}
        <button
          type="button"
          onClick={() => setFilterOpen(o => !o)}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: maxFilter ? 'var(--gold-dim)' : 'transparent',
            border: maxFilter ? '1px solid var(--gold)' : '1px solid transparent',
            color: maxFilter ? 'var(--gold)' : 'var(--ink)',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          aria-label="Filter by max amount"
          title="Filter by max amount"
        >
          <SlidersHorizontal size={18} />
        </button>

        {/* Center: Editorial Underline Tab Strip */}
        <div
          className="scrollbar-none"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            overflowX: 'auto',
            flex: 1,
            padding: '2px 18px 2px 4px',
            maskImage: 'linear-gradient(90deg, #000 86%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(90deg, #000 86%, transparent 100%)',
          }}
        >
          {topTabs.map(t => {
            const active = filter === t.id
  return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                style={{
                  padding: '7px 2px',
                  border: 0,
                  borderBottom: active ? '2px solid var(--primary)' : '2px solid transparent',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  background: 'transparent',
                  color: active ? 'var(--ink)' : 'var(--mute)',
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'color .15s ease, border-color .15s ease',
                }}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Right: Terracotta Instant Settle */}
        <button
          type="button"
          onClick={() => {
            if (currentCarouselBill) setPayBill(currentCarouselBill)
          }}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: 'var(--primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-sm)',
            color: 'var(--on-primary)',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          aria-label="Instant settle"
          title="Instant settle current bill"
        >
          <Zap size={16} strokeWidth={2.4} />
        </button>

        {/* Max $ Filter Popover */}
        {filterOpen && (
          <div style={{
            position: 'absolute',
            top: 44,
            left: 0,
            zIndex: 50,
            background: 'var(--glass-strong)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--line2)',
            borderRadius: 16,
            padding: 12,
            width: 'min(240px, calc(100vw - 28px))',
            boxShadow: 'var(--shadow-lg)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Max Bill Amount</span>
              {maxFilter && (
                <button
                  type="button"
                  onClick={() => setMaxFilter('')}
                  style={{ background: 'none', border: 0, color: 'var(--gold)', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                >
                  Clear
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px' }}>
              <span style={{ fontSize: 12, color: 'var(--mute)', fontWeight: 600 }}>$</span>
              <input
                type="number"
                aria-label="Maximum amount in USDC"
                value={maxFilter}
                onChange={e => setMaxFilter(e.target.value)}
                placeholder="Any USDC amount"
                style={{ flex: 1, background: 'transparent', border: 0, outline: 'none', fontSize: 13, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Full-Bleed Card Deck ── */}
      {loading ? renderDeckSkeleton(
        isMobileFrame ? 'clamp(460px, 68dvh, 620px)' : 'clamp(470px, calc(100dvh - 188px), 650px)',
        isMobileFrame ? 'min(90vw, 392px)' : 'min(94vw, 412px)',
        '3 / 4.2',
        3 / 4.2,
      ) : deck.length === 0 ? (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 12, textAlign: 'center', minHeight: 450, marginTop: 12,
          background: 'var(--card)',
          border: '1px solid var(--line2)', borderRadius: 24, padding: '32px 24px',
          boxShadow: 'var(--shadow-lg)',
        }}>
          <img
            src="/goodburn/welcome/goodburn-wayfinder.webp"
            alt=""
            aria-hidden="true"
            style={{ display: 'block', width: 'min(100%, 280px)', maxHeight: 170, objectFit: 'contain', borderRadius: 14, boxShadow: 'var(--shadow-sm)' }}
          />
          <div>
            <p style={{ font: '600 var(--text-h3)/1.3 var(--font-body)', color: 'var(--ink)', marginBottom: 6 }}>
              {emptyState.title}
            </p>
            <p style={{ color: 'var(--mute)', fontSize: 13, maxWidth: 260, margin: '0 auto' }}>
              {emptyState.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={emptyState.onAction}
            style={{
              background: 'var(--ink)',
              color: 'var(--bg2)', border: 0, borderRadius: 99,
              minHeight: 44, padding: '10px 24px', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginTop: 6,
            }}
          >
            {emptyState.action}
          </button>
        </div>
      ) : currentSlide && currentCarouselBill ? (() => {
        const percentage = currentCarouselBill.amount > 0n
          ? Math.min(100, Number((currentCarouselBill.funded * 1000n) / currentCarouselBill.amount) / 10)
          : 0
        const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6, minimumFractionDigits: 0 })
        const saveId = currentCarouselBill.id.toString()
        const saved = bookmarks.has(saveId)
        const skip = () => setCarouselIndex(index => (index + 1) % billSlides.length)
        const give = () => setPayBill(currentCarouselBill)

        return (
          <>
            <motion.article
              key={saveId}
              className={`mobile-campaign${currentSlide.image ? '' : ' mobile-campaign--text-led'}`}
              drag={reduceMotion ? false : 'x'}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.35}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                if (info.offset.x < -72) skip()
                else if (info.offset.x > 72) give()
              }}
            >
              {currentSlide.image && <img className="mobile-campaign-photo" src={currentSlide.image} alt="" draggable={false}
                onError={event => { event.currentTarget.hidden = true }} />}
              <div className="mobile-campaign-meta">
                <span>{currentSlide.category || 'Request'}</span>
                {currentCarouselBill.verificationStatus === 'verified' && (
                  <span className="mobile-campaign-verified"><BadgeCheck size={14} /> Verified</span>
                )}
              </div>
              <h2 className="campaign-title">{currentSlide.title}</h2>
              <p className="mobile-campaign-pitch">{currentSlide.caption}</p>
              <div className="mobile-campaign-amount">
                <strong>{money.format(currentSlide.fundedUSD ?? 0)}</strong>
                <span>of {money.format(currentSlide.amountUSD ?? 0)} raised</span>
              </div>
              <div className="mobile-campaign-progress" role="progressbar" aria-label="Campaign funding" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
                <span style={{ width: `${percentage}%` }} />
              </div>
              <div className="mobile-campaign-meta">
                <p className="mobile-campaign-caption">{percentage}% funded</p>
                <button type="button" className="mobile-campaign-details" onClick={() => setExpandedDetail(true)}>View details</button>
              </div>
            </motion.article>
            <div className="mobile-campaign-actions" aria-label="Campaign actions">
              <button type="button" onClick={skip} disabled={billSlides.length < 2}><span><X size={21} /></span>Skip</button>
              <button type="button" className="mobile-give" onClick={give}><span><Heart size={25} /></span>Give</button>
              <button type="button" onClick={() => toggleBookmark(saveId)} aria-pressed={saved}>
                <span><Bookmark size={19} fill={saved ? 'currentColor' : 'none'} /></span>{saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </>
        )
      })() : null}
      </div>
      </div>

      <PaySheet
        bill={payBill}
        onClose={() => setPayBill(null)}
        onSuccess={handlePaySuccess}
        onSwapPay={onSwapPay ? (b) => { setPayBill(null); setTimeout(() => onSwapPay(b), 320) } : undefined}
        onForwardPay={onForwardPay ? (b) => { setPayBill(null); setTimeout(() => onForwardPay(b), 320) } : undefined}
      />

    </div>
  )
}
