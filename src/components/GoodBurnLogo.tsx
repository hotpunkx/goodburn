export function GoodBurnLogo({ compact = false, symbol = false }: { compact?: boolean; symbol?: boolean }) {
  const images = (type: 'logo' | 'symbol') => (
    <>
      <img className="goodburn-brand-light" src={`/goodburn/brand/light-${type}.svg`} alt="" />
      <img className="goodburn-brand-dark" src={`/goodburn/brand/dark-${type}.svg`} alt="" />
    </>
  )
  return (
    <span className={`goodburn-brand${compact ? ' goodburn-brand--compact' : ''}${symbol ? ' goodburn-brand--symbol' : ''}`} role="img" aria-label="GoodBurn">
      {!symbol && <span className="goodburn-brand-lockup">{images('logo')}</span>}
      {(symbol || compact) && <span className="goodburn-brand-mark">{images('symbol')}</span>}
    </span>
  )
}
