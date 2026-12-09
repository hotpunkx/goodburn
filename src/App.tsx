import { GoodBurnLogo } from './components/GoodBurnLogo'
import { AppearanceToggle, useAppearance } from './components/AppearanceSelect'
import CinematicThemeSwitcher from './components/ui/cinematic-theme-switcher'
/**
 * GoodBurn — Upload bills. Bored billionaires pay them.
 * Built with Arc Studio · Base Sepolia + Mainnet · USDC
 */
import { useState, useCallback, useEffect, lazy, Suspense } from 'react'
import { Wallet } from 'lucide-react'
import { ConnectKitButton } from 'connectkit'
import { useSwitchChain, useDisconnect } from 'wagmi'
import { useEffectiveAccount, WALLET_CONNECT_FROZEN } from './hooks/useDevAccount'
import { AnimatePresence, motion } from 'framer-motion'
import { HomePage }           from './components/HomePage'
import { WelcomeCover, type UserRole, type ViewMode } from './components/WelcomeCover'
import { DesktopShell }       from './components/DesktopShell'
import { MobileNav }          from './components/MobileNav'
import { Confetti }           from './components/Confetti'
import { ErrorBoundary }      from './components/ErrorBoundary'
import { useBillEvents }      from './hooks/useBills'
import { useProfile }         from './hooks/useProfile'

const ExploreTab         = lazy(() => import('./components/ExploreTab').then(m => ({ default: m.ExploreTab })))
const DonationsTab       = lazy(() => import('./components/DonationsTab').then(m => ({ default: m.DonationsTab })))
const OnchainMatchModal  = lazy(() => import('./components/OnchainMatchModal').then(m => ({ default: m.OnchainMatchModal })))
const SwipeTab           = lazy(() => import('./components/SwipeTab').then(m => ({ default: m.SwipeTab })))
const UploadTab          = lazy(() => import('./components/UploadTab').then(m => ({ default: m.UploadTab })))
const LeaderboardTab     = lazy(() => import('./components/LeaderboardTab').then(m => ({ default: m.LeaderboardTab })))
const AgentTab           = lazy(() => import('./components/AgentTab').then(m => ({ default: m.AgentTab })))
const BridgeOutTab       = lazy(() => import('./components/BridgeOutTab').then(m => ({ default: m.BridgeOutTab })))
const AdminTab           = lazy(() => import('./components/AdminTab').then(m => ({ default: m.AdminTab })))
const CrossChainPaySheet = lazy(() => import('./components/CrossChainPaySheet').then(m => ({ default: m.CrossChainPaySheet })))
const PasskeyWalletTab   = lazy(() => import('./components/PasskeyWalletTab').then(m => ({ default: m.PasskeyWalletTab })))
const SwapSheet          = lazy(() => import('./components/SwapSheet').then(m => ({ default: m.SwapSheet })))
const ForwardingSheet    = lazy(() => import('./components/ForwardingSheet').then(m => ({ default: m.ForwardingSheet })))
const ProfileDrawer      = lazy(() => import('./components/ProfileDrawer').then(m => ({ default: m.ProfileDrawer })))
const PaySheet           = lazy(() => import('./components/PaySheet').then(m => ({ default: m.PaySheet })))
import type { Tab, Bill, Category } from './types'
import { isDonorEligible } from './donorEligibility'
import {
  ARC_TESTNET_ID, ARC_MAINNET_ID,
  GOODBURN_ADDRESS_BY_CHAIN, EXPLORER_BASE_BY_CHAIN,
  isArcChain, isMainnetReady, getGoodBurnAddress,
  formatAddress, txUrl, addressUrl,
} from './contract'
import { ARC_MAINNET_CHAIN_ID } from './config'

// suppress unused import warnings — re-exported for consumers
void txUrl; void addressUrl; void getGoodBurnAddress

