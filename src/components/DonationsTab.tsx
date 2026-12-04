import { useState, useMemo } from 'react'
import { BadgeCheck, Clock, CheckCircle2, HandCoins, ExternalLink, Plus, Check, Loader2, Vault, ArrowLeft, ShieldCheck } from 'lucide-react'
import { formatUnits, parseUnits } from 'viem'
import { useReadContract } from 'wagmi'
import type { ActivityItem, Bill } from '../types'
import { txUrl, USDC_DECIMALS, BILLSWIPE_ABI, getBillSwipeAddress, ARC_TESTNET_ID } from '../contract'
import { usePayBill, useDonorVault } from '../hooks/useBillActions'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { externalBillStage } from '../request-status'
import './donations-tab.css'

function TeamProofPill({ billId }: { billId: bigint }) {
  const { data: proof } = useReadContract({
    address: getBillSwipeAddress(ARC_TESTNET_ID),
    abi: BILLSWIPE_ABI,
    functionName: 'manualFulfillmentProof',
    args: [billId],
  })
  const proofStr = typeof proof === 'string' ? proof : ''
  if (!proofStr) return null
  return (
    <a
      href={proofStr}
      target="_blank"
      rel="noreferrer"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        background: 'var(--success-bg)',
        border: '1px solid var(--border-strong)',
        color: '#181715',
        borderRadius: 6,
        padding: '4px 9px',
        fontSize: 11,
        fontWeight: 700,
        textDecoration: 'none',
      }}
    >
      <ShieldCheck size={12} />
      <span>Team Proof</span>
      <ExternalLink size={10} />
    </a>
  )
}

export type DonationStatus = 'onchain_verified' | 'awaiting_bill_payment' | 'paid' | 'pay_later' | 'paid_manually'

export interface ManualDonationRecord {
  id: string
  title: string
  amountUSD: number
  category: string
  note?: string
  timestamp: number
}

interface DonationsTabProps {
  bills: Bill[]
  activity: ActivityItem[]
  onOpenPay?: (bill: Bill) => void
  onOpenVerified?: (bill: Bill, txHash?: string) => void
  onBatchPaid?: (paidBills: Bill[]) => void
  onBackHome?: () => void
}

const MANUAL_STORAGE_KEY = 'billswipe_manual_donations'
const BOOKMARKS_KEY = 'billswipe_bookmarks'

type FilterTab = 'all' | DonationStatus

const STATUS_META: Record<DonationStatus, { label: string; color: string; bg: string }> = {
  onchain_verified: { label: 'On-Chain Verified', color: '#1b5e36', bg: 'var(--success-bg)' },
  awaiting_bill_payment: { label: 'USDC sent · bill payment pending', color: '#9a3412', bg: '#ffedd5' },
  paid:             { label: 'Paid',              color: '#181715', bg: 'var(--accent-subtle)' },
  pay_later:        { label: 'Pay Later',         color: '#181715', bg: '#c4d5e3' },
  paid_manually:    { label: 'Paid Manually',     color: '#181715', bg: '#ebd0cc' },
}

