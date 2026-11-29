import type { Transaction } from '../types.ts'

export type DateRange = { start: string; end: string }
export type SortField = 'date' | 'description' | 'category' | 'amount'
export const allDates: DateRange = { start: '', end: '' }

export const categoryLabel = (category?: Transaction['category']) => category
  ? category.charAt(0).toUpperCase() + category.slice(1).replaceAll('_', ' ')
  : 'Uncategorized'

export function statementBounds(rows: Transaction[]): DateRange {
  let { start, end } = allDates
  for (const { date } of rows) {
    if (!start || date < start) start = date
    if (date > end) end = date
  }
  return { start, end }
}

export function filterDates(rows: Transaction[], { start, end }: DateRange) {
  return rows.filter(({ date }) => (!start || date >= start) && (!end || date <= end))
}

export function summarizeDashboard(rows: Transaction[], range: DateRange, bounds: DateRange) {
  const months = new Map<string, { inflow: number; outflow: number; count: number }>()
  const categories = new Map<string, number>()
  const start = range.start > bounds.start ? range.start : bounds.start
  const end = range.end && range.end < bounds.end ? range.end : bounds.end
  if (bounds.start && start <= end) {
    const [year, month] = start.slice(0, 7).split('-').map(Number)
    const [endYear, endMonth] = end.slice(0, 7).split('-').map(Number)
    for (let index = year * 12 + month - 1; index <= endYear * 12 + endMonth - 1; index++) {
      const key = `${String(Math.floor(index / 12)).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`
      months.set(key, { inflow: 0, outflow: 0, count: 0 })
    }
  }

  let inflow = 0
  let outflow = 0
  for (const row of rows) {
    const minor = Math.round(row.amount * 100)
    const month = months.get(row.date.slice(0, 7))
    if (month) month.count++
    if (minor >= 0) {
      inflow += minor
      if (month) month.inflow += minor
    } else {
      outflow -= minor
      if (month) month.outflow -= minor
      const category = row.category ?? 'uncategorized'
      categories.set(category, (categories.get(category) ?? 0) - minor)
    }
  }
  return {
    inflow: inflow / 100,
    outflow: outflow / 100,
    net: (inflow - outflow) / 100,
    rate: inflow ? (inflow - outflow) / inflow * 100 : null,
    categories: [...categories].sort((a, b) => b[1] - a[1]).map(([key, amount]) => ({
      key, name: key === 'uncategorized' ? 'Uncategorized' : categoryLabel(key as Transaction['category']),
      amount: amount / 100, share: amount / outflow,
    })),
    months: [...months].map(([month, values]) => ({ month, count: values.count, inflow: values.inflow / 100, outflow: values.outflow / 100 })),
  }
}

export function searchAndSort(rows: Transaction[], query: string, field: SortField, ascending: boolean) {
  const term = query.trim().toLowerCase()
  const matches = rows.filter((row) => !term || [row.rawDescription, row.date, categoryLabel(row.category)]
    .some((value) => value.toLowerCase().includes(term)))
  return matches.sort((a, b) => {
    const compare = field === 'date' ? a.date.localeCompare(b.date)
      : field === 'amount' ? a.amount - b.amount
      : field === 'description' ? a.rawDescription.localeCompare(b.rawDescription)
      : categoryLabel(a.category).localeCompare(categoryLabel(b.category))
    return ascending ? compare : -compare
  })
}