// ── network label pill ────────────────────────────────────────────────────
function NetworkPill({ chainId }: { chainId: number | undefined }) {
  const isMainnet = chainId === ARC_MAINNET_ID
  return (
    <div
      className="hidden sm:inline-flex"
      style={{
        alignItems: 'center', gap: 6,
        background: 'var(--s1)', border: '1px solid var(--line)',
        borderRadius: 99, padding: '4px 10px', flexShrink: 0,
      }}
    >
      <span style={{ font: '600 12px var(--sans)', color: 'var(--ink2)' }}>
        {isMainnet ? 'Base' : 'Base Sepolia'}
      </span>
    </div>
  )
}

const TAB_PATH: Record<Tab, string> = {
  home: '/',
  swipe: '/swipe',
  explore: '/explore',
  donations: '/donations',
  upload: '/upload',
  mybills: '/my-bills',
  leaderboard: '/leaderboard',
  agent: '/agent',
  bridge: '/bridge',
  wallets: '/wallets',
  admin: '/admin',
}

function parseTabFromPath(pathname: string): Tab {
  const norm = pathname.replace(/\/+$/, '') || '/'
  if (norm === '/mybills') return 'mybills'
  const match = (Object.entries(TAB_PATH) as [Tab, string][]).find(([, p]) => p === norm)
  return match ? match[0] : 'home'
}

function safeStorageGet(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

function safeStorageSet(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* ignore private mode */ }
}

