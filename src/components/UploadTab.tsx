import { useState, useEffect, useRef } from 'react'
import { Check, Loader2, Sparkles, Upload, ArrowLeft } from 'lucide-react'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { ConnectWalletButton } from './ConnectWalletButton'
import { MyBillsTab } from './MyBillsTab'
import { useCreateBill } from '../hooks/useBillActions'
import type { Bill } from '../types'
import { CATEGORIES } from '../types'
import { parseUnits } from 'viem'
import { txUrl, USDC_DECIMALS } from '../contract'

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
  border: '1.5px solid #181715',
  color: 'var(--ink)',
  borderRadius: 8,
  padding: '11px 14px',
  fontFamily: 'var(--sans)',
  fontSize: 15,
  outline: 'none',
  minHeight: 44,
}

const lbl: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 700,
  color: 'var(--ink)',
  marginBottom: 6,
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
  const { createBill, isPending, isConfirming, isSuccess, hash, error, reset, wrongChain } = useCreateBill()

  const [view,          setView]          = useState<'submit' | 'mybills'>(initialView)
  const [devSuccess,    setDevSuccess]    = useState(false)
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
  const calledRef = useRef(false)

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

  const canSubmit = Boolean(title.trim() && pitch.trim().length <= 280 && amountValid && deadline && payoutIsValid && consent)
  const isBusy = uploading || isPending || isConfirming

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  const effectiveSuccess = isSuccess || devSuccess

  useEffect(() => {
    if (effectiveSuccess && !calledRef.current) {
      calledRef.current = true
      const t = setTimeout(() => {
        if (!isDevBypass) onUploaded()
        setView('mybills')
      }, 1600)
      return () => clearTimeout(t)
    }
  }, [effectiveSuccess, isDevBypass, onUploaded])

  const myBillsCount = bills.filter(
    b => b.requester && connectedAddress && b.requester.toLowerCase() === connectedAddress.toLowerCase(),
  ).length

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
    try {
      const compressed = await compressImageFile(file)
      try {
        const res = await fetch('/api/media/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: compressed, uploader: connectedAddress ?? '' }),
        })
        if (res.ok) {
          const uploaded = (await res.json()) as { url?: string }
          if (uploaded.url) {
            setImageUrl(uploaded.url)
            return
          }
        }
      } catch { /* fallback to compressed dataUrl if backend offline */ }
      setImageUrl(compressed)
    } catch { /* ignore */ }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setUploading(true)
    try {
      const deadlineTs = Math.floor(new Date(deadline).getTime() / 1000)
      const payout = (
        payoutMode === 'external'
          ? '0x0000000000000000000000000000000000000000'
          : (payoutAddress.trim() || '0x0000000000000000000000000000000000000000')
      ) as `0x${string}`

      // Persist full request (including private contactEmail/fundsUse) to backend DB (R2/D1 ready)
      try {
        await fetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requesterAddress: connectedAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
            payoutAddress: payout === '0x0000000000000000000000000000000000000000'
              ? (connectedAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266')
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
          }),
        })
      } catch { /* non-blocking if backend offline */ }

      if (!isConnected || isDevBypass) {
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
        setDevSuccess(true)
        onUploaded(devBill)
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
      await createBill(
        amount,
        uri,
        deadlineTs,
        payout,
        payoutMode === 'external',
      )
    } catch { /* errors shown via hook */ }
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
            background: '#ffffff',
            border: '1.5px solid #181715',
            boxShadow: '2px 2px 0 #181715',
            borderRadius: 6,
            padding: '6px 11px',
            fontSize: 12,
            fontWeight: 700,
            color: '#181715',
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
        border: '1.5px solid #181715',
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
                border: active ? '1.5px solid #181715' : '1.5px solid transparent',
                background: active ? '#ea6a32' : 'transparent',
                color: active ? '#181715' : 'var(--mute)',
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
      <div style={{ width: 68, height: 68, borderRadius: '50%', background: '#c7dec9', border: '1.5px solid #181715', display: 'grid', placeItems: 'center', color: '#181715' }}>
        <Check size={32} strokeWidth={2.4} />
      </div>
      <h2 style={{ font: '700 28px var(--serif)', letterSpacing: '-0.02em' }}>Bill submitted</h2>
      <p style={{ color: 'var(--mute)', fontSize: 14 }}>
        {isDevBypass ? 'Published to your local dev queue.' : 'Your bill is live on GoodBurn.'}
      </p>
      {hash && (
        <a href={txUrl(hash)} target="_blank" rel="noreferrer" style={{ color: '#ea6a32', fontSize: 13, fontWeight: 700, textDecoration: 'underline' }}>
          View on explorer
        </a>
      )}
      <button
        type="button"
        onClick={() => { reset(); setDevSuccess(false); calledRef.current = false; setTitle(''); setPitch(''); setAmount(''); setExternalUrl('') }}
        style={{ background: '#ea6a32', color: '#181715', border: '1.5px solid #181715', boxShadow: '3px 3px 0 #181715', borderRadius: 8, padding: '12px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}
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
            <h1 style={{ font: '700 34px/1.05 var(--serif)', letterSpacing: '-0.025em', color: 'var(--ink)' }}>
              Applications
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--mute)', marginTop: 4 }}>
              Submit a bill or cause for direct USDC settlement on Arc L1.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleNewApplication}
              style={{
                background: '#ffffff',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '2px 2px 0 #181715',
              }}
            >
              + New application
            </button>
            <button
              type="button"
              onClick={() => setView('mybills')}
              style={{
                background: '#edd89d',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '2px 2px 0 #181715',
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
          border: '1.5px solid #181715',
          borderRadius: 14,
          overflow: 'hidden',
          boxShadow: '4px 4px 0 #181715',
        }}>
          <div style={{ height: 4, background: '#ea6a32', borderBottom: '1.5px solid #181715' }} />

          <div className="p-4 sm:p-6 flex flex-col gap-4">
            <div>
              <h2 style={{ font: '700 22px var(--serif)', letterSpacing: '-0.02em', color: 'var(--ink)' }}>
                Request support
              </h2>
              <p className={isMobileFrame ? 'block' : 'lg:hidden'} style={{ fontSize: 13, color: 'var(--mute)', marginTop: 2 }}>
                Direct wallet settlement (5% fee) or external donation link (10% manual fee).
              </p>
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
                    <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', font: '600 15px var(--serif)', color: 'var(--mute)' }}>$</span>
                    <input
                      id="bill-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v) }}
                      placeholder="240"
                      style={{ ...inp, paddingLeft: 26, paddingRight: 52, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                      required
                    />
                    <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#ea6a32' }}>USDC</span>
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
                          border: '1.5px solid #181715',
                          background: active ? '#ea6a32' : '#ffffff',
                          color: '#181715',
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      disabled={!pitch.trim() || reviewing}
                      onClick={() => { void handleScorePitch() }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: '#c7dec9',
                        border: '1px solid #181715',
                        borderRadius: 99,
                        padding: '2px 9px',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#181715',
                        cursor: pitch.trim() ? 'pointer' : 'not-allowed',
                      }}
                    >
                      <Sparkles size={11} />
                      <span>{reviewing ? 'Scoring…' : 'Score pitch'}</span>
                    </button>
                    <span style={{
                      fontSize: 11,
                      fontVariantNumeric: 'tabular-nums',
                      color: pitch.length > 260 ? 'var(--danger)' : 'var(--mute)',
                    }}>
                      {pitch.length}/280
                    </span>
                  </div>
                </div>
                <textarea
                  id="bill-pitch"
                  value={pitch}
                  onChange={e => setPitch(e.target.value)}
                  placeholder="Make it honest or entertaining (max 280 chars)."
                  maxLength={280}
                  rows={3}
                  style={{ ...inp, resize: 'vertical', minHeight: 84 }}
                  required
                />
                {pitchReview && (
                  <div style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: '#edd89d',
                    border: '1.5px solid #181715',
                    fontSize: 12,
                    color: '#181715',
                  }}>
                    <b>Pitch Score: {pitchReview.score}/10</b> — {pitchReview.verdict}
                    {pitchReview.tips[0] && <div style={{ fontSize: 11, marginTop: 2 }}>Tip: {pitchReview.tips[0]}</div>}
                  </div>
                )}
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
                  style={{ ...inp, resize: 'vertical', minHeight: 84 }}
                />
              </div>
            </div>

            {/* Row 5: Payout method | Arc wallet address or External URL */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-payout-mode" style={lbl}>Payout method</label>
                <select
                  id="bill-payout-mode"
                  value={payoutMode}
                  onChange={e => setPayoutMode(e.target.value as 'direct' | 'external')}
                  style={inp}
                >
                  <option value="direct">Arc wallet (5% protocol fee)</option>
                  <option value="external">External campaign link (10% manual fee)</option>
                </select>
              </div>

              {payoutMode === 'direct' ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="bill-payout" style={lbl}>Arc wallet address</label>
                    {payoutAddress === '' && connectedAddress && (
                      <button
                        type="button"
                        onClick={() => setPayoutAddress(connectedAddress)}
                        style={{ background: 'none', border: 0, color: '#ea6a32', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0, marginBottom: 6 }}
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
                </div>
              ) : (
                <div>
                  <label htmlFor="bill-ext-url" style={lbl}>Campaign or payment page</label>
                  <input
                    id="bill-ext-url"
                    type="url"
                    value={externalUrl}
                    onChange={e => setExternalUrl(e.target.value)}
                    placeholder="https://gofundme.com/f/..."
                    style={inp}
                    required
                  />
                </div>
              )}
            </div>

            {/* Row 6: Private evidence (optional) | Deadline */}
            <div className={twoCol}>
              <div>
                <label style={lbl}>Private evidence (optional)</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#ffffff',
                      border: '1.5px solid #181715',
                      borderRadius: 8,
                      padding: '9px 12px',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#181715',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Upload size={14} />
                    <span>Choose File</span>
                    <input type="file" accept="image/*" onChange={e => { void handleFileUpload(e) }} style={{ display: 'none' }} />
                  </label>
                  <input
                    id="bill-image"
                    type="url"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onChange={e => setImageUrl(e.target.value)}
                    placeholder={imageUrl.startsWith('data:') ? 'Image attached ✓' : 'No file chosen — or paste https://…'}
                    style={inp}
                  />
                </div>
                <p style={{ fontSize: 11, color: 'var(--mute)', marginTop: 4 }}>
                  PNG, JPEG, or image URL · Compressed on upload.
                </p>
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
                  style={{ width: 15, height: 15, accentColor: '#ea6a32', cursor: 'pointer' }}
                />
                <span>Request priority review</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--ink)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={e => setConsent(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: '#ea6a32', cursor: 'pointer' }}
                />
                <span>I consent to publishing the reviewed bill details on Arc L1.</span>
              </label>
            </div>

            {!isDevBypass && wrongChain && <p style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Switch to Arc Testnet in your wallet.</p>}
            {error && <p style={{ fontSize: 13, color: 'var(--danger)' }}>{error.message.includes('User rejected') ? 'Transaction cancelled.' : 'Transaction failed. Please try again.'}</p>}

            {/* Bottom Actions: Save draft + Submit */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingTop: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSaveDraft}
                style={{
                  background: '#ffffff',
                  color: '#181715',
                  border: '1.5px solid #181715',
                  borderRadius: 10,
                  padding: '11px 18px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '2px 2px 0 #181715',
                }}
              >
                {draftSaved ? 'Draft saved ✓' : 'Save draft'}
              </button>

              <button
                type="submit"
                disabled={!canSubmit || isBusy}
                style={{
                  background: '#ea6a32',
                  color: '#181715',
                  border: '1.5px solid #181715',
                  borderRadius: 10,
                  padding: '11px 20px',
                  fontSize: 14,
                  fontWeight: 700,
                  boxShadow: canSubmit && !isBusy ? '3px 3px 0 #181715' : 'none',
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
                  {uploading ? 'Uploading metadata…' : isConfirming ? 'Confirming on-chain…' : isPending ? 'Confirm in wallet…' : 'Publish to Arc L1 ↗'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
