/**
 * AgentTab — Compact, ultra-clean Billionaire Agent configuration & live decision feed.
 */

import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Check, X } from 'lucide-react'
import { formatUnits } from 'viem'
import type { Bill } from '../types'
import { CATEGORIES } from '../types'
import { USDC_DECIMALS } from '../contract'
import { fetchTokenizedStocks, type TokenizedStock } from '../services/tokenizedStocks'
import { evaluateBillForAgent } from '../services/billAgent'

export interface AgentRules {
  enabled: boolean
  maxPerBill: number
  dailyBudget: number
  categories: string[] // empty = all
  minScore: number
}

interface AgentDecision {
  billId: string
  title: string
  score: number
  reason: string
  action: 'pay' | 'skip'
  amount: number
  ts: number
}

function scorePitch(bill: Bill): { score: number; reason: string } {
  const pitch = (bill.pitch ?? '').toLowerCase()
  const title = (bill.title ?? '').toLowerCase()
  const text = `${pitch} ${title}`
  let score = 4

  if (/dog|cat|sock|pizza|emotionally|accidentally|technically|somehow|honestly/.test(text)) score += 2
  if (/urgent|eviction|hospital|emergency|overdue|deadline|final notice/.test(text)) score += 2
  const words = pitch.split(/\s+/).filter(Boolean).length
  if (words >= 15) score += 1
  if (words >= 25) score += 1

  score = Math.min(10, score)

  const reason =
    score >= 7
      ? 'Strong pitch — humor + urgency.'
      : score >= 5
      ? 'Solid pitch — within threshold.'
      : 'Below score threshold.'

  return { score, reason }
}