export default function App() {
  const [focusBillId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('bill')
    }
    return null
  })
  const [tab, setTabState] = useState<Tab>(() => {
    if (focusBillId) return 'swipe'
    if (typeof window !== 'undefined') return parseTabFromPath(window.location.pathname)
    return 'home'
  })
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    if (focusBillId) return false
    if (typeof window !== 'undefined') return parseTabFromPath(window.location.pathname) === 'home'
    return true
  })
  const [userRole, setUserRole] = useState<UserRole>(() =>
    safeStorageGet('goodburn_role') === 'requester' ? 'requester' : 'donor'
  )
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    safeStorageGet('goodburn_view_mode') === 'mobile' ? 'mobile' : 'desktop'
  )
  const [swipeCategory, setSwipeCategory] = useState<Category | 'All'>(() => {
    if (typeof window !== 'undefined') {
      return (new URLSearchParams(window.location.search).get('cat') as Category | null) || 'All'
    }
    return 'All'
  })

  const setTab = useCallback((next: Tab) => {
    setTabState(next)
    if (typeof window !== 'undefined') {
      const nextPath = TAB_PATH[next]
      const currentNorm = window.location.pathname.replace(/\/+$/, '') || '/'
      if (currentNorm !== nextPath) {
        window.history.pushState(null, '', nextPath)
      }
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onPopState = () => {
      const next = parseTabFromPath(window.location.pathname)
      setTabState(next)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => { safeStorageSet('goodburn_role', userRole) }, [userRole])
  useEffect(() => { safeStorageSet('goodburn_view_mode', viewMode) }, [viewMode])
  const appearance = useAppearance()
  const [confetti,     setConfetti]     = useState(false)
  const [discoverCelebrations, setDiscoverCelebrations] = useState(0)
  const [xChainBill,   setXChainBill]   = useState<Bill | null>(null)
  const [swapBill,     setSwapBill]     = useState<Bill | null>(null)
  const [forwardBill,  setForwardBill]  = useState<Bill | null>(null)
  const [profileOpen,  setProfileOpen]  = useState(false)
  const [paySheetBill, setPaySheetBill] = useState<Bill | null>(null)
  const [verifiedMatch, setVerifiedMatch] = useState<{ bill: Bill; txHash?: string } | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [copied,       setCopied]       = useState(false)


  const { address, chainId, isConnected, isDevBypass } = useEffectiveAccount()
  const { switchChain }          = useSwitchChain()
  const { disconnect }           = useDisconnect()
  const { bills: chainBills, activity, leaderboard, loading, loadFailed, syncing, refetch } = useBillEvents()
  const [devBills, setDevBills] = useState<Bill[]>([])
  const bills = devBills.length > 0 ? [...devBills, ...chainBills] : chainBills
  const profile = useProfile(address, bills, activity)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (e.target instanceof Element && !e.target.closest('[data-account-menu]')) {
        setDropdownOpen(false)
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [dropdownOpen])

  // Determine the active Arc chain (falls back to testnet when disconnected)
  const activeChainId: number = (isConnected && isArcChain(chainId)) ? chainId : ARC_TESTNET_ID
  const isMainnet  = activeChainId === ARC_MAINNET_ID
  const wrongChain = isConnected && !isArcChain(chainId)

  // Mainnet is configured but contract address not yet set
  const mainnetUnconfigured = isMainnet && !isMainnetReady()

  const contractAddress = GOODBURN_ADDRESS_BY_CHAIN[activeChainId as keyof typeof GOODBURN_ADDRESS_BY_CHAIN]
  const explorerBase    = EXPLORER_BASE_BY_CHAIN[activeChainId as keyof typeof EXPLORER_BASE_BY_CHAIN]


  const triggerConfetti = useCallback(() => setConfetti(true), [])

  // ── global stats ──────────────────────────────────────────────────────────
  const billsOpen    = bills.filter(isDonorEligible).length

  // ── styles ─────────────────────────────────────────────────────────────────
  const btn: React.CSSProperties = {
    border: '1px solid var(--line)', background: 'var(--s1)',
    padding: '10px 16px', borderRadius: 12, fontWeight: 600, fontSize: 13,
    backdropFilter: 'blur(10px)', transition: '.2s', cursor: 'pointer', color: 'var(--ink)',
  }

  if (showWelcome) {
    return (
      <WelcomeCover
        appearance={<AppearanceToggle {...appearance} />}
        onComplete={({ role, viewMode: pickedView, targetTab }) => {
          setUserRole(role)
          setViewMode(pickedView)
          setShowWelcome(false)
          setTab(targetTab ?? 'home')
        }}
      />
    )
  }

  const useDesktopShell = viewMode === 'desktop' && tab !== 'home'
  const isHomeFullCover = tab === 'home' && viewMode !== 'mobile'

  const accountControl = (
    <ConnectKitButton.Custom>
      {({ isConnected: ckConnected, isConnecting, show }) => {
        if (!ckConnected && !WALLET_CONNECT_FROZEN) {
          return (
            <button
              type="button"
              onClick={show}
              style={{
                ...btn,
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                border: '1px solid rgba(255,255,255,0.2)',
                padding: '8px 13px',
                borderRadius: 12,
                fontWeight: 700,
                fontSize: 12.5,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(212,175,55,0.25)',
              }}
            >
              {isConnecting ? 'Connecting…' : 'Connect Wallet'}
            </button>
          )
        }

        return (
          <div style={{ position: 'relative' }} data-account-menu>
            <button
              onClick={() => setDropdownOpen(o => !o)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--card)',
                border: '1px solid var(--line-gold)',
                borderRadius: 12,
                padding: '7px 12px',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
                transition: 'all .15s',
              }}
              aria-label="Account menu" aria-expanded={dropdownOpen}
            >
              <span style={{ fontSize: 14 }}>{profile.patronTier.badge}</span>
              <span style={{ font: '600 14px var(--sans)', color: 'var(--gold)', fontVariantNumeric: 'tabular-nums' }}>
                {profile.displayMoniker}
              </span>
              <motion.span
                animate={{ rotate: dropdownOpen ? 180 : 0 }}
                transition={{ duration: 0.15 }}
                style={{ fontSize: 10, color: 'var(--mute)', display: 'inline-block' }}
              >
                ▼
              </motion.span>
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  className="account-menu-dropdown"
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    width: 'min(300px, calc(100vw - 24px))',
                    background: 'linear-gradient(170deg, var(--card) 0%, var(--card2) 100%)',
                    border: '1px solid var(--line-gold)',
                    borderRadius: 16,
                    padding: 8,
                    boxShadow: '0 18px 44px rgba(0,0,0,0.7)',
                    zIndex: 60,
                    maxHeight: 'calc(100dvh - 72px)',
                    overflowY: 'auto',
                    backdropFilter: 'blur(16px)',
                  }}
                >
                  <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid var(--line)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--gold)' }}>
                        {profile.patronTier.badge} {profile.patronTier.name}
                      </span>
                      <span style={{ fontSize: 12, color: isDevBypass ? 'var(--gold)' : 'var(--ok)', fontWeight: 600 }}>
                        {isDevBypass ? 'Dev mode' : 'Base'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                      <span style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', color: 'var(--ink2)' }}>
                        {address ? formatAddress(address) : ''}
                      </span>
                      <button
                        onClick={() => {
                          if (address) {
                            navigator.clipboard.writeText(address)
                            setCopied(true)
                            setTimeout(() => setCopied(false), 2000)
                          }
                        }}
                        style={{
                          background: 'none', border: 0,
                          color: copied ? 'var(--ok)' : 'var(--mute)',
                          cursor: 'pointer', fontSize: 12, fontWeight: 600,
                        }}
                        title="Copy address"
                      >
                        {copied ? '✓ Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div style={{ padding: '6px 0', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button
                      onClick={() => { setDropdownOpen(false); setTab('wallets') }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        width: '100%', padding: '9px 12px', borderRadius: 9,
                        background: 'transparent', border: 0, color: 'var(--ink)',
                        fontSize: 14, cursor: 'pointer', textAlign: 'left',
                      }}
                    >
                      <Wallet size={16} strokeWidth={1.75} style={{ flexShrink: 0, color: 'var(--mute)' }} />
                      <div style={{ flex: 1 }}>
                        <span style={{ display: 'block', fontWeight: 600 }}>Wallets &amp; Identity</span>
                        <span style={{ display: 'block', fontSize: 12, color: 'var(--mute)' }}>Passkey &amp; social login</span>
                      </div>
                    </button>

                    {address && (
                      <a
                        href={`${explorerBase}/address/${address}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setDropdownOpen(false)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10,
                          width: '100%', padding: '9px 12px', borderRadius: 9,
                          background: 'transparent', border: 0, color: 'var(--ink)',
                          fontSize: 14, cursor: 'pointer', textDecoration: 'none',
                        }}
                      >
                        <span style={{ fontSize: 14 }}>↗</span>
                        <span style={{ flex: 1, fontWeight: 500 }}>View on BaseScan</span>
                      </a>
                    )}

                    {/* Network Switcher */}
                    <div style={{ padding: '8px 12px 4px', borderTop: '1px solid var(--line)', marginTop: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>Network</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--gold)' }}>
                          {isMainnet ? 'Arc Mainnet' : 'Base Sepolia'}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => switchChain({ chainId: ARC_TESTNET_ID })}
                          style={{
                            padding: '6px 0', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                            border: activeChainId === ARC_TESTNET_ID ? '1px solid var(--primary)' : '1px solid var(--line)',
                            background: activeChainId === ARC_TESTNET_ID ? 'var(--accent-subtle)' : 'transparent',
                            color: activeChainId === ARC_TESTNET_ID ? 'var(--gold)' : 'var(--ink)',
                          }}
                        >
                          Testnet
                        </button>
                        <button
                          type="button"
                          onClick={() => switchChain({ chainId: ARC_MAINNET_CHAIN_ID })}
                          style={{
                            padding: '6px 0', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                            border: isMainnet ? '1px solid var(--primary)' : '1px solid var(--line)',
                            background: isMainnet ? 'var(--accent-subtle)' : 'transparent',
                            color: isMainnet ? 'var(--gold)' : 'var(--ink)',
                          }}
                        >
                          Mainnet
                        </button>
                      </div>
                    </div>
                  </div>

                  {!isDevBypass && (
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 4, marginTop: 2 }}>
                      <button
                        onClick={() => { setDropdownOpen(false); disconnect() }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10,
                          width: '100%', padding: '9px 12px', borderRadius: 9,
                          background: 'transparent', border: 0, color: 'var(--danger)',
                          fontSize: 14, cursor: 'pointer', textAlign: 'left', fontWeight: 600,
                        }}
                      >
                        <span style={{ fontSize: 13 }}>✕</span>
                        <span>Disconnect Wallet</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      }}
    </ConnectKitButton.Custom>
  )

  const mainContent = (
    <div key={tab} style={{ minHeight: '60vh', width: '100%' }}>
      <Suspense fallback={<div style={{ padding: 32, textAlign: 'center', color: 'var(--mute)', fontSize: 13 }}>Loading…</div>}>
      {tab === 'home' && (
        <ErrorBoundary fallbackTitle="Overview Error">
          <HomePage
            onSwitchRole={setUserRole}
            onNavigate={setTab}
          />
        </ErrorBoundary>
      )}
      {tab === 'swipe' && (
        <ErrorBoundary fallbackTitle="Philanthropic Deck Error">
          <SwipeTab
            key={activeChainId}
            bills={bills}
            loading={loading}
            loadFailed={loadFailed}
            refetch={() => { void refetch() }}
            initialFilter={swipeCategory}
            focusBillId={focusBillId}
            onPaySuccess={(paidBill) => {
              triggerConfetti()
              if (paidBill) {
                setVerifiedMatch({ bill: paidBill })
                if (userRole === 'donor') setDiscoverCelebrations(count => count + 1)
              }
            }}
            onCrossChainPay={setXChainBill}
            onSwapPay={setSwapBill}
            onForwardPay={setForwardBill}
            activity={activity}
            billsOpen={billsOpen}
            onNavigate={setTab}
            isMobileFrame={viewMode === 'mobile'}
          />
        </ErrorBoundary>
      )}
      {tab === 'explore' && (
        <ErrorBoundary fallbackTitle="Explore Error">
          <ExploreTab
            bills={bills}
            onSelectCategory={(cat) => { setSwipeCategory(cat); setTab('swipe') }}
            onNavigate={setTab}
          />
        </ErrorBoundary>
      )}
      {tab === 'donations' && (
        <ErrorBoundary fallbackTitle="Donations Ledger Error">
          <DonationsTab
            bills={bills}
            activity={activity}
            leaderboard={leaderboard}
            loading={loading}
            onOpenPay={setPaySheetBill}
            onOpenVerified={(b, txHash) => setVerifiedMatch({ bill: b, txHash })}
            onBatchPaid={(paidBills) => {
              triggerConfetti()
              if (paidBills.length > 0) setVerifiedMatch({ bill: paidBills[0] })
              void refetch()
            }}
            onBackHome={() => setTab('home')}
          />
        </ErrorBoundary>
      )}
      {tab === 'upload' && (
        <ErrorBoundary fallbackTitle="Requester Hub Error">
          <UploadTab
            bills={bills}
            loading={loading}
            initialView="submit"
            isMobileFrame={viewMode === 'mobile'}
            onBackHome={() => setTab('home')}
            onUploaded={(devBill) => {
              if (devBill) setDevBills(prev => [devBill, ...prev])
              void refetch()
              triggerConfetti()
            }}
          />
        </ErrorBoundary>
      )}
      {tab === 'mybills' && (
        <ErrorBoundary fallbackTitle="My Settlements Error">
          <UploadTab
            bills={bills}
            loading={loading}
            initialView="mybills"
            isMobileFrame={viewMode === 'mobile'}
            onUploaded={(devBill) => {
              if (devBill) setDevBills(prev => [devBill, ...prev])
              void refetch()
              triggerConfetti()
            }}
          />
        </ErrorBoundary>
      )}
      {tab === 'leaderboard' && (
        <ErrorBoundary fallbackTitle="Benefactors Error">
          <LeaderboardTab leaderboard={leaderboard} activity={activity} loading={loading} />
        </ErrorBoundary>
      )}
      {tab === 'wallets' && (
        <ErrorBoundary fallbackTitle="Passkey Vault Error">
          <PasskeyWalletTab />
        </ErrorBoundary>
      )}
      {tab === 'agent' && (
        <ErrorBoundary fallbackTitle="Billionaire Agent Error">
          <AgentTab bills={bills} />
        </ErrorBoundary>
      )}
      {tab === 'bridge' && (
        <ErrorBoundary fallbackTitle="Settlement Bridge Error">
          <BridgeOutTab />
        </ErrorBoundary>
      )}
      {tab === 'admin' && (
        <ErrorBoundary fallbackTitle="Admin Dashboard Error">
          <AdminTab adminAddress={address} onSynced={() => { void refetch() }} />
        </ErrorBoundary>
      )}
      </Suspense>
    </div>
  )

  return (
    <div style={{ minHeight: '100dvh', overflowX: 'clip', position: 'relative' }}>
      <Confetti active={confetti} onDone={() => setConfetti(false)} />

      {/* ── PC Desktop Sidebar Shell (only on >= 1024px when not on HomePage and not Mobile Frame) ── */}
      {useDesktopShell && (
        <DesktopShell
          role={userRole}
          onSwitchRole={setUserRole}
          currentTab={tab}
          onSelectTab={setTab}
          billsOpenCount={billsOpen}
          address={address}
          isConnected={isConnected}
          activeChainId={activeChainId}
          onSwitchChain={(id) => switchChain({ chainId: id })}
          accountMenu={accountControl}
          discoverCelebrations={discoverCelebrations}
          discoverCelebrationPaused={verifiedMatch !== null}
        >
          {mainContent}
        </DesktopShell>
      )}

      {/* ── Mobile / Landing / Mobile-Frame Container ── */}
      <div className={viewMode === 'mobile' ? 'sm:py-4 sm:px-4' : ''}>
        {viewMode === 'mobile' && (
          <div
            className="hidden sm:flex items-center justify-between gap-2 mx-auto mb-2.5 px-1"
            style={{ maxWidth: 420 }}
          >
            <div className="flex items-center gap-1.5">
              <span
                style={{
                  font: '700 10.5px var(--mono)',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: 99,
                  background: 'var(--accent-subtle)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                Mobile Frame
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = userRole === 'donor' ? 'requester' : 'donor'
                  setUserRole(next)
                  if (tab !== 'home') setTab(next === 'donor' ? 'swipe' : 'upload')
                }}
                style={{
                  font: '700 11px var(--sans)',
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                {userRole === 'donor' ? 'Role: Donor ⇄' : 'Role: Requester ⇄'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('desktop')}
              style={{
                font: '700 11px var(--sans)',
                padding: '4px 10px',
                borderRadius: 99,
                background: 'var(--primary)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-sm)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              Switch to Desktop ↗
            </button>
          </div>
        )}

        <div
          className={`${useDesktopShell ? 'lg:hidden ' : ''}${
            viewMode === 'mobile'
              ? 'w-full sm:max-w-[420px] mx-auto sm:border-2 sm:border-[var(--border-strong)] sm:rounded-[32px] sm:shadow-[var(--shadow-modal)] sm:bg-[var(--bg)] sm:overflow-hidden sm:flex sm:flex-col sm:h-[min(840px,calc(100dvh-72px))]'
              : isHomeFullCover
              ? 'w-full max-w-none p-0 m-0'
              : 'px-3 sm:px-4 pt-2.5 mx-auto max-w-[1040px]'
          }`}
          style={
            viewMode === 'mobile' || isHomeFullCover
              ? undefined
              : { paddingBottom: 'calc(84px + env(safe-area-inset-bottom, 0px))' }
          }
        >
          {viewMode === 'mobile' && (
            <div className="hidden sm:flex items-center justify-center pt-2.5 pb-1 shrink-0">
              <div style={{ width: 64, height: 5, borderRadius: 99, background: 'var(--text-primary)', opacity: 0.85 }} />
            </div>
          )}

          <div
            className={
              viewMode === 'mobile'
                ? 'flex-1 overflow-y-auto overflow-x-hidden px-3 pt-2 pb-[calc(78px+env(safe-area-inset-bottom,0px))] sm:pb-4 scrollbar-none'
                : isHomeFullCover
                ? 'w-full'
                : ''
            }
          >

        {/* ── HEADER ─────────────────────────────────────────────────────── */}
        <header
          className={tab === 'home' && userRole === 'requester' ? 'requester-home-header' : tab === 'upload' ? 'request-form-header' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: isHomeFullCover ? '12px 24px' : '4px 2px 10px',
            marginBottom: isHomeFullCover ? 0 : 8,
            borderBottom: tab === 'home' ? 'none' : '1px solid var(--line-soft)',
            background: tab === 'home' ? 'transparent' : undefined,
            flexWrap: 'nowrap',
            width: '100%',
            maxWidth: isHomeFullCover ? 1440 : undefined,
            margin: isHomeFullCover ? '0 auto' : undefined,
          }}
        >

          {/* logo + network pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexShrink: 1 }}>
            <button type="button" onClick={() => setTab('home')} aria-label="GoodBurn home" style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0, background: 'none', border: 0, padding: 0 }}>
              <GoodBurnLogo compact />
            </button>
            <NetworkPill chainId={activeChainId} />
          </div>
          {tab === 'home' && userRole === 'requester' && (
            <span className="requester-home-network">{isMainnet ? 'Arc Mainnet' : 'Base Sepolia'}</span>
          )}

          {tab === 'home' && (
            <CinematicThemeSwitcher
              compact
              isDark={appearance.resolvedTheme === 'dark'}
              onToggle={() => appearance.choose(appearance.resolvedTheme === 'dark' ? 'light' : 'dark')}
            />
          )}

          {/* Account and network controls */}
          {tab !== 'home' && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
              {isConnected && (
                <div className="hidden sm:flex items-center gap-2">
                  <button
                    onClick={() => switchChain({ chainId: ARC_TESTNET_ID })}
                    style={{ ...btn, ...(activeChainId === ARC_TESTNET_ID ? { borderColor: 'var(--line-gold)', color: 'var(--gold)', background: 'rgba(212,175,55,0.08)' } : {}) }}
                  >Testnet</button>
                  <button
                    onClick={() => switchChain({ chainId: ARC_MAINNET_CHAIN_ID })}
                    style={{ ...btn, ...(isMainnet ? { borderColor: 'var(--line-gold)', color: 'var(--gold)', background: 'rgba(212,175,55,0.14)' } : {}) }}
                  >Mainnet</button>
                </div>
              )}

              {wrongChain && (
                <button onClick={() => switchChain({ chainId: ARC_TESTNET_ID })}
                  style={{ ...btn, border: '1px solid var(--rose)', background: 'rgba(255,107,139,.12)', color: 'var(--rose)', padding: '7px 10px', fontSize: 11 }}>
                  Switch
                </button>
              )}

              <button
                type="button"
                onClick={() => setTab(tab === 'admin' ? 'swipe' : 'admin')}
                style={{
                  ...btn,
                  padding: '7px 11px',
                  fontSize: 12,
                  ...(tab === 'admin' ? { background: 'var(--text-primary)', color: 'var(--surface)' } : {}),
                }}
              >
                {tab === 'admin' ? '← Back' : 'Admin'}
              </button>

              {accountControl}
            </div>
          )}
        </header>

        {/* ── MAINNET UNCONFIGURED BANNER (hidden on landing pages) ──────── */}
        {tab !== 'home' && mainnetUnconfigured && (
          <div style={{
            background: 'rgba(233,200,128,.1)', border: '1px solid rgba(233,200,128,.35)',
            borderRadius: 14, padding: '12px 14px', marginBottom: 16,
            font: '500 12px var(--sans)', color: 'var(--gold)', lineHeight: 1.5,
          }}>
            <b>Mainnet contract not configured.</b> Deploy GoodBurn.sol to Base Mainnet and set <code>VITE_GOODBURN_MAINNET_ADDRESS</code> in <code>.env</code>. (chain ID 5042)
            from your own wallet, then set <code style={{ background: 'rgba(0,0,0,.25)', padding: '1px 5px', borderRadius: 4 }}>VITE_GOODBURN_MAINNET_ADDRESS=0x…</code> in{' '}
            <code style={{ background: 'rgba(0,0,0,.25)', padding: '1px 5px', borderRadius: 4 }}>.env</code>.
          </div>
        )}

        {/* ── CONTENT ────────────────────────────────────────────────────── */}
        {mainContent}
          </div>

          {/* ── MOBILE BOTTOM NAVIGATION BAR inside Phone Frame on sm+ ── */}
          {viewMode === 'mobile' && tab !== 'home' && tab !== 'upload' && tab !== 'mybills' && (
            <div className="hidden sm:block shrink-0">
              <MobileNav
                contained={true}
                currentTab={tab}
                onSelectTab={setTab}
                billsOpenCount={billsOpen}
                activeChainId={activeChainId}
                onSwitchChain={(id) => switchChain({ chainId: id })}
                onOpenProfile={() => setProfileOpen(true)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── SHARED MODALS & SHEETS ──────────────────────────────────────── */}
      <Suspense fallback={null}>
      <CrossChainPaySheet
        bill={xChainBill}
        onClose={() => setXChainBill(null)}
        onSuccess={() => { setXChainBill(null); triggerConfetti(); void refetch() }}
      />

      <SwapSheet
        bill={swapBill}
        onClose={() => setSwapBill(null)}
        onSuccess={() => { setSwapBill(null); triggerConfetti(); void refetch() }}
      />

      <ForwardingSheet
        bill={forwardBill}
        onClose={() => setForwardBill(null)}
        onSuccess={() => { setForwardBill(null); triggerConfetti(); void refetch() }}
      />

      <ProfileDrawer
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        address={address}
        explorerBase={explorerBase}
        metadata={profile.metadata}
        displayMoniker={profile.displayMoniker}
        updateProfile={profile.updateProfile}
        patronTier={profile.patronTier}
        totalSettledUSD={profile.totalSettledUSD}
        billsClearedCount={profile.billsClearedCount}
        receipts={profile.receipts}
        bookmarkedBills={profile.bookmarkedBills}
        onToggleBookmark={profile.toggleBookmark}
        myBills={profile.myBills}
        totalReliefUSD={profile.totalReliefUSD}
        onPayBill={(b) => setPaySheetBill(b)}
        appearance={appearance}
      />

      <PaySheet
        bill={paySheetBill}
        onClose={() => setPaySheetBill(null)}
        onSuccess={() => {
          const b = paySheetBill
          setPaySheetBill(null)
          triggerConfetti()
          if (b) {
            setVerifiedMatch({ bill: b })
            if (userRole === 'donor' && tab === 'swipe') setDiscoverCelebrations(count => count + 1)
          }
          void refetch()
        }}
      />

      <OnchainMatchModal
        bill={verifiedMatch?.bill ?? null}
        txHash={verifiedMatch?.txHash}
        payerAddress={address}
        onClose={() => setVerifiedMatch(null)}
        onViewDonations={() => { setVerifiedMatch(null); setTab('donations') }}
      />
      </Suspense>

      {/* ── MOBILE BOTTOM NAVIGATION BAR & DRAWER (hidden on Home, Requester, and PC DesktopShell) ── */}
      {tab !== 'home' && tab !== 'upload' && tab !== 'mybills' && (
        <div className={viewMode === 'mobile' ? 'sm:hidden' : useDesktopShell ? 'lg:hidden' : ''}>
          <MobileNav
          currentTab={tab}
          onSelectTab={setTab}
          billsOpenCount={billsOpen}
          activeChainId={activeChainId}
          onSwitchChain={(id) => switchChain({ chainId: id })}
          onOpenProfile={() => setProfileOpen(true)}
        />
        </div>
      )}
    </div>
  )
}
