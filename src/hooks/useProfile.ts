import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatUnits } from 'viem'
import { USDC_DECIMALS, formatAddress } from '../contract'
import type { Bill, ActivityItem, PatronTier, ProfileMetadata } from '../types'

export const PATRON_TIERS: PatronTier[] = [
  { name: 'Centurion Titan', level: 'Titan',  color: '#e5c158', badge: '💎', thresholdUSD: 2500 },
  { name: 'Sovereign',       level: 'Gold',   color: '#d4af37', badge: '🥇', thresholdUSD: 500  },
  { name: 'Baron',           level: 'Silver', color: '#c0c0c0', badge: '🥈', thresholdUSD: 100  },
  { name: 'Benefactor',      level: 'Bronze', color: '#cd7f32', badge: '🥉', thresholdUSD: 0    },
]

export function calculatePatronTier(settledUSD: number): PatronTier {
  for (const tier of PATRON_TIERS) {
    if (settledUSD >= tier.thresholdUSD) {
      return tier
    }
  }
  return PATRON_TIERS[PATRON_TIERS.length - 1]
}

export function useProfile(address: string | undefined, bills: Bill[], activity: ActivityItem[]) {
  const normAddress = address?.toLowerCase()

  // ── Profile Metadata ────────────────────────────────────────────────────────
  const [metadata, setMetadata] = useState<ProfileMetadata>(() => {
    if (!normAddress) {
      return { moniker: '', bio: '', avatarUrl: '', socialHandle: '' }
    }
    try {
      const saved = localStorage.getItem(`billswipe_profile_${normAddress}`)
      if (saved) return JSON.parse(saved)
    } catch { /* fallback */ }
    return {
      moniker: '',
      bio: 'Private Philanthropist on Arc Network',
      avatarUrl: '',
      socialHandle: '',
    }
  })

  // Reload metadata from localStorage + sync with backend DB when active wallet address switches
  useEffect(() => {
    if (!normAddress) {
      setMetadata({ moniker: '', bio: '', avatarUrl: '', socialHandle: '' })
      return
    }
    try {
      const saved = localStorage.getItem(`billswipe_profile_${normAddress}`)
      if (saved) setMetadata(JSON.parse(saved))
      else setMetadata({
        moniker: '',
        bio: 'Private Philanthropist on Arc Network',
        avatarUrl: '',
        socialHandle: '',
      })
    } catch { /* fallback */ }

    let cancelled = false
    fetch(`/api/profile/${normAddress}`)
      .then(r => (r.ok ? r.json() : null))
      .then((remote: (ProfileMetadata & { updatedAt?: number }) | null) => {
        if (cancelled || !remote || !remote.updatedAt) return
        const next: ProfileMetadata = {
          moniker: remote.moniker ?? '',
          bio: remote.bio ?? '',
          avatarUrl: remote.avatarUrl ?? '',
          socialHandle: remote.socialHandle ?? '',
        }
        setMetadata(next)
        try { localStorage.setItem(`billswipe_profile_${normAddress}`, JSON.stringify(next)) } catch { /* ignore */ }
      })
      .catch(() => { /* offline fallback */ })
    return () => { cancelled = true }
  }, [normAddress])

  const updateProfile = useCallback((
    patch: Partial<ProfileMetadata>,
    auth?: { signature?: string; issuedAt?: number },
  ) => {
    if (!normAddress) return
    setMetadata(prev => {
      const updated = { ...prev, ...patch }
      try {
        localStorage.setItem(`billswipe_profile_${normAddress}`, JSON.stringify(updated))
      } catch { /* ignore */ }
      fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: normAddress,
          ...updated,
          ...(auth?.signature && auth?.issuedAt ? { signature: auth.signature, issuedAt: auth.issuedAt } : {}),
        }),
      }).catch(() => { /* offline fallback */ })
      return updated
    })
  }, [normAddress])

  // ── Bookmarks Management ───────────────────────────────────────────────────
  const [bookmarks, setBookmarks] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('billswipe_bookmarks')
      return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>()
    } catch {
      return new Set<string>()
    }
  })

  useEffect(() => {
    if (!normAddress) return
    let cancelled = false
    fetch(`/api/bookmarks/${normAddress}`)
      .then(r => (r.ok ? r.json() : null))
      .then((data: { bookmarks?: string[] } | null) => {
        if (cancelled || !data?.bookmarks?.length) return
        setBookmarks(prev => {
          const merged = new Set([...prev, ...data.bookmarks!])
          try { localStorage.setItem('billswipe_bookmarks', JSON.stringify(Array.from(merged))) } catch { /* ignore */ }
          return merged
        })
      })
      .catch(() => { /* offline fallback */ })
    return () => { cancelled = true }
  }, [normAddress])

  const toggleBookmark = useCallback((billId: bigint | string | undefined | null) => {
    if (billId == null) return
    const idStr = billId.toString()
    setBookmarks(prev => {
      const next = new Set(prev)
      if (next.has(idStr)) next.delete(idStr)
      else next.add(idStr)
      try {
        localStorage.setItem('billswipe_bookmarks', JSON.stringify(Array.from(next)))
      } catch { /* ignore */ }
      return next
    })
    if (normAddress) {
      fetch('/api/bookmarks/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: normAddress, billId: idStr }),
      }).catch(() => { /* offline fallback */ })
    }
    if ('vibrate' in navigator) {
      try { navigator.vibrate(10) } catch { /* ignore */ }
    }
  }, [normAddress])

  const isBookmarked = useCallback((billId: bigint | string | undefined | null) => {
    if (billId == null) return false
    return bookmarks.has(billId.toString())
  }, [bookmarks])

  // ── Computed Patron Activity (Payer Mode) ───────────────────────────────────
  const receipts = useMemo(() => {
    if (!normAddress || !Array.isArray(activity)) return []
    return activity
      .filter(a => a && a.payer && typeof a.payer === 'string' && a.payer.toLowerCase() === normAddress)
      .sort((a, b) => Number((b.timestamp ?? 0n) - (a.timestamp ?? 0n)))
  }, [activity, normAddress])

  const totalSettled = useMemo(() => {
    return receipts.reduce((sum, r) => {
      const val = typeof r.amount === 'bigint' ? r.amount : BigInt(r.amount ?? 0)
      return sum + val
    }, 0n)
  }, [receipts])

  const totalSettledUSD = useMemo(() => {
    try {
      return parseFloat(formatUnits(totalSettled, USDC_DECIMALS)) || 0
    } catch {
      return 0
    }
  }, [totalSettled])

  const billsClearedCount = useMemo(() => {
    return new Set(receipts.filter(r => r && r.billId != null).map(r => r.billId.toString())).size
  }, [receipts])

  const patronTier = useMemo(() => {
    return calculatePatronTier(totalSettledUSD)
  }, [totalSettledUSD])

  // ── Bookmarked Bills ───────────────────────────────────────────────────────
  const bookmarkedBills = useMemo(() => {
    if (!Array.isArray(bills)) return []
    return bills.filter(b => b && b.id != null && bookmarks.has(b.id.toString()))
  }, [bills, bookmarks])

  // ── Computed Applicant Activity (Requester Mode) ───────────────────────────
  const myBills = useMemo(() => {
    if (!normAddress || !Array.isArray(bills)) return []
    return bills.filter(b => b && b.requester && typeof b.requester === 'string' && b.requester.toLowerCase() === normAddress)
  }, [bills, normAddress])

  const totalReliefReceived = useMemo(() => {
    return myBills.reduce((sum, b) => {
      const val = typeof b.funded === 'bigint' ? b.funded : BigInt(b.funded ?? 0)
      return sum + val
    }, 0n)
  }, [myBills])

  const totalReliefUSD = useMemo(() => {
    try {
      return parseFloat(formatUnits(totalReliefReceived, USDC_DECIMALS)) || 0
    } catch {
      return 0
    }
  }, [totalReliefReceived])

  // Display moniker fallback
  const displayMoniker = metadata.moniker.trim() || (address ? formatAddress(address) : 'Guest')

  return {
    metadata,
    displayMoniker,
    updateProfile,
    // Patron
    totalSettled,
    totalSettledUSD,
    billsClearedCount,
    patronTier,
    receipts,
    // Bookmarks
    bookmarks,
    bookmarkedBills,
    toggleBookmark,
    isBookmarked,
    // Applicant
    myBills,
    totalReliefReceived,
    totalReliefUSD,
  }
}
