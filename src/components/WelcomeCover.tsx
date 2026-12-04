import { GoodBurnLogo } from './GoodBurnLogo'
import { ArrowRight, CircleDollarSign, Diamond, Link, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import './welcome-cover.css'

export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  appearance: ReactNode
  onComplete: (opts: { role: UserRole; viewMode: ViewMode }) => void
}

const benefits = [
  { label: 'Arc-based', Icon: Link },
  { label: 'USDC settlement', Icon: CircleDollarSign },
  { label: 'Zero custody', Icon: ShieldCheck },
  { label: 'Premium philanthropy', Icon: Diamond },
]

export function WelcomeCover({ appearance, onComplete }: WelcomeCoverProps) {
  return (
    <main className="welcome-cover">
      <div className="welcome-cover-artwork" aria-hidden="true">
        <img className="welcome-cover-art welcome-cover-art--light" src="/goodburn/welcome/goodburn_daylight_yacht.webp" alt="" fetchPriority="high" />
        <img className="welcome-cover-art welcome-cover-art--dark" src="/goodburn/welcome/goodburn_night_yacht.webp" alt="" />
      </div>
      <header className="welcome-cover-header">
        <GoodBurnLogo />
        {appearance}
      </header>
      <div className="welcome-cover-content">
        <section className="welcome-cover-copy" aria-labelledby="welcome-title">
          <h1 id="welcome-title">Good giving starts <span>with a <em>choice</em></span></h1>
          <p>One bored patron. Real overdue invoices.<br className="welcome-desktop-break" /> Instant USDC settlement on Arc Blockchain with zero custody.</p>
        </section>
        <footer className="welcome-cover-footer">
          <button
            type="button"
            className="welcome-join"
            onClick={() => onComplete({ role: 'requester', viewMode: 'desktop' })}
          >
            <span>Join the Burning program</span>
            <ArrowRight aria-hidden="true" />
          </button>
          <ul className="welcome-benefits" aria-label="GoodBurn features">
            {benefits.map(({ label, Icon }) => (
              <li key={label}><Icon aria-hidden="true" strokeWidth={1.8} />{label}</li>
            ))}
          </ul>
        </footer>
      </div>
    </main>
  )
}
