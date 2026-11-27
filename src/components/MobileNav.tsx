import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles,
  Flame,
  PlusCircle,
  Receipt,
  LayoutGrid,
  Trophy,
  KeyRound,
  Bot,
  ArrowLeftRight,
  Sun,
  Moon,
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

interface MobileNavProps {
  currentTab: Tab
  onSelectTab: (tab: Tab) => void
  billsOpenCount?: number
  activeChainId: number
  onSwitchChain?: (chainId: number) => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  onOpenProfile?: () => void
  contained?: boolean
}

const MORE_TABS: { id: Tab; label: string; desc: string; icon: React.ElementType; color: string }[] = [
  { id: 'home', label: 'Overview', desc: 'Landing page & stats', icon: Sparkles, color: 'var(--gold)' },
  { id: 'leaderboard', label: 'Benefactors', desc: 'Top patrons & settlement ledger', icon: Trophy, color: 'var(--gold)' },
  { id: 'wallets', label: 'Passkey Vault', desc: 'Circle modular smart accounts', icon: KeyRound, color: 'var(--ok)' },
  { id: 'agent', label: 'Billionaire Agent', desc: 'ERC-8004 algorithmic settlement', icon: Bot, color: 'var(--gold)' },
  { id: 'bridge', label: 'Settlement Bridge', desc: 'Circle CCTP cross-chain bridge', icon: ArrowLeftRight, color: 'var(--ink)' },
]

