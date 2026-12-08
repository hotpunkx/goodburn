import { useState, useEffect } from 'react'
import { motion, useMotionValue, useTransform, useAnimation, type PanInfo } from 'framer-motion'
import { formatUnits } from 'viem'
import { Car, FileText, GraduationCap, Home, Lightbulb, ShoppingCart, Smartphone, Star, Stethoscope } from 'lucide-react'
import type { Bill } from '../types'
import { CATEGORY_COLORS } from '../types'
import { USDC_DECIMALS, formatAddress } from '../contract'

interface SwipeCardProps {
  bill:              Bill
  onSwipeRight:      (bill: Bill) => void
  onSwipeLeft:       (bill: Bill) => void
  zIndex:            number
  isTop:             boolean
  offset:            number   // 0 = top, 1 = second, 2 = third
  isBookmarked?:     boolean
  onToggleBookmark?: (id: bigint) => void
}

function daysLeft(deadline: bigint) {
  const diff = Number(deadline) - Date.now() / 1000
  if (diff <= 0) return 'Expired'
  const d = Math.ceil(diff / 86400)
  return `${d}d left`
}

/** Color avatar from address */
function Avatar({ addr }: { addr?: string }) {
  const safeAddr = addr && typeof addr === 'string' && addr.length >= 4 ? addr : '0x0000'
  const hue = (parseInt(safeAddr.slice(2, 4), 16) || 0) * 1.4
  return (
    <div style={{
      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
      background: `linear-gradient(135deg,hsl(${hue},60%,60%),hsl(${(hue+60)%360},60%,45%))`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#fff', fontSize: 12, fontWeight: 700,
    }}>{safeAddr.slice(2, 4).toUpperCase()}</div>
  )
}

/** Category icon placeholder */
function CategoryIcon({ cat }: { cat?: string }) {
  const props = { size: 48, strokeWidth: 1.5 }
  switch (cat) {
    case 'Medical': return <Stethoscope {...props} />
    case 'Rent': return <Home {...props} />
    case 'Groceries': return <ShoppingCart {...props} />
    case 'Education': return <GraduationCap {...props} />
    case 'Transport': return <Car {...props} />
    case 'Utilities': return <Lightbulb {...props} />
    case 'Subscription': return <Smartphone {...props} />
    default: return <FileText {...props} />
  }
}

