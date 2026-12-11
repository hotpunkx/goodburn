import { useState } from 'react'
import { getStockIconUrl, type TokenizedStock } from '../services/tokenizedStocks'

interface StockLogoProps {
  stock?: TokenizedStock | null
  symbol?: string
  iconUrl?: string
  size?: number
}

export function StockLogo({ stock, symbol, iconUrl, size = 20 }: StockLogoProps) {
  const [failed, setFailed] = useState(false)
  const label = stock?.symbol || symbol || '?'
  const src = stock ? getStockIconUrl(stock) : (iconUrl || `https://api.coinbase.com/v1/tokenized-stocks/images/${encodeURIComponent(label)}.png`)

  if (failed || !src) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: 'var(--s2)',
          border: '1px solid var(--line)',
          color: 'var(--ink)',
          fontSize: Math.max(9, Math.round(size * 0.45)),
          fontWeight: 800,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {label.slice(0, 2).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={src}
      alt={label}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        objectFit: 'cover',
        flexShrink: 0,
        background: '#fff',
      }}
    />
  )
}
