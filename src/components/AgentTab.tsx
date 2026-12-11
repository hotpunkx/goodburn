/**
 * AgentTab — PC-First 2-Column Agentic Stock Finance Command Center
 * Combines:
 *  - Live Coinbase B20 Tokenized Stocks + Corporate Actions Monitor
 *  - Onchain GoodBurn Donor Vault (deposit, withdraw, payBatchFromVault)
 *  - Workers AI (/api/agent/evaluate) + Base Verify triage feed
 */

import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Check, X, Sparkles, ShieldCheck, Vault, Zap, TrendingUp } from 'lucide-react'
import { formatUnits, parseUnits } from 'viem'
import { useAccount, usePublicClient, useSendTransaction, useWriteContract } from 'wagmi'
import type { Bill } from '../types'
import { CATEGORIES } from '../types'
import { BASE_MAINNET_ID, USDC_DECIMALS } from '../contract'
import { useDonorVault, usePayBill } from '../hooks/useBillActions'
import { isDonorEligible } from '../donorEligibility'
import {
  fetchTokenizedStocks,
  fetchCorporateActions,
  executeZeroExSwapToUsdc,
  isNavFresh,
  isTransferPaused,
  type TokenizedStock,
  type CorporateAction,
} from '../services/tokenizedStocks'
import { evaluateBillWithWorkerAI } from '../services/billAgent'
import { StockLogo } from './StockLogo'

export interface AgentRules {
  enabled: boolean
  maxPerBill: number
  dailyBudget: number
  reserveFloor: number
  categories: string[]
  excludedCategory: string
  minScore: number
}

interface AgentDecision {
  billId: string
  rawBillId: bigint
  remainingRaw: bigint
  title: string
  category?: string
  score: number
  reason: string
  aiVerdict?: string
  verifyProvider?: string | null
  guardrailNote?: string
  action: 'pay' | 'skip'
  amount: number
  ts: number
}

