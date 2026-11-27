import { ArrowRight, Check, FileText, Smartphone } from 'lucide-react'
import type { ActivityItem, Bill, Tab } from '../types'
import type { UserRole } from './WelcomeCover'

interface HomePageProps {
  role: UserRole
  onSwitchRole: (next: UserRole) => void
  onNavigate: (tab: Tab) => void
  totalPaid: string
  billsCleared: number
  billsOpen: number
  bills?: Bill[]
  activity?: ActivityItem[]
  isMobileFrame?: boolean
}

export function HomePage({
  role,
  onSwitchRole,
  onNavigate,
  totalPaid,
  billsCleared,
  billsOpen,
  isMobileFrame = false,
}: HomePageProps) {
  const gridClass = isMobileFrame ? 'gb-home-grid gb-home-grid--mobile' : 'gb-home-grid'

  if (role === 'requester') {
    return (
      <div className="gb-home-shell">
        <section className={gridClass}>
          <div className="gb-home-copy">
            <h1 className="gb-home-h1">
              Rent due.
              <br />
              Vet bill waiting.
              <span className="gb-home-h1-accent">Put it in his phone.</span>
            </h1>

            <p className="gb-home-lead">
              Publish your invoice in 30 seconds with a 280-character pitch. Patrons settle directly to your wallet or via an external bill link.
            </p>

            <div className="gb-home-actions">
              <button
                type="button"
                className="gb-home-cta"
                onClick={() => onNavigate('upload')}
              >
                <FileText size={16} strokeWidth={2.2} />
                <span>Write a request</span>
              </button>

              <button
                type="button"
                className="gb-home-secondary"
                onClick={() => onNavigate('mybills')}
              >
                <span>My Bills</span>
              </button>
            </div>

            <div>
              <button
                type="button"
                className="gb-home-switch"
                onClick={() => onSwitchRole('donor')}
              >
                <span>Actually, I&apos;m a Donor</span>
                <ArrowRight size={13} strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <div className="gb-home-plate-wrap">
            <div className="gb-home-req-card">
              <div className="gb-home-req-head">
                <span style={{ fontFamily: 'var(--sans)', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                  How requests get paid
                </span>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 600, color: 'var(--gold)', fontVariantNumeric: 'tabular-nums' }}>
                  {billsOpen} open now
                </span>
              </div>

              <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  { title: '1. Direct Wallet (5% fee)', desc: 'USDC goes straight to your payout address with zero custody.' },
                  { title: '2. External Link (10% fee)', desc: 'No crypto wallet? Paste a GoFundMe or bill link and our team pays it manually.' },
                  { title: '3. AI Pitch Coach', desc: 'Score your 280-char story before publishing so donors stop and settle.' },
                ].map(row => (
                  <div key={row.title} style={{ display: 'flex', gap: 11, alignItems: 'flex-start', paddingBottom: 12, borderBottom: '1px solid var(--line-soft)' }}>
                    <div style={{ width: 22, height: 22, borderRadius: 5, background: 'var(--gold-dim)', border: '1px solid var(--gold)', display: 'grid', placeItems: 'center', flexShrink: 0, marginTop: 2 }}>
                      <Check size={13} strokeWidth={2.8} color="var(--gold)" />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 14.5, color: 'var(--ink)' }}>{row.title}</div>
                      <div style={{ fontSize: 13, color: 'var(--mute)', marginTop: 2, lineHeight: 1.45 }}>{row.desc}</div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className="gb-home-req-submit"
                  onClick={() => onNavigate('upload')}
                >
                  <span>Start my request</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="gb-home-shell">
      <section className={gridClass}>
        <div className="gb-home-copy">
          <h1 className="gb-home-h1">
            His yacht
            <br />
            has a yacht.
            <span className="gb-home-h1-accent">He&apos;s still bored.</span>
          </h1>

          <p className="gb-home-lead">
            A billionaire with USDC to burn and a phone full of real requests. You decide who gets funded on Arc L1.
          </p>

          <div className="gb-home-actions">
            <button
              type="button"
              className="gb-home-cta"
              onClick={() => onNavigate('swipe')}
            >
              <Smartphone size={16} strokeWidth={2.2} />
              <span>Open his phone</span>
            </button>

            <button
              type="button"
              className="gb-home-secondary"
              onClick={() => onNavigate('donations')}
            >
              <span>Donations ledger</span>
            </button>
          </div>

          <div className="gb-home-ledger-strip" aria-label="Live on-chain totals">
            <div className="gb-home-ledger-cell">
              <div className="gb-home-ledger-val">{totalPaid}</div>
              <div className="gb-home-ledger-lbl">Settled</div>
            </div>
            <div className="gb-home-ledger-cell">
              <div className="gb-home-ledger-val">{billsCleared}</div>
              <div className="gb-home-ledger-lbl">Cleared</div>
            </div>
            <div className="gb-home-ledger-cell">
              <div className="gb-home-ledger-val">{billsOpen}</div>
              <div className="gb-home-ledger-lbl">Open now</div>
            </div>
          </div>

          <div>
            <button
              type="button"
              className="gb-home-switch"
              onClick={() => onSwitchRole('requester')}
            >
              <span>Need a bill paid? Switch to Requester</span>
              <ArrowRight size={13} strokeWidth={2.2} />
            </button>
          </div>
        </div>

        <div className="gb-home-plate-wrap">
          <figure className="gb-home-plate">
            <div className="gb-home-plate-inner">
              <img
                src="/hero-billionaire.jpg"
                alt="Bored billionaire lounging in a leather chair looking at his orange phone with a yacht outside"
                style={{ width: '100%', display: 'block', aspectRatio: '4 / 3', objectFit: 'cover' }}
              />
            </div>
            <figcaption className="gb-home-plate-caption">
              <span>&ldquo;I suppose we could clear a few bills.&rdquo;</span>
              <span style={{ fontStyle: 'normal', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--mute)' }}>Arc L1</span>
            </figcaption>
          </figure>
        </div>
      </section>
    </div>
  )
}
