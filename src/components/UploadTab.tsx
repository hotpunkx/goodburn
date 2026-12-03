import { useState, useEffect, useRef } from 'react'
import { Check, Loader2, Sparkles, Upload, ArrowLeft } from 'lucide-react'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { ConnectWalletButton } from './ConnectWalletButton'
import { MyBillsTab } from './MyBillsTab'
import { useCreateBill } from '../hooks/useBillActions'
import { usePublicClient } from 'wagmi'
import { linkCreatedRequest, type CreatedReceipt } from '../request-link'
import { resolveSubmissionPolicy } from '../request-submission-policy'
import { readTrackedRequests, saveTrackedRequest } from '../request-status'
import type { Bill } from '../types'
import { CATEGORIES } from '../types'
import { parseUnits } from 'viem'
import { ARC_TESTNET_ID, getBillSwipeAddress, isArcChain, txUrl, USDC_DECIMALS } from '../contract'

const today = new Date().toISOString().slice(0, 10)
const AMOUNT_PRESETS = ['25', '50', '100', '250', '500']
const APPLICANT_TYPES = ['Individual', 'Nonprofit', 'Volunteer group', 'Startup / Builder'] as const
const DRAFT_STORAGE_KEY = 'goodburn-bill-draft-v1'

async function uploadMetadata(data: {
  title: string
  pitch: string
  category: string
  imageUrl: string
  externalUrl?: string
  applicantType?: string
  organization?: string
  contactEmail?: string
  fundsUse?: string
  urgent?: boolean
}): Promise<string> {
  const key = import.meta.env.VITE_NFT_STORAGE_KEY as string | undefined
  if (key) {
    try {
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
      const form = new FormData()
      form.append('file', blob, 'metadata.json')
      const res = await fetch('https://api.nft.storage/upload', {
        method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form,
      })
      if (res.ok) {
        const j = await res.json() as { value: { cid: string } }
        return `ipfs://${j.value.cid}`
      }
    } catch { /* fall through */ }
  }
  return `data:application/json,${encodeURIComponent(JSON.stringify(data))}`
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read image'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image'))
      img.onload = () => {
        const maxDim = 900
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.round(img.width * scale)
        const h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(String(reader.result))
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/webp', 0.78))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

const inp: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border-strong)',
  color: 'var(--ink)',
  borderRadius: 'var(--radius-input)',
  padding: '11px 14px',
  fontFamily: 'var(--sans)',
  fontSize: 'var(--text-body)',
  fontWeight: 500,
  lineHeight: 1.5,
  minHeight: 48,
}

const lbl: React.CSSProperties = {
  display: 'block',
  fontSize: 'var(--text-body-sm)',
  fontWeight: 600,
  color: 'var(--ink)',
  marginBottom: 8,
}

interface UploadTabProps {
  onUploaded: (devBill?: Bill) => void
  onBackHome?: () => void
  bills?: Bill[]
  loading?: boolean
  initialView?: 'submit' | 'mybills'
  isMobileFrame?: boolean
}

