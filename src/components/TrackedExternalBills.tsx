import { useEffect, useState } from 'react'
import { EXTERNAL_STAGE_LABEL, externalBillStage, readTrackedRequests, saveTrackedRequest, validRequestId, type RequestStatus, type TrackedRequest } from '../request-status'
import { txUrl } from '../contract'

export function TrackedExternalBills() {
  const [tracked, setTracked] = useState<TrackedRequest[]>(() => { try { return readTrackedRequests(localStorage) } catch { return [] } })
  const [statuses, setStatuses] = useState<Record<string, RequestStatus>>({})
  const [reference, setReference] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const reload = () => { try { setTracked(readTrackedRequests(localStorage)) } catch { setTracked([]) } }
    window.addEventListener('goodburn:requests-changed', reload)
    window.addEventListener('storage', reload)
    return () => { window.removeEventListener('goodburn:requests-changed', reload); window.removeEventListener('storage', reload) }
  }, [])

  useEffect(() => {
    if (!tracked.length) return
    let active = true
    const refresh = async () => {
      const results = await Promise.all(tracked.map(async item => {
        try {
          const res = await fetch(`/api/requests/${encodeURIComponent(item.id)}/status`, { cache: 'no-store', headers: item.token ? { Authorization: `Bearer ${item.token}` } : undefined })
          return [item.id, res.ok ? await res.json() as RequestStatus : null] as const
        } catch { return [item.id, null] as const }
      }))
      if (active) setStatuses(Object.fromEntries(results.filter((entry): entry is readonly [string, RequestStatus] => entry[1] !== null)))
    }
    void refresh()
    const timer = setInterval(() => { void refresh() }, 8_000)
    return () => { active = false; clearInterval(timer) }
  }, [tracked])

  const addReference = () => {
    const [id, token, extra] = reference.trim().split('.')
    if (!validRequestId(id) || extra !== undefined || (token !== undefined && !validRequestId(token))) {
      setError('Enter the tracking reference shown after submission.'); return
    }
    try {
      saveTrackedRequest(localStorage, { id, token, title: 'External bill' })
      setReference(''); setError('')
    } catch { setError('Browser storage is unavailable. Try again later.') }
  }

  return (
    <section style={{ maxWidth: 680, margin: '0 auto 20px', padding: 20, border: '1.5px solid var(--line)', borderRadius: 16, background: 'var(--s1)' }}>
      <h2 style={{ font: '700 20px var(--serif)', marginBottom: 6 }}>External bill status</h2>
      <p style={{ color: 'var(--mute)', fontSize: 13, marginBottom: 14 }}>Wallet-free requests are saved here on this browser. Use your tracking reference on another device.</p>
      {tracked.map(item => {
        const status = statuses[item.id]
        const stage = status ? externalBillStage(status) : null
        const proofUrl = status?.fulfillmentProof && /^https?:\/\//i.test(status.fulfillmentProof) ? status.fulfillmentProof : null
        return <div key={item.id} style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
          <strong style={{ display: 'block', fontSize: 14 }}>{item.title}</strong>
          <span style={{ display: 'block', color: stage === 'paid' ? 'var(--ok)' : 'var(--mute)', fontSize: 13, marginTop: 4 }}>
            {stage ? EXTERNAL_STAGE_LABEL[stage] : 'Checking status…'}
          </span>
          {stage === 'funded' && <span style={{ display: 'block', fontSize: 12, color: 'var(--mute)' }}>The donor paid USDC. The team still needs to pay your external bill.</span>}
          {stage === 'paid' && status?.fulfillmentProof && <span style={{ display: 'block', fontSize: 12, marginTop: 5 }}>Receipt: {proofUrl ? <a href={proofUrl} target="_blank" rel="noreferrer">Open receipt ↗</a> : status.fulfillmentProof}</span>}
          {status?.donorTxHash && <a href={txUrl(status.donorTxHash)} target="_blank" rel="noreferrer" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>Donor USDC transaction ↗</a>}
          <code style={{ fontSize: 10, color: 'var(--mute)' }}>{item.id}</code>
        </div>
      })}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <input aria-label="Tracking reference" placeholder="Paste tracking reference" value={reference} onChange={event => setReference(event.target.value)} style={{ flex: 1, minWidth: 0, padding: 9, border: '1px solid var(--line)', borderRadius: 8 }} />
        <button type="button" onClick={addReference} style={{ padding: '9px 14px', border: '1px solid var(--line)', borderRadius: 8, fontWeight: 700 }}>Track</button>
      </div>
      {error && <p role="alert" style={{ fontSize: 12, color: 'var(--danger)', marginTop: 6 }}>{error}</p>}
    </section>
  )
}
