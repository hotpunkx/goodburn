import { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowLeftRight, Check, Link2, Loader2, Zap } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { erc20Abi, formatUnits, parseUnits } from 'viem'
import type { Bill } from '../types'
import { USDC_DECIMALS, USDC_ADDRESS_BY_CHAIN, BASE_MAINNET_ID, txUrl, formatAddress } from '../contract'
import { usePayBill } from '../hooks/useBillActions'
import { usePreApprove } from '../hooks/usePreApprove'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { useAccount, usePublicClient, useSendTransaction, useWriteContract } from 'wagmi'
import { recordPaidRequest } from '../request-link'
import { AmountReadout, AmountSlider } from './ui/amount-slider'
import {
  fetchTokenizedStocks,
  executeZeroExSwap,
  isTransferPaused,
  isNavFresh,
  type TokenizedStock,
} from '../services/tokenizedStocks'
import { StockLogo } from './StockLogo'

const spring  = { type: 'spring' as const, stiffness: 380, damping: 38 }
const ACCENT  = 'var(--primary)'

interface PaySheetProps {
  bill:          Bill | null
  onClose:       () => void
  onSuccess:     () => void
  onSwapPay?:    (bill: Bill) => void
  onForwardPay?: (bill: Bill) => void
}

export function PaySheet({ bill, onClose, onSuccess, onSwapPay, onForwardPay }: PaySheetProps) {
  const { address, chainId } = useAccount()
  const publicClient = usePublicClient()
  const { writeContractAsync } = useWriteContract()
  const { sendTransactionAsync } = useSendTransaction()
  const [txNote,     setTxNote]     = useState('')
  const [mode,       setMode]       = useState<'full' | 'partial'>('full')
  const [payAsset,   setPayAsset]   = useState<'usdc' | 'stock'>('usdc')
  const [stocks,     setStocks]     = useState<TokenizedStock[]>([])
  const [selectedStockAddr, setSelectedStockAddr] = useState<string>('')
  const [stockBusy,  setStockBusy]  = useState(false)
  const [stockStatus, setStockStatus] = useState<string | null>(null)
  const [partialAmt, setPartialAmt] = useState('')

  useEffect(() => {
    if (!bill) return
    fetchTokenizedStocks().then(list => {
      setStocks(list)
      if (!selectedStockAddr && list.length > 0) setSelectedStockAddr(list[0].contract_address)
    })
  }, [bill, selectedStockAddr])
  const { raw: balance, display: balDisplay } = useUSDCBalance(address)
  const { payBill, contribute, isPending, isConfirming, isSuccess, hash, error, reset, isApproved } = usePayBill(bill?.contractAddress)
  const preApprove = usePreApprove()
  const syncedHashRef = useRef<string | null>(null)
  const [recordState, setRecordState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle')
  const [recordError, setRecordError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [anonMode, setAnonMode] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('goodburn_anon_addrs')
      const set: string[] = raw ? JSON.parse(raw) : []
      return address ? set.includes(address.toLowerCase()) : false
    } catch { return false }
  })

  const remaining  = bill ? bill.amount - bill.funded : 0n
  const remFloat   = parseFloat(formatUnits(remaining, USDC_DECIMALS))
  const remDisplay = remFloat.toLocaleString('en-US', { minimumFractionDigits: 2 })
  const fullAmt    = remFloat.toFixed(6)
  const sliderMin  = 1
  const sliderMax  = Math.max(1, Math.floor(remFloat))
  const sliderVal  = Math.min(sliderMax, Math.max(0, Math.round(parseFloat(partialAmt || '0') || 0)))
  const sliderStops = (() => {
    if (sliderMax <= 1) return undefined
    const stepSize = sliderMax <= 60 ? 5 : Math.max(5, Math.round(sliderMax / 10 / 5) * 5)
    const pts: number[] = []
    for (let v = stepSize; v < sliderMax; v += stepSize) pts.push(v)
    if (!pts.includes(sliderMin) && sliderMin < sliderMax) pts.unshift(sliderMin)
    if (!pts.includes(sliderMax)) pts.push(sliderMax)
    return pts
  })()

  const syncPaymentRecord = useCallback(async () => {
    if (!bill || !address || !hash) return
    const targetId = bill.requestId ?? bill.id.toString()
    const paidAmount = mode === 'full' ? fullAmt : (partialAmt || fullAmt)
    setRecordState('syncing')
    setRecordError(null)
    try {
      await recordPaidRequest({
        requestId: targetId, paidBy: address, amountUsdc: paidAmount,
        txHash: hash, fullPay: mode === 'full',
      })
      setRecordState('synced')
    } catch (caught) {
      setRecordError(caught instanceof Error ? caught.message : 'Payment record could not be synced')
      setRecordState('error')
    }
  }, [bill, address, hash, mode, fullAmt, partialAmt])

  useEffect(() => {
    if (!isSuccess || !hash || syncedHashRef.current === hash) return
    syncedHashRef.current = hash
    void syncPaymentRecord()
  }, [isSuccess, hash, syncPaymentRecord])
  const partialAmountBigInt = (() => {
    if (!partialAmt) return 0n
    try { return parseUnits(partialAmt, USDC_DECIMALS) } catch { return 0n }
  })()
  const hasEnough  = mode === 'full'
    ? balance >= remaining
    : balance >= partialAmountBigInt

  // whole-dollar display (no trailing .00 if whole)
  const amtFloat = bill ? parseFloat(formatUnits(bill.amount, USDC_DECIMALS)) : 0
  const amtDisplay = amtFloat % 1 === 0
    ? amtFloat.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : amtFloat.toLocaleString('en-US', { minimumFractionDigits: 2 })

  function toggleAnonMode(checked: boolean) {
    setAnonMode(checked)
    if (!address) return
    try {
      const raw = localStorage.getItem('goodburn_anon_addrs')
      const list: string[] = raw ? JSON.parse(raw) : []
      const lower = address.toLowerCase()
      const next = checked ? Array.from(new Set([...list, lower])) : list.filter(a => a !== lower)
      localStorage.setItem('goodburn_anon_addrs', JSON.stringify(next))
    } catch {}
  }

  const selectedStock = stocks.find(s => s.contract_address.toLowerCase() === selectedStockAddr.toLowerCase())
  const usdcMainnetAddr = USDC_ADDRESS_BY_CHAIN[BASE_MAINNET_ID].toLowerCase()
  const prefMode = bill?.payoutPreference === 'chosen' ? 'chosen' : 'any'
  const chosenTokenAddr = bill?.preferredPayoutToken?.toLowerCase()
  const chosenSymbol = bill?.preferredPayoutSymbol || 'USDC'
  const requesterWantsStock = Boolean(prefMode === 'chosen' && chosenTokenAddr && chosenTokenAddr !== usdcMainnetAddr)

  async function sendDirectStockToRequester(
    tokenAddr: `0x${string}`,
    tokenSymbol: string,
    rawAmount: bigint,
    paidUsdStr: string,
  ) {
    if (!bill || !address) return
    const recipient = (bill.payoutAddress || bill.requester) as `0x${string}`
    setStockStatus(`Sending ${tokenSymbol} directly to requester…`)
    const txHash = await writeContractAsync({
      address: tokenAddr,
      abi: erc20Abi,
      functionName: 'transfer',
      args: [recipient, rawAmount],
    })
    if (publicClient) await publicClient.waitForTransactionReceipt({ hash: txHash })
    const targetId = bill.requestId ?? bill.id.toString()
    setStockStatus('Recording on-chain payment…')
    await recordPaidRequest({
      requestId: targetId,
      paidBy: address,
      amountUsdc: paidUsdStr,
      txHash,
      fullPay: mode === 'full',
      assetAddress: tokenAddr,
      assetSymbol: tokenSymbol,
    })
    setStockStatus(`Sent $${paidUsdStr} in ${tokenSymbol}!`)
    onSuccess()
    onClose()
  }

  async function handleStockSwapAndPay() {
    if (!bill || !address || !selectedStock) return
    setActionError(null)
    if (isTransferPaused(selectedStock)) {
      setActionError(`${selectedStock.symbol} transfers are currently paused onchain (B20 TRANSFER pause).`)
      return
    }
    const targetUsd = mode === 'full' ? remFloat : parseFloat(partialAmt || '0')
    if (!Number.isFinite(targetUsd) || targetUsd <= 0) return
    const paidUsdStr = mode === 'full' ? fullAmt : (partialAmt || fullAmt)
    const nav = selectedStock.nav_price || 100
    const sameAsChosen = Boolean(requesterWantsStock && chosenTokenAddr === selectedStock.contract_address.toLowerCase())

    setStockBusy(true)
    try {
      // Path A: Requester accepts Any OR chose this exact stock -> Direct 1-click transfer (no swap needed!)
      if (prefMode === 'any' || sameAsChosen) {
        const directUnits = (targetUsd / nav).toFixed(6)
        const rawDirect = parseUnits(directUnits, selectedStock.decimals || 18)
        await sendDirectStockToRequester(
          selectedStock.contract_address as `0x${string}`,
          selectedStock.symbol,
          rawDirect,
          paidUsdStr,
        )
        return
      }

      // Path B/C: Auto-trade via 0x on Base Mainnet (8453)
      if (chainId !== BASE_MAINNET_ID) {
        throw new Error('Live 0x Tokenized Stock auto-trades execute on Base Mainnet (8453). Switch to Base Mainnet to continue.')
      }
      const estStockUnits = ((targetUsd * 1.02) / nav).toFixed(6)
      const sellAmount = parseUnits(estStockUnits, selectedStock.decimals || 18).toString()

      if (requesterWantsStock && chosenTokenAddr) {
        const { buyAmount } = await executeZeroExSwap({
          sellToken: selectedStock.contract_address as `0x${string}`,
          sellSymbol: selectedStock.symbol,
          buyToken: chosenTokenAddr as `0x${string}`,
          buySymbol: chosenSymbol,
          sellAmount,
          taker: address,
          slippageBps: 100,
          publicClient,
          writeContractAsync,
          sendTransactionAsync,
          onStatus: setStockStatus,
        })
        await sendDirectStockToRequester(chosenTokenAddr as `0x${string}`, chosenSymbol, BigInt(buyAmount), paidUsdStr)
        return
      }

      await executeZeroExSwap({
        sellToken: selectedStock.contract_address as `0x${string}`,
        sellSymbol: selectedStock.symbol,
        sellAmount,
        taker: address,
        slippageBps: 100,
        publicClient,
        writeContractAsync,
        sendTransactionAsync,
        onStatus: setStockStatus,
      })
      setStockStatus('Settling bill in USDC…')
      const stockNote = `Funded via ${selectedStock.symbol} (${txNote.trim() || 'GoodBurn Stock Swap'})`
      if (mode === 'full') await payBill(bill.id, fullAmt, stockNote)
      else await contribute(bill.id, partialAmt, stockNote)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Tokenized stock payment failed')
    } finally {
      setStockBusy(false)
      setStockStatus(null)
    }
  }

  async function handlePay() {
    if (!bill) return
    if (payAsset === 'stock') {
      await handleStockSwapAndPay()
      return
    }
    setActionError(null)
    // If donor pays USDC but requester specifically chose a Tokenized Stock, auto-trade USDC -> Chosen Stock via 0x
    if (requesterWantsStock && chosenTokenAddr && address) {
      if (chainId !== BASE_MAINNET_ID) {
        setActionError(`This requester chose ${chosenSymbol}. Switch to Base Mainnet (8453) to auto-trade USDC → ${chosenSymbol}.`)
        return
      }
      const paidUsdStr = mode === 'full' ? fullAmt : (partialAmt || fullAmt)
      const sellRaw = parseUnits(paidUsdStr, USDC_DECIMALS).toString()
      setStockBusy(true)
      try {
        const { buyAmount } = await executeZeroExSwap({
          sellToken: USDC_ADDRESS_BY_CHAIN[BASE_MAINNET_ID],
          sellSymbol: 'USDC',
          buyToken: chosenTokenAddr as `0x${string}`,
          buySymbol: chosenSymbol,
          sellAmount: sellRaw,
          taker: address,
          slippageBps: 100,
          publicClient,
          writeContractAsync,
          sendTransactionAsync,
          onStatus: setStockStatus,
        })
        await sendDirectStockToRequester(chosenTokenAddr as `0x${string}`, chosenSymbol, BigInt(buyAmount), paidUsdStr)
      } catch (caught) {
        setActionError(caught instanceof Error ? caught.message : `Auto-trade to ${chosenSymbol} failed`)
      } finally {
        setStockBusy(false)
        setStockStatus(null)
      }
      return
    }
    const finalNote = anonMode ? (txNote.trim() ? `[anon] ${txNote.trim()}` : '[anon]') : txNote
    try {
      if (mode === 'full') {
        await payBill(bill.id, fullAmt, finalNote)
      } else {
        if (!partialAmt || parseFloat(partialAmt) <= 0) return
        await contribute(bill.id, partialAmt, finalNote)
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Payment could not be submitted')
    }
  }

  function handleClose() {
    if (recordState === 'syncing' || recordState === 'error') return
    if (isSuccess) onSuccess()
    reset()
    setTxNote(''); setPartialAmt(''); setMode('full')
    onClose()
  }

  return (
    <AnimatePresence>
      {bill !== null && (
        <motion.div
          style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          {/* backdrop */}
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(24,23,21,.68)' }} />

          <motion.section
            style={{
              position: 'relative', width: '100%', maxWidth: 500,
              borderRadius: '18px 18px 0 0',
              background: 'var(--bg)',
              border: '1px solid var(--border-strong)',
              borderBottom: 0,
              maxHeight: '92dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              boxShadow: 'var(--shadow-modal)',
            }}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={spring}
            onClick={e => e.stopPropagation()}
          >
            {/* gold strip */}
            <div style={{ height: 3, background: ACCENT }} />

            {/* drag handle */}
            <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}>
              <div style={{ width: 40, height: 4, borderRadius: 99, background: 'var(--line2)' }} />
            </div>

            <div style={{ padding: '8px 18px calc(24px + env(safe-area-inset-bottom, 14px))' }}>
              {isSuccess ? (
                /* ── success state ── */
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '28px 0 16px', gap: 16, textAlign: 'center' }}>
                  <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--ok-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ok)' }}>
                    <Check size={32} strokeWidth={2.2} />
                  </div>
                  <h2 style={{ font: '400 var(--text-display-md)/1.1 var(--font-display)' }}>Bill Paid!</h2>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 99, background: 'var(--ok-dim)', color: 'var(--ok)' }}>
                    ⚡ Settled in ~0.5s on Base
                  </span>
                  <p style={{ color: 'var(--mute)', fontSize: 14 }}>The billionaire has spoken. The bill is handled.</p>
                  {hash && (
                    <a href={txUrl(hash)} target="_blank" rel="noreferrer" style={{ color: 'var(--gold)', fontSize: 13, fontWeight: 600 }}>View on explorer ↗</a>
                  )}
                  {recordState === 'syncing' && <p style={{ color: 'var(--mute)', fontSize: 13 }}>Syncing payment record…</p>}
                  {recordState === 'error' && (
                    <div role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>
                      <p>Payment confirmed on Base, but its app record did not sync: {recordError}</p>
                      <button type="button" onClick={() => { void syncPaymentRecord() }} style={{ marginTop: 8, textDecoration: 'underline', color: 'inherit' }}>
                        Retry record sync (no wallet payment)
                      </button>
                    </div>
                  )}
                  <button onClick={handleClose}
                    disabled={recordState === 'syncing' || recordState === 'error'}
                    style={{ marginTop: 8, width: '100%', background: ACCENT, color: 'var(--on-primary)', border: 0, borderRadius: 16, padding: '15px 0', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                    Done
                  </button>
                </div>
              ) : (
                <>
                  {/* header */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                    <div>
                      <h2 style={{ font: '700 var(--text-h2)/1.2 var(--font-body)' }}>Pay Bill</h2>
                      {bill.title && <p style={{ fontSize: 13, color: 'var(--mute)', marginTop: 2 }}>{bill.title}</p>}
                    </div>
                    <button onClick={handleClose}
                      style={{ background: 'var(--s2)', border: 0, borderRadius: '50%', width: 36, height: 36, cursor: 'pointer', color: 'var(--mute)', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      ×
                    </button>
                  </div>

                  {/* amount summary */}
                  <div className="gb-sheet-card" style={{ padding: '16px 20px' }}>
                    <p style={{ fontSize: 12, color: 'var(--mute)', marginBottom: 4, letterSpacing: '.04em' }}>TOTAL REMAINING</p>
                    <p style={{ font: '700 var(--text-amount)/1.15 var(--font-body)', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                      ${remDisplay} <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--mute)' }}>USDC</span>
                    </p>
                    {bill.title && <p style={{ fontSize: 13, color: 'var(--mute)', marginTop: 6 }}>{bill.title} · ${amtDisplay} total</p>}
                  </div>

                  {/* mode toggle */}
                  <div style={{ display: 'flex', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line)', marginBottom: 18 }}>
                    {(['full', 'partial'] as const).map(m => (
                      <button key={m} onClick={() => {
                        setMode(m)
                        if (m === 'partial' && !partialAmt) {
                          setPartialAmt(String(Math.min(sliderMax, Math.max(sliderMin, Math.round(sliderMax * 0.4)))))
                        }
                      }} style={{
                        flex: 1, padding: '12px 0', fontSize: 14, fontWeight: 600, cursor: 'pointer',
                        border: 0, transition: '.2s',
                        background: mode === m ? ACCENT : 'transparent',
                        color:      mode === m ? 'var(--on-primary)' : 'var(--mute)',
                      }}>
                        {m === 'full' ? 'Pay Full' : 'Contribute'}
                      </button>
                    ))}
                  </div>

                  {mode === 'partial' && (
                    <div className="gb-sheet-card">
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                          <AmountReadout value={sliderVal} className="text-5xl leading-none" />
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mute)' }}>USDC</span>
                        </div>
                        <input
                          aria-label="Contribute amount in USDC"
                          inputMode="decimal"
                          value={partialAmt}
                          onChange={e => { const v = e.target.value.replace(/[^0-9.]/g,''); if (v===''||/^\d*\.?\d*$/.test(v)) setPartialAmt(v) }}
                          placeholder="0.00"
                          style={{
                            width: 96, textAlign: 'right', background: 'var(--surface-muted)',
                            border: '1px solid var(--line)', borderRadius: 10, padding: '6px 10px',
                            font: '600 14px var(--font-body)', fontVariantNumeric: 'tabular-nums',
                            color: 'var(--text-primary)', outline: 'none',
                          }}
                        />
                      </div>

                      <AmountSlider
                        min={sliderMin}
                        max={sliderMax}
                        step={1}
                        stops={sliderStops}
                        value={[Math.max(sliderMin, sliderVal)]}
                        onValueChange={([next]) => setPartialAmt(String(next ?? sliderMin))}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--mute)', marginTop: 8, fontVariantNumeric: 'tabular-nums' }}>
                        <span>${sliderMin}</span>
                        <span>Balance: {balDisplay} USDC</span>
                        <span>${sliderMax}</span>
                      </div>
                    </div>
                  )}

                  {/* note */}
                  <input
                    type="text" value={txNote}
                    onChange={e => setTxNote(e.target.value)}
                    placeholder="Add a note… (optional)"
                    maxLength={120}
                    className="gb-sheet-input"
                    style={{ marginBottom: 16 }}
                  />

                  {/* errors */}
                  {!hasEnough && (
                    <p style={{ fontSize: 13, textAlign: 'center', color: 'var(--danger)', marginBottom: 12 }}>
                      Insufficient USDC. Use "Get test USDC" in the sidebar.
                    </p>
                  )}
                  {error && (
                    <p style={{ fontSize: 13, textAlign: 'center', color: 'var(--danger)', marginBottom: 12 }}>
                      {error.message.includes('User rejected') ? 'Transaction cancelled.' : 'Transaction failed. Please try again.'}
                    </p>
                  )}
                  {actionError && <p role="alert" style={{ fontSize: 13, textAlign: 'center', color: 'var(--danger)', marginBottom: 12 }}>{actionError}</p>}

                  {/* Payout destination */}
                  {bill.payoutAddress && bill.payoutAddress !== '0x0000000000000000000000000000000000000000' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12, padding: '10px 14px', marginBottom: 4, fontSize: 12 }}>
                      <span style={{ color: 'var(--mute)' }}>Funds go to</span>
                      <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--gold)' }}>{formatAddress(bill.payoutAddress)}</span>
                    </div>
                  )}

                  {/* Pre-approve banner — shown when not yet pre-approved */}
                  {!bill.contractAddress && !isApproved && !preApprove.isApproved && (
                    <div style={{ background: 'rgba(233,200,128,.07)', border: '1px solid rgba(233,200,128,.2)', borderRadius: 14, padding: '12px 14px', marginBottom: 4 }}>
                      <p style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gold)', fontWeight: 600, marginBottom: 6 }}>
                        <Zap size={14} strokeWidth={1.75} /> Enable instant payments
                      </p>
                      <p style={{ fontSize: 11, color: 'var(--mute)', marginBottom: 10, lineHeight: 1.5 }}>
                        Approve once — then every future bill pays with one click, no wallet popup.
                      </p>
                      <button
                        onClick={() => { void preApprove.preApprove() }}
                        disabled={preApprove.isPending || preApprove.isConfirming}
                        style={{
                          width: '100%', background: 'rgba(233,200,128,.15)', border: '1px solid rgba(233,200,128,.4)',
                          color: 'var(--gold)', borderRadius: 12, padding: '10px 0', fontSize: 13, fontWeight: 700,
                          cursor: 'pointer', opacity: (preApprove.isPending || preApprove.isConfirming) ? 0.5 : 1,
                        }}
                      >
                        {preApprove.isPending ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Loader2 size={14} className="animate-spin" /> Confirm in wallet…</span>
                        ) : preApprove.isConfirming ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Loader2 size={14} className="animate-spin" /> Confirming…</span>
                        ) : 'Set up instant pay'}
                      </button>
                    </div>
                  )}

                  {(isApproved || preApprove.isApproved) && (
                    <p style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 11, color: 'var(--ok)', fontWeight: 600, marginBottom: 6 }}>
                      <Zap size={13} strokeWidth={1.75} /> Instant pay enabled — no extra confirmation needed
                    </p>
                  )}

                  {/* Opt-in Privacy toggle */}
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: 12, color: 'var(--mute)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={anonMode}
                      onChange={e => toggleAnonMode(e.target.checked)}
                      style={{ accentColor: 'var(--primary)' }}
                    />
                    <span>Hide my address on Leaderboard (UI-only; on-chain tx stays public)</span>
                  </label>

                  {/* Requester Payout Preference Badge */}
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 10,
                    padding: '7px 11px', marginBottom: 10, fontSize: 11.5,
                  }}>
                    <span style={{ color: 'var(--mute)', fontWeight: 600 }}>Requester receives</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink)', fontWeight: 700 }}>
                      {requesterWantsStock && <StockLogo symbol={chosenSymbol} size={16} />}
                      {prefMode === 'any'
                        ? 'Any (USDC or Stock direct)'
                        : `Chosen: ${chosenSymbol} (Auto-trades via 0x)`}
                    </span>
                  </div>

                  {/* Asset Mode: USDC vs Tokenized Stock (B20 -> USDC/Chosen via 0x) */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                    <button
                      type="button"
                      onClick={() => setPayAsset('usdc')}
                      style={{
                        padding: '8px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        border: payAsset === 'usdc' ? '1px solid var(--primary)' : '1px solid var(--line)',
                        background: payAsset === 'usdc' ? 'var(--primary)' : 'var(--s2)',
                        color: payAsset === 'usdc' ? 'var(--on-primary)' : 'var(--ink)',
                      }}
                    >
                      Base USDC
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayAsset('stock')}
                      style={{
                        padding: '8px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        border: payAsset === 'stock' ? '1px solid var(--primary)' : '1px solid var(--line)',
                        background: payAsset === 'stock' ? 'var(--primary)' : 'var(--s2)',
                        color: payAsset === 'stock' ? 'var(--on-primary)' : 'var(--ink)',
                      }}
                    >
                      Tokenized Stock (0x)
                    </button>
                  </div>

                  {payAsset === 'stock' && selectedStock && (
                    <div style={{ background: 'var(--s2)', border: '1px solid var(--line)', borderRadius: 12, padding: '10px 12px', marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink)' }}>Select B20 Equity</span>
                        <span style={{ fontSize: 10.5, color: 'var(--mute)' }}>
                          NAV: ${selectedStock.nav_price?.toFixed(2) ?? '—'} {isNavFresh(selectedStock.nav_price_updated_at) ? '· Fresh' : '· Ref'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <StockLogo stock={selectedStock} size={24} />
                        <select
                          value={selectedStockAddr}
                          onChange={e => setSelectedStockAddr(e.target.value)}
                          style={{ flex: 1, padding: '7px 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--ink)', fontSize: 12.5, fontWeight: 600 }}
                        >
                          {stocks.map(s => (
                            <option key={s.contract_address} value={s.contract_address}>
                              {s.symbol} — {s.name} ({isTransferPaused(s) ? 'Paused' : `~$${s.nav_price?.toFixed(2) ?? '?'}`})
                            </option>
                          ))}
                        </select>
                      </div>
                      {stockStatus && (
                        <p style={{ fontSize: 11, color: 'var(--gold)', marginTop: 6, fontWeight: 600 }}>{stockStatus}</p>
                      )}
                    </div>
                  )}

                  {/* CTA — Pay with Base USDC or Tokenized Stock */}
                  <button
                    onClick={() => { void handlePay() }}
                    disabled={isPending || isConfirming || stockBusy || (payAsset === 'usdc' && !hasEnough)}
                    className="gb-sheet-btn-primary"
                  >
                    {stockBusy ? <><Loader2 size={16} className="animate-spin" /> {stockStatus || 'Swapping Stock…'}</>
                     : isPending    ? <><Loader2 size={16} className="animate-spin" /> Confirm in wallet…</>
                     : isConfirming ? <><Loader2 size={16} className="animate-spin" /> Confirming…</>
                     : payAsset === 'stock'
                       ? `Swap ${selectedStock?.symbol ?? 'Stock'} → $${mode === 'full' ? remDisplay : partialAmt ? parseFloat(partialAmt).toFixed(2) : ''} USDC`
                     : (isApproved || preApprove.isApproved)
                       ? <><Zap size={15} strokeWidth={1.75} /> {`Pay $${mode === 'full' ? remDisplay : partialAmt ? parseFloat(partialAmt).toFixed(2) : ''} instantly`}</>
                       : `Pay ${mode === 'full' ? `$${remDisplay}` : partialAmt ? `$${parseFloat(partialAmt).toFixed(2)}` : ''} USDC`}
                  </button>

                  {/* Alt pay options row */}
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    {onSwapPay && (
                      <button
                        onClick={() => onSwapPay(bill)}
                        className="gb-sheet-btn-secondary"
                      >
                        <ArrowLeftRight size={14} strokeWidth={1.75} /> Pay with EURC / Swap
                      </button>
                    )}
                    {onForwardPay && (
                      <button
                        onClick={() => onForwardPay(bill)}
                        className="gb-sheet-btn-secondary"
                      >
                        <Link2 size={14} strokeWidth={1.75} /> Auto-bridge payment
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
