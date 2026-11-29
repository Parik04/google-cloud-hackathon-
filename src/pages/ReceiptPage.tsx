import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { ChevronDown, Cloud, LockKeyhole, Shield } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import { categoryLabel } from '../services/dashboard'
import { goalOptions, isCurrentReceipt } from '../services/financialGoal'
import type { PreparedReceipt } from '../services/financialGoal'
import type { Category } from '../types'
import './ReceiptPage.css'

const mockMode = import.meta.env.VITE_USE_MOCK !== 'false'
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const percentFormat = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 })
const languages = new Intl.DisplayNames('en', { type: 'language' })
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const monthLabel = (month: string) => monthFormat.format(new Date(`${month}-01T00:00:00Z`))

function ShieldEmblem() {
  return (
    <span className="receipt__emblem" aria-hidden="true">
      <Shield size={53} strokeWidth={1.25} />
      <LockKeyhole size={21} strokeWidth={1.7} />
    </span>
  )
}

function PrivacyPanels() {
  return (
    <div className="receipt__privacy-grid">
      <section className="statement-import__panel statement-review__panel receipt__panel" aria-labelledby="receipt-private">
        <h2 id="receipt-private"><Shield size={19} aria-hidden="true" />Stays on your device</h2>
        <ul>
          <li>Original bank statement</li>
          <li>Merchant names</li>
          <li>Individual transactions</li>
          <li>Individual transaction dates</li>
        </ul>
      </section>
      <section className="statement-import__panel statement-review__panel receipt__panel" aria-labelledby="receipt-shared">
        <h2 id="receipt-shared"><Cloud size={19} aria-hidden="true" />Shared for your plan</h2>
        <ul>
          <li>Rounded financial totals and category summaries</li>
          <li>Aggregate month labels, savings rate, and subscription summary</li>
          <li>Your financial goal, exact target amount, and target date</li>
          <li>Currency and language</li>
        </ul>
      </section>
    </div>
  )
}

function ReceiptSummary({ receipt }: { receipt: PreparedReceipt }) {
  const { payload, months: timeFrame } = receipt
  const { aggregates, goal, outputLanguage } = payload
  const { currency, income, months, spendByCategory, savingsRate, subscriptions } = aggregates
  const locale = currency === 'INR' ? 'en-IN' : 'en'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency })
  const roundedMoney = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
  const categories = Object.entries(spendByCategory)
  const outflowByMonth = months.map((_, index) => categories.reduce((total, [, values]) => total + values[index], 0))
  const exact = useMemo(() => JSON.stringify(payload, null, 2), [payload])

  return (
    <section className="statement-import__panel statement-review__panel receipt__panel receipt__summary" aria-labelledby="receipt-summary">
      <h2 id="receipt-summary">Your privacy receipt</h2>
      <div className="receipt__summary-grid">
        <div>
          <h3>Rounded financial totals</h3>
          <p className="text-muted">Money totals are rounded to the nearest 10 {currency}. Monthly amounts are grouped by month label.</p>
          <dl>
            <div><dt>Total inflow</dt><dd>{roundedMoney.format(sum(income))}</dd></div>
            <div><dt>Total outflow</dt><dd>{roundedMoney.format(sum(outflowByMonth))}</dd></div>
            <div><dt>Reported savings rate</dt><dd>{percentFormat.format(savingsRate)}</dd></div>
            <div><dt>Subscription count</dt><dd>{subscriptions.count.toLocaleString(locale)}</dd></div>
            <div><dt>Average monthly subscriptions</dt><dd>{roundedMoney.format(subscriptions.monthlyTotal)}</dd></div>
          </dl>
        </div>
        <div>
          <h3>Financial goal</h3>
          <dl>
            <div><dt>Selected goal</dt><dd>{goalOptions[goal.kind].title}</dd></div>
            <div><dt>Exact target amount</dt><dd>{money.format(goal.targetAmount)}</dd></div>
            <div><dt>Target date</dt><dd><time dateTime={goal.targetDate}>{dateFormat.format(new Date(`${goal.targetDate}T00:00:00Z`))}</time></dd></div>
            <div><dt>Time frame <small className="text-muted">(local selection)</small></dt><dd>{timeFrame} {timeFrame === 1 ? 'month' : 'months'}</dd></div>
            <div><dt>Currency</dt><dd>{currency}</dd></div>
            <div><dt>Output language</dt><dd>{languages.of(outputLanguage)} ({outputLanguage})</dd></div>
          </dl>
        </div>
      </div>
      <details className="receipt__details">
        <summary>Monthly summaries <ChevronDown size={17} aria-hidden="true" /></summary>
        {months.length ? (
          <div className="receipt__table-scroll" tabIndex={0} role="region" aria-label="Monthly summaries">
            <table><thead><tr><th scope="col">Month</th><th scope="col">Rounded inflow</th><th scope="col">Rounded outflow</th></tr></thead>
              <tbody>{months.map((month, index) => <tr key={month}>
                <th scope="row"><time dateTime={month}>{monthLabel(month)}</time></th>
                <td>{roundedMoney.format(income[index])}</td><td>{roundedMoney.format(outflowByMonth[index])}</td>
              </tr>)}</tbody></table>
          </div>
        ) : <p className="text-muted receipt__empty">No monthly totals in the selected dates.</p>}
      </details>
      <details className="receipt__details">
        <summary>Category summaries <ChevronDown size={17} aria-hidden="true" /></summary>
        {categories.length ? (
          <div className="receipt__table-scroll" tabIndex={0} role="region" aria-label="Rounded category totals by month">
            <table><thead><tr><th scope="col">Category</th><th scope="col">Rounded total</th>
              {months.map((month) => <th scope="col" key={month}><time dateTime={month}>{monthLabel(month)}</time></th>)}
            </tr></thead><tbody>{categories.map(([category, values]) => <tr key={category}>
              <th scope="row">{categoryLabel(category as Category)}</th><td>{roundedMoney.format(sum(values))}</td>
              {values.map((value, index) => <td key={months[index]}>{roundedMoney.format(value)}</td>)}
            </tr>)}</tbody></table>
          </div>
        ) : <p className="text-muted receipt__empty">No category totals in the selected dates.</p>}
      </details>
      <details className="receipt__details receipt__exact">
        <summary><span className="receipt__view-label">View exact data to be shared</span><span className="receipt__hide-label">Hide data preview</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <pre tabIndex={0} aria-label="Exact data to be shared"><code>{exact}</code></pre>
      </details>
    </section>
  )
}