export function SwipeCard({ bill, onSwipeRight, onSwipeLeft, zIndex, isTop, offset, isBookmarked, onToggleBookmark }: SwipeCardProps) {
  const x        = useMotionValue(0)
  const rotate   = useTransform(x, [-220, 0, 220], [-18, 0, 18])
  const paidOp   = useTransform(x, [40, 130],   [0, 1])
  const nopeOp   = useTransform(x, [-130, -40], [1, 0])
  const controls = useAnimation()
  const [dragging, setDragging] = useState(false)

  // amount: whole dollars, no decimals (like spec: $480 not $480.00)
  const amountBig = typeof bill.amount === 'bigint' ? bill.amount : BigInt(bill.amount ?? 0)
  const fundedBig = typeof bill.funded === 'bigint' ? bill.funded : BigInt(bill.funded ?? 0)
  let amtFloat = 0
  try {
    amtFloat = parseFloat(formatUnits(amountBig, USDC_DECIMALS)) || 0
  } catch {}
  const amt      = amtFloat % 1 === 0
    ? amtFloat.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : amtFloat.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const pct     = amountBig > 0n ? Math.min(100, Math.round(Number(fundedBig * 100n / amountBig))) : 0
  const catCol  = CATEGORY_COLORS[bill.category ?? ''] ?? '#6b6580'
  const peekY   = offset * 14
  const peekSc  = 1 - offset * 0.045
  const peekOp  = 1 - offset * 0.25

  useEffect(() => {
    x.set(0)
    void controls.set({ x: 0, rotate: 0, opacity: 1 })
  }, [bill.id, isTop, controls, x])

  async function handleDragEnd(_: unknown, info: PanInfo) {
    setDragging(false)
    const swipedRight = info.offset.x > 80 || info.velocity.x > 400
    const swipedLeft  = info.offset.x < -80 || info.velocity.x < -400

    if (swipedRight) {
      if ('vibrate' in navigator) {
        try { navigator.vibrate(14) } catch {}
      }
      await controls.start({ x: 650, opacity: 0, transition: { duration: 0.28 } })
      onSwipeRight(bill)
    } else if (swipedLeft) {
      if ('vibrate' in navigator) {
        try { navigator.vibrate(10) } catch {}
      }
      await controls.start({ x: -650, opacity: 0, transition: { duration: 0.28 } })
      onSwipeLeft(bill)
    } else {
      void controls.start({ x: 0, rotate: 0, transition: { type: 'spring', stiffness: 320, damping: 30 } })
    }
  }

  return (
    <motion.div
      className="swipe-card"
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        y: peekY,
        scale: peekSc,
        opacity: peekOp,
        zIndex,
        position: 'absolute', inset: 0,
        borderRadius: 22,
        background: 'linear-gradient(170deg, var(--card) 0%, var(--card2) 100%)',
        border: isTop ? '1px solid var(--line-gold)' : '1px solid var(--line)',
        boxShadow: isTop
          ? '0 24px 50px -15px rgba(0,0,0,0.7), inset 0 1px 0 rgba(212,175,55,0.2)'
          : '0 10px 25px -10px rgba(0,0,0,0.4)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}
      animate={controls}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={(...args) => { void handleDragEnd(...args) }}
      whileTap={isTop ? { scale: 0.99 } : {}}
    >
      {/* subtle inner shine */}
      <div style={{ position: 'absolute', inset: 0, borderRadius: 22, pointerEvents: 'none', background: 'linear-gradient(120deg,transparent 30%,rgba(212,175,55,0.04) 50%,transparent 70%)' }} />

      {/* image / cover text / placeholder */}
      <div style={{ position: 'relative', height: 'clamp(120px, 20vh, 180px)', flexShrink: 0, overflow: 'hidden', background: 'var(--card2)' }}>
        {bill.imageUrl ? (
          <img
            src={bill.imageUrl}
            alt={bill.title ?? ''}
            style={
              bill.imageUrl.includes('/goodburn/presets/')
                ? { width: '100%', height: '100%', objectFit: 'cover' }
                : { width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(7px)', transform: 'scale(1.14)' }
            }
          />
        ) : bill.coverText ? (
          <div style={{
            width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '44px 20px 18px', textAlign: 'center',
            background: 'radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--primary) 12%, transparent), transparent 65%), var(--card2)',
          }}>
            <p style={{
              font: '600 clamp(15px, 2.6vw, 19px)/1.3 var(--serif)',
              color: 'var(--ink)',
              margin: 0,
              maxWidth: '90%',
            }}>
              “{bill.coverText}”
            </p>
          </div>
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: .08, color: 'var(--ink)' }}>
            <CategoryIcon cat={bill.category} />
          </div>
        )}
        {/* gradient overlay to blend into card */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 50, background: 'linear-gradient(transparent, var(--card))', pointerEvents: 'none' }} />

        {/* category chip + trust badge */}
        <div style={{ position: 'absolute', top: 10, left: 12, display: 'flex', alignItems: 'center', gap: 6, zIndex: 10 }}>
          {bill.category && (
            <span style={{
              background: 'rgba(10,11,14,0.75)', border: '1px solid var(--line)',
              color: 'var(--ink)', fontSize: 11, fontWeight: 600,
              padding: '3px 9px', borderRadius: 6, backdropFilter: 'blur(8px)',
            }}>
              {bill.category}
            </span>
          )}
          <span style={{
            background: 'rgba(6,78,59,0.4)', border: '1px solid rgba(52,211,153,0.3)',
            color: 'var(--ok)', fontSize: 11, fontWeight: 600,
            padding: '3px 8px', borderRadius: 6, backdropFilter: 'blur(8px)',
          }}>
            Verified on Arc
          </span>
        </div>

        {/* Star bookmark button */}
        {onToggleBookmark && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleBookmark(bill.id)
            }}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark bill'}
            style={{
              position: 'absolute', top: 10, right: 12, zIndex: 20,
              width: 34, height: 34, borderRadius: 8,
              background: isBookmarked ? 'rgba(212,175,55,0.22)' : 'rgba(10,11,14,0.75)',
              border: isBookmarked ? '1px solid var(--line-gold)' : '1px solid var(--line)',
              color: isBookmarked ? 'var(--gold)' : 'var(--mute)',
              display: 'grid', placeItems: 'center', cursor: 'pointer',
              backdropFilter: 'blur(8px)', transition: 'all .15s',
            }}
          >
            <Star size={16} fill={isBookmarked ? 'var(--gold)' : 'none'} color={isBookmarked ? 'var(--gold)' : 'var(--mute)'} />
          </button>
        )}

        {/* PAID / NOPE stamps — top card only */}
        {isTop && (
          <>
            <motion.div style={{
              opacity: paidOp, position: 'absolute', top: 24, right: 18,
              transform: 'rotate(10deg)', border: '2px solid var(--ok)',
              color: 'var(--ok)', borderRadius: 8, padding: '4px 14px',
              fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 22,
              letterSpacing: 2, pointerEvents: 'none', background: 'rgba(6,78,59,0.2)',
            }}>
              SETTLED
            </motion.div>
            <motion.div style={{
              opacity: nopeOp, position: 'absolute', top: 24, left: 18,
              transform: 'rotate(-10deg)', border: '2px solid var(--danger)',
              color: 'var(--danger)', borderRadius: 8, padding: '4px 14px',
              fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 22,
              letterSpacing: 2, pointerEvents: 'none', background: 'rgba(127,29,29,0.2)',
            }}>
              PASSED
            </motion.div>
          </>
        )}
      </div>

      {/* card body */}
      <div style={{ padding: '14px 18px 20px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>

        {/* requester row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar addr={bill.requester} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 600, fontSize: 13, fontFamily: 'var(--mono)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {formatAddress(bill.requester)}
            </span>
            <span style={{ fontSize: 11, color: 'var(--mute)' }}>Invoice applicant</span>
          </div>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)', flexShrink: 0, fontFamily: 'var(--mono)' }}>
            {daysLeft(bill.deadline)}
          </span>
        </div>

        {/* payout address — shown only when different from requester */}
        {bill.payoutAddress && bill.payoutAddress !== bill.requester &&
         bill.payoutAddress !== '0x0000000000000000000000000000000000000000' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 6, padding: '4px 8px' }}>
            <span style={{ fontSize: 9, color: 'var(--mute)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em' }}>Settles to</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--gold)', fontFamily: 'var(--mono)' }}>{formatAddress(bill.payoutAddress)}</span>
          </div>
        )}

        {/* amount */}
        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ font: '600 clamp(38px, 10vw, 56px)/1 var(--serif)', letterSpacing: -1.5, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
              ${amt}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gold)', fontFamily: 'var(--mono)' }}>USDC</span>
          </div>
          <p style={{ font: '600 clamp(16px, 4.5vw, 19px) var(--serif)', marginTop: 2, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {bill.title ?? `Bill #${bill.id.toString()}`}
          </p>
        </div>

        {/* pitch */}
        {bill.pitch && (
          <p style={{ color: 'var(--mute)', fontSize: 13, fontStyle: 'italic', flex: 1, lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
            "{bill.pitch}"
          </p>
        )}

        {/* funded progress */}
        {bill.funded > 0n && (
          <div>
            <div style={{ height: 4, background: 'var(--s2)', borderRadius: 4, overflow: 'hidden', margin: '4px 0 2px' }}>
              <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg, #d4af37, #e8ca68)', transition: 'width .5s' }} />
            </div>
            <p style={{ fontSize: 11, color: 'var(--mute)', fontFamily: 'var(--mono)' }}>{pct}% settled</p>
          </div>
        )}

        {/* bottom chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
          {bill.category && (
            <span style={{ fontSize: 11, fontWeight: 500, background: 'var(--s1)', border: '1px solid var(--line)', padding: '3px 8px', borderRadius: 6, color: 'var(--mute)' }}>
              {bill.category}
            </span>
          )}
          <span style={{ fontSize: 11, fontWeight: 500, background: 'var(--s1)', border: '1px solid var(--line)', padding: '3px 8px', borderRadius: 6, color: 'var(--mute)' }}>
            {daysLeft(bill.deadline)}
          </span>
          <span style={{ fontSize: 11, fontWeight: 500, background: 'var(--s1)', border: '1px solid var(--line)', padding: '3px 8px', borderRadius: 6, color: 'var(--gold)' }}>
            Arc Blockchain USDC
          </span>
        </div>

        {isTop && !dragging && (
          <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--mute)', marginTop: 2, letterSpacing: '0.02em' }}>
            ← pass &nbsp;·&nbsp; settle in full →
          </p>
        )}
      </div>
    </motion.div>
  )
}
