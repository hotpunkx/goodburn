/**
 * BillSwipe / GoodBurn Agentic Stock Finance & Base Verify Evaluator
 * Calls Cloudflare Worker /api/agent/evaluate (Workers AI) with deterministic fallback.
 */

import type { Bill } from '../types'
import { USDC_DECIMALS } from '../contract'
import { formatUnits } from 'viem'
import { tokensToShares, type TokenizedStock } from './tokenizedStocks'

export interface AgentEvaluation {
  billId: string
  recommendation: 'SWIPE_RIGHT' | 'SWIPE_LEFT' | 'REVIEW'
  confidence: number // 0 - 100
  reasons: string[]
  suggestedFunding: string
  aiVerdict?: string
}

export function evaluateBillForAgent(
  bill: Bill,
  preferredStock?: TokenizedStock,
  maxAutoPayUsd = 50,
): AgentEvaluation {
  const amountUsd = parseFloat(formatUnits(bill.amount - bill.funded, USDC_DECIMALS))
  const reasons: string[] = []
  let score = 50

  if (bill.verificationStatus === 'verified') {
    score += 25
    reasons.push('Admin + D1 Verified')
  } else {
    score -= 10
    reasons.push('Unverified bill')
  }

  if (bill.verifyProvider) {
    score += 15
    reasons.push(`Base Verify: ${bill.verifyProvider.toUpperCase()}`)
  }

  if (bill.pitch && bill.pitch.trim().length >= 20) {
    score += 15
    reasons.push('Clear pitch')
  } else {
    score -= 15
    reasons.push('Short/missing pitch')
  }

  if (amountUsd > 0 && amountUsd <= maxAutoPayUsd) {
    score += 10
    reasons.push(`Within cap ($${maxAutoPayUsd})`)
  } else if (amountUsd > maxAutoPayUsd) {
    reasons.push(`Over cap ($${amountUsd.toFixed(2)} > $${maxAutoPayUsd})`)
  }

  const confidence = Math.max(0, Math.min(100, score))
  const recommendation: AgentEvaluation['recommendation'] =
    confidence >= 75 ? 'SWIPE_RIGHT' : confidence >= 45 ? 'REVIEW' : 'SWIPE_LEFT'

  const estUnits = preferredStock && preferredStock.nav_price
    ? amountUsd / preferredStock.nav_price
    : 0
  const estShares = preferredStock ? tokensToShares(estUnits, preferredStock.multiplier) : 0
  const suggestedFunding = preferredStock && preferredStock.nav_price
    ? `$${amountUsd.toFixed(2)} USDC (≈ ${estShares.toFixed(4)} ${preferredStock.symbol} via 0x)`
    : `$${amountUsd.toFixed(2)} USDC on Base`

  return {
    billId: bill.id.toString(),
    recommendation,
    confidence,
    reasons,
    suggestedFunding,
  }
}

export async function evaluateBillWithWorkerAI(
  bill: Bill,
  preferredStock?: TokenizedStock,
  maxAutoPayUsd = 50,
): Promise<AgentEvaluation> {
  const local = evaluateBillForAgent(bill, preferredStock, maxAutoPayUsd)
  const amountUsd = parseFloat(formatUnits(bill.amount - bill.funded, USDC_DECIMALS))
  try {
    const res = await fetch('/api/agent/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        billId: bill.id.toString(),
        title: bill.title ?? `Bill #${bill.id.toString()}`,
        pitch: bill.pitch ?? '',
        amountUsd,
        verified: bill.verificationStatus === 'verified' || Boolean(bill.verifyProvider),
        stockSymbol: preferredStock?.symbol,
        stockNav: preferredStock?.nav_price,
        maxAutoPayUsd,
      }),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return local
    const data = await res.json() as {
      recommendation?: AgentEvaluation['recommendation']
      confidence?: number
      verdict?: string
    }
    return {
      ...local,
      recommendation: data.recommendation ?? local.recommendation,
      confidence: typeof data.confidence === 'number' ? data.confidence : local.confidence,
      aiVerdict: data.verdict,
    }
  } catch {
    return local
  }
}
