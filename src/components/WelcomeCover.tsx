import { ArrowRight, Layers, ShieldCheck, Users, Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Tab } from '../types'
import './welcome-cover.css'

export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  appearance?: ReactNode
  onComplete: (opts: { role: UserRole; viewMode: ViewMode; targetTab?: Tab }) => void
}

export function WelcomeCover({ onComplete }: WelcomeCoverProps) {
  const go = (tab: Tab, role: UserRole = 'donor') =>
    onComplete({ role, viewMode: 'desktop', targetTab: tab })

  return (
    <main className="welcome-cover" data-theme="light">
      <div className="welcome-bg-wordmark" aria-hidden="true">
        GoodBurn
      </div>

      <section className="welcome-hero-grid" aria-labelledby="welcome-title">
        <div className="welcome-hero-copy">
          <div className="welcome-pill-badge">
            <Layers size={14} strokeWidth={2} aria-hidden="true" />
            <span>
              <strong>Stablecoin Payments</strong> for Real Life
            </span>
          </div>

          <h1 id="welcome-title">
            Your phone.
            <span>Their relief.</span>
            <em className="welcome-hero-em">
              Swipe. Send. Done.
              <svg
                className="welcome-em-underline"
                viewBox="0 0 280 14"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 10.5C68 3.5 182 2 277 7.5"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </em>
          </h1>

          <p className="welcome-hero-lead">
            Pay everyday bills for your family, friends, or anyone with USDC. One swipe, no custody, no delay.
          </p>

          <div className="welcome-hero-actions">
            <button
              type="button"
              className="welcome-cta-primary"
              onClick={() => go('home', 'donor')}
            >
              <span>Join Now</span>
              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="welcome-trust-row" aria-label="Core guarantees">
            <div className="welcome-trust-item">
              <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
              <strong>Non-Custodial</strong>
              <span>You stay in control</span>
            </div>
            <div className="welcome-trust-item">
              <Zap size={18} strokeWidth={1.75} aria-hidden="true" />
              <strong>Instant &amp; Low Cost</strong>
              <span>USDC payments</span>
            </div>
            <div className="welcome-trust-item">
              <Users size={18} strokeWidth={1.75} aria-hidden="true" />
              <strong>For Everyone</strong>
              <span>Family, friends, anyone</span>
            </div>
          </div>
        </div>

        <div className="welcome-hero-visual">
          <div className="welcome-hero-glow" aria-hidden="true" />
          <img
            src="/goodburn/welcome/goodburn-hero-clean-transparent.png"
            alt="GoodBurn swipe deck settling rent, vet, tuition, and dental bills directly in USDC"
            className="welcome-hero-art"
            width={1400}
            height={1050}
            fetchPriority="high"
          />
        </div>
      </section>

      <footer className="welcome-hero-footer">
        <div className="welcome-powered">
          <span className="welcome-powered-chip">
            <img src="/goodburn/welcome/circle-logo.png" alt="Circle" className="welcome-partner-logo" width={20} height={20} />
            <span>Powered by <strong>Circle</strong> stack</span>
          </span>
          <span className="welcome-powered-sep" aria-hidden="true">|</span>
          <span className="welcome-powered-chip">
            <svg width="18" height="18" viewBox="0 0 111 111" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Base" style={{ borderRadius: 4, flexShrink: 0 }}>
              <path d="M54.921 110.034C85.359 110.034 110.034 85.402 110.034 55.017C110.034 24.6319 85.359 0 54.921 0C26.0432 0 2.35281 22.1714 0 50.3923H72.8467V59.6416H0C2.35281 87.8625 26.0432 110.034 54.921 110.034Z" fill="#0052FF" />
            </svg>
            <span>Built on <strong>Base</strong></span>
          </span>
        </div>
      </footer>
    </main>
  )
}
