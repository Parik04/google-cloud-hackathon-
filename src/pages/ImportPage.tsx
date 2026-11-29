import { useEffect, useRef } from 'react'
import { Lock } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../components/Button'
import { GlassSquares } from '../components/GlassSquares'
import { ThemeToggle } from '../components/ThemeToggle'
import { Wordmark } from '../components/Wordmark'
import './ImportPage.css'

export function ImportPage() {
  const heading = useRef<HTMLHeadingElement>(null)
  const { key } = useLocation()

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Import bank statement | Artha'
    if (key !== 'default') heading.current?.focus()
    return () => {
      document.title = previousTitle
    }
  }, [key])

  return (
    <div className="statement-import">
      <header className="statement-import__header">
        <Link to="/" aria-label="Artha home" className="rounded-control">
          <Wordmark className="statement-import__wordmark" />
        </Link>
        <ThemeToggle className="statement-import__theme-toggle" />
      </header>

      <main className="statement-import__main">
        <h1 ref={heading} tabIndex={-1} className="statement-import__heading">
          Clarity begins here.
        </h1>
        <p className="statement-import__intro text-muted">
          Understand where your money goes.
        </p>

        <section className="statement-import__panel" aria-labelledby="statement-upload-heading">
          <GlassSquares className="statement-import__glass" />
          <h2 id="statement-upload-heading" className="statement-import__panel-heading">
            Choose a bank statement to begin
          </h2>
          <p className="statement-import__file-hint text-muted">CSV files supported</p>
          <Button disabled className="statement-import__browse">
            Browse files
          </Button>
        </section>

        <button type="button" disabled className="statement-import__sample text-accent">
          Try with sample data <span aria-hidden="true">→</span>
        </button>

        <p className="statement-import__privacy text-muted">
          <Lock size={14} aria-hidden="true" />
          <span>Your finances stay yours.</span>
        </p>
      </main>
    </div>
  )
}
