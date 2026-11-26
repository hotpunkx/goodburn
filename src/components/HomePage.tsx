import { Smartphone } from 'lucide-react'
import type { ActivityItem, Bill, Tab } from '../types'

interface HomePageProps {
  onNavigate: (tab: Tab) => void
  totalPaid: string
  billsCleared: number
  billsOpen: number
  bills?: Bill[]
  activity?: ActivityItem[]
}

export function HomePage({
  onNavigate,
  totalPaid,
  billsCleared,
  billsOpen,
}: HomePageProps) {

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0, paddingBottom: 20 }}>
      {/* ── 1. Editorial Hero (Matches Offhour Top Section) ──────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center py-6 md:py-10">
        {/* Left Column */}
        <div className="md:col-span-6" style={{ textAlign: 'left' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
            <span style={{ width: 7, height: 7, background: '#ea6a32', border: '1px solid #181715', display: 'inline-block' }} />
            <span style={{ font: '600 10.5px var(--mono)', letterSpacing: '0.1em', color: 'var(--mute)' }}>
              A PLAYABLE ON-CHAIN DECK
            </span>
          </div>

          <h1
            style={{
              font: '700 clamp(38px, 6.4vw, 60px)/0.98 var(--serif)',
              letterSpacing: '-0.03em',
              color: 'var(--ink)',
              margin: 0,
            }}
          >
            His yacht
            <br />
            has a yacht.
            <br />
            <span style={{ fontStyle: 'italic', color: '#ea6a32', fontWeight: 500 }}>
              He&apos;s still bored.
            </span>
          </h1>

          <p
            style={{
              fontSize: 15,
              lineHeight: 1.55,
              color: 'var(--ink2)',
              maxWidth: 420,
              marginTop: 18,
            }}
          >
            A billionaire with USDC to burn. A phone full of real requests. You decide who gets funded on Arc L1.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginTop: 22 }}>
            <button
              type="button"
              onClick={() => onNavigate('swipe')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: '#ea6a32',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 5,
                padding: '11px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              <Smartphone size={15} strokeWidth={2.2} />
              <span>Open his phone</span>
            </button>

            <span style={{ font: '500 11px var(--mono)', color: 'var(--mute)', fontVariantNumeric: 'tabular-nums' }}>
              {totalPaid} settled · {billsCleared} cleared · {billsOpen} open
            </span>
          </div>
        </div>

        {/* Right Column: Framed Editorial Cartoon Illustration */}
        <div className="md:col-span-6">
          <div
            style={{
              background: '#ffffff',
              border: '1.5px solid #181715',
              boxShadow: '4px 4px 0 #181715',
              overflow: 'hidden',
            }}
          >
            <img
              src="/hero-billionaire.jpg"
              alt="Bored billionaire lounging in a leather chair looking at his orange phone with a yacht outside"
              style={{ width: '100%', display: 'block', aspectRatio: '4 / 3', objectFit: 'cover' }}
            />
          </div>
          <p
            style={{
              textAlign: 'center',
              font: 'italic 12.5px var(--serif)',
              color: 'var(--mute)',
              marginTop: 8,
            }}
          >
            &ldquo;I suppose we could clear a few bills.&rdquo;
          </p>
        </div>
      </section>

      {/* ── 2. "HOW IT WORKS / What would you fund?" ────────────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start py-10" style={{ borderTop: '1px solid var(--line-soft)' }}>
        <div className="md:col-span-5">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span style={{ width: 16, height: 1.5, background: '#181715', display: 'inline-block' }} />
            <span style={{ font: '600 10px var(--mono)', letterSpacing: '0.1em', color: 'var(--mute)' }}>
              HOW IT WORKS
            </span>
          </div>
          <h2 style={{ font: '700 clamp(30px, 5vw, 40px)/1.05 var(--serif)', letterSpacing: '-0.025em', color: 'var(--ink)' }}>
            What would
            <br />
            you fund?
          </h2>
        </div>

        <div className="md:col-span-7" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--ink2)' }}>
            Open his phone and read each request in the person&apos;s own words. Swipe left to keep looking, or tap the button to settle the USDC amount directly to their wallet.
          </p>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--ink2)' }}>
            Got a bill of your own? Write a request and see how it feels on the other side of the screen.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginTop: 6 }}>
            <button
              type="button"
              onClick={() => onNavigate('swipe')}
              style={{
                background: '#ea6a32',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 5,
                padding: '10px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              Browse requests
            </button>

            <button
              type="button"
              onClick={() => onNavigate('upload')}
              style={{
                background: 'none',
                border: 0,
                padding: '6px 2px',
                fontSize: 13.5,
                fontWeight: 600,
                color: 'var(--ink)',
                textDecoration: 'underline',
                textUnderlineOffset: '4px',
                cursor: 'pointer',
              }}
            >
              Write a request
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
