import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from './ThemeToggle'
import { Wordmark } from './Wordmark'
import '../pages/ImportPage.css'
import './StatementReviewLayout.css'

export function StatementReviewLayout({
  title, heading, intro, children, mainClassName = '', beforeHeading,
}: { title: string; heading: string; intro: string; children: ReactNode; mainClassName?: string; beforeHeading?: ReactNode }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const previousTitle = document.title
    document.title = `${title} | Artha`
    headingRef.current?.focus()
    return () => { document.title = previousTitle }
  }, [title])

  return (
    <div className="statement-import">
      <header className="statement-import__header">
        <Link to="/" aria-label="Artha home" className="rounded-control">
          <Wordmark className="statement-import__wordmark" />
        </Link>
        <ThemeToggle className="statement-import__theme-toggle" />
      </header>
      <main className={mainClassName ? `statement-review__main ${mainClassName}` : 'statement-review__main'}>
        {beforeHeading}
        <h1 ref={headingRef} tabIndex={-1} className="statement-import__heading">{heading}</h1>
        <p className="statement-import__intro text-muted">{intro}</p>
        {children}
      </main>
    </div>
  )
}
