import type { Goal, Plan } from '../types.ts'
import type { PaisaApi } from './api.ts'
import { filterDates } from './dashboard.ts'
import type { PreparedReceipt } from './financialGoal.ts'
import { parseMockDate } from './mockCsv.ts'

export const planFeasibilityLabels = {
  on_track: 'On track', stretch: 'Stretch goal', unrealistic: 'Unlikely at current cash flow',
} satisfies Record<Plan['feasibility'], string>

export const planGoalLabels = {
  save_amount: { target: 'Savings target', monthly: 'Monthly savings target' },
  reduce_spending: { target: 'Total spending reduction', monthly: 'Monthly spending reduction' },
  emergency_fund: { target: 'Emergency fund target', monthly: 'Monthly set-aside' },
  pay_off_debt: { target: 'Debt payoff target', monthly: 'Monthly debt payoff target' },
} satisfies Record<Goal['kind'], { target: string; monthly: string }>

export function localCalendarDate(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthAnniversary(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const lastDay = new Date(0)
  lastDay.setUTCFullYear(year, month - 1 + months + 1, 0)
  const max = lastDay.toISOString().slice(0, 10)
  return `${max.slice(0, 7)}-${String(Math.min(day, lastDay.getUTCDate())).padStart(2, '0')}`
}

export function buildTargetSchedule(goal: Goal, monthlyTarget: number, generatedOn: string) {
  const targetMinor = Math.round(goal.targetAmount * 100)
  const monthlyMinor = Math.round(monthlyTarget * 100)
  if (parseMockDate(generatedOn, 'YMD') !== generatedOn || parseMockDate(goal.targetDate, 'YMD') !== goal.targetDate
    || generatedOn >= goal.targetDate || !Number.isSafeInteger(targetMinor) || targetMinor <= 0
    || !Number.isSafeInteger(monthlyMinor) || monthlyMinor <= 0) return null

  const points = [{ month: 0, date: generatedOn, amount: 0, partial: false }]
  let total = 0
  for (let month = 1; ; month++) {
    const anniversary = monthAnniversary(generatedOn, month)
    const last = anniversary >= goal.targetDate
    total += Math.min(monthlyMinor, targetMinor - total)
    points.push({ month, date: last ? goal.targetDate : anniversary, amount: total / 100, partial: last && anniversary !== goal.targetDate })
    if (last) break
  }

  return {
    points,
    shortfall: (targetMinor - total) / 100,
    higherMonthlyTarget: monthlyMinor > Math.ceil(targetMinor / (points.length - 1)),
  }
}

export function personalizeApprovedPlan(personalize: PaisaApi['personalize'], plan: Plan, receipt: PreparedReceipt) {
  try {
    const actions = personalize(plan, filterDates(receipt.transactions, receipt.range))
    return { status: 'ready', merchants: new Map(actions.map(({ id, topMerchants }) => [id, topMerchants])) } as const
  } catch {
    return { status: 'error' } as const
  }
}
