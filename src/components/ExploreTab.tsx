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
    <div style={{ maxWidth: 440, margin: '0 auto', width: '100%', paddingBottom: 18 }}>
      {/* Top 2-Column Discovery Grid (like "Let's be friends" / "Coffee date") */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        {CATEGORY_CARDS.slice(0, 2).map(card => (
          <button
            key={card.category}
            type="button"
            onClick={() => onSelectCategory(card.category)}
            style={{
              position: 'relative',
              aspectRatio: '3 / 3.7',
              borderRadius: 18,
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
              position: 'absolute', inset: 0, padding: 12,
              display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
              background: 'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.78) 100%)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  background: 'rgba(18,19,24,0.68)', borderRadius: 6, padding: '2px 7px',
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
                <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.82)', marginTop: 2 }}>
                  {card.subtitle}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Featured Full-Width Card (like "Spotify Music Mode" -> "Submit a Bill") */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 10.5',
          borderRadius: 20,
          overflow: 'hidden',
          marginTop: 10,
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
          position: 'absolute', inset: 0, padding: 16,
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
          background: 'linear-gradient(180deg, rgba(12,13,18,0.55) 0%, rgba(12,13,18,0.2) 55%, rgba(12,13,18,0.82) 100%)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold2)' }}>Arc Blockchain Direct</div>
              <div style={{ font: '700 24px/1.15 var(--sans)', color: '#ffffff', letterSpacing: '-0.02em', marginTop: 2 }}>
                Philanthropic Deck
              </div>
            </div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              background: 'rgba(18,19,24,0.72)', borderRadius: 6, padding: '2px 7px',
              fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#ffffff',
            }}>
              <Users size={11} />
              {openBills.length || 5}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', maxWidth: 210 }}>
              Swipe through verified bills and settle directly in USDC.
            </p>
            <button
              type="button"
              onClick={() => onSelectCategory('All')}
              style={{
                background: 'var(--primary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                padding: '9px 16px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              Open Deck
            </button>
          </div>
        </div>
      </div>

      {/* Section Header ("For you / Recommendations") */}
      <div style={{ marginTop: 18, marginBottom: 10 }}>
        <h3 style={{ font: '700 17px/1.2 var(--sans)', color: 'var(--ink)' }}>For you</h3>
        <p style={{ fontSize: 12.5, color: 'var(--mute)', marginTop: 2 }}>Recommendations</p>
      </div>

      {/* Bottom 2-Column Recommendations Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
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
