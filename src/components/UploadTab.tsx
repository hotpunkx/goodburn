import './request-form.css'
import { useState, useEffect, useRef } from 'react'
import { Check, Loader2, ArrowLeft, Eye, ShieldCheck } from 'lucide-react'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { ConnectWalletButton } from './ConnectWalletButton'
import { MyBillsTab } from './MyBillsTab'
import { useCreateBill } from '../hooks/useBillActions'
import { usePublicClient, useSignMessage } from 'wagmi'
import { buildBaseVerifySiweMessage, verifySocialAccountWithWorker, type BaseVerifyProvider } from '../services/baseVerify'
import { linkCreatedRequest, type CreatedReceipt } from '../request-link'
import { resolveSubmissionPolicy } from '../request-submission-policy'
import { readTrackedRequests, saveTrackedRequest } from '../request-status'
import type { Bill } from '../types'
import { CATEGORIES } from '../types'
import { REQUEST_PRESETS } from '../data/requestPresets'
import { parseUnits } from 'viem'
import { ARC_TESTNET_ID, BASE_MAINNET_ID, getGoodBurnAddress, isArcChain, txUrl, USDC_ADDRESS_BY_CHAIN, USDC_DECIMALS } from '../contract'
import { FALLBACK_TOKENIZED_STOCKS } from '../services/tokenizedStocks'
import { StockLogo } from './StockLogo'

const today = new Date().toISOString().slice(0, 10)
const APPLICANT_TYPES = ['Individual', 'Nonprofit', 'Volunteer group', 'Startup / Builder'] as const
const TEST_BILLS = [
  { category: 'Rent', title: 'Rent balance', use: 'Cover the remaining balance on this month’s rent.' },
  { category: 'Medical', title: 'Prescription copay', use: 'Cover the copay for a routine prescription refill.' },
  { category: 'Groceries', title: 'Pantry staples', use: 'Buy rice, vegetables and other pantry staples.' },
  { category: 'Utilities', title: 'Electricity balance', use: 'Cover the remaining balance on a household electricity bill.' },
  { category: 'Education', title: 'School supplies', use: 'Buy notebooks and supplies for a classroom.' },
] as const
const APPLICATION_STEPS = ['Settlement method', 'Applicant details', 'Bill details', 'Settlement details', 'Review & submit'] as const
const DRAFT_STORAGE_KEY = 'goodburn-bill-draft-v1'

