import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ExternalLink, ShieldCheck, Sparkles, TrendingUp, X, Layers } from 'lucide-react'
import { GOODBURN_ADDRESS_BY_CHAIN, BASE_MAINNET_ID, addressUrl } from '../contract'

type DocSectionId = 'overview' | 'how-it-works' | 'agentic' | 'security'

interface DocSection {
  id: DocSectionId
  title: string
  subtitle: string
  icon: typeof BookOpen
  badge: string
  summary: string
  bullets: { heading: string; body: string }[]
}

const DOC_SECTIONS: DocSection[] = [
  {
    id: 'overview',
    title: 'Overview & Vision',
    subtitle: 'Agentic Stock Finance on Base Mainnet',
    icon: Layers,
    badge: 'Whitepaper §1–3',
    summary:
      'GoodBurn bridges real-world bill relief with Agentic Stock Finance on Base Mainnet (8453). Requesters publish verified bills with a 280-character pitch; donors and autonomous AI agents settle them using Base USDC or Coinbase B20 Tokenized Stocks.',
    bullets: [
      {
        heading: 'Zero-Custody Direct Settlement',
        body: 'Direct payments (payBill / contribute) route funds straight to the requester payout address with 0% default protocol fee.',
      },
      {
        heading: 'Idle Equity to Real-World Impact',
        body: 'Holders of tokenized public equities (AAPLc, CRCLc, NVDAc, MSFTc, TSLAc, AMZNc, GOOGLc, METAc, ANTc) can deploy fractional surpluses to settle everyday bills.',
      },
      {
        heading: 'Edge Infrastructure',
        body: 'Powered by Cloudflare Workers, D1 database, R2 media storage, and Workers AI underwriting with 2-minute on-chain Cron synchronization.',
      },
    ],
  },
  {
    id: 'how-it-works',
    title: 'How It Works (Any vs. Chosen)',
    subtitle: 'Requester preferences & 0x auto-trade routing',
    icon: TrendingUp,
    badge: 'Whitepaper §6 & §8',
    summary:
      'GoodBurn eliminates requester-donor asset mismatch through per-bill payout preferences combined with live 0x AllowanceHolder v2 execution on Base Mainnet.',
    bullets: [
      {
        heading: 'Any (Donor Choice)',
        body: 'Requesters accept USDC or any B20 Tokenized Stock directly—settling in a single 1-click transfer without requiring a DEX swap.',
      },
      {
        heading: 'Chosen Asset (Auto-Trade)',
        body: 'When a requester selects USDC or a specific stock (e.g. CRCLc), any other token or stock sent by a donor automatically swaps via 0x AllowanceHolder v2 into the chosen asset.',
      },
      {
        heading: 'B20 Safety Checks',
        body: 'Every stock action checks Coinbase B20 paused_features (TRANSFER = 0), Chainlink NAV freshness, and scoped spender allowances before signing.',
      },
    ],
  },
  {
    id: 'agentic',
    title: 'AI Agent & Donor Vault',
    subtitle: 'Workers AI underwriting & Reserve Floor guardrails',
    icon: Sparkles,
    badge: 'Whitepaper §7',
    summary:
      'The Agent Command Center runs an auditable Research -> Mandate -> Stock-to-Vault -> Batch Settlement loop using GoodBurn.sol’s on-chain Donor Vault.',
    bullets: [
      {
        heading: 'Stock-to-Vault Funding',
        body: 'Donors convert B20 stock surpluses into USDC via 0x and deposit directly into GoodBurn.sol (deposit / withdraw / payBatchFromVault).',
      },
      {
        heading: 'Hard Mandate Guardrails',
        body: 'Enforces a protected Vault Reserve Floor (default $10 USDC), per-bill caps, daily spending limits, category inclusion/exclusion, and B20 pause gates.',
      },
      {
        heading: 'Deterministic AI Ranking',
        body: 'Workers AI evaluates admin-verified open bills deterministically (verified first, highest score) and blocks any batch that would breach the reserve floor.',
      },
    ],
  },
  {
    id: 'security',
    title: 'Smart Contract & Security',
    subtitle: 'Verified Solidity 0.8.28 architecture & anti-abuse',
    icon: ShieldCheck,
    badge: 'Whitepaper §5 & §10',
    summary:
      'GoodBurn.sol is deployed on Base Mainnet and verified (Exact Match) on BaseScan using OpenZeppelin 5.6.1 Ownable2Step, ReentrancyGuard, and Pausable.',
    bullets: [
      {
        heading: 'On-Chain Guardrails',
        body: 'Enforces MAX_OPEN_BILLS = 5 per requester, MAX_FEE_BPS = 1000 (10% ceiling, 0% default), MAX_BATCH_SIZE = 20, and blocks self-pay, overpay, and paused ownership renouncement.',
      },
      {
        heading: 'Admin Moderation & Replay Protection',
        body: 'Bills stay hidden until on-chain confirmation is linked in D1 and approved by an authorized admin wallet. Payment confirmations enforce unique (chain_id, tx_hash, log_index) keys.',
      },
      {
        heading: 'Server-Side Secret Isolation',
        body: 'All 0x API keys and admin signing credentials stay isolated inside Cloudflare Worker Secrets—never bundled into the browser client.',
      },
    ],
  },
]

