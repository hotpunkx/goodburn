import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Compass,
  HeartHandshake,
  Wallet,
  PlusCircle,
  Receipt,
  LayoutGrid,
  Trophy,
  Bot,
  ArrowLeftRight,
  ExternalLink,
  X,
  CheckCircle2,
  User,
} from 'lucide-react'
import type { Tab } from '../types'
import {
  ARC_TESTNET_ID,
  ARC_MAINNET_ID,
  EXPLORER_BASE_BY_CHAIN,
  BILLSWIPE_ADDRESS_BY_CHAIN,
  formatAddress,
} from '../contract'
import { ARC_MAINNET_CHAIN_ID } from '../config'
import './profile-surfaces.css'

interface MobileNavProps {
  currentTab: Tab
  onSelectTab: (tab: Tab) => void
  billsOpenCount?: number
  activeChainId: number
  onSwitchChain?: (chainId: number) => void
  contained?: boolean
}

const MORE_TABS: { id: Tab; label: string; desc: string; icon: React.ElementType; color: string }[] = [
  { id: 'leaderboard', label: 'Benefactors', desc: 'Top patrons & settlement ledger', icon: Trophy, color: 'var(--gold)' },
  { id: 'agent', label: 'Billionaire Agent', desc: 'ERC-8004 algorithmic settlement', icon: Bot, color: 'var(--gold)' },
  { id: 'bridge', label: 'Settlement Bridge', desc: 'Circle CCTP cross-chain bridge', icon: ArrowLeftRight, color: 'var(--ink)' },
]