function ReceiptScreen({ receipt }: { receipt: PreparedReceipt }) {
  const { planConsent } = useStatementFlow()
  const consent = useSyncExternalStore(planConsent.subscribe, planConsent.getSnapshot)
  const navigate = useNavigate()
  const mounted = useRef(false)
  const loading = consent.status === 'pending'
  const failed = consent.status === 'error' && consent.receipt === receipt

  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function approve() {
    if (await planConsent.approve(receipt) && mounted.current) void navigate('/plan')
  }

  return (
    <StatementReviewLayout title="Privacy receipt" heading="Your data. Your decision." intro="Review what will be shared before continuing."
      beforeHeading={<ShieldEmblem />}>
      <PrivacyPanels />
      {mockMode && <p className="receipt__mock-note text-muted">Mock mode · No data is sent to the cloud.</p>}
      <ReceiptSummary receipt={receipt} />
      <nav className="statement-review__actions receipt__navigation" aria-label="Privacy receipt navigation">
        <Link to="/goal" className="statement-review__back">← Back to goal</Link>
        <p className="receipt__consent-note text-muted" id="receipt-consent">This summary is used to generate your personalized financial plan.</p>
        <Button className="statement-review__primary" disabled={loading} aria-describedby="receipt-consent"
          onClick={() => { void approve() }}>Approve &amp; generate plan →</Button>
      </nav>
      <p className="statement-review__feedback text-muted" role="status">{loading
        ? consent.receipt === receipt ? 'Generating your plan…' : 'Finishing a previous request…' : ''}</p>
      {failed && <p className="statement-review__feedback is-error" role="alert">Your plan couldn’t be generated. Please try again.</p>}
    </StatementReviewLayout>
  )
}

export function ReceiptPage({ showPlan = false }: { showPlan?: boolean }) {
  const { result, categorization, receipt, dashboardRange, planConsent } = useStatementFlow()
  const state = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  const consent = useSyncExternalStore(planConsent.subscribe, planConsent.getSnapshot)
  if (!result) return <Navigate to="/import" replace />
  if (state.status !== 'complete' || state.statement !== result) return <Navigate to="/categorize" replace />
  if (!isCurrentReceipt(receipt, state.transactions, dashboardRange)) return <Navigate to="/goal" replace />
  if (!showPlan) return <ReceiptScreen receipt={receipt} />
  if (consent.status !== 'complete' || consent.receipt !== receipt) return <Navigate to="/receipt" replace />

  return (
    <StatementReviewLayout title="Financial plan" heading="Your plan is ready." intro="Your financial plan was generated from the receipt you approved.">
      <Link to="/receipt" className="statement-review__back mt-6">← Back to privacy receipt</Link>
    </StatementReviewLayout>
  )
}

export function PlanPlaceholderPage() {
  return <ReceiptPage showPlan />
}
