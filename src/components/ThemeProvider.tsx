import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { ThemeContext } from '../hooks/useTheme'
import type { Theme, ThemePreference } from '../hooks/useTheme'

// Keep this key in sync with the first-paint script in index.html.
const storageKey = 'artha-theme'
const darkModeQuery = '(prefers-color-scheme: dark)'

function readPreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(storageKey)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Use the system preference when access to storage is blocked.
  }

  return 'system'
}

function subscribeToSystemTheme(onChange: () => void) {
  const media = window.matchMedia(darkModeQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function getSystemTheme(): Theme {
  return window.matchMedia(darkModeQuery).matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, updatePreference] = useState(readPreference)
  const systemTheme = useSyncExternalStore(subscribeToSystemTheme, getSystemTheme)
  const theme = preference === 'system' ? systemTheme : preference

  useLayoutEffect(() => {
    const root = document.documentElement

    if (preference === 'system') {
      delete root.dataset.theme
    } else {
      root.dataset.theme = preference
    }
  }, [preference])

  function setPreference(next: ThemePreference) {
    updatePreference(next)

    try {
      if (next === 'system') {
        window.localStorage.removeItem(storageKey)
      } else {
        window.localStorage.setItem(storageKey, next)
      }
    } catch {
      // The preference still applies for the current page session.
    }
  }

  return (
    <ThemeContext value={{ theme, preference, setPreference }}>
      {children}
    </ThemeContext>
  )
}
