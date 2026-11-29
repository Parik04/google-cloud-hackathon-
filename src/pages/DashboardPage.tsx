import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import { BarChart3, CircleDollarSign, Lightbulb } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { ButtonLink } from '../components/Button'
import { DashboardCharts } from '../components/DashboardCharts'
import { DashboardTransactions } from '../components/DashboardTransactions'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import type { StatementResult } from '../hooks/useStatementFlow'
import { api } from '../services/api'
import { allDates, filterDates, statementBounds, summarizeDashboard } from '../services/dashboard'
import type { Aggregates, Category, Insight, Transaction } from '../types'
import './DashboardPage.css'

const tabs = ['Overview', 'Transactions', 'Insights'] as const
const insightIcons = [CircleDollarSign, BarChart3, Lightbulb]
const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
const formatDate = (date: string) => dateFormatter.format(new Date(`${date}T00:00:00Z`))
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const simulated = import.meta.env.VITE_USE_MOCK !== 'false'

function InsightsPanel({ aggregate }: { aggregate: Aggregates }) {
  const [response, setResponse] = useState<{ aggregate: Aggregates; values: Insight[] } | { aggregate: Aggregates; error: true }>()
  useEffect(() => {
    if (!aggregate.months.length) return
    let current = true
    void api.insights(aggregate).then(
      (values) => { if (current) setResponse({ aggregate, values }) },
      () => { if (current) setResponse({ aggregate, error: true }) },
    )
    return () => { current = false }
  }, [aggregate])

  return (
    <section aria-labelledby="dashboard-insights-heading">
      <h2 id="dashboard-insights-heading" className="dashboard__section-title">A little more insight.</h2>
      {simulated && <p className="dashboard__insight-note text-muted">Simulated insights based on your statement totals.</p>}
      {aggregate.months.length === 0 ? <p className="dashboard__empty text-muted">No transactions in the selected dates.</p>
        : response?.aggregate !== aggregate ? <p role="status" className="dashboard__empty text-muted">Loading insights…</p>
        : 'error' in response ? <p role="alert" className="statement-review__feedback is-error">Insights couldn’t be loaded.</p>
        : <ul className="dashboard__insights">{response.values.map(({ text }, index) => {
          const Icon = insightIcons[index % insightIcons.length]
          return <li className="statement-import__panel dashboard__glass dashboard__insight" key={`${index}-${text}`}>
            <Icon size={19} aria-hidden="true" /><p>{text.replace(/^Simulated insight\. /, '')}</p>
          </li>
        })}</ul>}
    </section>
  )
}

