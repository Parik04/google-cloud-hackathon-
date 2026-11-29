import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import { Check, ChevronDown, CreditCard, PiggyBank, Shield, Wallet } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { StatementReviewLayout } from '../components/StatementReviewLayout'
import { useStatementFlow } from '../hooks/useStatementFlow'
import type { StatementResult } from '../hooks/useStatementFlow'
import { api } from '../services/api'
import {
  goalAmountFormat, goalDurations, goalKinds, goalOptions, goalTargetDate, isCurrentReceipt, parseGoalAmount, prepareGoalReceipt,
} from '../services/financialGoal'
import type { GoalDraft } from '../services/financialGoal'
import './GoalPage.css'

const goalIcons = { save_amount: PiggyBank, reduce_spending: Wallet, emergency_fund: Shield, pay_off_debt: CreditCard }

function GoalForm({ statement }: { statement: StatementResult }) {
  const { categorization, dashboardRange, goalDraft, setGoalDraft, setReceipt } = useStatementFlow()
  const navigate = useNavigate()
  const amountInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [validateAmount, setValidateAmount] = useState(false)
  const [editingAmount, setEditingAmount] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const currency = statement.mapping.currency
  const { formatter, digits } = goalAmountFormat(currency)
  const amount = parseGoalAmount(goalDraft.amount, digits)
  const amountError = validateAmount && 'error' in amount ? amount.error : ''

  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  function update(changes: Partial<GoalDraft>) {
    setGoalDraft((draft) => ({ ...draft, ...changes }))
    setReceipt(null)
    setSubmitError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    setSubmitError('')
    if ('error' in amount) {
      setValidateAmount(true)
      amountInput.current?.focus()
      return
    }

    pending.current = true
    setBusy(true)
    try {
      const prepared = await categorization.afterPendingWork(async () => {
        const current = categorization.getSnapshot()
        if (!mounted.current || current.status !== 'complete' || current.statement !== statement) return null
        const goal = { kind: goalDraft.kind, targetAmount: amount.amount, targetDate: goalTargetDate(new Date(), goalDraft.months) }
        return prepareGoalReceipt(api, current.transactions, dashboardRange, goal)
      })
      if (prepared && mounted.current) {
        setReceipt(prepared)
        void navigate('/receipt')
      }
    } catch {
      if (mounted.current) setSubmitError('The privacy receipt couldn’t be prepared. Please try again.')
    } finally {
      pending.current = false
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <StatementReviewLayout title="Financial goal" heading="What's your next goal?" intro="Let's give your money a purpose.">
      <form noValidate onSubmit={(event) => { void submit(event) }}>
        <div className="statement-import__panel statement-review__panel goal__panel" aria-busy={busy}>
          <fieldset className="goal__choices" disabled={busy}>
            <legend>What would you like to achieve?</legend>
            <div className="goal__grid">
              {goalKinds.map((kind) => {
                const { title, description } = goalOptions[kind]
                const Icon = goalIcons[kind]
                return (
                  <label className="goal__option" key={kind}>
                    <input className="sr-only" type="radio" name="goal" value={kind} checked={goalDraft.kind === kind}
                      aria-labelledby={`goal-${kind}-title`} aria-describedby={`goal-${kind}-description`}
                      onChange={() => update({ kind })} />
                    <span className="goal__card">
                      <Icon className="goal__icon" size={21} aria-hidden="true" />
                      <span><span id={`goal-${kind}-title`} className="goal__name">{title}</span>
                        <span id={`goal-${kind}-description`} className="goal__description text-muted">{description}</span></span>
                      <Check className="goal__check" size={17} aria-hidden="true" />
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          <div className="goal__settings">
            <div>
              <label className="goal__label" htmlFor="goal-amount">{goalOptions[goalDraft.kind].amountLabel}</label>
              <div className="goal__input-with-currency">
                <span className="text-muted" id="goal-currency">{currency}</span>
                <input id="goal-amount" ref={amountInput} type="text" inputMode="decimal" autoComplete="off"
                  required disabled={busy} className="financial-data" aria-invalid={Boolean(amountError)}
                  aria-describedby={`goal-currency${amountError ? ' goal-amount-error' : ''}`}
                  value={editingAmount || 'error' in amount ? goalDraft.amount : formatter.format(amount.amount)}
                  onFocus={() => setEditingAmount(true)} onBlur={() => {
                    setEditingAmount(false)
                    if (goalDraft.amount.trim()) setValidateAmount(true)
                  }} onChange={(event) => update({ amount: event.target.value })} />
              </div>
              {amountError && <p id="goal-amount-error" className="statement-review__feedback is-error goal__error" role="alert">{amountError}</p>}
            </div>
            <div>
              <label className="goal__label" htmlFor="goal-duration">Time frame</label>
              <div className="goal__select">
                <select id="goal-duration" disabled={busy} value={goalDraft.months}
                  onChange={(event) => update({ months: Number(event.target.value) as GoalDraft['months'] })}>
                  {goalDurations.map((months) => <option key={months} value={months}>{months} {months === 1 ? 'month' : 'months'}</option>)}
                </select>
                <ChevronDown className="text-muted" size={17} aria-hidden="true" />
              </div>
            </div>
          </div>
          {submitError && <p className="statement-review__feedback is-error" role="alert">{submitError}</p>}
        </div>
        <nav className="statement-review__actions" aria-label="Goal navigation">
          <Link className="statement-review__back" to="/dashboard">← Back to dashboard</Link>
          <Button className="statement-review__primary" type="submit" disabled={busy}>Continue →</Button>
        </nav>
      </form>
    </StatementReviewLayout>
  )
}

export function GoalPage({ showReceipt = false }: { showReceipt?: boolean }) {
  const { result, categorization, receipt, dashboardRange } = useStatementFlow()
  const state = useSyncExternalStore(categorization.subscribe, categorization.getSnapshot)
  if (!result) return <Navigate to="/import" replace />
  if (state.status !== 'complete' || state.statement !== result) return <Navigate to="/categorize" replace />
  if (!showReceipt) return <GoalForm statement={result} />
  if (!isCurrentReceipt(receipt, state.transactions, dashboardRange)) return <Navigate to="/goal" replace />

  return (
    <StatementReviewLayout title="Privacy receipt" heading="Privacy receipt" intro="Your privacy receipt is ready for review.">
      <Link className="statement-review__back mt-6" to="/goal">← Back to goal</Link>
    </StatementReviewLayout>
  )
}