export function UploadTab({ onUploaded, onBackHome, bills = [], loading = false, initialView = 'submit', isMobileFrame = false }: UploadTabProps) {
  const { isConnected, address: connectedAddress, isDevBypass } = useEffectiveAccount()
  const { createBill, isPending, isConfirming, hash, error, reset, wrongChain } = useCreateBill()
  const publicClient = usePublicClient()

  const [view,          setView]          = useState<'submit' | 'mybills'>(initialView)
  const [submissionSuccess, setSubmissionSuccess] = useState<'local' | 'pending_review' | null>(null)
  const [applicantType, setApplicantType] = useState<typeof APPLICANT_TYPES[number]>('Individual')
  const [organization,  setOrganization]  = useState('')
  const [contactEmail,  setContactEmail]  = useState('')
  const [title,         setTitle]         = useState('')
  const [pitch,         setPitch]         = useState('')
  const [fundsUse,      setFundsUse]      = useState('')
  const [amount,        setAmount]        = useState('')
  const [category,      setCategory]      = useState<typeof CATEGORIES[number]>(CATEGORIES[0])
  const [payoutMode,    setPayoutMode]    = useState<'direct' | 'external'>('direct')
  const [externalUrl,   setExternalUrl]   = useState('')
  const [imageUrl,      setImageUrl]      = useState('')
  const [mediaUploading, setMediaUploading] = useState(false)
  const [mediaError, setMediaError] = useState('')
  const [payoutAddress, setPayoutAddress] = useState('')
  const [urgent,        setUrgent]        = useState(false)
  const [consent,       setConsent]       = useState(true)
  const [draftSaved,    setDraftSaved]    = useState(false)
  const [pitchReview,   setPitchReview]   = useState<{ score: number; verdict: string; tips: string[] } | null>(null)
  const [reviewing,     setReviewing]     = useState(false)
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10)
  })
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null)
  const calledRef = useRef(false)
  const requestDraftRef = useRef<{ key: string; id: string } | null>(null)
  const pendingLinkRef = useRef<{
    key: string; requestId: string; txHash: `0x${string}`; receipt: CreatedReceipt; chainId: number
  } | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
      if (!raw) return
      const draft = JSON.parse(raw) as Record<string, unknown>
      if (typeof draft.applicantType === 'string' && (APPLICANT_TYPES as readonly string[]).includes(draft.applicantType)) {
        setApplicantType(draft.applicantType as typeof APPLICANT_TYPES[number])
      }
      if (typeof draft.organization === 'string') setOrganization(draft.organization)
      if (typeof draft.contactEmail === 'string') setContactEmail(draft.contactEmail)
      if (typeof draft.title === 'string') setTitle(draft.title)
      if (typeof draft.pitch === 'string') setPitch(draft.pitch)
      if (typeof draft.fundsUse === 'string') setFundsUse(draft.fundsUse)
      if (typeof draft.amount === 'string') setAmount(draft.amount)
      if (typeof draft.category === 'string' && (CATEGORIES as readonly string[]).includes(draft.category)) {
        setCategory(draft.category as typeof CATEGORIES[number])
      }
      if (draft.payoutMode === 'direct' || draft.payoutMode === 'external') setPayoutMode(draft.payoutMode)
      if (typeof draft.externalUrl === 'string') setExternalUrl(draft.externalUrl)
      if (typeof draft.payoutAddress === 'string') setPayoutAddress(draft.payoutAddress)
      if (typeof draft.deadline === 'string' && draft.deadline) setDeadline(draft.deadline)
      if (typeof draft.urgent === 'boolean') setUrgent(draft.urgent)
    } catch { /* ignore invalid draft */ }
  }, [])

  function handleSaveDraft() {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        applicantType,
        organization,
        contactEmail,
        title,
        pitch,
        fundsUse,
        amount,
        category,
        payoutMode,
        externalUrl,
        payoutAddress,
        deadline,
        urgent,
      }))
      setDraftSaved(true)
      setTimeout(() => setDraftSaved(false), 2000)
    } catch { /* ignore storage errors */ }
  }

  function handleNewApplication() {
    setView('submit')
    setApplicantType('Individual')
    setOrganization('')
    setContactEmail('')
    setTitle('')
    setPitch('')
    setFundsUse('')
    setAmount('')
    setCategory(CATEGORIES[0])
    setPayoutMode('direct')
    setExternalUrl('')
    setImageUrl('')
    setPayoutAddress('')
    setUrgent(false)
    setConsent(true)
    setPitchReview(null)
    const d = new Date(); d.setDate(d.getDate() + 30); setDeadline(d.toISOString().slice(0, 10))
    try { localStorage.removeItem(DRAFT_STORAGE_KEY) } catch { /* ignore */ }
  }

  const parsedAmt = parseFloat(amount)
  const amountValid = !isNaN(parsedAmt) && parsedAmt >= 5
  const payoutIsValid = payoutMode === 'external'
    ? /^https?:\/\/.+/.test(externalUrl.trim())
    : (payoutAddress === '' || /^0x[0-9a-fA-F]{40}$/.test(payoutAddress))

  const submissionPolicy = resolveSubmissionPolicy({ payoutMode, isConnected, isDevBypass })
  const canSubmit = Boolean(title.trim() && pitch.trim().length <= 280 && amountValid && deadline && payoutIsValid && consent && submissionPolicy.canSubmit)
  const isBusy = uploading || mediaUploading || isPending || isConfirming

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  const effectiveSuccess = linkedRequestId !== null || submissionSuccess !== null

  useEffect(() => {
    if (effectiveSuccess && submissionSuccess !== 'pending_review' && !calledRef.current) {
      calledRef.current = true
      const t = setTimeout(() => {
        if (linkedRequestId !== null) onUploaded()
        setView('mybills')
      }, 1600)
      return () => clearTimeout(t)
    }
  }, [effectiveSuccess, linkedRequestId, submissionSuccess, onUploaded])

  const myBillsCount = bills.filter(
    b => b.requester && connectedAddress && b.requester.toLowerCase() === connectedAddress.toLowerCase(),
  ).length + (() => { try { return readTrackedRequests(localStorage).length } catch { return 0 } })()

  async function handleScorePitch() {
    if (!pitch.trim()) return
    setReviewing(true)
    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pitch }),
      })
      if (res.ok) {
        const data = (await res.json()) as { score: number; verdict: string; tips: string[] }
        setPitchReview(data)
        return
      }
    } catch { /* fallback below */ }
    finally {
      setReviewing(false)
    }
    // Local fallback score if backend is offline
    const len = pitch.trim().length
    const score = len >= 80 ? 8 : len >= 35 ? 6 : 4
    setPitchReview({
      score,
      verdict: score >= 8 ? 'Strong, specific story' : 'Add a concrete detail or timeline',
      tips: len < 80 ? ['Mention what the USDC covers and your deadline'] : ['Clear and ready to publish'],
    })
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setMediaError('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setMediaError('Choose a PNG, JPEG, or WebP image up to 5 MB.')
      return
    }
    setMediaUploading(true)
    try {
      const compressed = await compressImageFile(file)
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: compressed, uploader: connectedAddress ?? '' }),
      })
      const uploaded = await res.json().catch(() => null) as { url?: string; error?: string } | null
      if (!res.ok || !uploaded?.url) throw new Error(uploaded?.error || 'Upload failed. Try again or paste an image URL.')
      setImageUrl(new URL(uploaded.url, window.location.origin).href)
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : 'Image upload failed. Try again.')
    } finally {
      setMediaUploading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit || isBusy) return
    setUploading(true)
    setSubmitError(null)
    try {
      const deadlineTs = Math.floor(new Date(deadline).getTime() / 1000)
      const payout = (
        payoutMode === 'external'
          ? '0x0000000000000000000000000000000000000000'
          : (payoutAddress.trim() || '0x0000000000000000000000000000000000000000')
      ) as `0x${string}`

      const requestBody = {
        chainId: isArcChain(publicClient?.chain.id) ? publicClient.chain.id : ARC_TESTNET_ID,
        requesterAddress: connectedAddress ?? (payoutMode === 'external' ? 'external-requester' : ''),
        payoutAddress: payout === '0x0000000000000000000000000000000000000000'
          ? (payoutMode === 'external' ? payout : connectedAddress ?? payout)
          : payout,
        payoutMode,
        externalUrl: payoutMode === 'external' ? externalUrl.trim() : undefined,
        title: title.trim(),
        pitch: pitch.trim(),
        category,
        amountUsdc: amount,
        deadline: deadlineTs,
        imageUrl: imageUrl || undefined,
        applicantType,
        organization: organization.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        fundsUse: fundsUse.trim() || undefined,
        urgent,
      }
      const requestKey = JSON.stringify(requestBody)

      // Reuse the same draft (and confirmed transaction) when a wallet or API retry is needed.
      let requestId = requestDraftRef.current?.key === requestKey ? requestDraftRef.current.id : ''
      if (!requestId) {
        const response = await fetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestKey,
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => null) as { error?: string } | null
          throw new Error(payload?.error || `Could not save request (HTTP ${response.status})`)
        }
        const payload = await response.json() as { id?: string }
        if (!payload.id) throw new Error('Request API did not return a draft ID')
        requestId = payload.id
        requestDraftRef.current = { key: requestKey, id: requestId }
      }

      if (submissionPolicy.success === 'pending_review') {
        try { saveTrackedRequest(localStorage, { id: requestId, title: title.trim() }) } catch { /* requester can still copy the reference below */ }
        setSubmissionSuccess('pending_review')
        return
      }

      if (submissionPolicy.success === 'local') {
        const devBill: Bill = {
          id: BigInt(Date.now()),
          requester: connectedAddress ?? 'external-requester',
          payoutAddress: payout === '0x0000000000000000000000000000000000000000'
            ? (connectedAddress ?? '0x0000000000000000000000000000000000000000')
            : payout,
          amount: parseUnits(amount, USDC_DECIMALS),
          funded: 0n,
          metadataURI: '',
          deadline: BigInt(deadlineTs),
          status: 'Open',
          paidBy: '0x0000000000000000000000000000000000000000',
          paidAt: 0n,
          txNote: '',
          title: title.trim(),
          pitch: pitch.trim(),
          category,
          imageUrl: imageUrl || undefined,
          payoutMode,
          externalUrl: payoutMode === 'external' ? externalUrl.trim() : undefined,
          verificationStatus: 'pending_review',
          fulfillmentStatus: 'awaiting_donor',
          isOffchain: !isConnected,
        }
        setSubmissionSuccess('local')
        onUploaded(devBill)
        return
      }

      if (pendingLinkRef.current?.key === requestKey) {
        const pending = pendingLinkRef.current
        await linkCreatedRequest({
          requestId: pending.requestId, txHash: pending.txHash,
          receipt: pending.receipt, requester: connectedAddress!,
          contractAddress: getBillSwipeAddress(pending.chainId),
        })
        pendingLinkRef.current = null
        setLinkedRequestId(requestId)
        return
      }

      const uri = await uploadMetadata({
        title,
        pitch,
        category,
        imageUrl,
        externalUrl: payoutMode === 'external' ? externalUrl.trim() : undefined,
        applicantType,
        organization: organization.trim() || undefined,
        urgent,
      })
      const createdTxHash = await createBill(
        amount,
        uri,
        deadlineTs,
        payout,
        payoutMode === 'external',
      )
      if (!createdTxHash) return // wallet is switching to Arc; keep the draft for retry
      if (!publicClient || !connectedAddress) throw new Error('Arc wallet connection is unavailable')
      const receipt = await publicClient.waitForTransactionReceipt({ hash: createdTxHash })
      pendingLinkRef.current = { key: requestKey, requestId, txHash: createdTxHash, receipt, chainId: publicClient.chain.id }
      await linkCreatedRequest({
        requestId, txHash: createdTxHash, receipt, requester: connectedAddress,
        contractAddress: getBillSwipeAddress(publicClient.chain.id),
      })
      pendingLinkRef.current = null
      setLinkedRequestId(requestId)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not publish request')
    }
    finally { setUploading(false) }
  }

  const viewSwitcher = (
    <div className="max-w-[520px] lg:max-w-[820px] mx-auto mb-3.5 flex justify-between items-center flex-wrap gap-2">
      {onBackHome ? (
        <button
          type="button"
          onClick={onBackHome}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-sm)',
            borderRadius: 6,
            padding: '6px 11px',
            fontSize: 12,
            fontWeight: 700,
            color: 'var(--text-primary)',
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={13} strokeWidth={2.5} />
          <span>Home</span>
        </button>
      ) : <span />}
      <div style={{
        display: 'inline-flex',
        gap: 4,
        padding: 4,
        borderRadius: 99,
        background: 'var(--card)',
        border: '1px solid var(--border-strong)',
      }}>
        {[
          { id: 'submit' as const, label: 'Submit a Bill' },
          { id: 'mybills' as const, label: `My Bills${myBillsCount > 0 ? ` (${myBillsCount})` : ''}` },
        ].map(t => {
          const active = view === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setView(t.id)}
              style={{
                padding: '7px 16px',
                borderRadius: 99,
                border: active ? '1px solid var(--border-strong)' : '1.5px solid transparent',
                background: active ? 'var(--primary)' : 'transparent',
                color: active ? 'var(--on-primary)' : 'var(--mute)',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>
    </div>
  )

  if (!isConnected && payoutMode === 'direct') {
    // Allow switching to external link without a wallet, or connecting a wallet for direct payout
  }

  if (view === 'mybills') {
    return (
      <div>
        {viewSwitcher}
        <MyBillsTab bills={bills} loading={loading} />
      </div>
    )
  }

  if (effectiveSuccess) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '70px 20px', gap: 18, textAlign: 'center' }}>
      <div style={{ width: 68, height: 68, borderRadius: '50%', background: 'var(--success-bg)', border: '1px solid var(--border-strong)', display: 'grid', placeItems: 'center', color: 'var(--text-primary)' }}>
        <Check size={32} strokeWidth={2.4} />
      </div>
      <h2 style={{ font: '700 28px var(--serif)', letterSpacing: '-0.02em' }}>Bill submitted</h2>
      <p style={{ color: 'var(--mute)', fontSize: 14 }}>
        {submissionSuccess === 'local'
          ? 'Published to your local dev queue.'
          : submissionSuccess === 'pending_review'
            ? 'Saved for admin review. This bill is not yet on-chain or visible to donors.'
            : 'On-chain bill created. It will appear to donors after admin approval.'}
      </p>
      {submissionSuccess === 'pending_review' && requestDraftRef.current?.id && (
        <p style={{ color: 'var(--mute)', fontSize: 12 }}>Tracking reference: <code>{requestDraftRef.current.id}</code>. Save this to check status on another device.</p>
      )}
      {hash && (
        <a href={txUrl(hash)} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', fontSize: 13, fontWeight: 700, textDecoration: 'underline' }}>
          View on explorer
        </a>
      )}
      <button
        type="button"
        onClick={() => setView('mybills')}
        style={{ background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: '11px 24px', fontWeight: 700, cursor: 'pointer' }}
      >View bill status</button>
      <button
        type="button"
        onClick={() => { reset(); setSubmissionSuccess(null); setLinkedRequestId(null); setSubmitError(null); requestDraftRef.current = null; pendingLinkRef.current = null; calledRef.current = false; setTitle(''); setPitch(''); setAmount(''); setExternalUrl('') }}
        style={{ background: 'var(--primary)', color: 'var(--on-primary)', border: '1px solid var(--border-strong)', boxShadow: 'var(--shadow-sm)', borderRadius: 8, padding: '12px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}
      >
        Submit another
      </button>
    </div>
  )

  const twoCol = isMobileFrame ? 'grid grid-cols-1 gap-4 items-start' : 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start'

  return (
    <div className={isMobileFrame ? 'max-w-[440px] mx-auto' : 'max-w-[520px] lg:max-w-[920px] mx-auto'}>
      {/* Mobile switcher */}
      <div className={isMobileFrame ? 'block' : 'lg:hidden'}>{viewSwitcher}</div>

      {/* PC Editorial Applications Header */}
      {!isMobileFrame && (
        <div className="hidden lg:flex items-end justify-between gap-4 mb-5">
          <div>
            <h1 style={{ font: '700 var(--text-h1)/1.15 var(--font-body)', letterSpacing: '-0.025em', color: 'var(--ink)' }}>
              Applications
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--mute)', marginTop: 4 }}>
              Submit a bill or cause for direct USDC settlement on Arc Blockchain.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleNewApplication}
              style={{
                background: 'var(--surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              + New application
            </button>
            <button
              type="button"
              onClick={() => setView('mybills')}
              style={{
                background: 'var(--accent-subtle)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              My Bills{myBillsCount > 0 ? ` (${myBillsCount})` : ''}
            </button>
          </div>
        </div>
      )}

      <form onSubmit={e => { void handleSubmit(e) }}>
        <div style={{
          background: 'var(--card)',
          border: '1px solid var(--border-strong)',
          borderRadius: 14,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ height: 4, background: 'var(--primary)', borderBottom: '1px solid var(--border-strong)' }} />

          <div className="p-4 sm:p-6 flex flex-col gap-5">
            <div>
              <h2 style={{ font: '700 var(--text-h2)/1.2 var(--font-body)', letterSpacing: '-0.02em', color: 'var(--ink)' }}>
                Request support
              </h2>
              <p style={{ fontSize: 13, color: 'var(--mute)', marginTop: 2 }}>
                Publish your bill for direct USDC settlement by bored patrons on Arc Blockchain.
              </p>
            </div>

            {/* ── Settlement Pathway Selection (Step 01 & Step 02) ── */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Choose Settlement Pathway</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)' }}>Select how funds should be disbursed</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Pathway 1: Direct Wallet */}
                <button
                  type="button"
                  onClick={() => setPayoutMode('direct')}
                  style={{
                    textAlign: 'left',
                    background: payoutMode === 'direct' ? 'rgba(234, 106, 50, 0.08)' : 'var(--bg)',
                    border: payoutMode === 'direct' ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                    borderRadius: 10,
                    padding: '12px 14px',
                    boxShadow: payoutMode === 'direct' ? 'var(--shadow-sm)' : 'var(--shadow-sm)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                    <span style={{
                      font: '700 10.5px var(--mono)',
                      background: payoutMode === 'direct' ? 'var(--primary)' : 'rgba(24, 23, 21, 0.08)',
                      color: payoutMode === 'direct' ? 'var(--on-primary)' : 'var(--ink)',
                      padding: '2px 7px',
                      borderRadius: 99,
                      border: '1px solid var(--border-strong)',
                    }}>
                      STEP 01 · DIRECT WALLET
                    </span>
                    <span style={{ font: '700 11px var(--mono)', color: 'var(--success)' }}>
                      5% platform fee
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginTop: 4 }}>
                    Direct Wallet Settlement
                  </div>
                  <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4, lineHeight: 1.45 }}>
                    USDC goes straight to your payout address on Arc Blockchain with zero custodial delay.
                  </p>
                </button>

                {/* Pathway 2: External Bill Link */}
                <button
                  type="button"
                  onClick={() => setPayoutMode('external')}
                  style={{
                    textAlign: 'left',
                    background: payoutMode === 'external' ? 'rgba(234, 106, 50, 0.08)' : 'var(--bg)',
                    border: payoutMode === 'external' ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                    borderRadius: 10,
                    padding: '12px 14px',
                    boxShadow: payoutMode === 'external' ? 'var(--shadow-sm)' : 'var(--shadow-sm)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                    <span style={{
                      font: '700 10.5px var(--mono)',
                      background: payoutMode === 'external' ? 'var(--primary)' : 'rgba(24, 23, 21, 0.08)',
                      color: payoutMode === 'external' ? 'var(--on-primary)' : 'var(--ink)',
                      padding: '2px 7px',
                      borderRadius: 99,
                      border: '1px solid var(--border-strong)',
                    }}>
                      STEP 02 · EXTERNAL LINK
                    </span>
                    <span style={{ font: '700 11px var(--mono)', color: 'var(--mute)' }}>
                      10% manual fee
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: 'var(--ink)', marginTop: 4 }}>
                    External Bill Link
                  </div>
                  <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4, lineHeight: 1.45 }}>
                    No crypto wallet? Paste a utility portal, vet clinic, or GoFundMe link and our team verifies and settles it directly.
                  </p>
                </button>
              </div>
            </div>

            {/* Row 1: Applicant type | Applicant or organization */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-applicant-type" style={lbl}>Applicant type</label>
                <select
                  id="bill-applicant-type"
                  value={applicantType}
                  onChange={e => setApplicantType(e.target.value as typeof APPLICANT_TYPES[number])}
                  style={inp}
                >
                  {APPLICANT_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bill-organization" style={lbl}>Applicant or organization</label>
                <input
                  id="bill-organization"
                  type="text"
                  value={organization}
                  onChange={e => setOrganization(e.target.value)}
                  placeholder="Your name, studio, or community org"
                  maxLength={80}
                  style={inp}
                />
              </div>
            </div>

            {/* Row 2: Contact email | Category */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-email" style={lbl}>Contact email</label>
                <input
                  id="bill-email"
                  type="email"
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  placeholder="optional — for verification updates"
                  style={inp}
                />
              </div>
              <div>
                <label htmlFor="bill-category" style={lbl}>Category</label>
                <select
                  id="bill-category"
                  value={category}
                  onChange={e => setCategory(e.target.value as typeof CATEGORIES[number])}
                  style={inp}
                >
                  {CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 3: Cause title | Funding goal in USDC */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-title" style={lbl}>Cause title</label>
                <input
                  id="bill-title"
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Vet bill, rent, medical invoice…"
                  maxLength={60}
                  style={inp}
                  required
                />
              </div>
              <div>
                <label htmlFor="bill-amount" style={lbl}>Funding goal in USDC (min $5)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', font: '600 .85em var(--font-body)', color: 'var(--mute)' }}>$</span>
                    <input
                      id="bill-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v) }}
                      placeholder="240"
                      style={{ ...inp, paddingLeft: 26, paddingRight: 52, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                      required
                    />
                    <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: 'var(--primary)' }}>USDC</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {AMOUNT_PRESETS.map(p => {
                    const active = amount === p
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAmount(p)}
                        style={{
                          padding: '3px 9px',
                          borderRadius: 6,
                          fontSize: 11.5,
                          fontWeight: 700,
                          fontVariantNumeric: 'tabular-nums',
                          border: '1px solid var(--border-strong)',
                          background: active ? 'var(--primary)' : 'var(--surface)',
                          color: active ? 'var(--on-primary)' : 'var(--text-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        ${p}
                      </button>
                    )
                  })}
                </div>
                {amount !== '' && !amountValid && (
                  <p style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 4 }}>Minimum bill amount is $5 USDC.</p>
                )}
              </div>
            </div>

            {/* Row 4: What is the request? | How will the funds be used? */}
            <div className={twoCol}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label htmlFor="bill-pitch" style={{ ...lbl, marginBottom: 0 }}>What is the request?</label>
                  <span style={{
                    fontSize: 11,
                    fontVariantNumeric: 'tabular-nums',
                    color: pitch.length > 260 ? 'var(--danger)' : 'var(--mute)',
                    fontWeight: 700,
                  }}>
                    {pitch.length}/280
                  </span>
                </div>
                <textarea
                  id="bill-pitch"
                  value={pitch}
                  onChange={e => setPitch(e.target.value)}
                  placeholder="Make it honest or entertaining (max 280 chars)."
                  maxLength={280}
                  rows={3}
                  style={{ ...inp, resize: 'vertical', minHeight: 88 }}
                  required
                />

                {/* ── STEP 03 · AI Pitch Coach Widget ── */}
                <div style={{
                  marginTop: 10,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-sm)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        font: '700 10px var(--mono)',
                        color: 'var(--gold)',
                        background: 'rgba(234, 106, 50, 0.12)',
                        padding: '2px 7px',
                        borderRadius: 99,
                        border: '1px solid rgba(234, 106, 50, 0.3)',
                      }}>
                        STEP 03 · AI COACH
                      </span>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink)' }}>
                        Instant Pitch Feedback
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!pitch.trim() || reviewing}
                      onClick={() => { void handleScorePitch() }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: pitch.trim() ? 'var(--primary)' : 'var(--surface)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 6,
                        padding: '3px 8px',
                        fontSize: 11,
                        fontWeight: 700,
                        color: pitch.trim() ? 'var(--on-primary)' : 'var(--text-primary)',
                        cursor: pitch.trim() ? 'pointer' : 'not-allowed',
                        boxShadow: 'var(--shadow-sm)',
                      }}
                    >
                      <Sparkles size={11} />
                      <span>{reviewing ? 'Evaluating…' : 'Deep Analysis'}</span>
                    </button>
                  </div>

                  <p style={{ fontSize: 11.5, color: 'var(--mute)', lineHeight: 1.4, margin: '2px 0 6px' }}>
                    Score your 280-char story before publishing so bored billionaires stop scrolling and tap Pay.
                  </p>

                  {/* Real-time live pitch heuristics */}
                  {pitch.trim().length > 0 ? (
                    <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px dashed var(--line-soft)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        <span style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--mono)',
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: pitch.length >= 70 ? 'rgba(43, 122, 75, 0.12)' : 'rgba(24, 23, 21, 0.06)',
                          color: pitch.length >= 70 ? 'var(--success)' : 'var(--mute)',
                          border: pitch.length >= 70 ? '1px solid rgba(43, 122, 75, 0.3)' : '1px solid rgba(24, 23, 21, 0.1)',
                          fontWeight: 700,
                        }}>
                          {pitch.length >= 70 ? '✓ Story Length OK' : '• Keep typing (70+ chars)'}
                        </span>
                        <span style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--mono)',
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: /\$|\d+|due|today|tonight|urgent|rent|surgery|bill/i.test(pitch) ? 'rgba(43, 122, 75, 0.12)' : 'rgba(24, 23, 21, 0.06)',
                          color: /\$|\d+|due|today|tonight|urgent|rent|surgery|bill/i.test(pitch) ? 'var(--success)' : 'var(--mute)',
                          border: /\$|\d+|due|today|tonight|urgent|rent|surgery|bill/i.test(pitch) ? '1px solid rgba(43, 122, 75, 0.3)' : '1px solid rgba(24, 23, 21, 0.1)',
                          fontWeight: 700,
                        }}>
                          {/\$|\d+|due|today|tonight|urgent|rent|surgery|bill/i.test(pitch) ? '✓ Urgency & Specifics' : '• Add specific urgency/amount'}
                        </span>
                      </div>

                      {pitchReview && (
                        <div style={{
                          marginTop: 8,
                          padding: '8px 10px',
                          borderRadius: 6,
                          background: 'var(--accent-subtle)',
                          border: '1px solid var(--border-strong)',
                          fontSize: 11.5,
                          color: 'var(--text-primary)',
                        }}>
                          <b>AI Pitch Score: {pitchReview.score}/10</b> — {pitchReview.verdict}
                          {pitchReview.tips[0] && <div style={{ fontSize: 11, marginTop: 2, color: 'var(--text-primary)' }}>💡 Tip: {pitchReview.tips[0]}</div>}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <label htmlFor="bill-funds-use" style={lbl}>How will the funds be used?</label>
                <textarea
                  id="bill-funds-use"
                  value={fundsUse}
                  onChange={e => setFundsUse(e.target.value)}
                  placeholder="Optional breakdown: invoice items, vendor, timeline…"
                  maxLength={400}
                  rows={3}
                  style={{ ...inp, resize: 'vertical', minHeight: 88 }}
                />
              </div>
            </div>

            {/* Row 5: Payout Destination Details (Connected to Selected Pathway) */}
            <div className={twoCol}>
              {payoutMode === 'direct' ? (
                <>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label htmlFor="bill-payout" style={lbl}>Arc wallet address (Payout destination)</label>
                      {payoutAddress === '' && connectedAddress && (
                        <button
                          type="button"
                          onClick={() => setPayoutAddress(connectedAddress)}
                          style={{ background: 'none', border: 0, color: 'var(--primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0, marginBottom: 6 }}
                        >
                          Fill my wallet
                        </button>
                      )}
                    </div>
                    <input
                      id="bill-payout"
                      type="text"
                      value={payoutAddress}
                      onChange={e => setPayoutAddress(e.target.value)}
                      placeholder={connectedAddress ? `0x… (defaults to ${connectedAddress.slice(0, 6)}…${connectedAddress.slice(-4)})` : '0x…'}
                      style={{ ...inp, fontFamily: 'var(--mono)', fontSize: 13, borderColor: payoutAddress && !payoutIsValid ? 'var(--danger)' : '#181715' }}
                    />
                    <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4 }}>
                      Direct settlement: 5% protocol fee deducted upon right-swipe payout.
                    </p>
                  </div>
                  <div>
                    <label style={lbl}>Payout timeline</label>
                    <div style={{ ...inp, display: 'flex', alignItems: 'center', background: 'rgba(43, 122, 75, 0.08)', borderColor: 'var(--border-strong)', fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
                      ⚡ Instant on-chain USDC transfer upon donor swipe
                    </div>
                    <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4 }}>
                      Settles with zero custodial delays on Arc Blockchain.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="bill-ext-url" style={lbl}>External bill, portal, or campaign link</label>
                    <input
                      id="bill-ext-url"
                      type="url"
                      value={externalUrl}
                      onChange={e => setExternalUrl(e.target.value)}
                      placeholder="https://hospital-portal.com/pay/... or GoFundMe"
                      style={inp}
                      required
                    />
                    <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4 }}>
                      10% manual verification fee. Donor desk pays invoice link directly.
                    </p>
                  </div>
                  <div>
                    <label style={lbl}>Verification & fulfillment</label>
                    <div style={{ ...inp, display: 'flex', alignItems: 'center', background: 'rgba(234, 106, 50, 0.08)', borderColor: 'var(--border-strong)', fontSize: 13, color: 'var(--ink)', fontWeight: 600 }}>
                      🔗 Verified manual invoice settlement
                    </div>
                    <p style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 4 }}>
                      Receipt uploaded to on-chain proof feed once settled.
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Row 6: Private evidence (optional) | Deadline */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-image" style={lbl}>Public request image (optional)</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'var(--surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 8,
                      padding: '9px 12px',
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Upload size={14} />
                    <span>{mediaUploading ? 'Uploading…' : 'Choose File'}</span>
                    <input aria-label="Upload request image" type="file" accept="image/png,image/jpeg,image/webp" disabled={isBusy} onChange={e => { void handleFileUpload(e) }} style={{ display: 'none' }} />
                  </label>
                  <input
                    id="bill-image"
                    type="url"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    disabled={isBusy}
                    onChange={e => { setImageUrl(e.target.value); setMediaError('') }}
                    placeholder={imageUrl.startsWith('data:') ? 'Image attached ✓' : 'No file chosen — or paste https://…'}
                    style={inp}
                  />
                </div>
                <p style={{ fontSize: 11, color: 'var(--mute)', marginTop: 4 }}>
                  PNG, JPEG, or WebP up to 5 MB, or paste an image URL. Use an image you’re comfortable showing to donors.
                </p>
                {mediaError && <p role="alert" style={{ fontSize: 12, color: 'var(--error)' }}>{mediaError}</p>}
              </div>

              <div>
                <label htmlFor="bill-deadline" style={lbl}>Deadline</label>
                <input
                  id="bill-deadline"
                  type="date"
                  value={deadline}
                  onChange={e => setDeadline(e.target.value)}
                  min={today}
                  style={inp}
                />
              </div>
            </div>

            {/* Checkboxes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--ink)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={urgent}
                  onChange={e => setUrgent(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span>Request priority review</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--ink)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={e => setConsent(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span>I consent to publishing the reviewed bill details on Arc Blockchain.</span>
              </label>
            </div>

            {!isDevBypass && wrongChain && <p style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Switch to Arc Testnet in your wallet.</p>}
            {!submissionPolicy.canSubmit && payoutMode === 'direct' && <p role="alert" style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Connect your wallet to publish a Direct Wallet bill.</p>}
            {error && <p style={{ fontSize: 13, color: 'var(--danger)' }}>{error.message.includes('User rejected') ? 'Transaction cancelled.' : 'Transaction failed. Please try again.'}</p>}
            {submitError && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{submitError}{pendingLinkRef.current && ' Your transaction is confirmed; retry to link this bill without another wallet payment.'}</p>}

            {/* Bottom Actions: Save draft + Submit */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingTop: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSaveDraft}
                style={{
                  background: 'var(--surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 10,
                  padding: '11px 18px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                {draftSaved ? 'Draft saved ✓' : 'Save draft'}
              </button>

              <button
                type="submit"
                disabled={!canSubmit || isBusy}
                style={{
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 10,
                  padding: '11px 20px',
                  fontSize: 14,
                  fontWeight: 700,
                  boxShadow: canSubmit && !isBusy ? 'var(--shadow-sm)' : 'none',
                  cursor: canSubmit && !isBusy ? 'pointer' : 'not-allowed',
                  opacity: canSubmit && !isBusy ? 1 : 0.45,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                {isBusy && <Loader2 size={15} className="animate-spin" />}
                <span>
                  {uploading ? 'Publishing & linking…' : isConfirming ? 'Confirming on-chain…' : isPending ? 'Confirm in wallet…' : 'Publish to Arc Blockchain ↗'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
