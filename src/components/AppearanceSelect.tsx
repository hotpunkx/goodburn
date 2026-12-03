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

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = appearance === 'system' ? (media.matches ? 'dark' : 'light') : appearance
      document.documentElement.dataset.theme = resolved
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

  return { appearance, choose }
}

export function AppearanceSelect({ appearance, choose }: ReturnType<typeof useAppearance>) {
  return (
    <label className="appearance-setting">
      <span>Appearance</span>
      <select value={appearance} onChange={event => choose(event.currentTarget.value as Appearance)}>
        <option value="system">System</option>
        <option value="light">Warm Generosity · Light</option>
        <option value="dark">Billionaires Club · Dark</option>
      </select>
    </label>
  )
}