export function DocsDropdown() {
  const [open, setOpen] = useState(false)
  const [activeDoc, setActiveDoc] = useState<DocSectionId | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        setActiveDoc(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  const contractAddress = GOODBURN_ADDRESS_BY_CHAIN[BASE_MAINNET_ID]
  const activeSection = DOC_SECTIONS.find(s => s.id === activeDoc) ?? null

  return (
    <>
      <div ref={menuRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 34,
            padding: '0 12px',
            borderRadius: 99,
            border: '1px solid var(--line)',
            background: 'var(--s1)',
            color: 'var(--ink)',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <BookOpen size={14} />
          <span>Docs</span>
          <ChevronDown size={13} style={{ opacity: 0.7, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
        </button>

        {open && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              width: 272,
              background: 'color-mix(in srgb, var(--s1) 74%, transparent)',
              backdropFilter: 'blur(18px) saturate(160%)',
              WebkitBackdropFilter: 'blur(18px) saturate(160%)',
              border: '1px solid var(--line)',
              borderRadius: 16,
              padding: 8,
              boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
              zIndex: 60,
            }}
          >
            <div style={{ padding: '6px 10px 4px', fontSize: 10.5, fontWeight: 700, color: 'var(--mute)', letterSpacing: '0.06em' }}>
              DOCUMENTATION
            </div>
            {DOC_SECTIONS.map(sec => {
              const Icon = sec.icon
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActiveDoc(sec.id)
                    setOpen(false)
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: 0,
                    background: 'transparent',
                    color: 'var(--ink)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  <Icon size={15} style={{ color: 'var(--primary)', marginTop: 2, flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.25 }}>{sec.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--mute)', marginTop: 1 }}>{sec.subtitle}</div>
                  </div>
                </button>
              )
            })}

            <div style={{ height: 1, background: 'var(--line)', margin: '6px 6px' }} />

            <div style={{ padding: '4px 10px', fontSize: 10.5, fontWeight: 700, color: 'var(--mute)', letterSpacing: '0.06em' }}>
              PROTOCOL &amp; SOCIAL
            </div>

            <a
              href={addressUrl(contractAddress, BASE_MAINNET_ID)}
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--ink)',
                textDecoration: 'none',
                fontSize: 12.5,
                fontWeight: 600,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={14} style={{ color: 'var(--ok)' }} />
                BaseScan Contract
              </span>
              <ExternalLink size={12} style={{ color: 'var(--mute)' }} />
            </a>

            <a
              href="https://x.com/GoodBurn_app"
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--ink)',
                textDecoration: 'none',
                fontSize: 12.5,
                fontWeight: 600,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 800, fontSize: 13, width: 14, textAlign: 'center' }}>𝕏</span>
                @GoodBurn_app
              </span>
              <ExternalLink size={12} style={{ color: 'var(--mute)' }} />
            </a>
          </div>
        )}
      </div>

      {activeSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSection.title}
          onClick={() => setActiveDoc(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(12, 11, 9, 0.45)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(100%, 660px)',
              maxHeight: '86vh',
              overflowY: 'auto',
              background: 'color-mix(in srgb, var(--s1) 80%, transparent)',
              backdropFilter: 'blur(22px) saturate(160%)',
              WebkitBackdropFilter: 'blur(22px) saturate(160%)',
              border: '1px solid var(--line)',
              borderRadius: 22,
              padding: 22,
              boxShadow: '0 24px 64px rgba(0,0,0,0.32)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <span style={{
                  display: 'inline-block',
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  color: 'var(--primary)',
                  background: 'var(--s2)',
                  border: '1px solid var(--line)',
                  borderRadius: 99,
                  padding: '3px 10px',
                  marginBottom: 8,
                }}>
                  {activeSection.badge}
                </span>
                <h2 style={{ font: '700 22px var(--serif)', color: 'var(--ink)', margin: 0 }}>
                  {activeSection.title}
                </h2>
                <p style={{ fontSize: 13, color: 'var(--mute)', margin: '4px 0 0' }}>
                  {activeSection.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDoc(null)}
                aria-label="Close documentation"
                style={{
                  width: 34, height: 34, borderRadius: 10, border: '1px solid var(--line)',
                  background: 'var(--s2)', color: 'var(--ink)', display: 'grid', placeItems: 'center', cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Section Tabs */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DOC_SECTIONS.map(s => {
                const selected = s.id === activeSection.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveDoc(s.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 99,
                      border: selected ? '1px solid var(--primary)' : '1px solid var(--line)',
                      background: selected ? 'var(--primary)' : 'var(--s2)',
                      color: selected ? 'var(--on-primary)' : 'var(--ink)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {s.title}
                  </button>
                )
              })}
            </div>

            <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--ink)', margin: 0 }}>
              {activeSection.summary}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeSection.bullets.map(item => (
                <div
                  key={item.heading}
                  style={{
                    background: 'var(--s2)',
                    border: '1px solid var(--line)',
                    borderRadius: 14,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                    {item.heading}
                  </div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--mute)' }}>
                    {item.body}
                  </div>
                </div>
              ))}
            </div>

            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
              paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--mute)',
            }}>
              <span>Base Mainnet (8453) · Verified Contract</span>
              <div style={{ display: 'flex', gap: 14 }}>
                <a
                  href={addressUrl(contractAddress, BASE_MAINNET_ID)}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}
                >
                  BaseScan ↗
                </a>
                <a
                  href="https://x.com/GoodBurn_app"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--ink)', fontWeight: 700, textDecoration: 'none' }}
                >
                  𝕏 @GoodBurn_app ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
