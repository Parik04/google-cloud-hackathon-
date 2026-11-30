import type { CloudPayload, Goal, Transaction } from '../types.ts'
import type { PaisaApi } from './api.ts'
import { filterDates } from './dashboard.ts'
import type { DateRange } from './dashboard.ts'

export const goalOptions = {
  save_amount: { title: 'Save more', description: 'Build better saving habits.', amountLabel: 'How much would you like to save?' },
  reduce_spending: { title: 'Spend smarter', description: 'Reduce unnecessary expenses.', amountLabel: 'How much would you like to reduce your spending by in total?' },
  emergency_fund: { title: 'Emergency fund', description: 'Prepare for the unexpected.', amountLabel: 'How much would you like to set aside?' },
  pay_off_debt: { title: 'Pay off debt', description: 'Work towards becoming debt-free.', amountLabel: 'How much debt would you like to pay off?' },
} satisfies Record<Goal['kind'], { title: string; description: string; amountLabel: string }>

export const goalKinds = Object.keys(goalOptions) as Goal['kind'][]
export const goalDurations = [1, 3, 6, 12, 24] as const
export const goalLanguage = 'en'

export type GoalDraft = { kind: Goal['kind']; amount: string; months: typeof goalDurations[number] }
export const defaultGoalDraft: GoalDraft = { kind: 'save_amount', amount: '', months: 3 }

export type PreparedReceipt = {
  goal: Goal
  payload: CloudPayload
  months: GoalDraft['months']
  transactions: Transaction[]
  range: DateRange
}

export function goalAmountFormat(currency: string) {
  const locale = currency === 'INR' ? 'en-IN' : goalLanguage
  const currencyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency })
  const digits = Math.min(2, currencyFormat.resolvedOptions().maximumFractionDigits ?? 2)
  const formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return { formatter, digits }
}

export function parseGoalAmount(input: string, digits: number): { amount: number } | { error: string } {
  const value = input.trim()
  if (!value) return { error: 'Enter a target amount.' }
  const match = /^(-?)(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.(\d+))?$/.exec(value)
  if (!match) return { error: 'Enter a valid amount, such as a whole number.' }
  const [, sign, whole, fraction = ''] = match
  const amount = Number(`${sign}${whole.replaceAll(',', '')}.${fraction}`)
  if (amount <= 0) return { error: 'Enter an amount greater than zero.' }
  if (fraction.length > digits) return { error: digits ? `Use no more than ${digits} decimal places.` : 'Enter a whole amount for this currency.' }
  if (!Number.isSafeInteger(Math.round(amount * 100))) return { error: 'Enter a smaller target amount.' }
  return { amount }
}

export function goalTargetDate(today: Date, months: GoalDraft['months']) {
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + months + 1, 0)
  const day = Math.min(today.getDate(), endOfMonth.getDate())
  return `${String(endOfMonth.getFullYear()).padStart(4, '0')}-${String(endOfMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function prepareGoalReceipt(
  api: Pick<PaisaApi, 'aggregate' | 'buildPayload'>, transactions: Transaction[], range: DateRange, goal: Goal, months: GoalDraft['months'],
): PreparedReceipt {
  const aggregate = api.aggregate(filterDates(transactions, range))
  return { goal, payload: api.buildPayload(aggregate, goal, goalLanguage), months, transactions, range }
}

export function isCurrentReceipt(receipt: PreparedReceipt | null, transactions: Transaction[], range: DateRange): receipt is PreparedReceipt {
  return receipt !== null && receipt.transactions === transactions && receipt.range === range
}
