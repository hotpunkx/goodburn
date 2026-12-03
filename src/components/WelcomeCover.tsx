import { ArrowRight, CircleDollarSign, Diamond, FileText, Heart, Link, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import './welcome-cover.css'

export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  appearance: ReactNode
  onComplete: (opts: { role: UserRole; viewMode: ViewMode }) => void
}

const roles = [
  { role: 'donor', title: 'Donor', description: 'Browse requests', Icon: Heart },
  { role: 'requester', title: 'Requester', description: 'Submit a request', Icon: FileText },
] as const

const benefits = [
  { label: 'Arc-based', Icon: Link },
  { label: 'USDC settlement', Icon: CircleDollarSign },
  { label: 'Zero custody', Icon: ShieldCheck },
  { label: 'Premium philanthropy', Icon: Diamond },
]

export function WelcomeCover({ appearance, onComplete }: WelcomeCoverProps) {
  return (
    <main className="welcome-cover">
      <picture>
        <source media="(max-width: 760px)" srcSet="/goodburn/welcome-yacht-mobile.png" />
        <img className="welcome-cover-art" src="/richman-welcome.jpg" alt="" fetchPriority="high" />
      </picture>
      <header className="welcome-cover-header">
        <div className="welcome-wordmark" aria-label="GoodBurn">goodburn.</div>
        {appearance}
      </header>
      <div className="welcome-cover-content">
        <h1>Feeling relaxed.<em>Let me pay your bills.</em></h1>
        <p>One bored patron. Real overdue invoices.<br className="welcome-desktop-break" /> Instant USDC settlement on Arc Blockchain with zero custody.</p>
        <div className="welcome-role-grid">
          {roles.map(({ role, title, description, Icon }) => (
            <button
              key={role}
              type="button"
              className={`welcome-role welcome-role--${role}`}
              aria-label={`${title} - ${description}`}
              onClick={() => onComplete({ role, viewMode: 'desktop' })}
            >
              <Icon className="welcome-role-icon" aria-hidden="true" strokeWidth={1.65} />
              <span>
                <strong>{title}</strong>
                <span className="welcome-role-description">{description} <ArrowRight aria-hidden="true" size={20} /></span>
              </span>
            </button>
          ))}
        </div>
        <ul className="welcome-benefits" aria-label="GoodBurn features">
          {benefits.map(({ label, Icon }) => (
            <li key={label}><Icon aria-hidden="true" strokeWidth={1.8} />{label}</li>
          ))}
        </ul>
      </div>
    </main>
  )
}
