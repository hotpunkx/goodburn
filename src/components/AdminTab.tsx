import { useState, useEffect, useCallback } from 'react'
import { useSignMessage } from 'wagmi'
import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  XCircle,
  Clock,
  Link2,
  Lock,
  LogOut,
  KeyRound,
} from 'lucide-react'
import type { StoredRequest } from '../../server/localStore'
import { txUrl, formatAddress } from '../contract'

interface AdminTabProps {
  adminAddress?: string
  onSynced?: () => void
}

type AdminFilter = 'pending_review' | 'needs_manual' | 'all' | 'verified' | 'rejected'

const ADMIN_TOKEN_KEY = 'goodburn_admin_token'

function safeHttpUrl(raw?: string | null, allowRelativeMedia = false): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (allowRelativeMedia && (trimmed.startsWith('/api/media/') || /^data:image\/(png|jpeg|webp|gif);base64,/.test(trimmed))) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
  } catch {
    return null
  }
}

export function AdminTab({ adminAddress, onSynced }: AdminTabProps) {
  const isLocalPreview = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  const { signMessageAsync } = useSignMessage()
  const [token, setToken] = useState<string | null>(() => {
    try { return sessionStorage.getItem(ADMIN_TOKEN_KEY) } catch { return null }
  })
  const [secretInput, setSecretInput] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const [requests, setRequests] = useState<StoredRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<AdminFilter>('needs_manual')
  const [proofMap, setProofMap] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const saveToken = (t: string | null) => {
    setToken(t)
    try {
      if (t) sessionStorage.setItem(ADMIN_TOKEN_KEY, t)
      else sessionStorage.removeItem(ADMIN_TOKEN_KEY)
    } catch { /* ignore */ }
  }

  const loadRequests = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/admin/requests', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401 || res.status === 403) {
        saveToken(null)
        throw new Error('Session expired. Please sign in again.')
      }
      if (!res.ok) throw new Error('Failed to load admin requests')
      const data = (await res.json()) as { requests?: StoredRequest[] }
      const list = data.requests ?? []
      setRequests(list)

      const hasManual = list.some(r => r.fulfillmentStatus === 'donor_paid_pending_manual')
      const hasPending = list.some(r => r.verificationStatus === 'pending_review')
      setFilter(prev => {
        if (prev === 'needs_manual' && !hasManual) {
          return hasPending ? 'pending_review' : 'all'
        }
        return prev
      })
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Backend unavailable')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (token) void loadRequests()
  }, [token, loadRequests])

  async function handleWalletLogin() {
    if (!adminAddress) {
      setAuthError('Connect your admin wallet first, or use the Admin Passkey below.')
      return
    }
    setAuthBusy(true)
    setAuthError(null)
    try {
      const nonceRes = await fetch('/api/admin/nonce')
      if (!nonceRes.ok) throw new Error('Failed to get sign-in challenge')
      const { nonce, message } = (await nonceRes.json()) as { nonce: string; message: string }
      const signature = await signMessageAsync({ message })
      const loginRes = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: adminAddress, signature, nonce }),
      })
      const data = (await loginRes.json()) as { token?: string; error?: string }
      if (!loginRes.ok || !data.token) throw new Error(data.error || 'Wallet sign-in failed')
      saveToken(data.token)
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'Wallet sign-in cancelled')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleSecretLogin(e: React.FormEvent) {
    e.preventDefault()
    if (!secretInput.trim()) return
    setAuthBusy(true)
    setAuthError(null)
    try {
      const loginRes = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: secretInput.trim() }),
      })
      const data = (await loginRes.json()) as { token?: string; error?: string }
      if (!loginRes.ok || !data.token) throw new Error(data.error || 'Invalid admin secret')
      setSecretInput('')
      saveToken(data.token)
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'Sign-in failed')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleAction(
    id: string,
    action: 'verify' | 'mark_manual_paid' | 'reject',
  ) {
    if (!token) return
    setBusyId(id)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/admin/requests/${encodeURIComponent(id)}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          fulfillmentProof: proofMap[id] ?? '',
        }),
      })
      if (res.status === 401 || res.status === 403) {
        saveToken(null)
        throw new Error('Session expired')
      }
      if (!res.ok) throw new Error('Update failed')
      await loadRequests()
      onSynced?.()
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  // ── Admin Auth Gate ──────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div style={{ maxWidth: 440, margin: '48px auto', padding: '0 16px' }}>
        <div style={{
          background: '#fff',
          border: '2px solid #181715',
          boxShadow: '4px 4px 0 #181715',
          borderRadius: 16,
          padding: 24,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{
              width: 34, height: 34, borderRadius: 8,
              background: '#f7d982', border: '1.5px solid #181715',
              display: 'grid', placeItems: 'center',
            }}>
              <Lock size={16} color="#181715" />
            </span>
            <div>
              <h2 style={{ font: '700 20px/1.1 var(--serif)', margin: 0, color: '#181715' }}>Admin Sign-In</h2>
              <p style={{ fontSize: 12, color: '#5c5850', margin: '2px 0 0' }}>Protected moderation & manual payout desk</p>
            </div>
          </div>

          {authError && (
            <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: '#fee2e2', border: '1px solid #ef4444', color: '#991b1b', fontSize: 12.5 }}>
              {authError}
            </div>
          )}

          {!isLocalPreview && <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleWalletLogin()}
            style={{
              marginTop: 16,
              width: '100%',
              padding: '11px 14px',
              borderRadius: 10,
              border: '1.5px solid #181715',
              background: '#ea6a32',
              color: '#181715',
              boxShadow: '2px 2px 0 #181715',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {adminAddress
              ? `Sign In with Wallet (${formatAddress(adminAddress)})`
              : 'Connect Wallet to Sign In'}
          </button>}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0', color: '#8a8478', fontSize: 11, fontWeight: 700 }}>
            <div style={{ flex: 1, height: 1, background: '#e5dfd3' }} />
            <span>{isLocalPreview ? 'LOCAL ADMIN PASSKEY' : 'OR ADMIN PASSKEY'}</span>
            <div style={{ flex: 1, height: 1, background: '#e5dfd3' }} />
          </div>

          <form onSubmit={e => void handleSecretLogin(e)} style={{ display: 'flex', gap: 8 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <KeyRound size={14} color="#8a8478" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="password"
                placeholder="Enter ADMIN_SECRET"
                value={secretInput}
                onChange={e => setSecretInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 10px 9px 30px',
                  borderRadius: 9,
                  border: '1.5px solid #181715',
                  fontSize: 12.5,
                }}
              />
            </div>
            <button
              type="submit"
              disabled={authBusy || !secretInput.trim()}
              style={{
                padding: '9px 14px',
                borderRadius: 9,
                border: '1.5px solid #181715',
                background: '#181715',
                color: '#fff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Unlock
            </button>
          </form>
        </div>
      </div>
    )
  }

  const pendingReviewCount = requests.filter(r => r.verificationStatus === 'pending_review').length
  const needsManualCount = requests.filter(r => r.fulfillmentStatus === 'donor_paid_pending_manual').length
  const verifiedCount = requests.filter(r => r.verificationStatus === 'verified').length
  const totalUsdc = requests
    .filter(r => r.verificationStatus !== 'rejected')
    .reduce((sum, r) => sum + (parseFloat(r.amountUsdc || '0') || 0), 0)

  const filtered = requests.filter(r => {
    if (filter === 'pending_review') return r.verificationStatus === 'pending_review'
    if (filter === 'needs_manual') return r.fulfillmentStatus === 'donor_paid_pending_manual'
    if (filter === 'verified') return r.verificationStatus === 'verified'
    if (filter === 'rejected') return r.verificationStatus === 'rejected'
    return true
  })

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 16px 80px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color="#ea6a32" />
            <h1 style={{ font: '700 24px/1.1 var(--serif)', margin: 0, color: '#181715' }}>
              Admin Moderation & Payouts
            </h1>
          </div>
          <p style={{ fontSize: 13, color: '#5c5850', margin: '4px 0 0' }}>
            Approve incoming requests before they appear in Swipe Cards, and fulfill external payment links after donor USDC settlement.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => void loadRequests()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 10,
              border: '1.5px solid #181715',
              background: '#ffffff',
              boxShadow: '2px 2px 0 #181715',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => saveToken(null)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 10,
              border: '1.5px solid #181715',
              background: '#f5edd9',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <LogOut size={13} />
            <span>Lock</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div style={{
          padding: 14, borderRadius: 12,
          background: pendingReviewCount > 0 ? '#fef9c3' : '#fff',
          border: '1.5px solid #181715', boxShadow: '2px 2px 0 #181715',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#854d0e', textTransform: 'uppercase' }}>Pending Review</div>
          <div style={{ font: '700 24px/1.2 var(--serif)', color: '#a16207', marginTop: 4 }}>{pendingReviewCount}</div>
        </div>
        <div style={{
          padding: 14, borderRadius: 12,
          background: needsManualCount > 0 ? '#fff3e6' : '#fff',
          border: '1.5px solid #181715',
          boxShadow: '2px 2px 0 #181715',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#b44816', textTransform: 'uppercase' }}>Needs Manual Pay</div>
          <div style={{ font: '700 24px/1.2 var(--serif)', color: '#ea6a32', marginTop: 4 }}>{needsManualCount}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, background: '#eef8f1', border: '1.5px solid #181715', boxShadow: '2px 2px 0 #181715' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#1a8047', textTransform: 'uppercase' }}>Approved / Verified</div>
          <div style={{ font: '700 24px/1.2 var(--serif)', color: '#1a8047', marginTop: 4 }}>{verifiedCount}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, background: '#fff', border: '1.5px solid #181715', boxShadow: '2px 2px 0 #181715' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#5c5850', textTransform: 'uppercase' }}>Total Volume</div>
          <div style={{ font: '700 24px/1.2 var(--serif)', color: '#181715', marginTop: 4 }}>${totalUsdc.toLocaleString()}</div>
        </div>
      </div>

      {/* Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {([
          { id: 'pending_review', label: `Pending Review (${pendingReviewCount})` },
          { id: 'needs_manual', label: `Needs Manual Payout (${needsManualCount})` },
          { id: 'verified', label: `Approved / Verified (${verifiedCount})` },
          { id: 'all', label: `All (${requests.length})` },
          { id: 'rejected', label: 'Rejected' },
        ] as const).map(tab => {
          const active = filter === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                padding: '6px 13px',
                borderRadius: 99,
                border: '1.5px solid #181715',
                background: active ? '#181715' : '#fff',
                color: active ? '#fff' : '#181715',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {errorMsg && (
        <div style={{ padding: 12, borderRadius: 10, background: '#fee2e2', border: '1px solid #ef4444', color: '#991b1b', fontSize: 13, marginBottom: 14 }}>
          {errorMsg}
        </div>
      )}

      {/* Request List */}
      {filtered.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', background: '#fff', borderRadius: 14, border: '1.5px solid #181715', color: '#5c5850', fontSize: 14 }}>
          {loading ? 'Loading requests...' : 'No requests in this queue.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map(r => {
            const isPendingReview = r.verificationStatus === 'pending_review'
            const isManualPending = r.fulfillmentStatus === 'donor_paid_pending_manual'
            const isVerified = r.verificationStatus === 'verified'
            const isRejected = r.verificationStatus === 'rejected'

            return (
              <div
                key={r.id}
                style={{
                  background: '#fff',
                  border: '1.5px solid #181715',
                  boxShadow: '3px 3px 0 #181715',
                  borderRadius: 14,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  {safeHttpUrl(r.imageUrl, true) && (
                    <img
                      src={safeHttpUrl(r.imageUrl, true)!}
                      alt={r.title}
                      referrerPolicy="no-referrer"
                      style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 10, border: '1.5px solid #181715', flexShrink: 0 }}
                    />
                  )}
                  <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#f5edd9', border: '1px solid #181715' }}>
                        {r.category}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: r.payoutMode === 'external' ? '#e0f2fe' : '#f3f4f6', color: '#181715' }}>
                        {r.payoutMode === 'external' ? '🔗 External Link Payout' : '💳 Direct Wallet'}
                      </span>
                      {isPendingReview && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#fef08a', color: '#854d0e' }}>
                          <Clock size={11} /> Pending Approval (Hidden from Cards)
                        </span>
                      )}
                      {isManualPending && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#ffedd5', color: '#c2410c' }}>
                          <Clock size={11} /> Donor Paid — Pay Link Now
                        </span>
                      )}
                      {isVerified && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#dcfce7', color: '#166534' }}>
                          <CheckCircle2 size={11} /> {r.status === 'Paid' ? 'Verified & Paid' : 'Live on Swipe Deck'}
                        </span>
                      )}
                      {isRejected && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#fee2e2', color: '#991b1b' }}>
                          <XCircle size={11} /> Rejected
                        </span>
                      )}
                    </div>

                    <h3 style={{ font: '700 17px/1.25 var(--serif)', margin: '0 0 4px', color: '#181715' }}>{r.title}</h3>
                    <p style={{ fontSize: 13, color: '#5c5850', margin: '0 0 8px' }}>{r.pitch}</p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, color: '#3f3c36' }}>
                      <span><strong>Amount:</strong> ${r.amountUsdc} USDC</span>
                      <span><strong>Requester:</strong> {r.requesterAddress.startsWith('0x') ? formatAddress(r.requesterAddress) : r.requesterAddress}</span>
                      {r.contactEmail && <span><strong>Email:</strong> {r.contactEmail}</span>}
                      {r.organization && <span><strong>Org:</strong> {r.organization}</span>}
                      {r.paidBy && (
                        <span>
                          <strong>Donor:</strong> {formatAddress(r.paidBy)}
                          {r.donorTxHash && (
                            <>
                              {' '}
                              <a href={txUrl(r.donorTxHash, r.chainId)} target="_blank" rel="noopener noreferrer" style={{ color: '#ea6a32', textDecoration: 'underline' }}>
                                (Tx ↗)
                              </a>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* External Link Box */}
                {r.externalUrl && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 12px', borderRadius: 10, background: '#f8fafc', border: '1px dashed #94a3b8' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <Link2 size={15} color="#0284c7" />
                      <span style={{ fontSize: 12.5, fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.externalUrl}
                      </span>
                    </div>
                    {safeHttpUrl(r.externalUrl) ? (
                      <a
                        href={safeHttpUrl(r.externalUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 12px',
                          borderRadius: 8,
                          background: '#0284c7',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        <span>Open Link & Pay</span>
                        <ExternalLink size={12} />
                      </a>
                    ) : (
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#b91c1c' }}>
                        Invalid URL Scheme Blocked
                      </span>
                    )}
                  </div>
                )}

                {r.fulfillmentProof && (
                  <div style={{ fontSize: 12, color: '#166534', background: '#f0fdf4', padding: '6px 10px', borderRadius: 8 }}>
                    <strong>Fulfillment Proof:</strong> {r.fulfillmentProof}
                  </div>
                )}

                {/* Admin Action Row */}
                {!isRejected && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 4, borderTop: '1px solid #ece6d8' }}>
                    <input
                      type="text"
                      placeholder="Receipt URL, payment ref, or verification note..."
                      value={proofMap[r.id] ?? ''}
                      onChange={e => setProofMap(prev => ({ ...prev, [r.id]: e.target.value }))}
                      style={{
                        flex: '1 1 220px',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid #d1cbc0',
                        fontSize: 12.5,
                      }}
                    />
                    {r.payoutMode === 'external' && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleAction(r.id, 'mark_manual_paid')}
                        style={{
                          padding: '7px 14px',
                          borderRadius: 8,
                          border: '1.5px solid #181715',
                          background: '#1a8047',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Mark Paid & Verify ✓
                      </button>
                    )}
                    {!isVerified && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleAction(r.id, 'verify')}
                        style={{
                          padding: '7px 12px',
                          borderRadius: 8,
                          border: '1.5px solid #181715',
                          background: '#f7d982',
                          color: '#181715',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Approve & Publish ✓
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleAction(r.id, 'reject')}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1.5px solid #181715',
                        background: '#fff',
                        color: '#b91c1c',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Reject ✕
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
