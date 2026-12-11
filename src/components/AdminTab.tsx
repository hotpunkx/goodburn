import { useState, useEffect, useCallback } from 'react'
import { useAccount, usePublicClient, useSignMessage, useSwitchChain, useWriteContract } from 'wagmi'
import { decodeEventLog, parseUnits } from 'viem'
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
  CreditCard,
} from 'lucide-react'
import type { StoredRequest } from '../../server/localStore'
import { GOODBURN_ABI, BASE_MAINNET_ID, txUrl, formatAddress } from '../contract'
import { GOODBURN_EVENT_ABI } from '../../server/onchainVerify'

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
  const { address: publisher, chainId: walletChainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: BASE_MAINNET_ID })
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
  const [publishRetry, setPublishRetry] = useState<Record<string, { txHash: string; onchainBillId: string; publisher: string }>>({})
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
      if (!res.ok) {
        const payload = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(payload?.error || 'Update failed')
      }
      await loadRequests()
      onSynced?.()
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  async function publishExternal(id: string) {
    if (!token) return
    setBusyId(id)
    setErrorMsg(null)
    try {
      let linked = publishRetry[id]
      if (!linked) {
        try {
          const saved = sessionStorage.getItem(`goodburn_publish_${id}`)
          if (saved) linked = JSON.parse(saved) as { txHash: string; onchainBillId: string; publisher: string }
        } catch { /* retry normally */ }
      }
      if (!linked) {
        if (!publisher || !publicClient) throw new Error('Connect an admin wallet to publish this bill on Base Mainnet')
        if (walletChainId !== BASE_MAINNET_ID) await switchChainAsync({ chainId: BASE_MAINNET_ID })
        const intentRes = await fetch(`/api/admin/requests/${encodeURIComponent(id)}/publish-intent`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const intent = await intentRes.json() as {
          error?: string; contractAddress?: `0x${string}`; treasury?: `0x${string}`
          amountUsdc?: string; metadataURI?: string; deadline?: number
        }
        if (!intentRes.ok || !intent.contractAddress || !intent.treasury || !intent.amountUsdc || !intent.metadataURI || !intent.deadline) {
          throw new Error(intent.error || 'Publication intent unavailable')
        }
        const txHash = await writeContractAsync({
          address: intent.contractAddress,
          abi: GOODBURN_ABI,
          functionName: 'createBill',
          args: [parseUnits(intent.amountUsdc, 6), intent.metadataURI, BigInt(intent.deadline), intent.treasury, true],
          chainId: BASE_MAINNET_ID,
        })
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
        if (receipt.status !== 'success') throw new Error('On-chain publication failed')
        let onchainBillId = ''
        for (const log of receipt.logs) {
          if (log.address.toLowerCase() !== intent.contractAddress.toLowerCase()) continue
          try {
            const event = decodeEventLog({ abi: GOODBURN_EVENT_ABI, topics: log.topics, data: log.data })
            if (event.eventName === 'BillCreated') { onchainBillId = event.args.id.toString(); break }
          } catch { /* unrelated event */ }
        }
        if (!onchainBillId) throw new Error(`Bill creation confirmed (${txHash}), but event was not decoded. Save this transaction hash for recovery.`)
        linked = { txHash, onchainBillId, publisher }
        setPublishRetry(prev => ({ ...prev, [id]: linked! }))
        try { sessionStorage.setItem(`goodburn_publish_${id}`, JSON.stringify(linked)) } catch { /* in-memory retry still works */ }
      }
      const linkRes = await fetch(`/api/admin/requests/${encodeURIComponent(id)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(linked),
      })
      const linkResult = await linkRes.json() as { error?: string }
      if (!linkRes.ok) throw new Error(linkResult.error || 'Confirmed bill could not be linked; retry without paying gas again')
      setPublishRetry(prev => { const next = { ...prev }; delete next[id]; return next })
      try { sessionStorage.removeItem(`goodburn_publish_${id}`) } catch { /* no-op */ }
      await loadRequests()
      onSynced?.()
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Publication failed')
    } finally {
      setBusyId(null)
    }
  }

  // ── Admin Auth Gate ──────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div style={{ maxWidth: 960, margin: '32px auto', padding: '0 20px' }}>
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-sm)',
          borderRadius: 16,
          padding: 24,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{
              width: 34, height: 34, borderRadius: 8,
              background: 'var(--warning-bg)', border: '1px solid var(--border-strong)',
              display: 'grid', placeItems: 'center',
            }}>
              <Lock size={16} color="var(--text-primary)" />
            </span>
            <div>
              <h2 style={{ font: '700 var(--text-h2)/1.2 var(--font-body)', margin: 0, color: 'var(--text-primary)' }}>Admin Sign-In</h2>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0' }}>Protected moderation & manual payout desk</p>
            </div>
          </div>

          {authError && (
            <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error)', color: 'var(--error)', fontSize: 12.5 }}>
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
              border: '1px solid var(--border-strong)',
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              boxShadow: 'var(--shadow-sm)',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {adminAddress
              ? `Sign In with Wallet (${formatAddress(adminAddress)})`
              : 'Connect Wallet to Sign In'}
          </button>}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0', color: 'var(--text-secondary)', fontSize: 11, fontWeight: 700 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span>{isLocalPreview ? 'LOCAL ADMIN PASSKEY' : 'OR ADMIN PASSKEY'}</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>

          <form onSubmit={e => void handleSecretLogin(e)} style={{ display: 'flex', gap: 8 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <KeyRound size={14} color="var(--text-secondary)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="password"
                placeholder="Enter ADMIN_SECRET"
                value={secretInput}
                onChange={e => setSecretInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 10px 9px 30px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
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
                border: '1px solid var(--border-strong)',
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
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '16px 20px 80px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color="var(--primary)" />
            <h1 style={{ font: '700 var(--text-h2)/1.2 var(--font-body)', margin: 0, color: 'var(--text-primary)' }}>
              Admin Moderation & Payouts
            </h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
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
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              boxShadow: 'var(--shadow-sm)',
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
              border: '1px solid var(--border-strong)',
              background: 'var(--surface-muted)',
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
          background: pendingReviewCount > 0 ? 'var(--warning-bg)' : 'var(--surface)',
          border: '1px solid var(--border-strong)', boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--warning)', textTransform: 'uppercase' }}>Pending Review</div>
          <div style={{ font: '700 var(--text-h3)/1.3 var(--font-body)', color: 'var(--warning)', marginTop: 4 }}>{pendingReviewCount}</div>
        </div>
        <div style={{
          padding: 14, borderRadius: 12,
          background: needsManualCount > 0 ? 'var(--warning-bg)' : 'var(--surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--warning)', textTransform: 'uppercase' }}>Needs Manual Pay</div>
          <div style={{ font: '700 var(--text-h3)/1.3 var(--font-body)', color: 'var(--primary)', marginTop: 4 }}>{needsManualCount}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, background: 'var(--success-bg)', border: '1px solid var(--border-strong)', boxShadow: 'var(--shadow-sm)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)', textTransform: 'uppercase' }}>Approved / Verified</div>
          <div style={{ font: '700 var(--text-h3)/1.3 var(--font-body)', color: 'var(--success)', marginTop: 4 }}>{verifiedCount}</div>
        </div>
        <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border-strong)', boxShadow: 'var(--shadow-sm)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Total Volume</div>
          <div style={{ font: '700 var(--text-h3)/1.3 var(--font-body)', color: 'var(--text-primary)', marginTop: 4 }}>${totalUsdc.toLocaleString()}</div>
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
                border: '1px solid var(--border-strong)',
                background: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'var(--on-primary)' : 'var(--text-primary)',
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
        <div style={{ padding: 12, borderRadius: 10, background: 'var(--error-bg)', border: '1px solid var(--error)', color: 'var(--error)', fontSize: 13, marginBottom: 14 }}>
          {errorMsg}
        </div>
      )}

      {/* Request List */}
      {filtered.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', background: 'var(--surface)', borderRadius: 14, border: '1px solid var(--border-strong)', color: 'var(--text-secondary)', fontSize: 14 }}>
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
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-sm)',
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
                      style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border-strong)', flexShrink: 0 }}
                    />
                  )}
                  <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'var(--surface-muted)', border: '1px solid var(--border-strong)' }}>
                        {r.category}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: r.payoutMode === 'external' ? 'var(--accent-subtle)' : 'var(--surface-muted)', color: 'var(--text-primary)' }}>
                        {r.payoutMode === 'external'
                          ? <><Link2 size={12} strokeWidth={1.75} /> External Link Payout</>
                          : <><CreditCard size={12} strokeWidth={1.75} /> Direct Wallet</>}
                      </span>
                      {isPendingReview && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'var(--warning-bg)', color: 'var(--warning)' }}>
                          <Clock size={11} /> Pending Approval (Hidden from Cards)
                        </span>
                      )}
                      {isManualPending && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'var(--warning-bg)', color: 'var(--warning)' }}>
                          <Clock size={11} /> Donor USDC Funded — Pay Bill Link Now
                        </span>
                      )}
                      {isVerified && !isManualPending && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'var(--success-bg)', color: 'var(--success)' }}>
                          <CheckCircle2 size={11} /> {r.status === 'Paid' ? 'Verified & Paid' : 'Live on Swipe Deck'}
                        </span>
                      )}
                      {isRejected && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'var(--error-bg)', color: 'var(--error)' }}>
                          <XCircle size={11} /> Rejected
                        </span>
                      )}
                      {(r as StoredRequest & { verifyProvider?: string | null }).verifyProvider && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(0,82,255,0.12)', color: '#0052FF' }}>
                          <ShieldCheck size={11} /> Base Verified ({(r as StoredRequest & { verifyProvider?: string | null }).verifyProvider})
                        </span>
                      )}
                    </div>

                    <h3 style={{ font: '600 var(--text-h4)/1.35 var(--font-body)', margin: '0 0 4px', color: 'var(--text-primary)' }}>{r.title}</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 8px' }}>{r.pitch}</p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, color: 'var(--text-secondary)' }}>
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
                              <a href={txUrl(r.donorTxHash, r.chainId)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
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
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 12px', borderRadius: 10, background: 'var(--surface-muted)', border: '1px dashed var(--border-strong)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <Link2 size={15} color="var(--primary)" />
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
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--error)' }}>
                        Invalid URL Scheme Blocked
                      </span>
                    )}
                  </div>
                )}

                {r.fulfillmentProof && (
                  <div style={{ fontSize: 12, color: 'var(--success)', background: 'var(--success-bg)', padding: '6px 10px', borderRadius: 8 }}>
                    <strong>Fulfillment Proof:</strong> {r.fulfillmentProof}
                  </div>
                )}

                {/* Admin Action Row */}
                {!isRejected && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                    <input
                      type="text"
                      placeholder="Receipt URL, payment ref, or verification note..."
                      value={proofMap[r.id] ?? ''}
                      onChange={e => setProofMap(prev => ({ ...prev, [r.id]: e.target.value }))}
                      style={{
                        flex: '1 1 220px',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border-strong)',
                        fontSize: 12.5,
                      }}
                    />
                    {r.payoutMode === 'external' && isManualPending && (
                      <button
                        type="button"
                        disabled={busyId === r.id || !proofMap[r.id]?.trim()}
                        onClick={() => void handleAction(r.id, 'mark_manual_paid')}
                        style={{
                          padding: '7px 14px',
                          borderRadius: 8,
                          border: '1px solid var(--border-strong)',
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
                    {r.payoutMode === 'external' && isPendingReview && !r.onchainBillId && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void publishExternal(r.id)}
                        style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        {publishRetry[r.id] ? 'Retry bill link' : 'Publish on Base'}
                      </button>
                    )}
                    {!isVerified && r.onchainBillId && r.txHash && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleAction(r.id, 'verify')}
                        style={{
                          padding: '7px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border-strong)',
                          background: '#f7d982',
                          color: 'var(--text-primary)',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Approve & Publish ✓
                      </button>
                    )}
                    {!isVerified && (!r.onchainBillId || !r.txHash) && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--warning)' }}>
                        Awaiting confirmed on-chain bill before approval
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleAction(r.id, 'reject')}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--surface)',
                        color: 'var(--error)',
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
