import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type Appearance = 'light' | 'dark' | 'system'
const key = 'goodburn-theme'

function readAppearance(): Appearance {
  try {
    const value = localStorage.getItem(key)
    if (value === 'light' || value === 'dark') return value
  } catch { /* storage can be disabled */ }
  return 'system'
}

export function useAppearance() {
  const [appearance, setAppearance] = useState(readAppearance)
  const [resolvedTheme, setResolvedTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = appearance === 'system' ? (media.matches ? 'dark' : 'light') : appearance
      setResolvedTheme(resolved)
      document.documentElement.dataset.theme = resolved
      document.getElementById('goodburn-favicon')?.setAttribute('href', `/goodburn/brand/${resolved}-favicon.svg`)
      document.getElementById('goodburn-touch-icon')?.setAttribute('href', `/goodburn/brand/${resolved}-icon-180.png`)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#171717' : '#FAF6EF')
    }
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setAppearance(readAppearance())
    }
    apply()
    media.addEventListener('change', apply)
    window.addEventListener('storage', sync)
    return () => {
      media.removeEventListener('change', apply)
      window.removeEventListener('storage', sync)
    }
  }, [appearance])

  function choose(value: Appearance) {
    setAppearance(value)
    try { localStorage.setItem(key, value) } catch { /* state remains available */ }
  }

  return { appearance, choose, resolvedTheme }
}

export function AppearanceSelect({ appearance, choose, compact = false }: ReturnType<typeof useAppearance> & { compact?: boolean }) {
  return (
    <label className={compact ? "appearance-setting appearance-setting--compact" : "appearance-setting"}>
      {!compact && <span>Appearance</span>}
      <select aria-label="Appearance" value={appearance} onChange={event => choose(event.currentTarget.value as Appearance)}>
        <option value="system">System</option>
        <option value="light">{compact ? 'Light' : 'Warm Generosity · Light'}</option>
        <option value="dark">{compact ? 'Dark' : 'Billionaires Club · Dark'}</option>
      </select>
    </label>
  )
}

export function AppearanceToggle({ resolvedTheme, choose }: ReturnType<typeof useAppearance>) {
  const dark = resolvedTheme === 'dark'
  return (
    <button type="button" className="welcome-theme-toggle" aria-label="Dark mode" aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => choose(dark ? 'light' : 'dark')}>
      {dark ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
    </button>
  )
}
