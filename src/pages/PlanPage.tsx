import { useId, useMemo, useState, useSyncExternalStore } from 'react'
import { Bookmark, Bus, Film, ListChecks, LockKeyhole, Plane, Repeat, ShoppingBag, ShoppingBasket, Target, Utensils } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '../components/Button'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import { api } from '../services/api'
import { goalOptions, isCurrentReceipt } from '../services/financialGoal'
import { buildTargetSchedule, personalizeApprovedPlan, planFeasibilityLabels, planGoalLabels } from '../services/financialPlan'
import type { ApprovedPlan } from '../services/planConsent'
import type { PersonalizedAction, PlanAction } from '../types'
import './PlanPage.css'

const mockMode = import.meta.env.VITE_USE_MOCK !== 'false'
const dates = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDate = (iso: string) => dates.format(new Date(`${iso}T00:00:00Z`))
const icons: Partial<Record<PlanAction['category'], typeof Target>> = {
  dining_delivery: Utensils, subscriptions: Repeat, shopping: ShoppingBag, entertainment: Film,
  transport: Bus, groceries: ShoppingBasket, travel: Plane,
}

function TargetSchedule({ approved, money, axisMoney }: {
  approved: ApprovedPlan; money: Intl.NumberFormat; axisMoney: Intl.NumberFormat
}) {
  const gradientId = useId()
  const goal = approved.payload.goal
  const { monthlySavingsNeeded } = approved.plan
  const { generatedOn } = approved
  const schedule = useMemo(() => buildTargetSchedule(goal, monthlySavingsNeeded, generatedOn), [goal, monthlySavingsNeeded, generatedOn])

  return (
    <section className="statement-import__panel statement-review__panel plan__panel" aria-labelledby="plan-schedule">
      <h2 id="plan-schedule">Your target schedule</h2>
      <p className="text-muted plan__note" id="plan-schedule-note">Target schedule, not actual progress or guaranteed savings.</p>
      {schedule ? (
        <>
          <div className="plan__chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={schedule.points} accessibilityLayer aria-label="Monthly cumulative target schedule" aria-describedby="plan-schedule-note"
                margin={{ top: 10, right: 16, bottom: 8, left: 0 }}>
                <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--artha-accent)" stopOpacity={0.26} />
                  <stop offset="100%" stopColor="var(--artha-accent)" stopOpacity={0.02} />
                </linearGradient></defs>
                <CartesianGrid vertical={false} stroke="var(--plan-divider)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: 'var(--artha-text-secondary)', fontSize: 11 }} />
                <YAxis width={66} tickFormatter={(value: number) => axisMoney.format(value)} domain={[0, goal.targetAmount]}
                  tickLine={false} axisLine={false} tick={{ fill: 'var(--artha-text-secondary)', fontSize: 11 }} />
                <Tooltip formatter={(value) => money.format(Number(value))} labelFormatter={(month) => {
                  const point = schedule.points[Number(month)]
                  return point ? `Month ${point.month} · ${formatDate(point.date)}${point.partial ? ' (partial period)' : ''}` : ''
                }} contentStyle={{ background: 'var(--artha-surface)', borderColor: 'var(--plan-divider)' }} />
                <Area type="monotone" dataKey="amount" name="Cumulative target" stroke="var(--artha-accent)" strokeWidth={2.5}
                  fill={`url(#${gradientId})`} isAnimationActive="auto" animationDuration={650} animationEasing="ease-out" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="plan__axis-caption text-muted">Month</p>
          {schedule.shortfall > 0 && <p className="plan__note" data-schedule-warning>The generated monthly target leaves a shortfall of {money.format(schedule.shortfall)} by the approved target date.</p>}
          {schedule.higherMonthlyTarget && <p className="plan__note" data-schedule-warning>The generated monthly target exceeds the amount needed over this period. The chart stops at the approved target amount.</p>}
        </>
      ) : <p className="plan__note">A schedule is unavailable for the generated monthly target and approved target date.</p>}
    </section>
  )
}

function ActionCard({ action, merchants, index, money }: {
  action: PlanAction; merchants?: PersonalizedAction['topMerchants']; index: number; money: Intl.NumberFormat
}) {
  const Icon = icons[action.category] ?? ListChecks
  return (
    <article className="statement-import__panel statement-review__panel plan__panel plan__action" style={{ animationDelay: `${Math.min(index, 4) * 55}ms` }}>
      <div className="plan__action-heading">
        <span className="plan__icon"><Icon size={20} aria-hidden="true" /></span>
        <h3>{action.title}</h3>
        <span className="plan__difficulty">{action.difficulty}</span>
      </div>
      <p className="plan__action-saving"><strong className="financial-data">{money.format(action.monthlySaving)}</strong> <span className="text-muted">potential monthly savings</span></p>
      <p className="text-muted plan__note">{action.detail}</p>
      {!!merchants?.length && (
        <div className="plan__merchants">
          <h4><LockKeyhole size={14} aria-hidden="true" /> Personalized on your device</h4>
          <p className="text-muted">Historical monthly average spending</p>
          <ul>{merchants.map(({ displayName, monthlyAverage }, index) => (
            <li key={`${displayName}-${index}`}><span>{displayName}</span><strong className="financial-data">{money.format(monthlyAverage)}</strong></li>
          ))}</ul>
        </div>
      )}
    </article>
  )
}