export function MobileNav({
  currentTab,
  onSelectTab,
  billsOpenCount = 0,
  activeChainId,
  onSwitchChain,
  contained = false,
}: MobileNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  const isMoreTabActive = MORE_TABS.some(t => t.id === currentTab)

  function handleTabClick(tab: Tab) {
    if ('vibrate' in navigator) {
      try { navigator.vibrate(10) } catch {}
    }
    onSelectTab(tab)
    setDrawerOpen(false)
  }

  const contractAddress = BILLSWIPE_ADDRESS_BY_CHAIN[activeChainId as keyof typeof BILLSWIPE_ADDRESS_BY_CHAIN]
  const explorerBase = EXPLORER_BASE_BY_CHAIN[activeChainId as keyof typeof EXPLORER_BASE_BY_CHAIN]

  return (
    <>
      {/* ── Editorial Paper & Ink Bottom Navbar ── */}
      <nav
        className={contained ? 'sticky bottom-0 left-0 right-0 z-40 border-t sm:relative sm:mt-auto' : 'fixed bottom-0 left-0 right-0 z-40 border-t'}
        style={{
          background: 'var(--card)',
          borderColor: 'var(--line)',
          borderTopWidth: '1.5px',
          paddingBottom: contained ? '0px' : 'env(safe-area-inset-bottom, 0px)',
        }}
        aria-label="Navigation Dock"
      >
        <div style={{
          maxWidth: 440,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          gap: 4,
          height: 54,
          padding: '6px 8px',
        }}>
          {[
            { id: 'swipe' as Tab, label: 'Discover', icon: Compass, badge: 0 },
            { id: 'explore' as Tab, label: 'Explore', icon: LayoutGrid, badge: 0 },
            { id: 'donations' as Tab, label: 'Impact', icon: HeartHandshake, badge: billsOpenCount },
            { id: 'wallets' as Tab, label: 'Wallet', icon: Wallet, badge: 0 },
          ].map(({ id, label, icon: Icon, badge }) => {
            const active = currentTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabClick(id)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className="mobile-dock-item"
              >
                <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                  {badge > 0 && !active && (
                    <span style={{
                      position: 'absolute', top: -5, right: -8,
                      background: 'var(--primary)', color: 'var(--on-primary)',
                      border: '1px solid var(--border-strong)',
                      fontSize: 9, fontWeight: 800, padding: '0 4px',
                      borderRadius: 99, minWidth: 14, textAlign: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </button>
            )
          })}

          {/* Profile / More Drawer */}
          <button
            type="button"
            onClick={() => {
              if ('vibrate' in navigator) {
                try { navigator.vibrate(8) } catch {}
              }
              setDrawerOpen(true)
            }}
            aria-label="Profile & More"
            aria-expanded={drawerOpen}
            aria-current={isMoreTabActive ? 'page' : undefined}
            className="mobile-dock-item"
          >
            <User size={18} strokeWidth={1.75} />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      {/* ── Slide-up "More" Drawer ────────────────────────────────────── */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
            onClick={() => setDrawerOpen(false)}
          >
            {/* Backdrop */}
            <motion.div
              style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />

            {/* Bottom Drawer Card */}
            <motion.div
              className="services-sheet"
              style={{
                position: 'relative', width: '100%', maxWidth: 480,
                borderRadius: '24px 24px 0 0',
                background: 'var(--background)',
                border: '1px solid var(--line)',
                padding: '12px 18px calc(24px + env(safe-area-inset-bottom, 12px))',
                maxHeight: '85dvh',
                overflowY: 'auto',
                boxShadow: '0 -16px 40px rgba(0,0,0,0.5)',
              }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={e => e.stopPropagation()}
            >
              {/* Drag Handle */}
              <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 12px' }}>
                <div className="services-handle" style={{ width: 38, height: 4, borderRadius: 99, background: 'var(--line2)' }} />
              </div>

              {/* Header */}
              <div className="services-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div>
                  <h3 style={{ font: '700 20px var(--serif)', color: 'var(--ink)' }}>Institutional Services</h3>
                  <p style={{ fontSize: 12, color: 'var(--mute)' }}>Settlement and treasury infrastructure</p>
                </div>
                <button
                  onClick={() => setDrawerOpen(false)}
                  style={{
                    width: 34, height: 34, borderRadius: '50%', background: 'var(--s2)',
                    border: 0, display: 'grid', placeItems: 'center', color: 'var(--mute)',
                  }}
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Grid of secondary tabs */}
              <div className="services-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 20 }}>
                {MORE_TABS.map(({ id, label, desc, icon: Icon, color }) => {
                  const active = currentTab === id
                  return (
                    <button
                      key={id}
                      className={`services-tile${id === 'bridge' ? ' services-tile--wide' : ''}`}
                      onClick={() => handleTabClick(id)}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                        textAlign: 'left', padding: '14px 12px', borderRadius: 16,
                        border: `1px solid ${active ? 'var(--primary)' : 'var(--line)'}`,
                        background: active ? 'var(--accent-subtle)' : 'var(--card)',
                        cursor: 'pointer', transition: 'border-color .15s ease, background-color .15s ease',
                      }}
                    >
                      <div
                        className="services-tile-icon"
                        style={{
                          width: 36, height: 36, borderRadius: 10,
                          background: `color-mix(in srgb, ${color} 18%, transparent)`,
                          display: 'grid', placeItems: 'center', color, marginBottom: 10,
                        }}
                      >
                        <Icon size={19} />
                      </div>
                      <div className="services-tile-copy">
                        <b className="services-tile-title" style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 2 }}>{label}</b>
                        <span style={{ fontSize: 11, color: 'var(--mute)', lineHeight: 1.3 }}>{desc}</span>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Network Switcher Section */}
              <div className="services-network" style={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 16, padding: '12px 14px', marginBottom: 14 }}>
                <div className="services-network-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span className="services-network-label" style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '.05em' }}>Network</span>
                  <span style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>
                    {activeChainId === ARC_MAINNET_ID ? 'Arc Mainnet (5042)' : 'Arc Testnet (5042002)'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="services-network-choice"
                    onClick={() => onSwitchChain?.(ARC_TESTNET_ID)}
                    style={{
                      flex: 1, padding: '9px 0', borderRadius: 10, fontSize: 13, fontWeight: 600,
                      border: activeChainId === ARC_TESTNET_ID ? '1px solid var(--primary)' : '1px solid var(--line)',
                      background: activeChainId === ARC_TESTNET_ID ? 'var(--accent-subtle)' : 'transparent',
                      color: activeChainId === ARC_TESTNET_ID ? 'var(--gold)' : 'var(--ink)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    {activeChainId === ARC_TESTNET_ID && <CheckCircle2 size={14} />}
                    Testnet
                  </button>
                  <button
                    className="services-network-choice"
                    onClick={() => onSwitchChain?.(ARC_MAINNET_CHAIN_ID)}
                    style={{
                      flex: 1, padding: '9px 0', borderRadius: 10, fontSize: 13, fontWeight: 600,
                      border: activeChainId === ARC_MAINNET_ID ? '1px solid var(--primary)' : '1px solid var(--line)',
                      background: activeChainId === ARC_MAINNET_ID ? 'var(--accent-subtle)' : 'transparent',
                      color: activeChainId === ARC_MAINNET_ID ? 'var(--gold)' : 'var(--ink)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    {activeChainId === ARC_MAINNET_ID && <CheckCircle2 size={14} />}
                    Mainnet
                  </button>
                </div>
              </div>

              {/* Explorer Link */}
              <div className="services-settings" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <a
                  href={`${explorerBase}/address/${contractAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '11px 0', borderRadius: 12, background: 'var(--s1)', border: '1px solid var(--line)',
                    fontSize: 13, fontWeight: 600, color: 'var(--gold)', textDecoration: 'none',
                  }}
                >
                  <span>Contract</span>
                  <ExternalLink size={14} />
                </a>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
