import { Users } from 'lucide-react'
import type { Bill, Category, Tab } from '../types'
import { CATEGORIES } from '../types'
import { isDonorEligible } from '../donorEligibility'

const CATEGORY_CARDS: { category: Category; subtitle: string; image: string }[] = [
  {
    category: 'Medical',
    subtitle: 'Urgent care & copays',
    image: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?q=80&w=800&auto=format&fit=crop',
  },
  {
    category: 'Rent',
    subtitle: 'Housing & lease relief',
    image: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?q=80&w=800&auto=format&fit=crop',
  },
  {
    category: 'Education',
    subtitle: 'Tuition, books & labs',
    image: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?q=80&w=800&auto=format&fit=crop',
  },
  {
    category: 'Utilities',
    subtitle: 'Power, heat & water',
    image: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?q=80&w=800&auto=format&fit=crop',
  },
]

interface ExploreTabProps {
  bills: Bill[]
  onSelectCategory: (category: Category | 'All') => void
  onNavigate: (tab: Tab) => void
}

export function ExploreTab({ bills, onSelectCategory, onNavigate }: ExploreTabProps) {
  const openBills = (bills ?? []).filter(isDonorEligible)

  function countFor(cat: Category): number {
    const n = openBills.filter(b => b.category === cat).length
    return n
  }

  return (
    <div className="max-w-6xl mx-auto w-full px-4 pb-10">
      {/* Desktop Bento Hero: Featured Deck + Top Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className="lg:col-span-7"
          style={{
            position: 'relative',
            width: '100%',
            minHeight: 320,
            borderRadius: 22,
            overflow: 'hidden',
            border: '1px solid var(--line)',
            boxShadow: 'var(--shadow-md)',
            background: '#14120e',
          }}
        >
          <img
            src="https://images.unsplash.com/photo-1559136555-9303baea8ebd?q=80&w=1000&auto=format&fit=crop"
            alt="Submit a Bill"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.72 }}
          />
          <div style={{
            position: 'absolute', inset: 0, padding: 24,
            display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
            background: 'linear-gradient(180deg, rgba(12,13,18,0.55) 0%, rgba(12,13,18,0.2) 55%, rgba(12,13,18,0.86) 100%)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold2)' }}>Base Direct · Tokenized Stocks Ready</div>
                <div style={{ font: '700 30px/1.15 var(--sans)', color: '#ffffff', letterSpacing: '-0.02em', marginTop: 4 }}>
                  Philanthropic Deck
                </div>
              </div>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                background: 'rgba(18,19,24,0.72)', borderRadius: 8, padding: '4px 10px',
                fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#ffffff',
              }}>
                <Users size={12} />
                {openBills.length || 5} open
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.88)', maxWidth: 340, margin: 0 }}>
                Swipe through verified bills and settle directly in Base USDC or Tokenized Stocks (AAPLc, CRCLc, AMZNc) via 0x.
              </p>
              <button
                type="button"
                onClick={() => onSelectCategory('All')}
                style={{
                  background: 'var(--primary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 10,
                  padding: '11px 20px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0,
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                Open Swipe Deck
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          {CATEGORY_CARDS.slice(0, 2).map(card => (
            <button
              key={card.category}
              type="button"
              onClick={() => onSelectCategory(card.category)}
              style={{
                position: 'relative',
                minHeight: 240,
                borderRadius: 20,
                overflow: 'hidden',
                border: '1px solid var(--line)',
                padding: 0,
                cursor: 'pointer',
                textAlign: 'left',
                background: 'var(--card)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <img
                src={card.image}
                alt={card.category}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <div style={{
                position: 'absolute', inset: 0, padding: 14,
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                background: 'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.8) 100%)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: 'rgba(18,19,24,0.68)', borderRadius: 6, padding: '3px 8px',
                    fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#ffffff',
                  }}>
                    <Users size={11} />
                    {countFor(card.category)}
                  </span>
                </div>
                <div>
                  <div style={{ font: '700 20px/1.15 var(--sans)', color: '#ffffff', letterSpacing: '-0.02em' }}>
                    {card.category}
                  </div>
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3 }}>
                    {card.subtitle}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Section Header */}
      <div style={{ marginTop: 26, marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div>
          <h3 style={{ font: '700 18px/1.2 var(--sans)', color: 'var(--ink)', margin: 0 }}>Explore Categories & Agents</h3>
          <p style={{ fontSize: 13, color: 'var(--mute)', marginTop: 3 }}>Jump directly into verified categories or launch the Stock-Yield Agent</p>
        </div>
      </div>

      {/* 4-Column Desktop Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Education',
            sub: 'Tuition & books',
            image: CATEGORY_CARDS[2].image,
            count: countFor('Education'),
            action: () => onSelectCategory('Education'),
          },
          {
            title: 'Utilities',
            sub: 'Power & heating',
            image: CATEGORY_CARDS[3].image,
            count: countFor('Utilities'),
            action: () => onSelectCategory('Utilities'),
          },
          {
            title: 'Benefactors',
            sub: 'Top patrons',
            gradient: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-active) 100%)',
            count: CATEGORIES.length,
            action: () => onNavigate('leaderboard'),
          },
          {
            title: 'AI Agent',
            sub: 'Auto settlement',
            gradient: 'linear-gradient(135deg, var(--success) 0%, #1c4a39 100%)',
            count: 24,
            action: () => onNavigate('agent'),
          },
        ].map(item => (
          <button
            key={item.title}
            type="button"
            onClick={item.action}
            style={{
              position: 'relative',
              aspectRatio: '16 / 11',
              borderRadius: 16,
              overflow: 'hidden',
              border: '1px solid var(--line)',
              padding: 12,
              cursor: 'pointer',
              textAlign: 'left',
              background: item.gradient ?? 'var(--card)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {item.image && (
              <>
                <img src={item.image} alt={item.title} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.78) 100%)' }} />
              </>
            )}
            <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                background: 'rgba(18,19,24,0.68)', borderRadius: 6, padding: '2px 7px',
                fontSize: 10.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#ffffff',
              }}>
                <Users size={10} />
                {item.count}
              </span>
            </div>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ font: '700 16px/1.15 var(--sans)', color: '#ffffff' }}>{item.title}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.82)', marginTop: 2 }}>{item.sub}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