export function AgentTab({ bills }: { bills: Bill[] }) {
  const [rules, setRules] = useState<AgentRules>({
    enabled: false,
    maxPerBill: 50,
    dailyBudget: 200,
    categories: [],
    minScore: 5,
  })
  const [decisions, setDecisions] = useState<AgentDecision[]>([])
  const [spentToday, setSpentToday] = useState(0)
  const [running, setRunning] = useState(false)
  const [stocks, setStocks] = useState<TokenizedStock[]>([])
  const [selectedStockSymbol, setSelectedStockSymbol] = useState<string>('AAPLc')
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    fetchTokenizedStocks().then(setStocks)
  }, [])

  function runOneCycle() {
    const openBills = bills.filter(b => {
      if (b.status !== 'Open') return false
      const amt = parseFloat(formatUnits(b.amount - b.funded, USDC_DECIMALS))
      if (amt > rules.maxPerBill) return false
      if (rules.categories.length > 0 && !rules.categories.includes(b.category ?? '')) return false
      return true
    })

    if (!openBills.length) return

    const bill = openBills[Math.floor(Math.random() * openBills.length)]
    const { score } = scorePitch(bill)
    const preferredStock = stocks.find(s => s.symbol === selectedStockSymbol)
    const evalResult = evaluateBillForAgent(bill, preferredStock, rules.maxPerBill)
    const amount = parseFloat(formatUnits(bill.amount - bill.funded, USDC_DECIMALS))
    const wouldExceedBudget = spentToday + amount > rules.dailyBudget

    const action: 'pay' | 'skip' =
      (score >= rules.minScore || evalResult.recommendation === 'SWIPE_RIGHT') && !wouldExceedBudget
        ? 'pay'
        : 'skip'

    const decision: AgentDecision = {
      billId: bill.id.toString(),
      title: bill.title ?? `Bill #${bill.id.toString()}`,
      score,
      reason: `${evalResult.reasons[0] ?? 'Evaluated'} · ${evalResult.suggestedFunding}`,
      action,
      amount,
      ts: Date.now(),
    }

    setDecisions(prev => [decision, ...prev].slice(0, 20))
    if (action === 'pay') setSpentToday(s => s + amount)
  }

  useEffect(() => {
    if (rules.enabled && !running) {
      setRunning(true)
      intervalRef.current = setInterval(runOneCycle, 4000)
    } else if (!rules.enabled && running) {
      setRunning(false)
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules.enabled, bills])

  const budgetPct = Math.min(100, (spentToday / Math.max(1, rules.dailyBudget)) * 100)
  const agentWallet = import.meta.env.VITE_AGENT_WALLET_ADDRESS as string | undefined
  const selectedCategory = rules.categories[0] ?? ''

  const fieldBox: React.CSSProperties = {
    background: 'var(--s1)',
    border: '1px solid var(--line)',
    borderRadius: 12,
    padding: '8px 10px',
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
  }

  const fieldLabel: React.CSSProperties = {
    fontSize: 10.5,
    fontWeight: 600,
    color: 'var(--mute)',
    letterSpacing: '.03em',
  }

  const selectStyle: React.CSSProperties = {
    width: '100%',
    backgroundColor: 'transparent',
    border: 0,
    boxShadow: 'none',
    padding: '0 24px 0 0',
    backgroundPosition: 'right 2px center',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--ink)',
  }

  return (
    <div style={{ maxWidth: 460, margin: '8px auto 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Tokenized Stocks Funding Selector (Base B20) */}
      <div
        style={{
          background: 'var(--s1)',
          border: '1px solid var(--line)',
          borderRadius: 18,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>
            Tokenized Stock Funding (Base B20)
          </span>
          <span style={{ fontSize: 11, color: 'var(--mute)' }}>
            {stocks.length} live
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {stocks.slice(0, 6).map(stock => {
            const active = stock.symbol === selectedStockSymbol
            return (
              <button
                key={stock.symbol}
                type="button"
                onClick={() => setSelectedStockSymbol(stock.symbol)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 10,
                  border: active ? '1px solid var(--ink)' : '1px solid var(--line)',
                  background: active ? 'var(--ink)' : 'var(--s2)',
                  color: active ? 'var(--s1)' : 'var(--ink)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{stock.symbol}</span>
                {stock.nav_price != null && (
                  <span style={{ opacity: 0.75, fontSize: 11 }}>
                    ${stock.nav_price.toFixed(0)}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Agent Control Card */}
      <div
        style={{
          background: 'var(--s1)',
          border: '1px solid var(--line)',
          borderRadius: 22,
          padding: 16,
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <img
              src="/richman-avatar.jpg"
              alt="Billionaire Agent"
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                border: '1.5px solid var(--border-strong)',
                objectFit: 'cover',
                objectPosition: 'center 20%',
                background: '#f7f5ee',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <h2 style={{ font: '700 17px var(--serif)', color: 'var(--ink)', margin: 0 }}>Billionaire Agent</h2>
                {running && (
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--ok)' }} title="Running" />
                )}
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--mute)', fontFamily: 'var(--mono)', marginTop: 1 }}>
                {agentWallet
                  ? `DCW · ${agentWallet.slice(0, 6)}…${agentWallet.slice(-4)}`
                  : 'Circle DCW · Wallet unset'}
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
              padding: '8px 14px',
              borderRadius: 99,
              border: 0,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
              background: rules.enabled ? 'var(--ok-dim)' : 'var(--primary)',
              color: rules.enabled ? 'var(--ok)' : 'var(--on-primary)',
              transition: '.15s',
            }}
          >
            {rules.enabled ? <Pause size={13} /> : <Play size={13} />}
            {rules.enabled ? 'Pause' : 'Start'}
          </button>
        </div>

        {/* 2x2 Compact Rules Grid */}
        <div
          style={{
            background: 'var(--s2)',
            border: '1px solid var(--line)',
            borderRadius: 16,
            padding: 10,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
          }}
        >
          {/* Max per bill */}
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

          {/* Daily Limit */}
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

          {/* Category Dropdown */}
          <div style={fieldBox}>
            <label htmlFor="agent-category" style={fieldLabel}>CATEGORY</label>
            <select
              id="agent-category"
              value={selectedCategory}
              onChange={e =>
                setRules(r => ({ ...r, categories: e.target.value ? [e.target.value] : [] }))
              }
              style={selectStyle}
            >
              <option value="">All Categories</option>
              {CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Min Pitch Score Dropdown */}
          <div style={fieldBox}>
            <label htmlFor="agent-min-score" style={fieldLabel}>MIN SCORE</label>
            <select
              id="agent-min-score"
              value={rules.minScore}
              onChange={e => setRules(r => ({ ...r, minScore: parseInt(e.target.value, 10) }))}
              style={selectStyle}
            >
              {[0, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                <option key={n} value={n}>
                  {n}+ / 10
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Daily Spend Progress */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--mute)', marginBottom: 5 }}>
            <span>Spent today</span>
            <span style={{ fontWeight: 700, color: budgetPct > 80 ? 'var(--danger)' : 'var(--ink)' }}>
              ${spentToday.toFixed(2)} / ${rules.dailyBudget}
            </span>
          </div>
          <div style={{ height: 5, background: 'var(--s2)', borderRadius: 99, overflow: 'hidden' }}>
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

        {/* Compact Decision Log */}
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Decision Log</span>
            <span style={{ fontSize: 11, color: running ? 'var(--ok)' : 'var(--mute)', fontWeight: 600 }}>
              {running ? '● Live' : 'Idle'}
            </span>
          </div>

          {decisions.length === 0 ? (
            <p style={{ fontSize: 12.5, color: 'var(--mute)', textAlign: 'center', padding: '14px 0' }}>
              {rules.enabled ? 'Scanning open bills…' : 'Press Start to run agent decisions.'}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {decisions.map((d, i) => (
                <div
                  key={`${d.billId}-${i}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 12,
                    background: 'var(--s2)',
                  }}
                >
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: d.action === 'pay' ? 'var(--ok-dim)' : 'var(--danger-dim)',
                      color: d.action === 'pay' ? 'var(--ok)' : 'var(--danger)',
                    }}
                  >
                    {d.action === 'pay' ? <Check size={13} /> : <X size={13} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {d.title}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--mute)' }}>
                      {d.score}/10 · {d.reason}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: d.action === 'pay' ? 'var(--ok)' : 'var(--mute)' }}>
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
    </div>
  )
}
