import { useState, useMemo } from 'react'
import { BadgeCheck, Clock, CheckCircle2, HandCoins, ExternalLink, Plus, Check, Loader2, Vault, ArrowLeft, ShieldCheck } from 'lucide-react'
import { formatUnits, parseUnits } from 'viem'
import { useReadContract } from 'wagmi'
import type { ActivityItem, Bill, LeaderEntry } from '../types'
import { LeaderboardTab } from './LeaderboardTab'
import { txUrl, USDC_DECIMALS, GOODBURN_ABI, getGoodBurnAddress, BASE_MAINNET_ID } from '../contract'
import { usePayBill, useDonorVault } from '../hooks/useBillActions'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { externalBillStage } from '../request-status'
import './donations-tab.css'

function TeamProofPill({ billId }: { billId: bigint }) {
  const { data: proof } = useReadContract({
    address: getGoodBurnAddress(BASE_MAINNET_ID),
    abi: GOODBURN_ABI,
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
        color: 'var(--text-primary)',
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
  leaderboard?: LeaderEntry[]
  loading?: boolean
  onOpenPay?: (bill: Bill) => void
  onOpenVerified?: (bill: Bill, txHash?: string) => void
  onBatchPaid?: (paidBills: Bill[]) => void
  onBackHome?: () => void
}

const MANUAL_STORAGE_KEY = 'goodburn_manual_donations'
const BOOKMARKS_KEY = 'goodburn_bookmarks'

type FilterTab = 'all' | DonationStatus

const STATUS_META: Record<DonationStatus, { label: string; color: string; bg: string }> = {
  onchain_verified: { label: 'On-Chain Verified', color: 'var(--success)', bg: 'var(--success-bg)' },
  awaiting_bill_payment: { label: 'USDC sent · bill payment pending', color: 'var(--warning)', bg: 'var(--warning-bg)' },
  paid:             { label: 'Paid',              color: 'var(--text-primary)', bg: 'var(--accent-subtle)' },
  pay_later:        { label: 'Pay Later',         color: 'var(--text-primary)', bg: 'var(--surface-muted)' },
  paid_manually:    { label: 'Paid Manually',     color: 'var(--text-primary)', bg: 'var(--accent-subtle)' },
}

export function DonationsTab({ bills, activity, leaderboard = [], loading = false, onOpenPay, onOpenVerified, onBatchPaid, onBackHome }: DonationsTabProps) {
  const { address: donorAddress } = useEffectiveAccount()
  const [impactView, setImpactView] = useState<'ledger' | 'benefactors'>('ledger')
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
    <div className="donations-ledger" style={{ maxWidth: 1080, margin: '8px auto 0', padding: '0 20px', width: '100%', paddingBottom: selectedBills.length > 0 ? 86 : 24 }}>
      {/* Header */}
      <div className="donations-ledger__header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <div className="donations-ledger__heading" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to home"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--s1)',
                border: '1px solid var(--line)',
                borderRadius: 10,
                width: 32,
                height: 32,
                color: 'var(--ink)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <ArrowLeft size={14} strokeWidth={2.2} />
            </button>
          )}
          <h2 style={{ font: '700 20px var(--serif)', color: 'var(--ink)', margin: 0 }}>Impact</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ display: 'inline-flex', background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 99, padding: 2 }}>
            {([
              { id: 'ledger', label: 'Ledger' },
              { id: 'benefactors', label: 'Benefactors' },
            ] as const).map(v => (
              <button
                key={v.id}
                type="button"
                onClick={() => setImpactView(v.id)}
                style={{
                  padding: '5px 11px',
                  borderRadius: 99,
                  border: 0,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: impactView === v.id ? 'var(--primary)' : 'transparent',
                  color: impactView === v.id ? 'var(--on-primary)' : 'var(--mute)',
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
          {impactView === 'ledger' && (
            <button
              type="button"
              onClick={() => setShowAddManual(v => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                border: 0,
                borderRadius: 99,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Plus size={13} strokeWidth={2.5} />
              <span>Manual</span>
            </button>
          )}
        </div>
      </div>

      {impactView === 'benefactors' ? (
        <LeaderboardTab leaderboard={leaderboard} activity={activity} loading={loading} />
      ) : (
        <>

      {/* GoodBurn Donor Vault Card */}
      <div className="donations-ledger__vault" style={{
        background: 'var(--s1)',
        border: '1px solid var(--line)',
        borderRadius: 18,
        padding: '12px 14px',
        marginBottom: 12,
        boxShadow: 'var(--shadow-sm)',
        color: 'var(--ink)',
      }}>
        <div className="donations-ledger__vault-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--s2)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gold)' }}>
              <Vault size={16} strokeWidth={2} />
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--mute)' }}>GoodBurn Vault</div>
              <div style={{ font: '700 20px var(--serif)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
                ${vaultUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })} <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>USDC</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVaultOpen(v => !v)}
            style={{
              background: 'var(--s2)',
              border: '1px solid var(--line)',
              color: 'var(--ink)',
              borderRadius: 99,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {vaultOpen ? 'Close' : 'Manage'}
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
                    background: vaultAmount === preset ? 'var(--primary)' : 'var(--surface)',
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
                    background: 'var(--surface-muted)',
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
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '7px 10px',
                  fontSize: 13,
                  color: 'var(--text-primary)',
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
                  background: 'var(--surface)',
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
              style={{ background: 'var(--primary)', border: '1px solid var(--border-strong)', color: 'var(--text-primary)', borderRadius: 6, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: 'var(--shadow-sm)' }}
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Compact Status Filter Dropdown Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <select
          aria-label="Filter donations"
          value={filter}
          onChange={e => setFilter(e.target.value as FilterTab)}
          style={{ flex: 1 }}
        >
          <option value="all">All Donations ({counts.all})</option>
          <option value="pay_later">Starred / Pay Later ({counts.pay_later})</option>
          <option value="onchain_verified">On-Chain Verified ({counts.onchain_verified})</option>
          <option value="awaiting_bill_payment">Bill Payout Pending ({counts.awaiting_bill_payment})</option>
          <option value="paid">Paid ({counts.paid})</option>
          <option value="paid_manually">Paid Manually ({counts.paid_manually})</option>
        </select>

        <button
          type="button"
          onClick={() => setFilter(f => (f === 'pay_later' ? 'all' : 'pay_later'))}
          style={{
            background: filter === 'pay_later' ? 'var(--primary)' : 'var(--s1)',
            border: '1px solid var(--line)',
            color: filter === 'pay_later' ? 'var(--on-primary)' : 'var(--ink)',
            borderRadius: 12,
            padding: '9px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          ⭐ Starred ({counts.pay_later})
        </button>

        {payLaterItems.length > 0 && (filter === 'all' || filter === 'pay_later') && (
          <button
            type="button"
            onClick={toggleSelectAll}
            style={{
              background: 'var(--s1)',
              border: '1px solid var(--line)',
              color: 'var(--ink)',
              borderRadius: 12,
              padding: '9px 12px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {selectedBills.length === payLaterItems.length ? 'Clear' : 'Select all'}
          </button>
        )}
      </div>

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
          background: 'var(--s1)',
          border: '1px solid var(--line)',
          borderRadius: 16,
          padding: '28px 18px',
          textAlign: 'center',
        }}>
          <p style={{ font: '600 14px var(--sans)', color: 'var(--mute)', margin: 0 }}>No donations in this view yet.</p>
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
                  border: isChecked ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: '14px 16px',
                  boxShadow: isChecked ? '3px 3px 0 var(--primary)' : 'var(--shadow-sm)',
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
                        background: isChecked ? 'var(--primary)' : 'var(--surface)',
                        color: 'var(--text-primary)',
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
                          background: 'var(--success-bg)', border: '1px solid var(--border-strong)', color: 'var(--text-primary)',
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
                              background: 'var(--primary)', border: '1px solid var(--border-strong)', color: 'var(--text-primary)',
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
            background: 'var(--surface)',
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
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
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
                  color: 'var(--text-primary)',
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
                color: 'var(--text-primary)',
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
        </>
      )}
    </div>
  )
}