export function DonationsTab({ bills, activity, onOpenPay, onOpenVerified, onBatchPaid, onBackHome }: DonationsTabProps) {
  const { address: donorAddress } = useEffectiveAccount()
  const [filter, setFilter] = useState<FilterTab>('all')
  const [showAddManual, setShowAddManual] = useState(false)
  const [manualTitle, setManualTitle] = useState('')
  const [manualAmount, setManualAmount] = useState('')
  const [manualNote, setManualNote] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)
  const [vaultOpen, setVaultOpen] = useState(false)
  const [vaultAmount, setVaultAmount] = useState('')

  const { payBatch, payBatchFromVault, isPending } = usePayBill()
  const { vaultRaw, deposit, withdraw, isPending: vaultPending } = useDonorVault()
  const billKey = (bill: Bill) => bill.requestId ?? bill.id.toString()
  const vaultUSD = parseFloat(formatUnits(vaultRaw, USDC_DECIMALS))

  const [manualRecords, setManualRecords] = useState<ManualDonationRecord[]>(() => {
    try {
      const raw = localStorage.getItem(MANUAL_STORAGE_KEY)
      return raw ? (JSON.parse(raw) as ManualDonationRecord[]) : []
    } catch {
      return []
    }
  })

  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY)
      return raw ? new Set<string>(JSON.parse(raw) as string[]) : new Set<string>()
    } catch {
      return new Set<string>()
    }
  })

  function saveManual(records: ManualDonationRecord[]) {
    setManualRecords(records)
    try { localStorage.setItem(MANUAL_STORAGE_KEY, JSON.stringify(records)) } catch {}
  }

  function removeBookmarks(ids: string[]) {
    setBookmarkedIds(prev => {
      const next = new Set(prev)
      for (const id of ids) next.delete(id)
      try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(Array.from(next))) } catch {}
      return next
    })
  }

  function handleMarkPaidManually(bill: Bill) {
    const idStr = billKey(bill)
    if (manualRecords.some(r => r.id === idStr)) return
    const next: ManualDonationRecord = {
      id: idStr,
      title: bill.title || `${bill.category || 'Invoice'} #${idStr}`,
      amountUSD: Number(bill.amount) / 1e6,
      category: bill.category || 'Invoice',
      note: 'Marked paid manually',
      timestamp: Math.floor(Date.now() / 1000),
    }
    saveManual([next, ...manualRecords])
    setSelectedIds(prev => {
      const n = new Set(prev)
      n.delete(idStr)
      return n
    })
  }

  function handleAddManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amt = parseFloat(manualAmount)
    if (!manualTitle.trim() || isNaN(amt) || amt <= 0) return
    const next: ManualDonationRecord = {
      id: `manual-${Date.now()}`,
      title: manualTitle.trim(),
      amountUSD: amt,
      category: 'Manual',
      note: manualNote.trim() || 'Offline / manual transfer',
      timestamp: Math.floor(Date.now() / 1000),
    }
    saveManual([next, ...manualRecords])
    setManualTitle('')
    setManualAmount('')
    setManualNote('')
    setShowAddManual(false)
  }

  const items = useMemo(() => {
    const list: {
      key: string
      billId?: string
      title: string
      amountUSD: number
      remainingRaw?: bigint
      status: DonationStatus
      subtitle: string
      txHash?: string
      rawBill?: Bill
    }[] = []

    const manualIds = new Set(manualRecords.map(m => m.id))

    for (const act of activity ?? []) {
      if (!donorAddress || act.payer.toLowerCase() !== donorAddress.toLowerCase()) continue
      const idStr = act.billId.toString()
      const matchedBill = (bills ?? []).find(b => !b.contractAddress && b.id?.toString() === idStr)
      const status: DonationStatus = act.txHash ? 'onchain_verified' : 'paid'
      list.push({
        key: `act-${idStr}-${act.timestamp.toString()}`,
        billId: idStr,
        title: matchedBill?.title || `Bill #${idStr}`,
        amountUSD: Number(act.amount) / 1e6,
        status,
        subtitle: act.txNote || `Paid by ${act.payer.slice(0, 6)}…${act.payer.slice(-4)}`,
        txHash: act.txHash,
        rawBill: matchedBill,
      })
    }

    for (const b of bills ?? []) {
      if (!b || b.id == null) continue
      const idStr = billKey(b)
      const isDonor = donorAddress && b.paidBy?.toLowerCase() === donorAddress.toLowerCase()
      const externalStage = b.payoutMode === 'external' ? externalBillStage({
        verificationStatus: b.verificationStatus ?? 'pending_review',
        fulfillmentStatus: b.fulfillmentStatus ?? 'awaiting_donor', status: b.status,
      }) : null
      if (isDonor && (externalStage ? externalStage === 'funded' || externalStage === 'paid' : b.status === 'Paid')
        && !list.some(i => i.rawBill && billKey(i.rawBill) === idStr)) {
        list.push({
          key: `paid-${idStr}`,
          billId: idStr,
          title: b.title || `${b.category || 'Bill'} #${idStr}`,
          amountUSD: Number(b.amount) / 1e6,
          status: externalStage === 'funded' ? 'awaiting_bill_payment' : 'paid',
          subtitle: externalStage === 'funded' ? 'USDC received by treasury; external bill payment is pending'
            : externalStage === 'paid' ? 'External bill paid; team receipt added'
            : b.txNote || 'Settled in USDC',
          txHash: b.txHash,
          rawBill: b,
        })
      } else if (b.status === 'Open' && bookmarkedIds.has(idStr) && !manualIds.has(idStr)) {
        const remainingRaw = b.amount > b.funded ? b.amount - b.funded : b.amount
        list.push({
          key: `later-${idStr}`,
          billId: idStr,
          title: b.title || `${b.category || 'Bill'} #${idStr}`,
          amountUSD: Number(remainingRaw) / 1e6,
          remainingRaw,
          status: 'pay_later',
          subtitle: `${b.category || 'Invoice'} · Starred to pay later`,
          rawBill: b,
        })
      }
    }

    for (const m of manualRecords) {
      list.push({
        key: `manual-${m.id}`,
        title: m.title,
        amountUSD: m.amountUSD,
        status: 'paid_manually',
        subtitle: m.note || 'Paid manually',
      })
    }

    return list
  }, [activity, bills, bookmarkedIds, manualRecords, donorAddress])

  const payLaterItems = useMemo(() => items.filter(i => i.status === 'pay_later' && i.rawBill), [items])
  const filtered = filter === 'all' ? items : items.filter(i => i.status === filter)

  const selectedBills = useMemo(
    () => payLaterItems.filter(i => i.billId && selectedIds.has(i.billId) && !i.rawBill?.contractAddress),
    [payLaterItems, selectedIds],
  )
  const selectedTotalUSD = useMemo(
    () => selectedBills.reduce((sum, i) => sum + i.amountUSD, 0),
    [selectedBills],
  )

  function toggleSelect(billId: string) {
    setBatchError(null)
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(billId)) next.delete(billId)
      else next.add(billId)
      return next
    })
  }

  function toggleSelectAll() {
    setBatchError(null)
    const batchable = payLaterItems.filter(i => !i.rawBill?.contractAddress)
    if (selectedBills.length === batchable.length && batchable.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(batchable.map(i => i.billId!).filter(Boolean)))
    }
  }

  async function handleBatchPay(useVault = false) {
    if (selectedBills.length === 0) return
    setBatchError(null)
    setBatchProgress({ done: 0, total: selectedBills.length })
    try {
      const batchItems = selectedBills.map(i => ({
        billId: i.rawBill!.id,
        remainingRaw: i.remainingRaw ?? i.rawBill!.amount,
      }))
      if (useVault) {
        await payBatchFromVault(batchItems, 'Batch settled from GoodBurn Vault', (done, total) => setBatchProgress({ done, total }))
      } else {
        await payBatch(batchItems, 'Batch settled from Starred queue', (done, total) => setBatchProgress({ done, total }))
      }
      const paidIds = selectedBills.map(i => i.billId!).filter(Boolean)
      removeBookmarks(paidIds)
      setSelectedIds(new Set())
      onBatchPaid?.(selectedBills.map(i => i.rawBill!))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setBatchError(
        msg.includes('User rejected')
          ? 'Batch payment cancelled.'
          : msg.includes('ConnectorNotConnected')
            ? 'Connect a real wallet to execute on-chain batch payment.'
            : 'Batch payment failed. Check USDC balance and try again.',
      )
    } finally {
      setBatchProgress(null)
    }
  }

  const counts = useMemo(() => ({
    all: items.length,
    onchain_verified: items.filter(i => i.status === 'onchain_verified').length,
    awaiting_bill_payment: items.filter(i => i.status === 'awaiting_bill_payment').length,
    paid: items.filter(i => i.status === 'paid').length,
    pay_later: items.filter(i => i.status === 'pay_later').length,
    paid_manually: items.filter(i => i.status === 'paid_manually').length,
  }), [items])

  return (
    <div className="donations-ledger" style={{ maxWidth: 480, margin: '0 auto', width: '100%', paddingBottom: selectedBills.length > 0 ? 86 : 24 }}>
      {/* Header */}
      <div className="donations-ledger__header" style={{ marginBottom: 14 }}>
        <div className="donations-ledger__heading" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to home"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-sm)',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--text-primary)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <ArrowLeft size={13} strokeWidth={2.5} />
              <span>Home</span>
            </button>
          )}
          <div className="donations-ledger__title-group">
            <h2 className="donations-ledger__title" style={{ font: '700 var(--text-h1)/1.15 var(--font-body)', color: 'var(--ink)' }}>Donations Ledger</h2>
            <p className="donations-ledger__subtitle" style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
              Batch-pay starred bills or track receipts
            </p>
          </div>
        </div>
        <button
          className="donations-ledger__manual-button"
          type="button"
          onClick={() => setShowAddManual(v => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: 'var(--primary)',
            color: 'var(--on-primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-sm)',
            borderRadius: 6,
            padding: '8px 13px',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Plus size={14} strokeWidth={2.5} />
          <span>Log Manual</span>
        </button>
      </div>

      {/* GoodBurn Donor Vault Card */}
      <div className="donations-ledger__vault" style={{
        background: 'var(--accent-subtle)',
        border: '1px solid var(--border-strong)',
        borderRadius: 12,
        padding: '12px 14px',
        marginBottom: 14,
        boxShadow: 'var(--shadow-sm)',
        color: 'var(--text-primary)',
      }}>
        <div className="donations-ledger__vault-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Vault size={18} strokeWidth={2.2} />
            <div>
              <div className="donations-ledger__vault-label" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>GoodBurn Vault</div>
              <div className="donations-ledger__vault-amount" style={{ font: '700 var(--text-amount)/1.15 var(--font-body)', fontVariantNumeric: 'tabular-nums' }}>
                ${vaultUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVaultOpen(v => !v)}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: 6,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {vaultOpen ? 'Close' : 'Deposit / Withdraw'}
          </button>
        </div>

        {vaultOpen && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(24,23,21,0.2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['50', '100', '500'].map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setVaultAmount(preset)}
                  style={{
                    background: vaultAmount === preset ? 'var(--primary)' : '#ffffff',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    padding: '4px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  +${preset}
                </button>
              ))}
              {vaultUSD > 0 && (
                <button
                  type="button"
                  onClick={() => setVaultAmount(vaultUSD.toString())}
                  style={{
                    background: '#c4d5e3',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    padding: '4px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Max
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="number"
                value={vaultAmount}
                onChange={e => setVaultAmount(e.target.value)}
                placeholder="Amount USDC"
                style={{
                  flex: 1,
                  background: '#ffffff',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '7px 10px',
                  fontSize: 13,
                  color: '#181715',
                  outline: 'none',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <button
                type="button"
                disabled={vaultPending || !vaultAmount || parseFloat(vaultAmount) <= 0}
                onClick={() => { void deposit(vaultAmount).then(() => setVaultAmount('')) }}
                style={{
                  background: 'var(--primary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Deposit
              </button>
              <button
                type="button"
                disabled={vaultPending || !vaultAmount || parseFloat(vaultAmount) <= 0}
                onClick={() => { void withdraw(vaultAmount).then(() => setVaultAmount('')) }}
                style={{
                  background: '#ffffff',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Withdraw
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Manual Donation Form */}
      {showAddManual && (
        <form
          onSubmit={handleAddManualSubmit}
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 12,
            padding: 14,
            marginBottom: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Record manual payment</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
            <input
              type="text"
              value={manualTitle}
              onChange={e => setManualTitle(e.target.value)}
              placeholder="Bill or recipient name"
              required
              style={{
                background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 8,
                padding: '9px 12px', color: 'var(--ink)', fontSize: 13, outline: 'none',
              }}
            />
            <input
              type="number"
              step="0.01"
              value={manualAmount}
              onChange={e => setManualAmount(e.target.value)}
              placeholder="$ USDC"
              required
              style={{
                background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 8,
                padding: '9px 12px', color: 'var(--ink)', fontSize: 13, outline: 'none', fontVariantNumeric: 'tabular-nums',
              }}
            />
          </div>
          <input
            type="text"
            value={manualNote}
            onChange={e => setManualNote(e.target.value)}
            placeholder="Note or reference (optional)"
            style={{
              background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 8,
              padding: '9px 12px', color: 'var(--ink)', fontSize: 13, outline: 'none',
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setShowAddManual(false)}
              style={{ background: 'transparent', border: '1px solid var(--line)', color: 'var(--mute)', borderRadius: 6, padding: '7px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{ background: 'var(--primary)', border: '1px solid var(--border-strong)', color: '#181715', borderRadius: 6, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: 'var(--shadow-sm)' }}
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Filter Pills */}
      <div className="donations-ledger__filters scrollbar-none" role="tablist" aria-label="Filter donations" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 10, marginBottom: 4 }}>
        {[
          { id: 'all' as FilterTab,              label: `All (${counts.all})` },
          { id: 'pay_later' as FilterTab,        label: `Starred / Pay Later (${counts.pay_later})` },
          { id: 'onchain_verified' as FilterTab, label: `On-Chain Verified (${counts.onchain_verified})` },
          { id: 'awaiting_bill_payment' as FilterTab, label: `Bill Payout Pending (${counts.awaiting_bill_payment})` },
          { id: 'paid' as FilterTab,             label: `Paid (${counts.paid})` },
          { id: 'paid_manually' as FilterTab,    label: `Paid Manually (${counts.paid_manually})` },
        ].map(t => {
          const active = filter === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(t.id)}
              style={{
                padding: '7px 13px',
                borderRadius: 6,
                border: '1px solid var(--border-strong)',
                background: active ? 'var(--primary)' : 'var(--card)',
                color: active ? 'var(--on-primary)' : 'var(--ink)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: active ? 'var(--shadow-sm)' : 'none',
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Select All Bar for Starred / Pay Later Bills */}
      {payLaterItems.length > 0 && (filter === 'all' || filter === 'pay_later') && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg2)',
          border: '1px solid var(--border-strong)',
          borderRadius: 8,
          padding: '8px 12px',
          marginBottom: 10,
        }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
            {selectedBills.length > 0
              ? `${selectedBills.length} starred selected`
              : `${payLaterItems.length} starred bill${payLaterItems.length > 1 ? 's' : ''} ready to batch pay`}
          </span>
          <button
            type="button"
            onClick={toggleSelectAll}
            style={{
              background: '#ffffff',
              border: '1px solid var(--border-strong)',
              color: '#181715',
              borderRadius: 5,
              padding: '4px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {selectedBills.length === payLaterItems.length ? 'Clear all' : 'Select all'}
          </button>
        </div>
      )}

      {batchError && (
        <div style={{
          background: 'var(--danger-dim)',
          border: '1.5px solid var(--danger)',
          color: 'var(--danger)',
          borderRadius: 8,
          padding: '9px 12px',
          fontSize: 12.5,
          fontWeight: 600,
          marginBottom: 10,
        }}>
          {batchError}
        </div>
      )}

      {/* Donation List */}
      {filtered.length === 0 ? (
        <div className="donations-ledger__empty" style={{
          background: 'var(--card)',
          border: '1px solid var(--border-strong)',
          borderRadius: 12,
          padding: '36px 20px',
          textAlign: 'center',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <p style={{ font: '600 16px var(--sans)', color: 'var(--ink)' }}>No donations in this status yet</p>
          <p style={{ fontSize: 12.5, color: 'var(--mute)', marginTop: 4 }}>
            Star a bill on the Deck for Pay Later, settle on-chain, or log a manual payment.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(item => {
            const meta = STATUS_META[item.status]
            const isSelectable = item.status === 'pay_later' && Boolean(item.billId) && !item.rawBill?.contractAddress
            const isChecked = isSelectable && selectedIds.has(item.billId!)
            return (
              <div
                key={item.key}
                style={{
                  background: 'var(--card)',
                  border: isChecked ? '2px solid #ea6a32' : '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: '14px 16px',
                  boxShadow: isChecked ? '3px 3px 0 #ea6a32' : 'var(--shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  {isSelectable && (
                    <button
                      type="button"
                      onClick={() => toggleSelect(item.billId!)}
                      aria-label={isChecked ? `Unselect ${item.title}` : `Select ${item.title}`}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 5,
                        border: '1px solid var(--border-strong)',
                        background: isChecked ? 'var(--primary)' : '#ffffff',
                        color: '#181715',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      {isChecked && <Check size={14} strokeWidth={3} />}
                    </button>
                  )}

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ font: '600 15px/1.25 var(--sans)', color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--mute)', marginTop: 3 }}>
                      {item.subtitle}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ font: '600 1rem/1.3 var(--font-body)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
                      ${item.amountUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--mute)', fontWeight: 600 }}>USDC</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: meta.bg,
                    color: meta.color,
                    border: '1px solid var(--border-strong)',
                    borderRadius: 99,
                    padding: '3px 10px',
                    fontSize: 11,
                    fontWeight: 700,
                  }}>
                    {item.status === 'onchain_verified' && <BadgeCheck size={13} />}
                    {item.status === 'awaiting_bill_payment' && <Clock size={13} />}
                    {item.status === 'paid' && <CheckCircle2 size={13} />}
                    {item.status === 'pay_later' && <Clock size={13} />}
                    {item.status === 'paid_manually' && <HandCoins size={13} />}
                    <span>{meta.label}</span>
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {item.rawBill?.payoutMode === 'external' && item.status === 'paid' && item.rawBill.fulfillmentProof && (
                      /^https?:\/\//i.test(item.rawBill.fulfillmentProof)
                        ? <a href={item.rawBill.fulfillmentProof} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, fontWeight: 700 }}>Bill receipt ↗</a>
                        : <span style={{ fontSize: 11.5 }}>Receipt: {item.rawBill.fulfillmentProof}</span>
                    )}
                    {item.rawBill?.id != null && !item.rawBill.contractAddress && <TeamProofPill billId={item.rawBill.id} />}
                    {item.status === 'onchain_verified' && item.rawBill && onOpenVerified && (
                      <button
                        type="button"
                        onClick={() => onOpenVerified(item.rawBill!, item.txHash)}
                        style={{
                          background: 'var(--success-bg)', border: '1px solid var(--border-strong)', color: '#181715',
                          borderRadius: 6, padding: '5px 11px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                        }}
                      >
                        Certificate
                      </button>
                    )}

                    {item.txHash && (
                      <a
                        href={txUrl(item.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          color: 'var(--ink)', fontSize: 11.5, fontWeight: 600, textDecoration: 'underline',
                        }}
                      >
                        <span>Explorer</span>
                        <ExternalLink size={11} />
                      </a>
                    )}

                    {item.status === 'pay_later' && item.rawBill && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleMarkPaidManually(item.rawBill!)}
                          style={{
                            background: 'var(--bg2)', border: '1px solid var(--border-strong)', color: 'var(--ink)',
                            borderRadius: 6, padding: '5px 10px', fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                          }}
                        >
                          Paid Manually
                        </button>
                        {onOpenPay && (
                          <button
                            type="button"
                            onClick={() => onOpenPay(item.rawBill!)}
                            style={{
                              background: 'var(--primary)', border: '1px solid var(--border-strong)', color: '#181715',
                              borderRadius: 6, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                              boxShadow: 'var(--shadow-sm)',
                            }}
                          >
                            Pay Now
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Sticky Batch Pay Bar */}
      {selectedBills.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(66px + env(safe-area-inset-bottom, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(calc(100vw - 24px), 440px)',
            zIndex: 35,
            background: '#ffffff',
            border: '1px solid var(--border-strong)',
            borderRadius: 12,
            padding: '10px 14px',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#181715' }}>
              {selectedBills.length} bill{selectedBills.length > 1 ? 's' : ''} selected
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'var(--primary)' }}>
              ${selectedTotalUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {vaultRaw >= parseUnits(selectedTotalUSD.toFixed(6), USDC_DECIMALS) && selectedTotalUSD > 0 && (
              <button
                type="button"
                disabled={isPending || batchProgress !== null}
                onClick={() => { void handleBatchPay(true) }}
                style={{
                  background: 'var(--success-bg)',
                  color: '#181715',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '10px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: isPending || batchProgress ? 'not-allowed' : 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                Use Vault
              </button>
            )}
            <button
              type="button"
              disabled={isPending || batchProgress !== null}
              onClick={() => { void handleBatchPay(false) }}
              style={{
                background: 'var(--primary)',
                color: '#181715',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                padding: '10px 16px',
                fontSize: 13,
                fontWeight: 800,
                cursor: isPending || batchProgress ? 'not-allowed' : 'pointer',
                boxShadow: 'var(--shadow-sm)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {batchProgress ? (
                <>
                  <Loader2 size={14} style={{ animation: 'spin .8s linear infinite' }} />
                  <span>Paying {batchProgress.done}/{batchProgress.total}…</span>
                </>
              ) : (
                <span>Pay Selected</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