function PlanScreen({ approved }: { approved: ApprovedPlan }) {
  const { plan, payload, receipt, saveStatus, source } = approved
  const { planConsent } = useStatementFlow()
  const [retry, setRetry] = useState<{ plan: typeof plan; receipt: typeof receipt; result: ReturnType<typeof personalizeApprovedPlan> }>()
  const { goal, aggregates: { currency } } = payload
  const locale = currency === 'INR' ? 'en-IN' : 'en'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 })
  const axisMoney = new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 2 })
  const initialPersonalization = useMemo(() => personalizeApprovedPlan(api.personalize, plan, receipt), [plan, receipt])
  const local = retry?.plan === plan && retry.receipt === receipt ? retry.result : initialPersonalization
  const labels = planGoalLabels[goal.kind]

  return (
    <StatementReviewLayout title="Financial plan" heading="Your path forward." intro="Small steps today. Meaningful change tomorrow." mainClassName="plan">
      {mockMode && <p className="plan__mock-note text-muted">Mock mode · Simulated recommendations</p>}
      <div className="plan__content">
        <section className="statement-import__panel statement-review__panel plan__panel" aria-labelledby="plan-goal">
          <div className="plan__overview-heading">
            <h2 id="plan-goal"><span className="plan__icon"><Target size={22} aria-hidden="true" /></span>{goalOptions[goal.kind].title}</h2>
            <span className="plan__feasibility" data-feasibility={plan.feasibility}>{planFeasibilityLabels[plan.feasibility]}</span>
          </div>
          <dl className="plan__figures">
            <div><dt className="text-muted">{labels.target}</dt><dd>{money.format(goal.targetAmount)}</dd></div>
            <div><dt className="text-muted">{labels.monthly}</dt><dd>{money.format(plan.monthlySavingsNeeded)}</dd></div>
            <div><dt className="text-muted">Time frame</dt><dd>{receipt.months} {receipt.months === 1 ? 'month' : 'months'}</dd></div>
            <div><dt className="text-muted">Target date</dt><dd><time dateTime={goal.targetDate}>{formatDate(goal.targetDate)}</time></dd></div>
          </dl>
          <p>{plan.summary}</p>
          {!mockMode && (
            <p className="text-muted plan__note" data-source={source}>
              {source === 'in_cloud'
                ? 'Written by cloud Gemini from your Privacy Receipt only (rounded totals and your goal). The merchants under each step were added on this device.'
                : 'Written on this device.'}
            </p>
          )}
          <p className="text-muted plan__note">Feasibility is an estimate based on historical cash flow. Transfers, investments and incomplete statement periods can affect it.{goal.kind === 'pay_off_debt' && ' The debt calculation excludes interest.'}</p>
        </section>
        <TargetSchedule approved={approved} money={money} axisMoney={axisMoney} />
        <section className="plan__recommendations" aria-labelledby="plan-actions">
          <h2 id="plan-actions">Make it happen.</h2>
          <p className="text-muted plan__note">Small changes that could help you reach your goal.</p>
          {local.status === 'error' && (
            <div className="plan__personalization-error">
              <p role="alert">Local personalization couldn’t be loaded.</p>
              <Button variant="secondary" onClick={() => setRetry({ plan, receipt, result: personalizeApprovedPlan(api.personalize, plan, receipt) })}>Retry personalization</Button>
            </div>
          )}
          {plan.actions.length ? (
            <div className="plan__recommendation-grid">{plan.actions.map((action, index) => (
              <ActionCard key={action.id} action={action} merchants={local.status === 'ready' ? local.merchants.get(action.id) : undefined} money={money} index={index} />
            ))}</div>
          ) : (
            <div className="statement-import__panel statement-review__panel plan__panel plan__actions-empty text-muted">No additional recommendations were returned for this plan.</div>
          )}
        </section>
      </div>
      <nav className="statement-review__actions" aria-label="Financial plan navigation">
        <Link to="/dashboard" className="statement-review__back">← Back to dashboard</Link>
        <Button className="statement-review__primary" disabled={saveStatus === 'pending' || saveStatus === 'saved'}
          aria-describedby={mockMode ? 'plan-save-session' : undefined}
          onClick={() => { void planConsent.save(receipt, api.savePlan) }}><Bookmark size={16} aria-hidden="true" />Save my plan</Button>
      </nav>
      <p className="statement-review__feedback text-muted" role="status">{saveStatus === 'pending' ? 'Saving your plan…' : saveStatus === 'saved' ? 'Plan saved.' : ''}</p>
      {saveStatus === 'error' && <p className="statement-review__feedback is-error" role="alert">Your plan couldn’t be saved. Please try again.</p>}
      {mockMode && <p className="text-muted plan__session-note" id="plan-save-session">Saved plans are available during this session and are lost on refresh.</p>}
    </StatementReviewLayout>
  )
}

export function PlanPage() {
  const { result, categorization, receipt, dashboardRange, planConsent } = useStatementFlow()
  const state = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  const approved = useSyncExternalStore(planConsent.subscribe, planConsent.getSnapshot)
  if (!result) return <Navigate to="/import" replace />
  if (state.status !== 'complete' || state.statement !== result) return <Navigate to="/categorize" replace />
  if (!isCurrentReceipt(receipt, state.transactions, dashboardRange)) return <Navigate to="/goal" replace />
  if (approved.status !== 'complete' || approved.receipt !== receipt) return <Navigate to="/receipt" replace />
  return <PlanScreen approved={approved} />
}
