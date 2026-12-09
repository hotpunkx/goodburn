import { profileUpdateMessage } from '../profile-signature'
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAccount, useSignMessage } from 'wagmi'
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Edit3,
  Star,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  CreditCard,
  Receipt,
  User,
} from 'lucide-react'
import { formatUnits } from 'viem'
import { USDC_DECIMALS, formatAddress, txUrl } from '../contract'
import type { Bill, ActivityItem, PatronTier, ProfileMetadata } from '../types'
import type { useAppearance } from './AppearanceSelect'
import CinematicThemeSwitcher from './ui/cinematic-theme-switcher'
import './profile-surfaces.css'

interface ProfileDrawerProps {
  isOpen:             boolean
  onClose:            () => void
  address:            string | undefined
  explorerBase:       string
  // Profile hook data
  metadata:           ProfileMetadata
  displayMoniker:     string
  updateProfile:      (patch: Partial<ProfileMetadata>, auth?: { signature?: string; issuedAt?: number }) => void
  patronTier:         PatronTier
  totalSettledUSD:    number
  billsClearedCount:  number
  receipts:           ActivityItem[]
  bookmarkedBills:    Bill[]
  onToggleBookmark:   (id: bigint) => void
  myBills:            Bill[]
  totalReliefUSD:     number
  onPayBill:          (bill: Bill) => void
  appearance?:        ReturnType<typeof useAppearance>
}

