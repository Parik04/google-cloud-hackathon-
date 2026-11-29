import { CATEGORIES } from '../types.ts'
import type { Aggregates, Category, CloudPayload, Goal, Insight, Plan, PlanAction, Transaction } from '../types.ts'
import { parseMockDate } from './mockCsv.ts'

const goalKinds = ['save_amount', 'emergency_fund', 'reduce_spending', 'pay_off_debt']
const opportunities: readonly {
  category: Category
  title: string
  detail: string
  rate: number
  difficulty: PlanAction['difficulty']
}[] = [
  { category: 'dining_delivery', title: 'Order in less often', detail: 'Replace some delivery orders with meals prepared at home.', rate: 0.25, difficulty: 'easy' },
  { category: 'subscriptions', title: 'Review recurring subscriptions', detail: 'Pause services you rarely use.', rate: 0.35, difficulty: 'easy' },
  { category: 'shopping', title: 'Set a shopping limit', detail: 'Plan optional purchases in advance and postpone extras.', rate: 0.3, difficulty: 'medium' },
  { category: 'entertainment', title: 'Plan lower-cost outings', detail: 'Swap a few paid outings for lower-cost alternatives.', rate: 0.25, difficulty: 'easy' },
  { category: 'transport', title: 'Combine trips', detail: 'Use public transport on suitable routes and combine nearby errands.', rate: 0.2, difficulty: 'medium' },
  { category: 'groceries', title: 'Shop from a meal plan', detail: 'Plan meals around what you already have and compare unit prices.', rate: 0.12, difficulty: 'medium' },
  { category: 'travel', title: 'Reduce optional trip costs', detail: 'Review discretionary trips and choose lower-cost dates or routes.', rate: 0.2, difficulty: 'hard' },
]

function minorUnits(amount: number) {
  const units = Math.round(amount * 100)
  if (!Number.isFinite(amount) || !Number.isSafeInteger(units)) {
    throw new Error('The statement contains an invalid or oversized amount.')
  }
  return units
}

function totalMinor(amounts: readonly number[]) {
  const total = amounts.reduce((sum, amount) => sum + minorUnits(amount), 0)
  if (!Number.isSafeInteger(total)) throw new Error('A financial total exceeds the supported range.')
  return total
}

function totalSpending(agg: Aggregates) {
  return totalMinor(Object.values(agg.spendByCategory).flat())
}

function formatMoney(amount: number, currency: string, locale = currency === 'INR' ? 'en-IN' : 'en') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount)
}

export function aggregateMockTransactions(txns: Transaction[], currency: string): Aggregates {
  const months = [...new Set(txns.map(({ date }) => {
    if (parseMockDate(date, 'YMD') !== date) throw new Error('Transactions must have valid ISO dates.')
    return date.slice(0, 7)
  }))].sort()
  const monthIndices = new Map(months.map((month, index) => [month, index]))
  const income = months.map(() => 0)
  const spendByCategory: Aggregates['spendByCategory'] = {}
  const subscriptions = new Set<string>()

  for (const txn of txns) {
    const month = monthIndices.get(txn.date.slice(0, 7))!
    const amount = minorUnits(txn.amount)
    if (amount >= 0) {
      income[month] += amount
      continue
    }
    const category = txn.category && CATEGORIES.includes(txn.category) ? txn.category : 'other'
    const spending = spendByCategory[category] ??= months.map(() => 0)
    spending[month] -= amount
    if (category === 'subscriptions') subscriptions.add(txn.merchantKey)
  }

  const agg: Aggregates = {
    currency,
    months,
    income: income.map((amount) => amount / 100),
    spendByCategory: Object.fromEntries(
      Object.entries(spendByCategory).map(([category, values]) => [category, values.map((amount) => amount / 100)]),
    ),
    savingsRate: 0,
    subscriptions: { count: subscriptions.size, monthlyTotal: 0 },
  }
  const totalIncome = totalMinor(agg.income)
  const spend = totalSpending(agg)
  agg.savingsRate = totalIncome > 0 ? Math.max(0, (totalIncome - spend) / totalIncome) : 0
  agg.subscriptions.monthlyTotal = months.length
    ? Math.round(totalMinor(agg.spendByCategory.subscriptions ?? []) / months.length) / 100
    : 0
  return agg
}

