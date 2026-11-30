import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CloudOff, Lock, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useBeforeUnload, useBlocker, useNavigate } from 'react-router-dom'
import { Button, ButtonLink } from '../components/Button'
import { GlassPetalProgress } from '../components/GlassPetalProgress'
import { RecentTransactions } from '../components/RecentTransactions'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import { useNetworkWatch } from '../hooks/useNetworkWatch'
import type { StatementResult } from '../hooks/useStatementFlow'
import type { Transaction } from '../types'
import './CategorizationPage.css'

const simulated = import.meta.env.VITE_USE_MOCK !== 'false'
const emptyFeed: Transaction[] = []
// The spiral turns and converges smoothly on a fixed ~2 s timeline, then holds near the end while Nano is still working.
// The percentage and counts only ever show what has really been processed, and the AI work itself is never delayed.
const MIN_VISIBLE_MS = 2000
const HOLD_AT = 0.95
const PACE_TICK_MS = 100
const FEED_STEPS = 10
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

function LeaveCategorizationDialog({ backLabel, onKeep, onLeave }: {
  backLabel: string
  onKeep: () => void
  onLeave: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    keep.current?.focus()
    return () => { modal?.close() }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="statement-import__panel categorization__dialog"
      aria-labelledby="leave-categorization-heading"
      aria-describedby="leave-categorization-description"
      onCancel={(event) => { event.preventDefault(); onKeep() }}
    >
      <h2 id="leave-categorization-heading" className="statement-import__panel-heading">Leave categorization?</h2>
      <p id="leave-categorization-description" className="text-muted">
        Your current analysis will be discarded. Processing may continue briefly in the background.
      </p>
      <div className="categorization__dialog-actions">
        <Button ref={keep} onClick={onKeep} className="statement-review__primary">Keep processing</Button>
        <Button variant="secondary" onClick={onLeave}>{backLabel}</Button>
      </div>
    </dialog>
  )
}

export function CategorizationPage() {
  const { result } = useStatementFlow()
  return result ? <CategorizationScreen statement={result} /> : <Navigate to="/import" replace />
}

