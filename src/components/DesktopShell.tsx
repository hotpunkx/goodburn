import type { ReactNode } from 'react'
import './goodburn-discover.css'
import { DiscoverCrowd } from './ui/DiscoverCrowd'
import {
  ArrowLeftRight,
  Bot,
  ChevronsUpDown,
  Compass,
  FileText,
  Flame,
  KeyRound,
  Layers,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { ARC_MAINNET_CHAIN_ID } from '../config'
import { ARC_TESTNET_ID } from '../contract'
import type { Tab } from '../types'
import type { UserRole } from './WelcomeCover'

interface DesktopShellProps {
  role: UserRole
  onSwitchRole: (next: UserRole) => void
  currentTab: Tab
  onSelectTab: (tab: Tab) => void
  billsOpenCount: number
  address?: `0x${string}`
  isConnected: boolean
  activeChainId: number
  onSwitchChain: (chainId: number) => void
  accountMenu: ReactNode
  discoverCelebrations: number
  discoverCelebrationPaused: boolean
  children: ReactNode
}

interface NavItem {
  id: Tab
  label: string
  icon: React.ElementType
  badge?: number
}

export function DesktopShell({
  role,
  onSwitchRole,
  currentTab,
  onSelectTab,
  billsOpenCount,
  address,
  isConnected,
  activeChainId,
  onSwitchChain,
  accountMenu,
  discoverCelebrations,
  discoverCelebrationPaused,
  children,
}: DesktopShellProps) {
  const { display: usdcDisplay } = useUSDCBalance(address)
  const isMainnet = activeChainId === ARC_MAINNET_CHAIN_ID

  const donorNav: NavItem[] = [
    { id: 'swipe',       label: 'Discover',        icon: Layers },
    { id: 'explore',     label: 'Explore',         icon: Compass },
    { id: 'donations',   label: 'Donations',       icon: Receipt, badge: billsOpenCount > 0 ? billsOpenCount : undefined },
    { id: 'leaderboard', label: 'Benefactors',     icon: Trophy },
    { id: 'wallets',     label: 'Passkey Vault',   icon: KeyRound },
    { id: 'agent',       label: 'Billionaire Agent', icon: Bot },
    { id: 'bridge',      label: 'Bridge',          icon: ArrowLeftRight },
    { id: 'admin',       label: 'Admin Verify',    icon: ShieldCheck },
  ]

  const requesterNav: NavItem[] = [
    { id: 'upload',  label: 'Submit a Bill', icon: FileText },
    { id: 'mybills', label: 'My Bills',      icon: Receipt },
    { id: 'home',    label: 'Overview',      icon: Sparkles },
    { id: 'admin',   label: 'Admin Verify',  icon: ShieldCheck },
  ]

  const navItems = role === 'requester' ? requesterNav : donorNav

  function handleRoleToggle() {
    if (role === 'donor') {
      onSwitchRole('requester')
      onSelectTab('upload')
    } else {
      onSwitchRole('donor')
      onSelectTab('swipe')
    }
  }

  return (
    <div
      className="hidden lg:grid min-h-dvh"
      style={{
        gridTemplateColumns: '234px minmax(0, 1fr)',
        background: 'var(--bg)',
      }}
    >
      {/* ── Left Sticky Sidebar ─────────────────────────────────────────────── */}
      <aside
        aria-label="Desktop navigation"
        style={{
          position: 'sticky',
          top: 0,
          height: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          padding: '24px 16px 18px',
          background: 'var(--card2)',
          borderRight: '1.5px solid var(--line)',
          zIndex: 20,
        }}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label="GoodBurn home"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: 'none',
            border: 0,
            padding: '0 6px',
            marginBottom: 24,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <span className="welcome-wordmark" style={{ fontSize: 27 }}>goodburn.</span>
        </button>

        {/* Primary Sidebar Nav */}
        <nav className="flex flex-col gap-1.5 flex-1">
          {navItems.map(item => {
            const Icon = item.icon
            const active = currentTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  width: '100%',
                  minHeight: 44,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: active ? '1px solid var(--border-strong)' : '1.5px solid transparent',
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? 'var(--on-primary)' : 'var(--ink2)',
                  fontWeight: active ? 700 : 600,
                  fontSize: 13.5,
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background .14s ease',
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    style={{
                      background: active ? '#181715' : 'var(--accent-subtle)',
                      color: active ? '#f7f5ee' : '#181715',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 99,
                      padding: '1px 7px',
                      fontSize: 11,
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Sidebar Bottom: Role Switch & Mode Card */}
        <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
          <button
            type="button"
            onClick={handleRoleToggle}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1.5px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            {role === 'donor' ? <FileText size={15} /> : <Flame size={15} color="var(--primary)" />}
            <span style={{ flex: 1 }}>
              {role === 'donor' ? 'Apply for funding' : 'Open Donor Deck'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRoleToggle}
            title="Switch between Donor and Requester workspaces"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              width: '100%',
              padding: '10px 11px',
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              boxShadow: 'var(--shadow-sm)',
              color: 'var(--ink)',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: role === 'donor' ? 'var(--accent-subtle)' : 'var(--success-bg)',
                border: '1px solid var(--border-strong)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 800,
                fontSize: 13,
                flexShrink: 0,
              }}
            >
              {role === 'donor' ? 'D' : 'R'}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>
                {role === 'donor' ? 'Donor' : 'Requester'}
              </b>
              <small style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>
                {isMainnet ? 'Arc Mainnet' : 'Arc Testnet'}
              </small>
            </span>
            <ChevronsUpDown size={15} color="var(--text-secondary)" />
          </button>
        </div>
      </aside>

      {/* ── Right Workspace ─────────────────────────────────────────────────── */}
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Topbar */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            height: 68,
            padding: '0 clamp(24px, 3.5vw, 48px)',
            borderBottom: '1.5px solid var(--line)',
            background: 'var(--bg)',
            position: 'sticky',
            top: 0,
            zIndex: 15,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                fontFamily: 'var(--mono)',
                color: 'var(--ink2)',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: isMainnet ? 'var(--ok)' : 'var(--primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
              {isMainnet ? 'ARC MAINNET' : 'ARC TESTNET'}
            </span>

            {isConnected && (
              <div
                style={{
                  display: 'inline-flex',
                  padding: 2,
                  borderRadius: 99,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--card)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSwitchChain(ARC_TESTNET_ID)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 99,
                    border: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    background: !isMainnet ? 'var(--primary)' : 'transparent',
                    color: !isMainnet ? 'var(--on-primary)' : 'var(--mute)',
                    cursor: 'pointer',
                  }}
                >
                  Testnet
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchChain(ARC_MAINNET_CHAIN_ID)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 99,
                    border: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    background: isMainnet ? 'var(--primary)' : 'transparent',
                    color: isMainnet ? 'var(--on-primary)' : 'var(--mute)',
                    cursor: 'pointer',
                  }}
                >
                  Mainnet
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {role === 'donor' && (
              <button
                type="button"
                onClick={() => onSelectTab('wallets')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-sm)',
                  borderRadius: 99,
                  padding: '7px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <Wallet size={15} color="var(--primary)" />
                <span>{address ? `${usdcDisplay} USDC` : 'Wallet'}</span>
              </button>
            )}
            {accountMenu}
          </div>
        </header>

        {/* Main Content */}
        <div
          className={currentTab === 'swipe' && role === 'donor' ? 'gb-discover-main flex-1 flex flex-col' : 'flex-1 flex flex-col'}
        >
          {currentTab === 'swipe' && role === 'donor' && (
            <DiscoverCrowd celebrations={discoverCelebrations} paused={discoverCelebrationPaused} />
          )}
          <main
            style={{
              width: 'min(100%, 1240px)',
              margin: '0 auto',
              padding: '22px clamp(20px, 3vw, 36px) 36px',
              flex: 1,
            }}
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