export function MobileNav({
  currentTab,
  onSelectTab,
  billsOpenCount = 0,
  activeChainId,
  onSwitchChain,
  theme,
  onToggleTheme,
  onOpenProfile,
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
            { id: 'swipe' as Tab,     label: 'Deck',      icon: Flame,      badge: 0 },
            { id: 'explore' as Tab,   label: 'Explore',   icon: LayoutGrid, badge: 0 },
            { id: 'donations' as Tab, label: 'Donations', icon: Sparkles,   badge: billsOpenCount },
          ].map(({ id, label, icon: Icon, badge }) => {
            const active = currentTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabClick(id)}
                aria-label={label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  border: active ? '1.5px solid #181715' : '1.5px solid transparent',
                  height: '100%',
                  flex: active ? 1.45 : 1,
                  padding: active ? '0 12px' : '0 8px',
                  borderRadius: 6,
                  background: active ? '#ea6a32' : 'transparent',
                  color: active ? '#181715' : 'var(--ink2)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  position: 'relative',
                  boxShadow: active ? '2px 2px 0 #181715' : 'none',
                  transition: 'flex .2s ease, background-color .18s ease',
                }}
              >
                <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                  {badge > 0 && !active && (
                    <span style={{
                      position: 'absolute', top: -5, right: -8,
                      background: '#ea6a32', color: '#181715',
                      border: '1px solid #181715',
                      fontSize: 9, fontWeight: 800, padding: '0 4px',
                      borderRadius: 99, minWidth: 14, textAlign: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </div>
                {active && <span>{label}</span>}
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
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              border: isMoreTabActive || drawerOpen ? '1.5px solid #181715' : '1.5px solid transparent',
              height: '100%',
              flex: isMoreTabActive || drawerOpen ? 1.45 : 1,
              padding: isMoreTabActive || drawerOpen ? '0 12px' : '0 8px',
              borderRadius: 6,
              background: isMoreTabActive || drawerOpen ? '#ea6a32' : 'transparent',
              color: isMoreTabActive || drawerOpen ? '#181715' : 'var(--ink2)',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: isMoreTabActive || drawerOpen ? '2px 2px 0 #181715' : 'none',
              transition: 'flex .2s ease, background-color .18s ease',
            }}
          >
            <User size={18} strokeWidth={isMoreTabActive || drawerOpen ? 2.3 : 1.9} />
            {(isMoreTabActive || drawerOpen) && <span>Menu</span>}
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
              style={{
                position: 'relative', width: '100%', maxWidth: 480,
                borderRadius: '24px 24px 0 0',
                background: 'color-mix(in srgb, var(--card) 96%, white 2%)',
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
                <div style={{ width: 38, height: 4, borderRadius: 99, background: 'var(--line2)' }} />
              </div>

              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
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

              {/* Executive Profile Card */}
              {onOpenProfile && (
                <button
                  onClick={() => {
                    setDrawerOpen(false)
                    onOpenProfile()
                  }}
                  style={{
                    width: '100%',
                    background: 'linear-gradient(140deg, var(--gold-dim), var(--card2))',
                    border: '1px solid var(--line-gold)',
                    borderRadius: 14, padding: '12px 14px', marginBottom: 16,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    cursor: 'pointer', textAlign: 'left',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: 'var(--gold-dim)',
                      border: '1px solid var(--line-gold)', display: 'grid', placeItems: 'center',
                      color: 'var(--gold)', fontWeight: 700, fontSize: 16,
                    }}>
                      ◆
                    </div>
                    <div>
                      <b style={{ font: '600 14px var(--serif)', color: 'var(--ink)' }}>Executive Profile Hub</b>
                      <span style={{ display: 'block', fontSize: 11, color: 'var(--gold)', marginTop: 1 }}>
                        Patron Portfolio, Starred Bills & Receipts
                      </span>
                    </div>
                  </div>
                  <ExternalLink size={15} color="var(--gold)" />
                </button>
              )}

              {/* Grid of secondary tabs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 20 }}>
                {MORE_TABS.map(({ id, label, desc, icon: Icon, color }) => {
                  const active = currentTab === id
                  return (
                    <button
                      key={id}
                      onClick={() => handleTabClick(id)}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                        textAlign: 'left', padding: '14px 12px', borderRadius: 16,
                        border: `1px solid ${active ? 'var(--gold)' : 'var(--line)'}`,
                        background: active ? 'rgba(233,200,128,0.12)' : 'var(--s1)',
                        cursor: 'pointer', transition: 'all .18s',
                      }}
                    >
                      <div
                        style={{
                          width: 36, height: 36, borderRadius: 10,
                          background: `color-mix(in srgb, ${color} 18%, transparent)`,
                          display: 'grid', placeItems: 'center', color, marginBottom: 10,
                        }}
                      >
                        <Icon size={19} />
                      </div>
                      <b style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 2 }}>{label}</b>
                      <span style={{ fontSize: 11, color: 'var(--mute)', lineHeight: 1.3 }}>{desc}</span>
                    </button>
                  )
                })}
              </div>

              {/* Network Switcher Section */}
              <div style={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 16, padding: '12px 14px', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '.05em' }}>Network</span>
                  <span style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>
                    {activeChainId === ARC_MAINNET_ID ? 'Arc Mainnet (5042)' : 'Arc Testnet (5042002)'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => onSwitchChain?.(ARC_TESTNET_ID)}
                    style={{
                      flex: 1, padding: '9px 0', borderRadius: 10, fontSize: 13, fontWeight: 600,
                      border: activeChainId === ARC_TESTNET_ID ? '1px solid var(--gold)' : '1px solid var(--line)',
                      background: activeChainId === ARC_TESTNET_ID ? 'rgba(233,200,128,0.14)' : 'transparent',
                      color: activeChainId === ARC_TESTNET_ID ? 'var(--gold)' : 'var(--ink)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    {activeChainId === ARC_TESTNET_ID && <CheckCircle2 size={14} />}
                    Testnet
                  </button>
                  <button
                    onClick={() => onSwitchChain?.(ARC_MAINNET_CHAIN_ID)}
                    style={{
                      flex: 1, padding: '9px 0', borderRadius: 10, fontSize: 13, fontWeight: 600,
                      border: activeChainId === ARC_MAINNET_ID ? '1px solid var(--line-gold)' : '1px solid var(--line)',
                      background: activeChainId === ARC_MAINNET_ID ? 'rgba(212,175,55,0.18)' : 'transparent',
                      color: activeChainId === ARC_MAINNET_ID ? 'var(--gold)' : 'var(--ink)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    {activeChainId === ARC_MAINNET_ID && <CheckCircle2 size={14} />}
                    Mainnet
                  </button>
                </div>
              </div>

              {/* Theme & Explorer Links */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  onClick={onToggleTheme}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '11px 0', borderRadius: 12, background: 'var(--s1)', border: '1px solid var(--line)',
                    fontSize: 13, fontWeight: 600, color: 'var(--ink)',
                  }}
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                  <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                </button>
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