export function mockInsights(agg: Aggregates): Insight[] {
  if (agg.months.length === 0) {
    return [{ text: 'Simulated insight. Import a statement to see spending patterns.', source: 'none' }]
  }
  const income = totalMinor(agg.income)
  const spending = totalSpending(agg)
  const largest = Object.entries(agg.spendByCategory)
    .map(([category, amounts]) => ({ category, total: totalMinor(amounts) }))
    .sort((a, b) => b.total - a.total)[0]
  const money = (minor: number) => formatMoney(minor / 100, agg.currency)
  const texts = [
    `Total inflow was ${money(income)} and total outflow was ${money(spending)}.`,
    largest
      ? `${largest.category.replaceAll('_', ' ')} was the largest outflow category at ${money(largest.total)}.${largest.category === 'other' ? ' Other can include uncategorized outflow.' : ''}`
      : 'The statement has no outgoing transactions.',
    `Subscriptions averaged ${formatMoney(agg.subscriptions.monthlyTotal, agg.currency)} per statement month.`,
  ]
  return texts.map((text) => ({ text: `Simulated insight. ${text}`, source: 'none' }))
}

function validateGoal(goal: Goal) {
  if (!goalKinds.includes(goal.kind)) throw new Error('Choose a supported goal.')
  if (goal.targetAmount <= 0 || minorUnits(goal.targetAmount) <= 0) {
    throw new Error('The goal amount must be positive.')
  }
  if (parseMockDate(goal.targetDate, 'YMD') !== goal.targetDate) {
    throw new Error('Enter a valid goal date in YYYY-MM-DD format.')
  }
}

export function buildMockPayload(agg: Aggregates, goal: Goal, outputLanguage: string): CloudPayload {
  validateGoal(goal)
  if (!/^[A-Z]{3}$/.test(agg.currency)) throw new Error('Enter a three-letter currency code.')
  try {
    if (!Intl.getCanonicalLocales(outputLanguage).length) throw new Error('Empty language code.')
  } catch {
    throw new Error('Choose a valid output language code.')
  }
  if (agg.months.some((month, index) => (
    !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) || (index > 0 && month <= agg.months[index - 1])
  ))) throw new Error('Statement months must be unique, sorted, and formatted as YYYY-MM.')

  const roundAmount = (amount: number) => {
    if (amount < 0) throw new Error('Aggregate amounts must be non-negative.')
    return Math.round(minorUnits(amount) / 1000) * 10
  }
  const roundSeries = (values: number[]) => {
    if (values.length !== agg.months.length) throw new Error('Each amount series must match the statement months.')
    return Array.from(values, roundAmount)
  }
  const spendByCategory: Aggregates['spendByCategory'] = {}
  for (const category of CATEGORIES) {
    const amounts = agg.spendByCategory[category]
    if (amounts) spendByCategory[category] = roundSeries(amounts)
  }
  if (!Number.isFinite(agg.savingsRate) || agg.savingsRate < 0 || agg.savingsRate > 1) {
    throw new Error('The savings rate must be between 0 and 1.')
  }
  if (!Number.isSafeInteger(agg.subscriptions.count) || agg.subscriptions.count < 0) {
    throw new Error('The subscription count must be a non-negative integer.')
  }

  // Build the receipt from allowed fields only. Never spread in transaction data.
  return {
    aggregates: {
      currency: agg.currency,
      months: [...agg.months],
      income: roundSeries(agg.income),
      spendByCategory,
      savingsRate: Math.round(agg.savingsRate * 100) / 100,
      subscriptions: { count: agg.subscriptions.count, monthlyTotal: roundAmount(agg.subscriptions.monthlyTotal) },
    },
    goal: { kind: goal.kind, targetAmount: goal.targetAmount, targetDate: goal.targetDate },
    outputLanguage,
  }
}