export function ProfileDrawer({
  isOpen,
  onClose,
  address,
  explorerBase,
  metadata,
  displayMoniker,
  updateProfile,
  patronTier,
  totalSettledUSD,
  billsClearedCount,
  receipts,
  bookmarkedBills,
  onToggleBookmark,
  myBills,
  totalReliefUSD,
  onPayBill,
  appearance,
}: ProfileDrawerProps) {
  const { isConnected } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const [activeTab,   setActiveTab]   = useState<'patron' | 'applicant'>('patron')
  const [isEditing,   setIsEditing]   = useState(false)
  const [copied,      setCopied]      = useState(false)

  // Edit form state
  const [editName,    setEditName]    = useState(metadata.moniker)
  const [editBio,     setEditBio]     = useState(metadata.bio)
  const [editSocial,  setEditSocial]  = useState(metadata.socialHandle)

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    const patch = {
      ...metadata,
      moniker: editName.trim(),
      bio: editBio.trim(),
      socialHandle: editSocial.trim(),
    }
    let auth: { signature?: string; issuedAt?: number } | undefined
    if (isConnected && address) {
      try {
        const issuedAt = Date.now()
        const message = profileUpdateMessage(address, issuedAt, patch)
        const signature = await signMessageAsync({ message })
        auth = { signature, issuedAt }
      } catch {
        // User rejected or wallet unavailable — local update still succeeds
      }
    }
    updateProfile(patch, auth)
    setIsEditing(false)
  }

  function handleCopy() {
    if (!address) return
    navigator.clipboard.writeText(address)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const formatUSD = (val: number) =>
    '$' + val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

  return (
    <AnimatePresence>
      {isOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', justifyContent: 'flex-end' }}>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'absolute', inset: 0,
              background: 'rgba(24,23,21,0.68)',
            }}
          />

          {/* Drawer Body */}
          <motion.aside
            className="profile-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 350 }}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 480,
              height: '100dvh',
              background: 'var(--bg)',
              borderLeft: '1px solid var(--line)',
              boxShadow: 'var(--shadow-modal)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              zIndex: 10,
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="profile-drawer-header" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '16px 20px', borderBottom: '1px solid var(--line)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)', letterSpacing: '0.04em' }}>
                  Executive Profile
                </span>
                <span style={{
                  background: 'var(--s1)', border: '1px solid var(--line)',
                  borderRadius: 6, fontSize: 10, padding: '2px 7px', color: 'var(--ink2)', fontFamily: 'var(--mono)',
                }}>
                  Base Sepolia / 84532
                </span>
              </div>
              <button
                onClick={onClose}
                aria-label="Close profile"
                style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--s1)', border: '1px solid var(--line)',
                  display: 'grid', placeItems: 'center', color: 'var(--mute)',
                  cursor: 'pointer', transition: 'all .15s',
                }}
              >
                <X size={17} />
              </button>
            </div>

            {/* Scrollable Container */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 20px 40px' }} className="scrollbar-none">
              
              {/* Profile Card Summary */}
              <div
                className="profile-summary-card"
                style={{
                  background: 'var(--card-top)',
                  border: '1px solid var(--line-gold)',
                  borderRadius: 18,
                  padding: '18px 20px',
                  boxShadow: 'var(--shadow-sm)',
                  position: 'relative',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Unified Notion Richman Patron Avatar */}
                    <div style={{
                      width: 52, height: 52, borderRadius: 14,
                      background: '#f7f5ee',
                      border: '1px solid var(--line)',
                      overflow: 'hidden',
                      flexShrink: 0,
                      boxShadow: 'none',
                    }}>
                      <img
                        src="/richman-avatar.jpg"
                        alt="Patron avatar"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', display: 'block' }}
                      />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3 style={{ font: '600 18px var(--serif)', color: 'var(--ink)' }}>
                          {displayMoniker}
                        </h3>
                        <span className="profile-tier-badge" style={{
                          background: 'rgba(212,175,55,0.14)', border: '1px solid var(--line-gold)',
                          color: 'var(--gold)', fontSize: 10, fontWeight: 700,
                          padding: '2px 7px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}>
                          <ShieldCheck size={12} aria-hidden="true" />
                          <span>{patronTier.name}</span>
                        </span>
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
                        {metadata.bio}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setEditName(metadata.moniker)
                      setEditBio(metadata.bio)
                      setEditSocial(metadata.socialHandle)
                      setIsEditing(!isEditing)
                    }}
                    style={{
                      padding: '6px 10px', borderRadius: 8,
                      background: isEditing ? 'var(--accent-subtle)' : 'var(--s1)',
                      border: '1px solid var(--line)',
                      color: isEditing ? 'var(--gold)' : 'var(--mute)',
                      fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 5,
                    }}
                  >
                    <Edit3 size={13} />
                    <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                  </button>
                </div>

                {/* Wallet row */}
                {address && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)',
                  }}>
                    <span style={{ fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--ink2)' }}>
                      {formatAddress(address)}
                    </span>
                    <button
                      onClick={handleCopy}
                      style={{
                        background: 'none', border: 0, color: copied ? 'var(--ok)' : 'var(--mute)',
                        cursor: 'pointer', padding: 2, display: 'grid', placeItems: 'center',
                      }}
                      title="Copy address"
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <a
                      href={`${explorerBase}/address/${address}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: 'var(--mute)', display: 'grid', placeItems: 'center',
                        textDecoration: 'none', marginLeft: 'auto',
                      }}
                      title="View on BaseScan"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                )}
              </div>

              {appearance && (
                <div
                  style={{
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'var(--s1)',
                    border: '1px solid var(--line)',
                    borderRadius: 14,
                    padding: '10px 14px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>Appearance</div>
                    <div style={{ fontSize: 12, color: 'var(--mute)' }}>
                      {appearance.resolvedTheme === 'dark' ? 'Dark Charcoal' : 'Warm Light'}
                    </div>
                  </div>
                  <CinematicThemeSwitcher
                    compact
                    isDark={appearance.resolvedTheme === 'dark'}
                    onToggle={() => appearance.choose(appearance.resolvedTheme === 'dark' ? 'light' : 'dark')}
                  />
                </div>
              )}

              {/* Inline Edit Form */}
              {isEditing && (
                <form
                  onSubmit={handleSaveProfile}
                  style={{
                    background: 'var(--card)', border: '1px solid var(--line)',
                    borderRadius: 14, padding: '16px 18px', marginBottom: 20,
                    display: 'flex', flexDirection: 'column', gap: 12,
                  }}
                >
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)' }}>Update Profile</h4>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Display Moniker / Alias
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      placeholder="e.g. Sir Marcus, Anonymous Whale"
                      maxLength={40}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Bio / Philanthropic Statement
                    </label>
                    <input
                      type="text"
                      value={editBio}
                      onChange={e => setEditBio(e.target.value)}
                      placeholder="e.g. Relieving medical debt on Base"
                      maxLength={120}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Social Handle (X / Farcaster)
                    </label>
                    <input
                      type="text"
                      value={editSocial}
                      onChange={e => setEditSocial(e.target.value)}
                      placeholder="@username"
                      maxLength={30}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{
                    background: 'var(--primary)',
                    color: 'var(--on-primary)', border: 0, borderRadius: 8, padding: '9px 0',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer', marginTop: 4,
                    }}
                  >
                    Save Changes
                  </button>
                </form>
              )}

              {/* Dual Tab Segmented Bar */}
              <div className="profile-tabs" style={{
                display: 'flex', background: 'var(--s1)', border: '1px solid var(--line)',
                borderRadius: 12, padding: 3, marginBottom: 18,
              }}>
                <button
                  onClick={() => setActiveTab('patron')}
                  style={{
                    flex: 1, padding: '8px 0', borderRadius: 9, fontSize: 13,
                    fontWeight: activeTab === 'patron' ? 600 : 500, cursor: 'pointer', border: 0,
                    background: activeTab === 'patron' ? 'var(--card-top)' : 'transparent',
                    color: activeTab === 'patron' ? 'var(--gold)' : 'var(--mute)',
                    boxShadow: activeTab === 'patron' ? '0 1px 4px rgba(0,0,0,0.3)' : 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    transition: 'background-color .15s ease, color .15s ease, box-shadow .15s ease',
                  }}
                >
                  <ShieldCheck size={15} />
                  <span>Patron Portfolio</span>
                </button>
                <button
                  onClick={() => setActiveTab('applicant')}
                  style={{
                    flex: 1, padding: '8px 0', borderRadius: 9, fontSize: 13,
                    fontWeight: activeTab === 'applicant' ? 600 : 500, cursor: 'pointer', border: 0,
                    background: activeTab === 'applicant' ? 'var(--card-top)' : 'transparent',
                    color: activeTab === 'applicant' ? 'var(--gold)' : 'var(--mute)',
                    boxShadow: activeTab === 'applicant' ? '0 1px 4px rgba(0,0,0,0.3)' : 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    transition: 'background-color .15s ease, color .15s ease, box-shadow .15s ease',
                  }}
                >
                  <Receipt size={15} />
                  <span>My Invoices ({myBills.length})</span>
                </button>
              </div>

              {/* ══════════════════════════════════════════════════════════════ */}
              {/* TAB 1: PATRON PORTFOLIO                                        */}
              {/* ══════════════════════════════════════════════════════════════ */}
              {activeTab === 'patron' && (
                <div className="profile-portfolio" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  
                  {/* Wealth Impact Grid */}
                  <div className="profile-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                    <div className="profile-metric" style={{
                      background: 'transparent', border: 0,
                      borderRadius: 0, padding: '8px 12px 8px 0',
                    }}>
                      <span style={{ fontSize: 11, color: 'var(--mute)', display: 'block', marginBottom: 2 }}>
                        Total Settled
                      </span>
                      <b style={{ font: '600 20px var(--serif)', color: 'var(--gold)' }}>
                        {formatUSD(totalSettledUSD)}
                      </b>
                      <span style={{ fontSize: 10, color: 'var(--mute)', display: 'block', marginTop: 2, fontFamily: 'var(--mono)' }}>
                        USDC on Base
                      </span>
                    </div>

                    <div className="profile-metric profile-metric--divided" style={{
                      background: 'transparent', border: 0,
                      borderRadius: 0, padding: '8px 0 8px 16px',
                    }}>
                      <span style={{ fontSize: 11, color: 'var(--mute)', display: 'block', marginBottom: 2 }}>
                        Bills Cleared
                      </span>
                      <b style={{ font: '600 20px var(--serif)', color: 'var(--ink)' }}>
                        {billsClearedCount}
                      </b>
                      <span style={{ fontSize: 10, color: 'var(--ok)', display: 'block', marginTop: 2, fontWeight: 600 }}>
                        <ShieldCheck size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                        {patronTier.name}
                      </span>
                    </div>
                  </div>

                  {/* Starred / Bookmarked Bills Section */}
                  <div>
                    <div className="profile-section-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Star size={15} fill="var(--gold)" color="var(--gold)" />
                        <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
                          Starred Bills ({bookmarkedBills.length})
                        </h4>
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--mute)' }}>Saved to pay later</span>
                    </div>

                    {bookmarkedBills.length === 0 ? (
                      <div className="profile-empty-state" style={{
                        background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 12, padding: '24px 18px', textAlign: 'center',
                      }}>
                        <p style={{ fontSize: 13, color: 'var(--ink2)', fontWeight: 600, marginBottom: 4 }}>
                          No Starred Bills
                        </p>
                        <p style={{ fontSize: 11, color: 'var(--mute)', maxWidth: 260, margin: '0 auto', lineHeight: 1.4 }}>
                          Use the star on a bill in Discover to save it for later settlement.
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {bookmarkedBills.filter(b => b && b.id != null).map(bill => {
                          const amtBig = typeof bill.amount === 'bigint' ? bill.amount : BigInt(bill.amount ?? 0)
                          let amtFloat = 0
                          try { amtFloat = parseFloat(formatUnits(amtBig, USDC_DECIMALS)) || 0 } catch {}
                          const amt = amtFloat.toLocaleString('en-US', { maximumFractionDigits: 0 })
                          const idStr = bill.id.toString()
                          return (
                            <div
                              key={idStr}
                              style={{
                                background: 'var(--card)', border: '1px solid var(--line)',
                                borderRadius: 12, padding: '12px 14px',
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                                  <b style={{ font: '600 16px var(--serif)', color: 'var(--ink)' }}>${amt}</b>
                                  <span style={{ fontSize: 10, color: 'var(--gold)', fontFamily: 'var(--mono)' }}>USDC</span>
                                  {bill.category && (
                                    <span style={{
                                      fontSize: 10, background: 'var(--s1)', border: '1px solid var(--line)',
                                      padding: '1px 6px', borderRadius: 4, color: 'var(--mute)',
                                    }}>
                                      {bill.category}
                                    </span>
                                  )}
                                </div>
                                <p style={{
                                  fontSize: 12, color: 'var(--mute)', overflow: 'hidden',
                                  textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2,
                                }}>
                                  {bill.title ?? `Bill #${idStr}`}
                                </p>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <button
                                  onClick={() => onToggleBookmark(bill.id)}
                                  style={{
                                    width: 28, height: 28, borderRadius: 6, background: 'none', border: 0,
                                    cursor: 'pointer', color: 'var(--gold)', display: 'grid', placeItems: 'center',
                                  }}
                                  title="Remove star"
                                >
                                  <Star size={15} fill="var(--gold)" />
                                </button>
                                <button
                                  onClick={() => {
                                    onClose()
                                    onPayBill(bill)
                                  }}
                                  style={{
                                    background: 'linear-gradient(140deg, #d4af37, #b88f32)',
                                    color: '#0c0d10', border: 0, borderRadius: 8, padding: '6px 12px',
                                    fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', gap: 4,
                                  }}
                                >
                                  <span>Settle</span>
                                  <ArrowUpRight size={13} />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Settlement Receipts Ledger */}
                  <div>
                    <div className="profile-section-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <CreditCard size={15} color="var(--gold)" />
                        <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
                          Settlement Receipts ({receipts.length})
                        </h4>
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--mute)' }}>On-chain record</span>
                    </div>

                    {receipts.length === 0 ? (
                      <div className="profile-empty-state" style={{
                        background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 12, padding: '24px 18px', textAlign: 'center',
                      }}>
                        <p style={{ fontSize: 13, color: 'var(--ink2)', fontWeight: 600, marginBottom: 4 }}>
                          No Past Settlements
                        </p>
                        <p style={{ fontSize: 11, color: 'var(--mute)', maxWidth: 260, margin: '0 auto', lineHeight: 1.4 }}>
                          When you pay bills on Base, your verified transaction receipts will be archived here.
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {receipts.filter(r => r && r.billId != null).map((rcpt, i) => {
                          const amtBig = typeof rcpt.amount === 'bigint' ? rcpt.amount : BigInt(rcpt.amount ?? 0)
                          let amt = '0'
                          try {
                            amt = parseFloat(formatUnits(amtBig, USDC_DECIMALS)).toLocaleString('en-US', {
                              minimumFractionDigits: 0, maximumFractionDigits: 2,
                            })
                          } catch {}
                          const idStr = rcpt.billId.toString()
                          return (
                            <div
                              key={rcpt.txHash ?? `${idStr}-${i}`}
                              style={{
                                background: 'var(--card)', border: '1px solid var(--line)',
                                borderRadius: 12, padding: '12px 14px',
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                                  <b style={{ font: '600 15px var(--serif)', color: 'var(--gold)' }}>${amt}</b>
                                  <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mute)' }}>USDC</span>
                                  <span style={{ fontSize: 11, color: 'var(--ink2)' }}>Bill #{idStr}</span>
                                </div>
                                {rcpt.txNote && (
                                  <p style={{ fontSize: 11, color: 'var(--mute)', fontStyle: 'italic', marginTop: 2 }}>
                                    "{rcpt.txNote}"
                                  </p>
                                )}
                              </div>

                              {rcpt.txHash && (
                                <a
                                  href={txUrl(rcpt.txHash)}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{
                                    display: 'flex', alignItems: 'center', gap: 4,
                                    fontSize: 11, color: 'var(--gold)', textDecoration: 'none',
                                    background: 'var(--s1)', border: '1px solid var(--line)',
                                    borderRadius: 6, padding: '4px 8px',
                                  }}
                                >
                                  <span>TX</span>
                                  <ExternalLink size={11} />
                                </a>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* ══════════════════════════════════════════════════════════════ */}
              {/* TAB 2: APPLICANT / MY INVOICES                                 */}
              {/* ══════════════════════════════════════════════════════════════ */}
              {activeTab === 'applicant' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  
                  {/* Relief Summary */}
                  <div style={{
                    background: 'var(--card)', border: '1px solid var(--line)',
                    borderRadius: 14, padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  }}>
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--mute)', display: 'block', marginBottom: 2 }}>
                        Total Relief Disbursed
                      </span>
                      <b style={{ font: '600 22px var(--serif)', color: 'var(--ok)' }}>
                        {formatUSD(totalReliefUSD)}
                      </b>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: 11, color: 'var(--mute)', display: 'block', marginBottom: 2 }}>
                        Submitted Invoices
                      </span>
                      <b style={{ font: '600 22px var(--serif)', color: 'var(--ink)' }}>
                        {myBills.length}
                      </b>
                    </div>
                  </div>

                  {/* My Bills List */}
                  {myBills.length === 0 ? (
                    <div style={{
                      background: 'var(--s1)', border: '1px dashed var(--line)',
                      borderRadius: 12, padding: '28px 18px', textAlign: 'center',
                    }}>
                      <p style={{ fontSize: 13, color: 'var(--ink2)', fontWeight: 600, marginBottom: 4 }}>
                        No Invoices Created
                      </p>
                      <p style={{ fontSize: 11, color: 'var(--mute)', maxWidth: 260, margin: '0 auto', lineHeight: 1.4 }}>
                        You haven't submitted any bills yet. Use the "Submit Bill" tab to put an invoice on the philanthropic deck.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {myBills.filter(b => b && b.id != null).map(b => {
                        const amtBig = typeof b.amount === 'bigint' ? b.amount : BigInt(b.amount ?? 0)
                        const fundedBig = typeof b.funded === 'bigint' ? b.funded : BigInt(b.funded ?? 0)
                        let amtFloat = 0
                        try { amtFloat = parseFloat(formatUnits(amtBig, USDC_DECIMALS)) || 0 } catch {}
                        const amt = amtFloat.toLocaleString('en-US', { maximumFractionDigits: 0 })
                        const pct = amtBig > 0n ? Math.min(100, Math.round(Number(fundedBig * 100n / amtBig))) : 0
                        const idStr = b.id.toString()

                        return (
                          <div
                            key={idStr}
                            style={{
                              background: 'var(--card)', border: '1px solid var(--line)',
                              borderRadius: 12, padding: '14px 16px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                              <b style={{ font: '600 16px var(--serif)', color: 'var(--ink)' }}>${amt} USDC</b>
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
                                background: b.status === 'Paid' ? 'rgba(52,211,153,0.15)' : 'rgba(212,175,55,0.15)',
                                color: b.status === 'Paid' ? 'var(--ok)' : 'var(--gold)',
                              }}>
                                {b.status === 'Paid' ? 'SETTLED' : `${pct}% FUNDED`}
                              </span>
                            </div>

                            <p style={{ fontSize: 13, color: 'var(--ink2)', fontWeight: 500, marginBottom: 6 }}>
                              {b.title ?? `Bill #${idStr}`}
                            </p>

                            {/* Progress bar */}
                            <div style={{ height: 4, background: 'var(--s2)', borderRadius: 4, overflow: 'hidden', margin: '6px 0 8px' }}>
                              <div style={{
                                height: '100%', width: `${pct}%`,
                                background: b.status === 'Paid' ? 'var(--ok)' : 'linear-gradient(90deg, #d4af37, #e8ca68)',
                              }} />
                            </div>

                            {/* Payout destination info */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--mute)' }}>
                              <span>Payscale recipient</span>
                              <span style={{ fontFamily: 'var(--mono)', color: 'var(--ink2)' }}>
                                {formatAddress(b.payoutAddress || b.requester)}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                </div>
              )}

            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