async function uploadMetadata(data: {
  title: string
  pitch: string
  category: string
  imageUrl: string
  coverText?: string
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
  const { isConnected, address: connectedAddress, chainId: walletChainId, isDevBypass } = useEffectiveAccount()
  const { createBill, isPending, isConfirming, hash, error, reset, wrongChain } = useCreateBill()
  const activeChainId = isArcChain(walletChainId) ? walletChainId : BASE_MAINNET_ID
  const publicClient = usePublicClient({ chainId: activeChainId })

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
  const [applicationStep, setApplicationStep] = useState(0)
  const [methodSelected, setMethodSelected] = useState(false)
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)
  const [payoutMode,    setPayoutMode]    = useState<'direct' | 'external'>('direct')
  const [externalUrl,   setExternalUrl]   = useState('')
  const [imageUrl,      setImageUrl]      = useState('')
  const [selectedPreset, setSelectedPreset] = useState('')
  const [coverText,     setCoverText]     = useState('')
  const [mediaUploading, setMediaUploading] = useState(false)
  const [mediaError, setMediaError] = useState('')
  const [payoutAddress, setPayoutAddress] = useState('')
  const [payoutPreference, setPayoutPreference] = useState<'any' | 'chosen'>('any')
  const [preferredAsset, setPreferredAsset] = useState<string>('USDC')
  const [urgent,        setUrgent]        = useState(false)
  const [consent,       setConsent]       = useState(false)
  const [draftSaved,    setDraftSaved]    = useState(false)
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10)
  })
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null)
  const { signMessageAsync } = useSignMessage()
  const [verifyProvider, setVerifyProvider] = useState<BaseVerifyProvider>('x')
  const [verifyTokenHash, setVerifyTokenHash] = useState<string | null>(null)
  const [verifyStatus, setVerifyStatus] = useState<'idle' | 'signing' | 'verified' | 'error'>('idle')
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null)

  async function handleBaseVerify() {
    if (!connectedAddress) {
      setVerifyStatus('error')
      setVerifyMsg('Connect your Base wallet first to sign a Base Verify check.')
      return
    }
    setVerifyStatus('signing')
    setVerifyMsg(null)
    try {
      const msg = buildBaseVerifySiweMessage({
        address: connectedAddress,
        provider: verifyProvider,
        action: 'submit_bill',
        chainId: publicClient?.chain.id ?? ARC_TESTNET_ID,
      })
      const sig = await signMessageAsync({ message: msg })
      const res = await verifySocialAccountWithWorker({
        address: connectedAddress,
        provider: verifyProvider,
        message: msg,
        signature: sig,
        traits: verifyProvider === 'x' ? 'verified:true' : 'active',
      })
      if (res.verified) {
        setVerifyTokenHash(res.tokenHash ?? 'verified')
        setVerifyStatus('verified')
        setVerifyMsg(`Verified via Base Verify (${verifyProvider})`)
      } else {
        setVerifyStatus('error')
        setVerifyMsg(res.redirectUrl ? `${res.error} — verify at ${res.redirectUrl}` : (res.error || 'Verification did not pass'))
      }
    } catch (err) {
      setVerifyStatus('error')
      setVerifyMsg(err instanceof Error ? err.message : 'Base Verify signing cancelled')
    }
  }
  const calledRef = useRef(false)
  const requestDraftRef = useRef<{ key: string; id: string; token?: string } | null>(null)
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
      if (draft.payoutMode === 'direct' || draft.payoutMode === 'external') {
        setPayoutMode(draft.payoutMode)
        setMethodSelected(draft.methodSelected !== false)
        if (typeof draft.applicationStep === 'number' && Number.isInteger(draft.applicationStep) && draft.applicationStep >= 0 && draft.applicationStep < APPLICATION_STEPS.length) {
          setApplicationStep(draft.applicationStep)
        }
      }
      if (typeof draft.externalUrl === 'string') setExternalUrl(draft.externalUrl)
      if (typeof draft.payoutAddress === 'string') setPayoutAddress(draft.payoutAddress)
      if (typeof draft.deadline === 'string' && draft.deadline) setDeadline(draft.deadline)
      if (typeof draft.urgent === 'boolean') setUrgent(draft.urgent)
    } catch { /* ignore invalid draft */ }
  }, [])

  function handleSaveDraft() {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        applicationStep,
        methodSelected,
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
    if (isBusy || pendingLinkRef.current) return
    setView('submit')
    setApplicationStep(0)
    setMethodSelected(false)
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
    setConsent(false)
    const d = new Date(); d.setDate(d.getDate() + 30); setDeadline(d.toISOString().slice(0, 10))
    try { localStorage.removeItem(DRAFT_STORAGE_KEY) } catch { /* ignore */ }
  }

  const parsedAmt = parseFloat(amount)
  const amountValid = !isNaN(parsedAmt) && parsedAmt >= 5
  const payoutIsValid = payoutMode === 'external'
    ? Boolean(organization.trim()) && /^https?:\/\/.+/.test(externalUrl.trim())
    : (payoutAddress === '' || /^0x[0-9a-fA-F]{40}$/.test(payoutAddress))

  const submissionPolicy = resolveSubmissionPolicy({ payoutMode, isConnected, isDevBypass })
  const canSubmit = Boolean(methodSelected && (!contactEmail || /^[^\s@]+@[^\s@]+$/.test(contactEmail)) && title.trim() && pitch.trim() && pitch.trim().length <= 280 && amountValid && deadline && payoutIsValid && consent && submissionPolicy.canSubmit)
  const isBusy = uploading || mediaUploading || isPending || isConfirming

  const isTestnet = false

  function autofillTestBill() {
    if (!isTestnet || isBusy || pendingLinkRef.current) return

    const candidates = TEST_BILLS.filter(bill => title !== `[TEST] ${bill.title}`)
    const sample = candidates[Math.floor(Math.random() * candidates.length)]
    const reference = crypto.randomUUID().slice(0, 8)
    const testAmount = 5 + Math.floor(Math.random() * 26)
    const due = new Date()
    due.setDate(due.getDate() + 7 + Math.floor(Math.random() * 24))

    setApplicantType('Individual')
    setOrganization(`Test Applicant ${reference}`)
    setContactEmail(`test-${reference}@example.com`)
    setTitle(`[TEST] ${sample.title}`)
    setPitch(`Base Sepolia sample request for ${testAmount} USDC. ${sample.use}`)
    setFundsUse(sample.use)
    setCategory(sample.category)
    setAmount(String(testAmount))
    setDeadline(due.toISOString().slice(0, 10))
    setPayoutAddress(payoutMode === 'direct' ? connectedAddress ?? '' : '')
    setExternalUrl(payoutMode === 'external' ? `https://example.com/test-bills/${reference}` : '')
    setImageUrl('')
    setUrgent(Math.random() < 0.25)
    setConsent(false)
    setMediaError('')
    setSubmitError(null)
  }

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

  function goToApplicationStep(step: number) {
    if (isBusy || pendingLinkRef.current) return
    setApplicationStep(step)
    setSubmitError(null)
    requestAnimationFrame(() => stepHeadingRef.current?.focus())
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (applicationStep < APPLICATION_STEPS.length - 1) {
      const validStep = applicationStep === 0 ? methodSelected
        : applicationStep === 2 ? Boolean(title.trim() && pitch.trim() && amountValid && deadline)
        : applicationStep === 3 ? payoutIsValid : true
      if (validStep) {
        setSubmitError(null)
        goToApplicationStep(applicationStep + 1)
      } else {
        setSubmitError(applicationStep === 3
          ? 'Enter the required settlement details.'
          : 'Enter a title, a short pitch, a deadline and at least 5 USDC.')
      }
      return
    }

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

      const chosenStock = preferredAsset === 'USDC'
        ? null
        : FALLBACK_TOKENIZED_STOCKS.find(s => s.contract_address.toLowerCase() === preferredAsset.toLowerCase()) ?? null
      const preferredTokenAddress = payoutPreference === 'chosen'
        ? (preferredAsset === 'USDC' ? USDC_ADDRESS_BY_CHAIN[BASE_MAINNET_ID] : chosenStock?.contract_address)
        : undefined
      const preferredTokenSymbol = payoutPreference === 'chosen'
        ? (preferredAsset === 'USDC' ? 'USDC' : chosenStock?.symbol)
        : undefined

      const requestBody = {
        chainId: isArcChain(publicClient?.chain.id) ? publicClient.chain.id : ARC_TESTNET_ID,
        requesterAddress: connectedAddress ?? (payoutMode === 'external' ? 'external-requester' : ''),
        payoutAddress: payout === '0x0000000000000000000000000000000000000000'
          ? (payoutMode === 'external' ? payout : connectedAddress ?? payout)
          : payout,
        payoutMode,
        payoutPreference: payoutMode === 'direct' ? payoutPreference : 'chosen',
        preferredPayoutToken: payoutMode === 'direct' ? preferredTokenAddress : undefined,
        preferredPayoutSymbol: payoutMode === 'direct' ? preferredTokenSymbol : undefined,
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
        verifyProvider: verifyStatus === 'verified' ? verifyProvider : undefined,
        verifyTokenHash: verifyTokenHash || undefined,
        verifyTraits: verifyStatus === 'verified' ? `${verifyProvider}:verified` : undefined,
      }
      const requestKey = JSON.stringify(requestBody)

      // Reuse the same draft (and confirmed transaction) when a wallet or API retry is needed.
      let requestId = requestDraftRef.current?.key === requestKey ? requestDraftRef.current.id : ''
      if (!requestId) {
        try {
          const response = await fetch('/api/requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: requestKey,
          })
          if (response.ok) {
            const payload = await response.json() as { id?: string; trackingToken?: string }
            if (payload.id) {
              requestId = payload.id
              requestDraftRef.current = { key: requestKey, id: requestId, token: payload.trackingToken }
            }
          }
        } catch {
          // Backend API unavailable; proceed with direct onchain Base publish
        }
        if (!requestId) {
          requestId = `local-${Date.now()}`
          requestDraftRef.current = { key: requestKey, id: requestId }
        }
      }

      if (submissionPolicy.success === 'pending_review') {
        try { saveTrackedRequest(localStorage, { id: requestId, title: title.trim(), token: requestDraftRef.current?.token }) } catch { /* requester can still copy the reference below */ }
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
        if (!pending.requestId.startsWith('local-')) {
          try {
            await linkCreatedRequest({
              requestId: pending.requestId, txHash: pending.txHash,
              receipt: pending.receipt, requester: connectedAddress!,
              contractAddress: getGoodBurnAddress(pending.chainId),
            })
          } catch {
            // Backend API unavailable; onchain tx is already confirmed
          }
        }
        pendingLinkRef.current = null
        setLinkedRequestId(requestId)
        return
      }

      const uri = await uploadMetadata({
        title,
        pitch,
        category,
        imageUrl,
        coverText: coverText.trim() || undefined,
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
      if (!createdTxHash) return // wallet is switching to Base; keep the draft for retry
      if (!publicClient || !connectedAddress) throw new Error('Base wallet connection is unavailable')
      const receipt = await publicClient.waitForTransactionReceipt({
        hash: createdTxHash,
        pollingInterval: 1_500,
        timeout: 45_000,
      })
      if (receipt.status !== 'success') {
        throw new Error(`Transaction reverted on Base (${createdTxHash})`)
      }
      pendingLinkRef.current = { key: requestKey, requestId, txHash: createdTxHash, receipt, chainId: publicClient.chain.id }
      if (!requestId.startsWith('local-')) {
        try {
          await linkCreatedRequest({
            requestId, txHash: createdTxHash, receipt, requester: connectedAddress,
            contractAddress: getGoodBurnAddress(publicClient.chain.id),
          })
        } catch {
          await new Promise(resolve => setTimeout(resolve, 1500))
          try {
            await linkCreatedRequest({
              requestId, txHash: createdTxHash, receipt, requester: connectedAddress,
              contractAddress: getGoodBurnAddress(publicClient.chain.id),
            })
          } catch {
            // Backend API unavailable; onchain tx is already confirmed
          }
        }
      }
      pendingLinkRef.current = null
      setLinkedRequestId(requestId)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not publish request')
    }
    finally { setUploading(false) }
  }

  const viewSwitcher = (
    <div className="request-form-nav max-w-[520px] lg:max-w-[1040px] mx-auto mb-3.5 flex justify-between items-center flex-wrap gap-2">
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
        <p style={{ color: 'var(--mute)', fontSize: 12 }}>Tracking reference: <code style={{ overflowWrap: 'anywhere' }}>{[requestDraftRef.current.id, requestDraftRef.current.token].filter(Boolean).join('.')}</code>. Save this to check status on another device.</p>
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
        onClick={() => { reset(); setSubmissionSuccess(null); setLinkedRequestId(null); setSubmitError(null); requestDraftRef.current = null; pendingLinkRef.current = null; calledRef.current = false; setTitle(''); setPitch(''); setAmount(''); setExternalUrl(''); setConsent(false); setApplicationStep(0); setMethodSelected(false) }}
        style={{ background: 'var(--primary)', color: 'var(--on-primary)', border: '1px solid var(--border-strong)', boxShadow: 'var(--shadow-sm)', borderRadius: 8, padding: '12px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}
      >
        Submit another
      </button>
    </div>
  )

  const twoCol = isMobileFrame ? 'grid grid-cols-1 gap-4 items-start' : 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start'

  return (
    <div className={isMobileFrame ? 'max-w-[440px] mx-auto' : 'max-w-[520px] lg:max-w-[1040px] mx-auto'}>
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
              Submit a bill or cause for direct USDC settlement on Base.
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

      <form className="request-form" onSubmit={e => { void handleSubmit(e) }}>
        <div style={{
          background: 'var(--card)',
          border: '1px solid var(--border-strong)',
          borderRadius: 14,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-sm)',
        }}>

          <div className="p-4 sm:p-6 flex flex-col gap-5">
            <nav aria-label="Application progress">
              <p className="application-progress-caption">Step {applicationStep + 1} of {APPLICATION_STEPS.length} · {APPLICATION_STEPS[applicationStep]}</p>
              <ol className="application-progress">
                {APPLICATION_STEPS.map((label, index) => (
                  <li key={label} aria-current={index === applicationStep ? 'step' : undefined} data-complete={index < applicationStep}>
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
            </nav>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 ref={stepHeadingRef} tabIndex={-1} className="application-heading">
                  {applicationStep === 0 ? 'Submit a bill' : APPLICATION_STEPS[applicationStep]}
                </h2>
                {isTestnet && applicationStep > 0 && applicationStep < 4 && (
                  <button type="button" onClick={autofillTestBill} disabled={isBusy || Boolean(pendingLinkRef.current)}
                    className="rounded-lg border px-3 text-sm font-semibold disabled:opacity-50"
                    style={{ color: 'var(--ink)', background: 'var(--surface)', borderColor: 'var(--border-strong)' }}>
                    Fill test data
                  </button>
                )}
              </div>
              {applicationStep === 0 && <p className="request-form-hint">Choose how you want this bill to be paid.</p>}
            </div>

            {applicationStep === 0 && (<>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">How should we settle this bill?</legend>
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {([
                  { mode: 'direct', label: 'Direct wallet', fee: '5% fee', detail: 'USDC goes directly to your payout address on Base.' },
                  { mode: 'external', label: 'External bill', fee: '10% fee', detail: 'GoodBurn reviews the bill link and pays the provider after funding arrives. A requester wallet is optional.' },
                ] as const).map(option => (
                  <div className="request-settlement-option" key={option.mode}>
                    <button type="button" aria-pressed={methodSelected && payoutMode === option.mode} onClick={() => { setPayoutMode(option.mode); setMethodSelected(true); setConsent(false) }}>
                      <strong>{option.label}</strong>
                      <span>{option.fee}</span>
                    </button>
                    <details>
                      <summary aria-label={`About ${option.label.toLowerCase()} settlement`}><Eye size={16} aria-hidden="true" /></summary>
                      <p>{option.detail}</p>
                    </details>
                  </div>
                ))}
              </div>
            </fieldset>

            </>)}
            {applicationStep === 1 && (<>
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
              {payoutMode === 'direct' && (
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
              )}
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

            </div>

            </>)}
            {applicationStep === 2 && (<>
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-preset" style={lbl}>Quick preset (optional)</label>
                <select
                  id="bill-preset"
                  value={selectedPreset}
                  onChange={e => {
                    const id = e.target.value
                    setSelectedPreset(id)
                    const preset = REQUEST_PRESETS.find(p => p.id === id)
                    if (!preset) return
                    setTitle(preset.title)
                    setCategory(preset.category)
                    if (!amount || REQUEST_PRESETS.some(p => p.suggestedAmount === amount)) {
                      setAmount(preset.suggestedAmount)
                    }
                    if (!coverText || REQUEST_PRESETS.some(p => p.defaultCoverText === coverText)) {
                      setCoverText(preset.defaultCoverText)
                    }
                    if (!imageUrl || imageUrl.includes('/goodburn/presets/')) {
                      setImageUrl(new URL(preset.defaultImage, window.location.origin).href)
                    }
                    if (preset.group === 'charity' && !organization) {
                      setOrganization(preset.label)
                    }
                  }}
                  style={inp}
                >
                  <option value="">Custom request…</option>
                  <optgroup label="Charity Organizations">
                    {REQUEST_PRESETS.filter(p => p.group === 'charity').map(p => (
                      <option key={p.id} value={p.id}>{p.label} (${p.suggestedAmount})</option>
                    ))}
                  </optgroup>
                  <optgroup label="Gen-Z &amp; Daily Subscriptions / Tools">
                    {REQUEST_PRESETS.filter(p => p.group === 'subscription').map(p => (
                      <option key={p.id} value={p.id}>{p.label} (${p.suggestedAmount}/mo)</option>
                    ))}
                  </optgroup>
                </select>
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
                  placeholder="What needs to be paid, and when is it due?"
                  aria-describedby="bill-pitch-hint"
                  maxLength={280}
                  rows={3}
                  style={{ ...inp, resize: 'vertical', minHeight: 88 }}
                  required
                />

                <p id="bill-pitch-hint" className="request-form-hint">Mention what the funds cover and when they’re needed. Leave out account numbers and contact details.</p>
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

            {/* Row 6: Private evidence (optional) | Deadline */}
            <div className={twoCol}>
              <div>
                <label htmlFor="bill-image" style={lbl}>Public request image (optional)</label>
                <div className="request-image-inputs">
                  <input className="request-file-input" aria-label="Upload request image" type="file"
                    accept="image/png,image/jpeg,image/webp" disabled={isBusy || mediaUploading}
                    onChange={e => { void handleFileUpload(e) }} />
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
                  PNG, JPEG, or WebP up to 5 MB, or pick a preset for a premade cover.
                </p>
                {imageUrl && (
                  <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src={imageUrl}
                      alt="Selected cover preview"
                      style={{ width: 72, height: 34, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      style={{ background: 'none', border: 0, color: 'var(--mute)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}
                    >
                      Remove image (use text cover)
                    </button>
                  </div>
                )}
                {!imageUrl && (
                  <div style={{ marginTop: 10 }}>
                    <label htmlFor="bill-cover-text" style={lbl}>Card preview text (when no media)</label>
                    <input
                      id="bill-cover-text"
                      type="text"
                      maxLength={120}
                      value={coverText}
                      disabled={isBusy}
                      onChange={e => setCoverText(e.target.value)}
                      placeholder="Short headline shown on the donor swipe card…"
                      style={inp}
                    />
                  </div>
                )}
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

            </>)}
            {applicationStep === 3 && (<>
            {payoutMode === 'direct' ? (
              <section aria-label="Direct wallet settlement">
                <h3 className="request-form-section">Direct wallet settlement</h3>
                <p className="request-form-hint">Funding goes to your payout address on Base.</p>
                <div className={twoCol}>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-x-2">
                      <label htmlFor="bill-payout" style={lbl}>Base payout wallet</label>
                      {connectedAddress && !payoutAddress && (
                        <button type="button" className="text-xs font-semibold" style={{ color: 'var(--primary)' }}
                          onClick={() => setPayoutAddress(connectedAddress)}>Fill my wallet</button>
                      )}
                    </div>
                    <input id="bill-payout" value={payoutAddress} onChange={event => setPayoutAddress(event.target.value)}
                      placeholder={connectedAddress ? `Defaults to ${connectedAddress.slice(0, 6)}…${connectedAddress.slice(-4)}` : '0x…'}
                      style={{ ...inp, borderColor: payoutAddress && !payoutIsValid ? 'var(--danger)' : undefined }} />
                  </div>
                  <div>
                    <label style={lbl}>Receive donation as</label>
                    <div className="flex gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => setPayoutPreference('any')}
                        style={{
                          flex: 1, padding: '8px 10px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                          border: payoutPreference === 'any' ? '1.5px solid var(--primary)' : '1px solid var(--line)',
                          background: payoutPreference === 'any' ? 'var(--primary)' : 'var(--s1)',
                          color: payoutPreference === 'any' ? 'var(--on-primary)' : 'var(--ink)',
                        }}
                      >
                        Any (USDC or Stock)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayoutPreference('chosen')}
                        style={{
                          flex: 1, padding: '8px 10px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                          border: payoutPreference === 'chosen' ? '1.5px solid var(--primary)' : '1px solid var(--line)',
                          background: payoutPreference === 'chosen' ? 'var(--primary)' : 'var(--s1)',
                          color: payoutPreference === 'chosen' ? 'var(--on-primary)' : 'var(--ink)',
                        }}
                      >
                        Chosen Asset
                      </button>
                    </div>
                    {payoutPreference === 'chosen' && (
                      <div className="flex items-center gap-2">
                        {preferredAsset !== 'USDC' && (
                          <StockLogo
                            stock={FALLBACK_TOKENIZED_STOCKS.find(s => s.contract_address.toLowerCase() === preferredAsset.toLowerCase())}
                            size={24}
                          />
                        )}
                        <select
                          aria-label="Chosen payout asset"
                          value={preferredAsset}
                          onChange={e => setPreferredAsset(e.target.value)}
                          style={inp}
                        >
                          <option value="USDC">USDC (Auto-swap donor stocks to USDC)</option>
                          {FALLBACK_TOKENIZED_STOCKS.map(s => (
                            <option key={s.contract_address} value={s.contract_address}>
                              {s.symbol} — {s.name} (Auto-swap to {s.symbol})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <p className="request-form-hint" style={{ marginTop: 4 }}>
                      {payoutPreference === 'any'
                        ? 'Accept USDC or any Tokenized Stock directly from donors.'
                        : 'Any donor token/stock auto-trades via 0x into your chosen asset on Base Mainnet.'}
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <section aria-label="External bill settlement">
                <h3 className="request-form-section">External bill settlement</h3>
                <p className="request-form-hint">GoodBurn reviews the link and pays the provider after funding arrives.</p>
                <div className={twoCol}>
                  <div>
                    <label htmlFor="bill-organization-external" style={lbl}>Organization name (required)</label>
                    <input id="bill-organization-external" value={organization} onChange={event => setOrganization(event.target.value)}
                      placeholder="Name of the organization" maxLength={80} style={inp} required />
                  </div>
                  <div>
                    <label htmlFor="bill-ext-url" style={lbl}>External bill link (required)</label>
                    <input id="bill-ext-url" type="url" value={externalUrl} onChange={event => setExternalUrl(event.target.value)}
                      placeholder="https://provider.example/bill" style={inp} required />
                  </div>
                </div>
              </section>
            )}

            </>)}
            {applicationStep === 4 && (<>
            <dl className="application-receipt">
              <div><dt>Applicant</dt><dd>{organization.trim() || applicantType}</dd><button type="button" onClick={() => goToApplicationStep(1)}>Edit applicant</button></div>
              <div><dt>Bill details</dt><dd>{title} · {amount} USDC · Due {deadline}</dd><button type="button" onClick={() => goToApplicationStep(2)}>Edit bill</button></div>
              <div><dt>Settlement</dt><dd>{payoutMode === 'direct' ? (payoutAddress.trim() || connectedAddress || 'Connect your Base wallet') : externalUrl}</dd><button type="button" onClick={() => goToApplicationStep(3)}>Edit settlement</button></div>
              <div><dt>Fee</dt><dd>{payoutMode === 'direct' ? '5% · Direct Wallet' : '10% · External Bill'}</dd></div>
              <div><dt>Visible to donors</dt><dd>Title, category, funding goal, deadline, pitch and public image if attached.</dd></div>
            </dl>
            {/* Base Verify Social Attestation (Sybil Guard) */}
            <div style={{ border: '1px solid var(--line)', borderRadius: 14, padding: '12px 14px', background: 'var(--s2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>
                  <ShieldCheck size={15} /> Base Verify (Sybil-Resistant Trust Badge)
                </span>
                {verifyStatus === 'verified' && (
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: 'var(--ok-dim)', color: 'var(--ok)' }}>
                    Verified ({verifyProvider})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={verifyProvider}
                  onChange={e => setVerifyProvider(e.target.value as BaseVerifyProvider)}
                  style={{ ...inp, width: 'auto', minWidth: 150, padding: '6px 10px', fontSize: 12 }}
                >
                  <option value="x">X (Twitter) Account</option>
                  <option value="coinbase_one">Coinbase One</option>
                  <option value="coinbase">Coinbase Account</option>
                </select>
                <button
                  type="button"
                  onClick={() => { void handleBaseVerify() }}
                  disabled={verifyStatus === 'signing'}
                  style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid var(--primary)', background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  {verifyStatus === 'signing' ? 'Signing SIWE…' : verifyStatus === 'verified' ? 'Re-verify Account' : 'Verify Account'}
                </button>
              </div>
              {verifyMsg && (
                <p style={{ fontSize: 11.5, color: verifyStatus === 'verified' ? 'var(--ok)' : 'var(--mute)', margin: 0 }}>
                  {verifyMsg}
                </p>
              )}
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
                <span>I consent to publishing the reviewed bill details on Base.</span>
              </label>
            </div>

            {!isDevBypass && wrongChain && <p style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Switch to Base Mainnet in your wallet.</p>}
            {!submissionPolicy.canSubmit && payoutMode === 'direct' && <p role="alert" style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>Connect your wallet to publish a Direct Wallet bill.</p>}
            {error && <p style={{ fontSize: 13, color: 'var(--danger)' }}>{error.message.includes('User rejected') ? 'Transaction cancelled.' : 'Transaction failed. Please try again.'}</p>}
            {submitError && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{submitError}{pendingLinkRef.current && ' Your transaction is confirmed; retry to link this bill without another wallet payment.'}</p>}

            </>)}
            <div className="application-actions">
              {applicationStep > 0 && <button type="button" className="application-secondary"
                disabled={isBusy || Boolean(pendingLinkRef.current)} onClick={() => goToApplicationStep(applicationStep - 1)}>Back</button>}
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
                disabled={isBusy || (applicationStep === 4 ? !canSubmit : applicationStep === 0 && !methodSelected)}
                style={{
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 10,
                  padding: '11px 20px',
                  fontSize: 14,
                  fontWeight: 700,
                  boxShadow: canSubmit && !isBusy ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  opacity: (applicationStep < 4 ? applicationStep > 0 || methodSelected : canSubmit) && !isBusy ? 1 : 0.45,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                {isBusy && <Loader2 size={15} className="animate-spin" />}
                <span>
                  {applicationStep < 4 ? 'Continue' : uploading ? 'Publishing & linking…' : isConfirming ? 'Confirming on-chain…' : isPending ? 'Confirm in wallet…' : payoutMode === 'external' ? 'Submit for review' : 'Publish to Base'}
                </span>
              </button>
            </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
