import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../hooks/useTheme'
import { Button } from './Button'

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setPreference } = useTheme()
  const isDark = theme === 'dark'
  const Icon = isDark ? Sun : Moon

  return (
    <Button
      variant="secondary"
      className={className}
      aria-label="Dark mode"
      aria-pressed={isDark}
      onClick={() => setPreference(isDark ? 'light' : 'dark')}
    >
      <Icon size={18} aria-hidden="true" />
    </Button>
  )
}