function SpendingDashboard({ statement, transactions, goal }: { statement: StatementResult; transactions: Transaction[]; goal: boolean }) {
  const { categorization, dashboardRange, setDashboardRange } = useStatementFlow()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview')
  const [customRange, setCustomRange] = useState(Boolean(dashboardRange.start || dashboardRange.end))
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [feedback, setFeedback] = useState({ message: '', error: false })
  const bounds = useMemo(() => statementBounds(transactions), [transactions])
  const rows = useMemo(() => filterDates(transactions, dashboardRange), [transactions, dashboardRange])
  const aggregate = useMemo(() => api.aggregate(rows), [rows])
  const summary = useMemo(() => summarizeDashboard(rows, dashboardRange, bounds), [rows, dashboardRange, bounds])
  const currency = statement.mapping.currency
  const locale = currency === 'INR' ? 'en-IN' : undefined
  const money = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: Math.max(2,
    new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2) }), [locale, currency])
  const axisMoney = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }), [locale, currency])
  const signedMoney = useMemo(() => new Intl.NumberFormat(locale, { ...money.resolvedOptions(), signDisplay: 'exceptZero' }), [locale, money])
  const { start, end } = dashboardRange

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const key = event.key
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(key)) return
    event.preventDefault()
    const next = tabs[key === 'Home' ? 0 : key === 'End' ? tabs.length - 1
      : (index + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    setTab(next)
    document.getElementById(`dashboard-tab-${next}`)?.focus()
  }

  async function correct(id: string, category: Category) {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setFeedback({ message: '', error: false })
    try {
      if (await categorization.correct(statement, () => api.correctCategory(id, category))) {
        setFeedback({ message: 'Categories updated.', error: false })
      }
    } catch {
      setFeedback({ message: 'Categories couldn’t be updated. Try again.', error: true })
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  if (goal) {
    return (
      <StatementReviewLayout title="Financial goal" heading="Create my financial plan" intro="Your selected statement totals are ready for goal selection.">
        <div className="statement-import__panel dashboard__glass">
          <p>{rows.length.toLocaleString()} transactions in the selected dates · {aggregate.currency}</p>
          <p className="financial-data text-muted">Net cash flow {signedMoney.format(summary.net)}</p>
        </div>
        <Link to="/dashboard" className="statement-review__back mt-6">← Back to dashboard</Link>
      </StatementReviewLayout>
    )
  }

  const cards = [
    { label: 'Total inflow', value: money.format(summary.inflow) },
    { label: 'Total outflow', value: money.format(summary.outflow) },
    { label: 'Net cash flow', value: signedMoney.format(summary.net) },
    { label: 'Net cash flow rate', value: summary.rate === null ? '—' : percent.format(summary.rate / 100) },
  ]

  return (
    <StatementReviewLayout title="Spending dashboard" heading="Your money, in focus."
      intro="A clearer picture of your financial activity." mainClassName="dashboard">
      <div className="dashboard__filters">
        <p className="text-muted">{bounds.start ? <>Statement period <time dateTime={bounds.start}>{formatDate(bounds.start)}</time> – <time dateTime={bounds.end}>{formatDate(bounds.end)}</time></> : 'No statement dates available'}</p>
        <div className="dashboard__range">
          <label>Date filter<select value={customRange ? 'custom' : 'all'} onChange={(event) => {
            setCustomRange(event.target.value === 'custom')
            if (event.target.value === 'all') setDashboardRange(allDates)
          }}><option value="all">All dates</option><option value="custom">Custom range</option></select></label>
          {customRange && <>
            <label>From<input type="date" value={start} onChange={(event) => setDashboardRange({ start: event.target.value, end })} /></label>
            <label>To<input type="date" value={end} onChange={(event) => setDashboardRange({ start, end: event.target.value })} /></label>
          </>}
        </div>
        {start && end && start > end && <p role="alert" className="statement-review__feedback is-error">The end date must be on or after the start date.</p>}
      </div>
      <div className="dashboard__tabs" role="tablist" aria-label="Spending dashboard">{tabs.map((label, index) => (
        <button key={label} id={`dashboard-tab-${label}`} type="button" role="tab" aria-selected={tab === label}
          tabIndex={tab === label ? 0 : -1} aria-controls={`dashboard-panel-${label}`} onClick={() => setTab(label)} onKeyDown={(event) => moveTab(event, index)}>{label}</button>
      ))}</div>
      {tabs.map((label) => <div key={label} id={`dashboard-panel-${label}`} role="tabpanel" aria-labelledby={`dashboard-tab-${label}`} hidden={label !== tab} tabIndex={0}>
        {label === 'Overview' && tab === label && <>
          <dl className="dashboard__metrics">{cards.map(({ label: name, value }) => (
            <div key={name} className="statement-import__panel dashboard__glass dashboard__metric">
              <dt className="text-muted">{name}</dt><dd className="financial-data">{value}</dd>
            </div>
          ))}</dl>
          <DashboardCharts summary={summary} money={money} axisMoney={axisMoney} />
        </>}
        {label === 'Transactions' && tab === label && <DashboardTransactions rows={rows} money={signedMoney} formatDate={formatDate}
          busy={busy} feedback={feedback} correct={(id, category) => { void correct(id, category) }} />}
        {label === 'Insights' && tab === label && <InsightsPanel aggregate={aggregate} />}
      </div>)}
      <div className="dashboard__plan"><ButtonLink to="/goal" className="statement-review__primary">Create my financial plan →</ButtonLink></div>
    </StatementReviewLayout>
  )
}

export function DashboardPage({ goal = false }: { goal?: boolean }) {
  const { result, categorization } = useStatementFlow()
  const state = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  if (!result) return <Navigate to="/import" replace />
  if (state.status !== 'complete' || state.statement !== result) return <Navigate to="/categorize" replace />
  return <SpendingDashboard statement={result} transactions={state.transactions} goal={goal} />
}