export function AgentTab({ bills }: { bills: Bill[] }) {
  const { address, chainId } = useAccount()
  const publicClient = usePublicClient({ chainId: BASE_MAINNET_ID })
  const { writeContractAsync } = useWriteContract()
  const { sendTransactionAsync } = useSendTransaction()

  const [rules, setRules] = useState<AgentRules>({
    enabled: false,
    maxPerBill: 50,
    dailyBudget: 250,
    reserveFloor: 10,
    categories: [],
    excludedCategory: '',
    minScore: 6,
  })
  const [decisions, setDecisions] = useState<AgentDecision[]>([])
  const [spentToday, setSpentToday] = useState(0)
  const [running, setRunning] = useState(false)
  const [stocks, setStocks] = useState<TokenizedStock[]>([])
  const [actions, setActions] = useState<CorporateAction[]>([])
  const [selectedStockAddr, setSelectedStockAddr] = useState<string>('')
  const [vaultAmt, setVaultAmt] = useState('25')
  const [vaultMsg, setVaultMsg] = useState<string | null>(null)
  const [stockFundBusy, setStockFundBusy] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const evaluatedIdsRef = useRef<Set<string>>(new Set())

  const vault = useDonorVault()
  const { payBatchFromVault, isPending: payPending, isConfirming: payConfirming } = usePayBill()

  useEffect(() => {
    fetchTokenizedStocks().then(list => {
      setStocks(list)
      if (!selectedStockAddr && list.length > 0) {
        setSelectedStockAddr(list[0].contract_address)
      }
    })
    fetchCorporateActions().then(setActions)
  }, [selectedStockAddr])

  const selectedStock = stocks.find(
    s => s.contract_address.toLowerCase() === selectedStockAddr.toLowerCase(),
  ) ?? stocks[0]

  async function runOneCycle() {
    const openBills = bills.filter(b => b.status === 'Open' && b.amount > b.funded)
    if (!openBills.length) return

    const eligible = openBills.filter(b => {
      if (!isDonorEligible(b) && b.verificationStatus !== 'verified') return false
      if (rules.categories.length > 0 && !rules.categories.includes(b.category ?? '')) return false
      return true
    })
    const pool = eligible.length > 0 ? eligible : openBills
    let unseen = pool.filter(b => !evaluatedIdsRef.current.has(b.id.toString()))
    if (unseen.length === 0) {
      evaluatedIdsRef.current.clear()
      unseen = pool
    }
    // Deterministic priority: verified bills first, then smallest remaining amount
    const sortedPool = [...unseen].sort((a, b) => {
      const av = a.verificationStatus === 'verified' ? 0 : 1
      const bv = b.verificationStatus === 'verified' ? 0 : 1
      if (av !== bv) return av - bv
      return Number(a.amount - a.funded - (b.amount - b.funded))
    })
    const bill = sortedPool[0]
    evaluatedIdsRef.current.add(bill.id.toString())

    const evalResult = await evaluateBillWithWorkerAI(bill, selectedStock, rules.maxPerBill)
    const remainingRaw = bill.amount - bill.funded
    const amount = parseFloat(formatUnits(remainingRaw, USDC_DECIMALS))
    const score10 = Math.max(1, Math.min(10, Math.round(evalResult.confidence / 10)))

    const vaultUsd = parseFloat(formatUnits(vault.vaultRaw, USDC_DECIMALS))
    const spendableSurplus = Math.max(0, vaultUsd - rules.reserveFloor)

    let guardrailNote: string | undefined
    if (rules.excludedCategory && bill.category === rules.excludedCategory) {
      guardrailNote = `Blocked: excluded category (${bill.category})`
    } else if (amount > rules.maxPerBill) {
      guardrailNote = `Blocked: exceeds $${rules.maxPerBill} per-bill cap`
    } else if (spentToday + amount > rules.dailyBudget) {
      guardrailNote = `Blocked: exceeds $${rules.dailyBudget} daily limit`
    } else if (selectedStock && isTransferPaused(selectedStock)) {
      guardrailNote = `Blocked: ${selectedStock.symbol} B20 TRANSFER paused`
    } else if (vaultUsd > 0 && amount > spendableSurplus) {
      guardrailNote = `Blocked: protects $${rules.reserveFloor} vault reserve floor`
    }

    const action: 'pay' | 'skip' =
      !guardrailNote && (score10 >= rules.minScore || evalResult.recommendation === 'SWIPE_RIGHT')
        ? 'pay'
        : 'skip'

    const decision: AgentDecision = {
      billId: bill.id.toString(),
      rawBillId: bill.id,
      remainingRaw,
      title: bill.title ?? `Bill #${bill.id.toString()}`,
      category: bill.category,
      score: score10,
      reason: `${evalResult.reasons.slice(0, 2).join(' · ')} · ${evalResult.suggestedFunding}`,
      aiVerdict: evalResult.aiVerdict,
      verifyProvider: bill.verifyProvider,
      guardrailNote,
      action,
      amount,
      ts: Date.now(),
    }

    setDecisions(prev => {
      const deduped = prev.filter(d => d.billId !== decision.billId)
      return [decision, ...deduped]
        .sort((a, b) => (a.action === b.action ? b.score - a.score : a.action === 'pay' ? -1 : 1))
        .slice(0, 20)
    })
    if (action === 'pay') setSpentToday(s => s + amount)
  }

  useEffect(() => {
    if (rules.enabled && !running) {
      setRunning(true)
      void runOneCycle()
      intervalRef.current = setInterval(() => { void runOneCycle() }, 4500)
    } else if (!rules.enabled && running) {
      setRunning(false)
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules.enabled, bills, selectedStockAddr])

  async function handleVaultDeposit() {
    setVaultMsg(null)
    try {
      await vault.deposit(vaultAmt)
      setVaultMsg(`Deposited $${vaultAmt} USDC into GoodBurn Vault.`)
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : 'Vault deposit failed')
    }
  }

  async function handleVaultWithdraw() {
    setVaultMsg(null)
    try {
      await vault.withdraw(vaultAmt)
      setVaultMsg(`Withdrew $${vaultAmt} USDC from GoodBurn Vault.`)
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : 'Vault withdraw failed')
    }
  }

  async function handleVaultDepositFromStock() {
    if (!address || !selectedStock) return
    setVaultMsg(null)
    if (isTransferPaused(selectedStock)) {
      setVaultMsg(`${selectedStock.symbol} transfers are paused (B20 TRANSFER pause).`)
      return
    }
    if (chainId !== BASE_MAINNET_ID) {
      setVaultMsg('Switch to Base Mainnet (8453) to swap tokenized stocks into the Vault via 0x.')
      return
    }
    const targetUsd = parseFloat(vaultAmt)
    if (!Number.isFinite(targetUsd) || targetUsd <= 0) return
    const nav = selectedStock.nav_price || 100
    const estUnits = ((targetUsd * 1.02) / nav).toFixed(6)
    const sellAmount = parseUnits(estUnits, selectedStock.decimals || 18).toString()

    setStockFundBusy(true)
    try {
      const { buyAmount } = await executeZeroExSwapToUsdc({
        sellToken: selectedStock.contract_address as `0x${string}`,
        sellSymbol: selectedStock.symbol,
        sellAmount,
        taker: address,
        slippageBps: 100,
        publicClient,
        writeContractAsync,
        sendTransactionAsync,
        onStatus: setVaultMsg,
      })
      const usdcStr = parseFloat(formatUnits(BigInt(buyAmount), USDC_DECIMALS)).toFixed(2)
      setVaultMsg(`Swapped ${selectedStock.symbol} → $${usdcStr} USDC. Depositing into Vault…`)
      await vault.deposit(usdcStr)
      setVaultMsg(`Funded Vault with $${usdcStr} USDC from ${selectedStock.symbol} surplus!`)
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : 'Stock-to-Vault funding failed')
    } finally {
      setStockFundBusy(false)
    }
  }

  async function handleExecuteApprovedBatch() {
    const vaultUsd = parseFloat(formatUnits(vault.vaultRaw, USDC_DECIMALS))
    const spendable = Math.max(0, vaultUsd - rules.reserveFloor)
    const candidates = decisions.filter(d => d.action === 'pay' && d.remainingRaw > 0n)
    const approvedItems: { billId: bigint; remainingRaw: bigint }[] = []
    let runningTotal = 0
    for (const d of candidates) {
      if (approvedItems.length >= 10) break
      if (runningTotal + d.amount > spendable) continue
      approvedItems.push({ billId: d.rawBillId, remainingRaw: d.remainingRaw })
      runningTotal += d.amount
    }
    if (approvedItems.length === 0) {
      setVaultMsg(`Batch blocked: Vault balance ($${vaultUsd.toFixed(2)}) must stay above $${rules.reserveFloor} reserve floor.`)
      return
    }
    setBatchBusy(true)
    setVaultMsg(null)
    try {
      await payBatchFromVault(
        approvedItems,
        `Agentic Stock Finance · Funded via ${selectedStock?.symbol ?? 'USDC'} signal`,
      )
      setVaultMsg(`Executed batch settlement for ${approvedItems.length} bill(s) ($${runningTotal.toFixed(2)} USDC) from Vault!`)
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : 'Batch settlement failed (check Vault balance)')
    } finally {
      setBatchBusy(false)
    }
  }

  const vaultBalanceUsd = parseFloat(formatUnits(vault.vaultRaw, USDC_DECIMALS))
  const spendableSurplusUsd = Math.max(0, vaultBalanceUsd - rules.reserveFloor)
  const budgetPct = Math.min(100, (spentToday / Math.max(1, rules.dailyBudget)) * 100)
  const selectedCategory = rules.categories[0] ?? ''
  const payCandidates = decisions.filter(d => d.action === 'pay')

  const fieldBox: React.CSSProperties = {
    background: 'var(--s1)',
    border: '1px solid var(--line)',
    borderRadius: 12,
    padding: '10px 12px',
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
  }

  const fieldLabel: React.CSSProperties = {
    fontSize: 10.5,
    fontWeight: 700,
    color: 'var(--mute)',
    letterSpacing: '.04em',
  }

  const selectStyle: React.CSSProperties = {
    width: '100%',
    backgroundColor: 'transparent',
    border: 0,
    boxShadow: 'none',
    padding: '0 24px 0 0',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--ink)',
  }

  return (
    <div className="max-w-6xl mx-auto mt-2 px-4 pb-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN (7/12): Tokenized Stocks + Vault + Rules */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* Tokenized Stocks Funding & Corporate Actions Monitor */}
        <div
          style={{
            background: 'var(--s1)',
            border: '1px solid var(--line)',
            borderRadius: 22,
            padding: 18,
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrendingUp size={16} style={{ color: 'var(--primary)' }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
                Tokenized Stock Signals (Base B20)
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--mute)', fontWeight: 600 }}>
              {stocks.length} live equities · Chainlink NAV
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {stocks.slice(0, 6).map(stock => {
              const active = stock.contract_address.toLowerCase() === selectedStock?.contract_address.toLowerCase()
              const paused = isTransferPaused(stock)
              const fresh = isNavFresh(stock.nav_price_updated_at)
              return (
                <button
                  key={stock.contract_address}
                  type="button"
                  disabled={paused}
                  onClick={() => setSelectedStockAddr(stock.contract_address)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 14,
                    border: active ? '1.5px solid var(--primary)' : '1px solid var(--line)',
                    background: active ? 'var(--primary)' : 'var(--s2)',
                    color: active ? 'var(--on-primary)' : 'var(--ink)',
                    textAlign: 'left',
                    cursor: paused ? 'not-allowed' : 'pointer',
                    opacity: paused ? 0.5 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <StockLogo stock={stock} size={20} />
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{stock.symbol}</span>
                    </span>
                    <span style={{ fontSize: 10, opacity: 0.75 }}>
                      {paused ? 'Paused' : fresh ? 'NAV Live' : 'NAV Ref'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>
                    {stock.nav_price != null ? `$${stock.nav_price.toFixed(2)}` : 'Quote via 0x'}
                    <span style={{ fontSize: 10, opacity: 0.7, marginLeft: 4 }}>
                      · {stock.multiplier}x
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          {actions.length > 0 && (
            <div style={{ background: 'var(--s2)', borderRadius: 12, padding: '8px 12px', fontSize: 11.5, color: 'var(--mute)' }}>
              <strong style={{ color: 'var(--ink)' }}>Latest Corporate Action:</strong>{' '}
              {actions[0].symbol} — {actions[0].description} ({actions[0].status.replace('CORPORATE_ACTION_STATUS_', '')})
            </div>
          )}
        </div>

        {/* Agent Controls + Rules */}
        <div
          style={{
            background: 'var(--s1)',
            border: '1px solid var(--line)',
            borderRadius: 22,
            padding: 18,
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <img
                src="/richman-avatar.jpg"
                alt="GoodBurn AI Agent"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  border: '1.5px solid var(--border-strong)',
                  objectFit: 'cover',
                  objectPosition: 'center 20%',
                  background: '#f7f5ee',
                  flexShrink: 0,
                }}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <h2 style={{ font: '700 18px var(--serif)', color: 'var(--ink)', margin: 0 }}>
                    GoodBurn Stock-Yield Agent
                  </h2>
                  {running && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--ok)' }} />}
                </div>
                <p style={{ fontSize: 12, color: 'var(--mute)', margin: '2px 0 0' }}>
                  Workers AI underwriting + Base Verify trust + GoodBurn Vault settlement
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRules(r => ({ ...r, enabled: !r.enabled }))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 16px',
                borderRadius: 99,
                border: 0,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                background: rules.enabled ? 'var(--ok-dim)' : 'var(--primary)',
                color: rules.enabled ? 'var(--ok)' : 'var(--on-primary)',
              }}
            >
              {rules.enabled ? <Pause size={14} /> : <Play size={14} />}
              {rules.enabled ? 'Pause Agent' : 'Start Agent'}
            </button>
          </div>

          <div
            style={{
              background: 'var(--s2)',
              border: '1px solid var(--line)',
              borderRadius: 16,
              padding: 12,
              display: 'grid',
              gap: 10,
            }}
            className="grid-cols-2 sm:grid-cols-3"
          >
            <div style={fieldBox}>
              <label htmlFor="agent-max-bill" style={fieldLabel}>MAX / BILL</label>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mute)' }}>$</span>
                <input
                  id="agent-max-bill"
                  type="number"
                  min={1}
                  max={500}
                  value={rules.maxPerBill}
                  onChange={e => setRules(r => ({ ...r, maxPerBill: Math.max(1, parseFloat(e.target.value) || 1) }))}
                  style={{ width: '100%', background: 'transparent', border: 0, fontSize: 14, fontWeight: 700, color: 'var(--ink)', outline: 'none' }}
                />
              </div>
            </div>

            <div style={fieldBox}>
              <label htmlFor="agent-daily-limit" style={fieldLabel}>DAILY LIMIT</label>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mute)' }}>$</span>
                <input
                  id="agent-daily-limit"
                  type="number"
                  min={1}
                  max={10000}
                  value={rules.dailyBudget}
                  onChange={e => setRules(r => ({ ...r, dailyBudget: Math.max(1, parseFloat(e.target.value) || 1) }))}
                  style={{ width: '100%', background: 'transparent', border: 0, fontSize: 14, fontWeight: 700, color: 'var(--ink)', outline: 'none' }}
                />
              </div>
            </div>

            <div style={fieldBox}>
              <label htmlFor="agent-reserve-floor" style={fieldLabel}>RESERVE FLOOR</label>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mute)' }}>$</span>
                <input
                  id="agent-reserve-floor"
                  type="number"
                  min={0}
                  max={10000}
                  value={rules.reserveFloor}
                  onChange={e => setRules(r => ({ ...r, reserveFloor: Math.max(0, parseFloat(e.target.value) || 0) }))}
                  style={{ width: '100%', background: 'transparent', border: 0, fontSize: 14, fontWeight: 700, color: 'var(--ink)', outline: 'none' }}
                />
              </div>
            </div>

            <div style={fieldBox}>
              <label htmlFor="agent-category" style={fieldLabel}>INCLUDE</label>
              <select
                id="agent-category"
                value={selectedCategory}
                onChange={e => setRules(r => ({ ...r, categories: e.target.value ? [e.target.value] : [] }))}
                style={selectStyle}
              >
                <option value="">All Categories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div style={fieldBox}>
              <label htmlFor="agent-exclude" style={fieldLabel}>EXCLUDE</label>
              <select
                id="agent-exclude"
                value={rules.excludedCategory}
                onChange={e => setRules(r => ({ ...r, excludedCategory: e.target.value }))}
                style={selectStyle}
              >
                <option value="">No Exclusion</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div style={fieldBox}>
              <label htmlFor="agent-min-score" style={fieldLabel}>MIN SCORE</label>
              <select
                id="agent-min-score"
                value={rules.minScore}
                onChange={e => setRules(r => ({ ...r, minScore: parseInt(e.target.value, 10) }))}
                style={selectStyle}
              >
                {[0, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{n}+ / 10</option>)}
              </select>
            </div>
          </div>

          {/* GoodBurn Vault Controls */}
          <div style={{ background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                <Vault size={15} /> Onchain Agent Vault Balance
              </span>
              <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--mono)' }}>
                ${vaultBalanceUsd.toFixed(2)} USDC
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--mute)' }}>
              <span>Protected Reserve: <strong style={{ color: 'var(--ink)' }}>${rules.reserveFloor.toFixed(2)}</strong></span>
              <span>Spendable Surplus: <strong style={{ color: spendableSurplusUsd > 0 ? 'var(--ok)' : 'var(--mute)' }}>${spendableSurplusUsd.toFixed(2)}</strong></span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="number"
                min="1"
                step="1"
                value={vaultAmt}
                onChange={e => setVaultAmt(e.target.value)}
                aria-label="Vault USDC amount"
                style={{ width: 88, padding: '7px 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--s1)', fontSize: 13, fontWeight: 700 }}
              />
              <button
                type="button"
                disabled={vault.isPending || stockFundBusy}
                onClick={() => { void handleVaultDeposit() }}
                style={{ padding: '7px 12px', borderRadius: 10, border: 0, background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
              >
                Deposit USDC
              </button>
              {selectedStock && (
                <button
                  type="button"
                  disabled={vault.isPending || stockFundBusy || isTransferPaused(selectedStock)}
                  onClick={() => { void handleVaultDepositFromStock() }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 10, border: 0, background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  <StockLogo stock={selectedStock} size={15} />
                  {stockFundBusy ? 'Swapping…' : `Fund via ${selectedStock.symbol} (0x)`}
                </button>
              )}
              <button
                type="button"
                disabled={vault.isPending || stockFundBusy || vault.vaultRaw === 0n}
                onClick={() => { void handleVaultWithdraw() }}
                style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--s1)', color: 'var(--ink)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
              >
                Withdraw
              </button>
            </div>
            {vaultMsg && <p style={{ fontSize: 12, color: 'var(--gold)', margin: 0, fontWeight: 600 }}>{vaultMsg}</p>}
          </div>

          {/* Daily Budget Progress */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mute)', marginBottom: 6 }}>
              <span>Agent evaluated today</span>
              <span style={{ fontWeight: 700, color: budgetPct > 80 ? 'var(--danger)' : 'var(--ink)' }}>
                ${spentToday.toFixed(2)} / ${rules.dailyBudget}
              </span>
            </div>
            <div style={{ height: 6, background: 'var(--s2)', borderRadius: 99, overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${budgetPct}%`,
                  background: budgetPct > 80 ? 'var(--danger)' : 'var(--primary)',
                  transition: 'width .4s ease',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN (5/12): Live Workers AI Decision Log & Batch Settlement */}
      <div
        className="lg:col-span-5"
        style={{
          background: 'var(--s1)',
          border: '1px solid var(--line)',
          borderRadius: 22,
          padding: 18,
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
            <Sparkles size={15} style={{ color: 'var(--primary)' }} /> AI Underwriting Feed
          </span>
          <span style={{ fontSize: 11.5, color: running ? 'var(--ok)' : 'var(--mute)', fontWeight: 700 }}>
            {running ? '● Scanning Base' : 'Idle'}
          </span>
        </div>

        {payCandidates.length > 0 && (
          <button
            type="button"
            disabled={batchBusy || payPending || payConfirming}
            onClick={() => { void handleExecuteApprovedBatch() }}
            style={{
              width: '100%',
              padding: '11px 14px',
              borderRadius: 14,
              border: 0,
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Zap size={14} />
            {batchBusy || payPending || payConfirming
              ? 'Settling on Base…'
              : `Batch Pay ${payCandidates.length} Approved Bill(s) from Vault`}
          </button>
        )}

        {decisions.length === 0 ? (
          <div style={{ padding: '42px 16px', textAlign: 'center', color: 'var(--mute)', fontSize: 13 }}>
            {rules.enabled
              ? 'Evaluating open Base bills with Workers AI & B20 signals…'
              : 'Press Start Agent to score bills, verify attributes, and queue batch settlements.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 540, overflowY: 'auto' }}>
            {decisions.map((d, i) => (
              <div
                key={`${d.billId}-${i}`}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'var(--s2)',
                  border: '1px solid var(--line)',
                }}
              >
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    flexShrink: 0,
                    marginTop: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: d.action === 'pay' ? 'var(--ok-dim)' : 'var(--danger-dim)',
                    color: d.action === 'pay' ? 'var(--ok)' : 'var(--danger)',
                  }}
                >
                  {d.action === 'pay' ? <Check size={14} /> : <X size={14} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.title}
                    </span>
                    {d.verifyProvider && (
                      <span title={`Base Verified: ${d.verifyProvider}`} style={{ color: 'var(--ok)', flexShrink: 0 }}>
                        <ShieldCheck size={13} />
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--mute)', marginTop: 2 }}>
                    {d.score}/10 · {d.reason}
                  </div>
                  {d.guardrailNote && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--danger)', marginTop: 3 }}>
                      {d.guardrailNote}
                    </div>
                  )}
                  {d.aiVerdict && (
                    <div style={{ fontSize: 11.5, color: 'var(--ink)', marginTop: 4, fontStyle: 'italic' }}>
                      “{d.aiVerdict}”
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: d.action === 'pay' ? 'var(--ok)' : 'var(--mute)' }}>
                    {d.action === 'pay' ? `$${d.amount.toFixed(2)}` : 'Skip'}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--mute)' }}>
                    {new Date(d.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
