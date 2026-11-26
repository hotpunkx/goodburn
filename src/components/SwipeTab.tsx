import { useState, useCallback, useEffect, useRef } from 'react'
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
} from 'lucide-react'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { ConnectWalletButton } from './ConnectWalletButton'
import { PaySheet } from './PaySheet'
import CardDeckCarousel, { type Slide, type CardDeckControls } from './ui/card-deck-carousel'
import type { Bill, Category } from '../types'
import { CATEGORIES } from '../types'

const CATEGORY_IMAGES: Record<string, string> = {
  Medical:   'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?q=80&w=1200&auto=format&fit=crop',
  Rent:      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?q=80&w=1200&auto=format&fit=crop',
  Education: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?q=80&w=1200&auto=format&fit=crop',
  Utilities: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?q=80&w=1200&auto=format&fit=crop',
  Groceries: 'https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1200&auto=format&fit=crop',
  Emergency: 'https://images.unsplash.com/photo-1548767797-d8c844163c4c?q=80&w=1200&auto=format&fit=crop',
  Startup:   'https://images.unsplash.com/photo-1559136555-9303baea8ebd?q=80&w=1200&auto=format&fit=crop',
  Other:     'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?q=80&w=1200&auto=format&fit=crop',
}

interface SwipeTabProps {
  bills:            Bill[]
  loading:          boolean
  refetch:          () => void
  initialFilter?:   Category | 'All'
  focusBillId?:     string | null
  onPaySuccess?:    (bill?: Bill) => void
  onCrossChainPay?: (bill: Bill) => void
  onSwapPay?:       (bill: Bill) => void
  onForwardPay?:    (bill: Bill) => void
}

const SHOWCASE_BILLS: Bill[] = [
  {
    id: 1001n,
    requester: '0x89205A3A3b2A69De6Dbf7f01ED13B2108B2c43e7',
    payoutAddress: '0x89205A3A3b2A69De6Dbf7f01ED13B2108B2c43e7',
    amount: 480_000_000n,
    funded: 0n,
    metadataURI: '',
    deadline: BigInt(Math.floor(Date.now() / 1000) + 86400 * 18),
    status: 'Open',
    paidBy: '0x0000000000000000000000000000000000000000',
    paidAt: 0n,
    txNote: '',
    title: 'Emergency Asthmatic Medical Copay',
    pitch: 'Unexpected respiratory flare-up required immediate emergency care. Copay is crushing my monthly household budget.',
    category: 'Medical',
  },
  {
    id: 1002n,
    requester: '0x3530c112e5F313c4e0b0299f074d2847ff84D654',
    payoutAddress: '0x3530c112e5F313c4e0b0299f074d2847ff84D654',
    amount: 1250_000_000n,
    funded: 300_000_000n,
    metadataURI: '',
    deadline: BigInt(Math.floor(Date.now() / 1000) + 86400 * 12),
    status: 'Open',
    paidBy: '0x0000000000000000000000000000000000000000',
    paidAt: 0n,
    txNote: '',
    title: 'Studio Apartment Monthly Lease',
    pitch: 'Landlord raised rent right after my freelance contract concluded. Need to bridge the gap before the new project starts.',
    category: 'Rent',
  },
  {
    id: 1003n,
    requester: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    payoutAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    amount: 340_000_000n,
    funded: 0n,
    metadataURI: '',
    deadline: BigInt(Math.floor(Date.now() / 1000) + 86400 * 25),
    status: 'Open',
    paidBy: '0x0000000000000000000000000000000000000000',
    paidAt: 0n,
    txNote: '',
    title: 'Winter Semester Textbooks & Labs',
    pitch: 'Biochemistry laboratory access fees and required organic chemistry manuals for junior pre-med curriculum.',
    category: 'Education',
  },
  {
    id: 1004n,
    requester: '0x2546BcD3c84621e976D8185a91A922aE77ECEc30',
    payoutAddress: '0x2546BcD3c84621e976D8185a91A922aE77ECEc30',
    amount: 195_000_000n,
    funded: 60_000_000n,
    metadataURI: '',
    deadline: BigInt(Math.floor(Date.now() / 1000) + 86400 * 8),
    status: 'Open',
    paidBy: '0x0000000000000000000000000000000000000000',
    paidAt: 0n,
    txNote: '',
    title: 'Sub-Zero Heating & Utility Ledger',
    pitch: 'Unusually frigid freeze hit early this season. Keeping the heat functioning while caring for my elderly mother.',
    category: 'Utilities',
  },
  {
    id: 1005n,
    requester: '0xbDA5747bFD65F08deb54cb465eB87D40e51B197E',
    payoutAddress: '0xbDA5747bFD65F08deb54cb465eB87D40e51B197E',
    amount: 620_000_000n,
    funded: 0n,
    metadataURI: '',
    deadline: BigInt(Math.floor(Date.now() / 1000) + 86400 * 15),
    status: 'Open',
    paidBy: '0x0000000000000000000000000000000000000000',
    paidAt: 0n,
    txNote: '',
    title: 'Golden Retriever Emergency Dental Surgery',
    pitch: 'Barnaby fractured a molar chewing on an ice toy. He is the gentlest companion and deserves to eat without pain.',
    category: 'Medical',
  },
]

