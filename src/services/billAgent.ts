/**
 * GoodBurn Agentic Stock Finance & Base Verify Evaluator
 * Evaluates bills for legitimacy, Base Verify attribute status, and
 * optimal USDC vs. Tokenized Stock funding on Base.
 */

import type { Bill } from '../types'
import type { TokenizedStock } from './tokenizedStocks'

export interface AgentEvaluation {
  billId: string
  recommendation: 'SWIPE_RIGHT' | 'SWIPE_LEFT' | 'REVIEW'
  confidence: number // 0 - 100
  reasons: string[]
  suggestedFunding: string
}

export function evaluateBillForAgent(
  bill: Bill,
  preferredStock?: TokenizedStock,
  maxAutoPayUsd = 50,
): AgentEvaluation {
  const amountUsd = Number(bill.amount - bill.funded) / 1e6
  const reasons: string[] = []
  let score = 50

  if (bill.verificationStatus === 'verified') {
    score += 30
    reasons.push('Base Verify: Requester attributes verified')
  } else {
    score -= 10
    reasons.push('Base Verify: Unverified requester')
  }

  if (bill.pitch && bill.pitch.trim().length >= 20) {
    score += 15
    reasons.push('Clear bill pitch provided')
  } else {
    score -= 15
    reasons.push('Pitch is too short or missing')
  }

  if (amountUsd > 0 && amountUsd <= maxAutoPayUsd) {
    score += 15
    reasons.push(`Within auto-pay cap ($${maxAutoPayUsd})`)
  } else if (amountUsd > maxAutoPayUsd) {
    reasons.push(`Exceeds auto-pay cap ($${amountUsd.toFixed(2)} > $${maxAutoPayUsd})`)
  }

  const confidence = Math.max(0, Math.min(100, score))
  const recommendation: AgentEvaluation['recommendation'] =
    confidence >= 75 ? 'SWIPE_RIGHT' : confidence >= 45 ? 'REVIEW' : 'SWIPE_LEFT'

  const suggestedFunding = preferredStock
    ? `Pay $${amountUsd.toFixed(2)} USDC (or swap ~${(amountUsd / (preferredStock.nav_price || 100)).toFixed(4)} ${preferredStock.symbol} via 0x on Base)`
    : `Pay $${amountUsd.toFixed(2)} USDC on Base`

  return {
    billId: bill.id.toString(),
    recommendation,
    confidence,
    reasons,
    suggestedFunding,
  }
}
