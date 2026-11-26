import { useState, useEffect, useRef } from 'react'
import { Check, ChevronDown, Loader2, Sparkles, Upload } from 'lucide-react'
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

async function uploadMetadata(data: {
  title: string
  pitch: string
  category: string
  imageUrl: string
  externalUrl?: string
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
  bills?: Bill[]
  loading?: boolean
  initialView?: 'submit' | 'mybills'
}

export function UploadTab({ onUploaded, bills = [], loading = false, initialView = 'submit' }: UploadTabProps) {
  const { isConnected, address: connectedAddress, isDevBypass } = useEffectiveAccount()
  const { createBill, isPending, isConfirming, isSuccess, hash, error, reset, wrongChain } = useCreateBill()

  const [view,          setView]          = useState<'submit' | 'mybills'>(initialView)
  const [devSuccess,    setDevSuccess]    = useState(false)
  const [title,         setTitle]         = useState('')
  const [pitch,         setPitch]         = useState('')
  const [amount,        setAmount]        = useState('')
  const [category,      setCategory]      = useState<typeof CATEGORIES[number]>(CATEGORIES[0])
  const [payoutMode,    setPayoutMode]    = useState<'direct' | 'external'>('direct')
  const [externalUrl,   setExternalUrl]   = useState('')
  const [imageUrl,      setImageUrl]      = useState('')
  const [payoutAddress, setPayoutAddress] = useState('')
  const [showAdvanced,  setShowAdvanced]  = useState(false)
  const [pitchReview,   setPitchReview]   = useState<{ score: number; verdict: string; tips: string[] } | null>(null)
  const [reviewing,     setReviewing]     = useState(false)
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10)
  })
  const [uploading, setUploading] = useState(false)
  const calledRef = useRef(false)

  const parsedAmt = parseFloat(amount)
  const amountValid = !isNaN(parsedAmt) && parsedAmt >= 5
  const payoutIsValid = payoutMode === 'external'
    ? /^https?:\/\/.+/.test(externalUrl.trim())
    : (payoutAddress === '' || /^0x[0-9a-fA-F]{40}$/.test(payoutAddress))

  const canSubmit = Boolean(title.trim() && pitch.trim().length <= 280 && amountValid && deadline && payoutIsValid)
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

      if (isDevBypass) {
        const devBill: Bill = {
          id: BigInt(Date.now()),
          requester: connectedAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
          payoutAddress: payout === '0x0000000000000000000000000000000000000000'
            ? (connectedAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266')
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
    <div style={{ maxWidth: 520, margin: '0 auto 14px', display: 'flex', justifyContent: 'center' }}>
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

  if (!isConnected) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 20px', gap: 24, textAlign: 'center' }}>
      <p style={{ font: '600 20px var(--serif)' }}>Connect your wallet to upload a bill</p>
      <ConnectWalletButton />
    </div>
  )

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

  return (
    <div>
      {viewSwitcher}
      <form onSubmit={e => { void handleSubmit(e) }} style={{ maxWidth: 520, margin: '0 auto' }}>
        <div style={{
          background: 'var(--card)',
          border: '1.5px solid #181715',
          borderRadius: 14,
          overflow: 'hidden',
          boxShadow: '4px 4px 0 #181715',
        }}>
          <div style={{ height: 4, background: '#ea6a32', borderBottom: '1.5px solid #181715' }} />

          <div style={{ padding: '20px 20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ font: '700 22px var(--serif)', letterSpacing: '-0.02em', color: 'var(--ink)' }}>
                Put a bill on GoodBurn
              </h2>
              <p style={{ fontSize: 13, color: 'var(--mute)', marginTop: 2 }}>
                Direct wallet settlement (5% fee) or external donation link (10% manual fee).
              </p>
            </div>

            {/* Payout Mode Toggle */}
            <div>
              <span style={lbl}>Payout method</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[
                  { id: 'direct' as const, title: 'Direct Wallet', sub: '5% protocol fee' },
                  { id: 'external' as const, title: 'No Wallet (Link)', sub: '10% team manual pay' },
                ].map(opt => {
                  const active = payoutMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPayoutMode(opt.id)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1.5px solid #181715',
                        background: active ? '#edd89d' : 'var(--bg)',
                        color: '#181715',
                        textAlign: 'left',
                        cursor: 'pointer',
                        boxShadow: active ? '2px 2px 0 #181715' : 'none',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{opt.title}</div>
                      <div style={{ fontSize: 11, color: '#5c5850', marginTop: 1 }}>{opt.sub}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            {payoutMode === 'external' && (
              <div>
                <label htmlFor="bill-ext-url" style={lbl}>External Donation / Payment Link</label>
                <input
                  id="bill-ext-url"
                  type="url"
                  value={externalUrl}
                  onChange={e => setExternalUrl(e.target.value)}
                  placeholder="https://gofundme.com/f/..."
                  style={inp}
                  required
                />
                <p style={{ fontSize: 11, color: 'var(--mute)', marginTop: 4 }}>
                  GoodBurn team will manually pay this link and post verification proof (10% fee).
                </p>
              </div>
            )}

            {/* Title */}
            <div>
              <label htmlFor="bill-title" style={lbl}>Title</label>
              <input
                id="bill-title"
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Vet bill, rent, electric…"
                maxLength={60}
                style={inp}
                required
              />
            </div>

            {/* Amount + Quick Presets */}
            <div>
              <label htmlFor="bill-amount" style={lbl}>Amount (USDC · min $5)</label>
              <div style={{
                background: 'var(--bg)',
                border: '1.5px solid #181715',
                borderRadius: 10,
                padding: '12px 16px',
              }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, flex: 1 }}>
                    <span style={{ font: '600 24px var(--serif)', color: 'var(--mute)' }}>$</span>
                    <input
                      id="bill-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v) }}
                      placeholder="240"
                      style={{
                        width: '100%',
                        background: 'transparent',
                        border: 'none',
                        font: '700 32px/1.1 var(--serif)',
                        fontVariantNumeric: 'tabular-nums',
                        letterSpacing: '-0.03em',
                        color: 'var(--ink)',
                        outline: 'none',
                      }}
                      required
                    />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#ea6a32' }}>USDC</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {AMOUNT_PRESETS.map(p => {
                    const active = amount === p
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAmount(p)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: 6,
                          fontSize: 12,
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
              </div>
              {amount !== '' && !amountValid && (
                <p style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 4 }}>Minimum bill amount is $5 USDC.</p>
              )}
            </div>

            {/* Category */}
            <div>
              <span style={lbl}>Category</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {CATEGORIES.map(c => {
                  const active = category === c
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: '1.5px solid #181715',
                        background: active ? '#ea6a32' : 'var(--bg)',
                        color: active ? '#181715' : 'var(--ink2)',
                      }}
                    >
                      {c}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Pitch + AI Coach */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label htmlFor="bill-pitch" style={{ ...lbl, marginBottom: 0 }}>Your pitch</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
                rows={2}
                style={{ ...inp, resize: 'none', minHeight: 72 }}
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

            {/* Collapsible Optional Details (Image Upload/URL, Deadline, Custom Payout) */}
            <div style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 10 }}>
              <button
                type="button"
                onClick={() => setShowAdvanced(v => !v)}
                aria-expanded={showAdvanced}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'none',
                  border: 0,
                  padding: '6px 0',
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <span>Optional details (photo upload, deadline, payout wallet)</span>
                <ChevronDown
                  size={16}
                  style={{
                    transform: showAdvanced ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform .18s ease',
                  }}
                />
              </button>

              {showAdvanced && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 10 }}>
                  <div>
                    <label style={lbl}>Upload or paste bill photo</label>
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
                        <span>Upload</span>
                        <input type="file" accept="image/*" onChange={e => { void handleFileUpload(e) }} style={{ display: 'none' }} />
                      </label>
                      <input
                        id="bill-image"
                        type="url"
                        value={imageUrl.startsWith('data:') ? '' : imageUrl}
                        onChange={e => setImageUrl(e.target.value)}
                        placeholder={imageUrl.startsWith('data:') ? 'Compressed image ready ✓' : 'or paste https://…'}
                        style={inp}
                      />
                    </div>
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

                  {payoutMode === 'direct' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label htmlFor="bill-payout" style={lbl}>Payout wallet</label>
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
                        placeholder={connectedAddress ? `Defaults to ${connectedAddress.slice(0, 6)}…${connectedAddress.slice(-4)}` : '0x… EVM wallet'}
                        style={{ ...inp, fontFamily: 'var(--mono)', fontSize: 13, borderColor: payoutAddress && !payoutIsValid ? 'var(--danger)' : '#181715' }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isDevBypass && wrongChain && <p style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Switch to Arc Testnet in your wallet.</p>}
            {error && <p style={{ fontSize: 13, color: 'var(--danger)' }}>{error.message.includes('User rejected') ? 'Transaction cancelled.' : 'Transaction failed. Please try again.'}</p>}

            <button
              type="submit"
              disabled={!canSubmit || isBusy}
              style={{
                background: '#ea6a32',
                color: '#181715',
                border: '1.5px solid #181715',
                borderRadius: 8,
                padding: '14px 0',
                fontSize: 15,
                fontWeight: 700,
                cursor: isBusy || !canSubmit ? 'not-allowed' : 'pointer',
                width: '100%',
                opacity: (!canSubmit || isBusy) ? 0.45 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                boxShadow: '3px 3px 0 #181715',
              }}
            >
              {isBusy && <Loader2 size={16} style={{ animation: 'spin .8s linear infinite' }} />}
              <span>
                {uploading ? 'Uploading metadata…' : isConfirming ? 'Confirming on-chain…' : isPending ? 'Confirm in wallet…' : 'Publish to GoodBurn'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