type FilterOption = 'All' | 'Starred' | Category

function formatDeadlineDays(deadline: bigint | undefined): string {
  if (!deadline || deadline === 0n) return 'Open'
  const diffDays = Math.max(0, Math.ceil((Number(deadline) - Date.now() / 1000) / 86400))
  return diffDays === 0 ? 'Due today' : `${diffDays}d left`
}

export function SwipeTab({ bills, loading, refetch, initialFilter = 'All', focusBillId, onPaySuccess, onCrossChainPay, onSwapPay, onForwardPay }: SwipeTabProps) {
  const { isConnected } = useEffectiveAccount()
  const [queue,          setQueue]          = useState<Bill[]>([])
  const [payBill,        setPayBill]        = useState<Bill | null>(null)
  const [filter,         setFilter]         = useState<FilterOption>(initialFilter)

  useEffect(() => {
    setFilter(initialFilter)
  }, [initialFilter])
  const [maxFilter,      setMaxFilter]      = useState('')
  const [carouselIndex,  setCarouselIndex]  = useState(0)
  const [filterOpen,     setFilterOpen]     = useState(false)
  const [expandedDetail, setExpandedDetail] = useState(false)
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
    const openOnChain = (bills ?? []).filter(b => b && b.status === 'Open')
    const source = openOnChain.length > 0 ? openOnChain : SHOWCASE_BILLS

    setQueue(prev => {
      if (prev.length === 0) return [...source].reverse()
      const prevIds = new Set(prev.filter(p => p && p.id != null).map(p => p.id.toString()))
      const newItems = openOnChain.filter(s => s && s.id != null && !prevIds.has(s.id.toString()))
      if (newItems.length > 0) return [...prev, ...newItems]
      return prev
    })
  }, [bills])

  // Filtered deck from the active queue (prioritizing focusBillId from ?bill= deep-link)
  const deck = queue
    .filter(b => {
      if (!b || b.id == null) return false
      const idStr = b.id.toString()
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
      if (a.id.toString() === focusBillId) return -1
      if (b.id.toString() === focusBillId) return 1
      return 0
    })

  const billSlides: Slide[] = deck.map((b, i) => {
    const amtUSD = Number(b.amount) / 1e6
    const palettes: ('dawn' | 'alpine' | 'dusk' | 'mist')[] = ['dawn', 'alpine', 'dusk', 'mist']
    return {
      image: b.imageUrl || CATEGORY_IMAGES[b.category ?? ''] || undefined,
      title: b.title || `${b.category} Invoice`,
      caption: b.pitch || `${b.category} bill awaiting settlement on Arc.`,
      palette: palettes[i % palettes.length],
      seed: Number((b.id ?? 1n) % 100n) + 1,
      category: b.category,
      amountUSD: amtUSD,
      billId: b.id?.toString(),
      requester: b.requester,
      isBookmarked: b.id != null ? bookmarks.has(b.id.toString()) : false,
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
      const idStr = payBill.id.toString()
      setQueue(prev => prev.filter(item => item && item.id != null && item.id.toString() !== idStr))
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

    const matchPills = [
      sl.category || 'Invoice',
      sl.caption ? 'Has Pitch' : 'On-Chain',
      `$${(sl.amountUSD ?? 0).toLocaleString()} USDC`,
      sl.deadlineText || 'Open',
    ]

    return (
      <div className="cd-overlay">
        {/* Top Segmented Dash Progress Bar (exact Tinder reference) */}
        <div style={{ display: 'flex', gap: 4, width: '100%', paddingTop: 2 }}>
          {billSlides.slice(0, 8).map((_, dashIdx) => (
            <div
              key={dashIdx}
              style={{
                flex: 1,
                height: 3,
                borderRadius: 99,
                background: dashIdx === (index % Math.min(billSlides.length, 8))
                  ? '#ffffff'
                  : 'rgba(255, 255, 255, 0.32)',
              }}
            />
          ))}
        </div>

        {/* Bottom Content Area (exact Tinder reference) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          {/* Row 1: Title + Amount + Up-Arrow Expand Button */}
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <h3 style={{
                  font: '700 clamp(22px, 5vw, 26px)/1.12 var(--sans)',
                  color: '#ffffff',
                  margin: 0,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textShadow: '0 2px 12px rgba(0,0,0,0.75)',
                }}>
                  {sl.title}
                </h3>
                <span style={{
                  font: '600 clamp(18px, 4vw, 22px)/1 var(--sans)',
                  fontVariantNumeric: 'tabular-nums',
                  color: 'rgba(255,255,255,0.92)',
                  flexShrink: 0,
                }}>
                  ${(sl.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </span>
              </div>

              {/* Row 2: Subtitle ("Matched 4 Preferences" equivalent) */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6, marginTop: 4,
                fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,0.88)',
              }}>
                <SlidersHorizontal size={12} />
                <span>Bill #{sl.billId} · {fundedPct}% funded · Arc L1</span>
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
                background: 'rgba(20, 22, 28, 0.72)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255,255,255,0.22)',
                color: '#ffffff',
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
                  background: '#f7f5ee',
                  border: '1.5px solid #181715',
                  borderRadius: 99,
                  padding: '3px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#181715',
                }}
              >
                <span>{label}</span>
                <Check size={11} strokeWidth={2.8} color="#ea6a32" />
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
    const isBookmarked = currSlide.billId ? bookmarks.has(currSlide.billId) : false

    const actionCircle = (size: number, bg = '#ffffff', shadow = '2px 2px 0 #181715'): React.CSSProperties => ({
      width: size,
      height: size,
      borderRadius: '50%',
      background: bg,
      border: '1.5px solid #181715',
      display: 'grid',
      placeItems: 'center',
      cursor: 'pointer',
      boxShadow: shadow,
      transition: 'transform .14s ease',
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
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(10) } catch {} }
            controls.pullBack()
          }}
          style={{ ...actionCircle(46, '#ede9de'), color: '#181715' }}
          aria-label="Rewind"
          title="Rewind"
        >
          <RotateCcw size={18} strokeWidth={2.2} />
        </button>

        {/* 2. Pass (Crisp White + Ink X) */}
        <button
          type="button"
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(12) } catch {} }
            controls.throwLeft()
          }}
          style={{ ...actionCircle(54, '#ffffff', '3px 3px 0 #181715'), color: '#d64045' }}
          aria-label="Pass"
          title="Pass"
        >
          <X size={24} strokeWidth={2.8} />
        </button>

        {/* 3. Star / Bookmark (Butter Yellow) */}
        <button
          type="button"
          onClick={() => {
            if (currSlide.billId) toggleBookmark(currSlide.billId)
          }}
          style={{
            ...actionCircle(46, isBookmarked ? '#edd89d' : '#f7f5ee'),
            color: '#181715',
          }}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Star bill'}
          title="Star Bill"
        >
          <Star size={19} strokeWidth={2.2} fill={isBookmarked ? '#ea6a32' : 'none'} />
        </button>

        {/* 4. Settle / Pay (Burnt Terracotta Hero Circle) */}
        <button
          type="button"
          onClick={() => {
            if ('vibrate' in navigator) { try { navigator.vibrate(18) } catch {} }
            setPayBill(currentBill)
          }}
          style={{ ...actionCircle(56, '#ea6a32', '3px 3px 0 #181715'), color: '#181715' }}
          aria-label="Settle bill"
          title={`Settle $${(Number(currentBill.amount) / 1e6).toFixed(0)} USDC`}
        >
          <DollarSign size={25} strokeWidth={2.8} />
        </button>

        {/* 5. Bridge / Quick Pay (Sage Mint Circle) */}
        <button
          type="button"
          onClick={() => {
            if (onCrossChainPay) onCrossChainPay(currentBill)
            else setPayBill(currentBill)
          }}
          style={{ ...actionCircle(46, '#c7dec9'), color: '#181715' }}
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
          background: 'var(--card)',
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
            display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
            background: 'linear-gradient(180deg, rgba(12,13,18,0.12) 0%, rgba(12,13,18,0.2) 55%, rgba(10,11,15,0.88) 95%)',
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ font: '700 32px/1 var(--serif)', fontVariantNumeric: 'tabular-nums', color: '#ffffff' }}>
                    ${(currentSlide.amountUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                  <BadgeCheck size={19} color="#38bdf8" fill="#0ea5e9" stroke="#ffffff" />
                </div>
                <p style={{ font: '600 16px/1.3 var(--sans)', color: '#f8fafc', marginTop: 4 }}>{currentSlide.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedDetail(false)}
                style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: 'rgba(18,19,24,0.68)', border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer',
                }}
                aria-label="Collapse bill details"
              >
                <ChevronDown size={18} />
              </button>
            </div>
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
              onClick={() => { if (currentSlide.billId) toggleBookmark(currentSlide.billId) }}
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
              <Layers size={13} color="var(--ok)" /> Arc L1 USDC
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
              background: '#e4f64b', color: '#0d0d10',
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

  return (
    <div style={{ maxWidth: 440, margin: '0 auto', width: '100%', paddingBottom: 6 }} tabIndex={0}>
      {/* ── Reference Top Bar: [Sliders] [For You | Category | Category ...] [Zap] ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        marginBottom: 4,
        position: 'relative',
      }} ref={filterRef}>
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
        <div className="scrollbar-none" style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          overflowX: 'auto',
          flex: 1,
          padding: '2px 4px',
        }}>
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
                  borderBottom: active ? '2px solid #ea6a32' : '2px solid transparent',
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
            background: '#ea6a32',
            border: '1.5px solid #181715',
            boxShadow: '2px 2px 0 #181715',
            color: '#181715',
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
            width: 240,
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
      {loading ? (
        <div style={{ height: 480, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 34, height: 34, border: '2px solid var(--line)', borderTopColor: 'var(--gold)', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
        </div>
      ) : deck.length === 0 ? (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 12, textAlign: 'center', minHeight: 450, marginTop: 12,
          background: 'var(--card)',
          border: '1px solid var(--line2)', borderRadius: 24, padding: '32px 24px',
          boxShadow: 'var(--shadow-lg)',
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: 'var(--gold-dim)',
            border: '1px solid var(--line-gold)',
            display: 'grid', placeItems: 'center',
            color: 'var(--gold)',
          }}>
            {filter === 'Starred' ? <Star size={24} /> : <Flame size={24} />}
          </div>
          <div>
            <p style={{ font: '700 22px var(--serif)', color: 'var(--ink)', marginBottom: 6 }}>
              {filter === 'Starred' ? 'No Starred Bills' : 'Queue Clear'}
            </p>
            <p style={{ color: 'var(--mute)', fontSize: 13, maxWidth: 260, margin: '0 auto' }}>
              {filter === 'Starred'
                ? 'Tap the blue star button on any bill to save it here.'
                : 'Reset active filters to browse all open bills.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setFilter('All'); setMaxFilter('') }}
            style={{
              background: 'var(--ink)',
              color: 'var(--bg2)', border: 0, borderRadius: 99,
              padding: '10px 24px', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginTop: 6,
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <CardDeckCarousel
          slides={billSlides}
          height="clamp(530px, 73vh, 620px)"
          cardWidth="min(96vw, 420px)"
          aspect="3 / 4.35"
          scatter={0}
          autoplay={0}
          background="transparent"
          ink="var(--ink)"
          hideMeta={true}
          onChange={setCarouselIndex}
          renderCardOverlay={renderCardOverlay}
          renderActions={renderActions}
        />
      )}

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