function CategorizationScreen({ statement }: { statement: StatementResult }) {
  const { categorization } = useStatementFlow()
  const navigate = useNavigate()
  const backTo = statement.source === 'sample' ? '/import' : '/mapping'
  const backLabel = statement.source === 'sample' ? 'Back to upload' : 'Back to mapping'
  const approvedBack = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (
    categorization.isRunning(statement)
    && currentLocation.pathname !== nextLocation.pathname
    && !(approvedBack.current && nextLocation.pathname === backTo)
  ))
  useBeforeUnload(useCallback((event) => {
    if (!categorization.isRunning(statement)) return
    event.preventDefault()
    event.returnValue = true
  }, [categorization, statement]))
  const snapshot = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  const state = snapshot.status !== 'idle' && snapshot.statement === statement ? snapshot : null
  const complete = state?.status === 'complete'
  const error = state?.status === 'error' ? state.message : ''
  const [celebrated, setCelebrated] = useState(complete ? statement : null)
  const settle = useCallback(() => setCelebrated(statement), [statement])
  const settled = celebrated === statement
  const observed = state?.status === 'running' || state?.status === 'complete' ? state : null
  const total = observed?.total ?? statement.transactions.length
  const actualFraction = complete ? 1 : total ? (observed?.done ?? 0) / total : 0

  // Paced display: starts when this screen opens (or on retry). A run that was already complete when the screen
  // opened, or reduced-motion users, see the real state immediately.
  const [startedAt, setStartedAt] = useState(() => (complete || prefersReducedMotion() ? -Infinity : performance.now()))
  const [now, setNow] = useState(() => performance.now())
  const pace = Math.min(1, Math.max(0, (now - startedAt) / MIN_VISIBLE_MS))
  const shownFraction = Math.min(actualFraction, pace)
  const shownComplete = complete && pace >= 1
  // Independent check: requests to other servers from the moment analysis starts until the success tick
  // (the browser's own network log, not Artha's counters).
  const network = useNetworkWatch(!simulated && !shownComplete && !error)
  useEffect(() => {
    if (shownComplete || error || pace >= 1) return
    const timer = window.setInterval(() => setNow(performance.now()), PACE_TICK_MS)
    return () => window.clearInterval(timer)
  }, [shownComplete, error, pace])

  const done = shownComplete ? total : Math.floor(shownFraction * total)
  const percentage = shownComplete ? 100 : Math.floor(shownFraction * 100)
  const visualProgress = shownComplete ? 1 : Math.min(pace, complete ? 1 : HOLD_AT)
  // Reveal the real categorized rows in processing order, in ~10 readable steps (like the original batch rhythm),
  // never ahead of what has actually been categorized.
  const feed = observed?.feed
  const feedFraction = Math.min(actualFraction, Math.floor(pace * FEED_STEPS) / FEED_STEPS)
  const revealed = feed && actualFraction > 0 && startedAt !== -Infinity
    ? feed.slice(0, shownComplete ? feed.length : Math.floor(feed.length * Math.min(1, feedFraction / actualFraction)))
    : null
  const recent = revealed ? revealed.slice(-4).reverse() : observed?.recent ?? emptyFeed

  useEffect(() => { categorization.run(statement) }, [categorization, statement])

  function leave() {
    if (blocker.state !== 'blocked') return
    if (blocker.location.pathname === backTo && !blocker.location.search) {
      blocker.proceed()
      return
    }
    // A blocked wordmark click or history entry may point elsewhere. Use the back destination named in the dialog.
    blocker.reset()
    approvedBack.current = true
    void navigate(backTo, { replace: true })
    approvedBack.current = false
  }

  return (
    <StatementReviewLayout
      title="Transaction categorization"
      heading="Making sense of your spending."
      intro="We're organizing your transactions into meaningful categories."
    >
      <div className="statement-import__panel statement-review__panel categorization__panel">
        <section className="categorization__progress" aria-label="Categorization progress">
          <GlassPetalProgress percentage={percentage} visualProgress={visualProgress} complete={shownComplete} settled={settled} onSettled={settle} />
          <p className="categorization__count financial-data">{done} of {total} transactions processed</p>
          {!simulated && observed && (
            <p className="categorization__status text-muted" data-cloud-calls={observed.cloudCalls ?? 0}>
              <CloudOff size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} /> Cloud calls: <strong>{observed.cloudCalls ?? 0}</strong>
              {(observed.onDevice ?? 0) > 0 && <> · on-device: <strong>{observed.onDevice}</strong></>}
            </p>
          )}
          {!simulated && observed && network.supported && (
            <p className="categorization__status text-muted" data-network-requests={network.count}
              title="Measured by your browser's own network log (Resource Timing), not by Artha's code">
              <ShieldCheck size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} />{' '}
              Requests to other servers during analysis: <strong>{network.count}</strong>
              {network.count > 0 && <> ({network.hosts.join(', ')})</>}
            </p>
          )}
          <p className="categorization__status text-muted" role="status">
            {shownComplete ? 'Categorization complete' : error ? '' : 'Organizing your spending…'}
          </p>
          {error && (
            <div className="categorization__retry">
              <p role="alert">{error}</p>
              <Button variant="secondary" onClick={() => {
                setStartedAt(prefersReducedMotion() ? -Infinity : performance.now())
                setNow(performance.now())
                categorization.run(statement, true)
              }}>Try again</Button>
            </div>
          )}
        </section>
        <RecentTransactions transactions={recent} />
      </div>
      <nav className="statement-review__actions" aria-label="Categorization navigation">
        <Link className="statement-review__back" to={backTo} replace>← {backLabel}</Link>
        {shownComplete && settled && (
          <ButtonLink to="/dashboard" className="statement-review__primary">Explore my spending →</ButtonLink>
        )}
      </nav>
      <div className="categorization__footer">
        <p className="categorization__privacy text-muted">
          <Lock size={14} aria-hidden="true" />
          <span>Processing securely on your device.</span>
        </p>
        {!simulated && shownComplete && (state?.uncategorized ?? 0) > 0 && (
          <p className="categorization__privacy text-muted">
            <span>
              {(state?.onDevice ?? 0) > 0 ? '' : 'On-device AI isn’t available in this browser, so only known merchants were categorized. '}
              {state?.uncategorized} transactions are uncategorized; you can set their category on the dashboard.
            </span>
          </p>
        )}
        {simulated && <p className="categorization__simulation text-muted">Simulated categorization</p>}
      </div>
      {blocker.state === 'blocked' && (
        <LeaveCategorizationDialog backLabel={backLabel} onKeep={blocker.reset} onLeave={leave} />
      )}
    </StatementReviewLayout>
  )
}