export function generateMockPlan(payload: CloudPayload, now: Date): Plan {
  const { aggregates, goal, outputLanguage } = buildMockPayload(payload.aggregates, payload.goal, payload.outputLanguage)
  const target = new Date(`${goal.targetDate}T00:00:00Z`)
  const today = new Date(0)
  today.setUTCFullYear(now.getFullYear(), now.getMonth(), now.getDate())
  if (target.getTime() <= today.getTime()) throw new Error('Choose a goal date in the future.')

  const lastDayOfTargetMonth = new Date(target)
  lastDayOfTargetMonth.setUTCMonth(target.getUTCMonth() + 1, 0)
  const anniversaryDay = Math.min(today.getUTCDate(), lastDayOfTargetMonth.getUTCDate())
  const monthsToGoal = (target.getUTCFullYear() - today.getUTCFullYear()) * 12
    + target.getUTCMonth() - today.getUTCMonth()
    + Number(target.getUTCDate() > anniversaryDay)
  const needed = Math.ceil(minorUnits(goal.targetAmount) / monthsToGoal)
  const statementMonths = aggregates.months.length || 1
  const monthlyBalance = Math.floor((totalMinor(aggregates.income) - totalSpending(aggregates)) / statementMonths)
  const baseline = goal.kind === 'reduce_spending' ? 0 : monthlyBalance
  let remaining = Math.max(0, needed - baseline)
  const cashToFind = remaining

  const offers = opportunities.map((opportunity) => ({
    opportunity,
    capacity: Math.floor(totalMinor(aggregates.spendByCategory[opportunity.category] ?? []) * opportunity.rate / statementMonths),
  })).filter(({ capacity }) => capacity > 0).sort((a, b) => b.capacity - a.capacity).slice(0, 5)

  const actions: PlanAction[] = []
  for (const { opportunity, capacity } of offers) {
    if (remaining === 0) break
    const saving = Math.min(capacity, remaining)
    remaining -= saving
    actions.push({
      id: `mock-${opportunity.category}`,
      category: opportunity.category,
      title: opportunity.title,
      detail: opportunity.detail,
      monthlySaving: saving / 100,
      difficulty: opportunity.difficulty,
    })
  }

  const feasibility = cashToFind === 0 ? 'on_track' : remaining === 0 ? 'stretch' : 'unrealistic'
  // The mock has English templates. A supported locale can still format amounts.
  const locale = outputLanguage === 'en' && aggregates.currency === 'INR' ? 'en-IN' : outputLanguage
  const money = (amount: number) => formatMoney(amount / 100, aggregates.currency, locale)
  const outcome = feasibility === 'on_track'
    ? 'Your current monthly surplus covers the target.'
    : feasibility === 'stretch'
      ? 'The suggested cuts can cover the remaining monthly gap.'
      : `The suggested cuts leave a monthly shortfall of ${money(remaining)}. Try a later date or a smaller goal.`

  return {
    summary: `Simulated plan. The target calls for ${money(needed)} a month over ${monthsToGoal} ${monthsToGoal === 1 ? 'month' : 'months'}. ${outcome}`,
    monthlySavingsNeeded: needed / 100,
    feasibility,
    actions,
  }
}

export function personalizeMockPlan(plan: Plan, txns: Transaction[]) {
  const months = new Set(txns.map((txn) => txn.date.slice(0, 7))).size || 1
  return plan.actions.map((action) => {
    const merchants = new Map<string, { displayName: string; total: number }>()
    for (const txn of txns) {
      if (txn.category !== action.category || txn.amount >= 0) continue
      const entry = merchants.get(txn.merchantKey)
      merchants.set(txn.merchantKey, {
        displayName: entry?.displayName ?? txn.displayName,
        total: (entry?.total ?? 0) - minorUnits(txn.amount),
      })
    }
    const topMerchants = [...merchants.values()]
      .sort((a, b) => b.total - a.total || a.displayName.localeCompare(b.displayName))
      .slice(0, 3)
      .map(({ displayName, total }) => ({ displayName, monthlyAverage: Math.round(total / months) / 100 }))
    return { ...action, topMerchants }
  })
}
