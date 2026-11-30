import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allDates, filterDates, searchAndSort, statementBounds, summarizeDashboard } from '../src/services/dashboard.ts'
import { createCategorization } from '../src/services/categorization.ts'
import { createMockService } from '../src/services/mock.ts'

const row = (date, amount, category, name = 'Fictional merchant') => ({ date, amount, category, rawDescription: name })
const tick = () => new Promise((resolve) => setImmediate(resolve))

test('totals use signed amounts, keep Other separate, and show missing months chronologically', () => {
  const rows = [row('2026-03-02', -110.15, 'other'), row('2026-01-01', 100, 'transfers_people'),
    row('2026-01-10', -79.85), row('2026-03-05', -10, 'investments_savings')]
  const bounds = statementBounds(rows)
  assert.deepEqual(bounds, { start: '2026-01-01', end: '2026-03-05' })
  const result = summarizeDashboard(rows, allDates, bounds)
  assert.deepEqual([result.inflow, result.outflow, result.net, result.rate], [100, 200, -100, -100])
  assert.deepEqual(result.categories.map(({ name }) => name), ['Other', 'Uncategorized', 'Investments savings'])
  assert.equal(result.categories[0].share, 0.55075)
  assert.deepEqual(result.months[1], { month: '2026-02', inflow: 0, outflow: 0, count: 0 })
})

test('date endpoints are inclusive and empty or zero-inflow selections are safe', () => {
  const rows = [row('2026-01-01', 20), row('2026-02-01', -25)]
  const bounds = statementBounds(rows)
  const range = { start: '2026-02-01', end: '2026-02-01' }
  const summary = summarizeDashboard(filterDates(rows, range), range, bounds)
  assert.deepEqual([summary.net, summary.rate], [-25, null])
  const empty = { start: '2026-03-01', end: '' }
  assert.deepEqual(summarizeDashboard(filterDates(rows, empty), empty, bounds), {
    inflow: 0, outflow: 0, net: 0, rate: null, categories: [], months: [],
  })
  const credit = { start: '', end: '2026-01-01' }
  const positive = summarizeDashboard(filterDates(rows, credit), credit, bounds)
  assert.deepEqual([positive.outflow, positive.rate, positive.categories.length], [0, 100, 0])
})

test('search and sorting are case-insensitive and preserve the original statement order', () => {
  const rows = [row('2026-01-01', -10, 'other', 'Market One'), row('2026-01-05', -30, undefined, 'Market Two')]
  assert.deepEqual(searchAndSort(rows, ' market ', 'date', false), [rows[1], rows[0]])
  assert.deepEqual(searchAndSort(rows, 'uncategorized', 'amount', true), [rows[1]])
  assert.equal(rows[0].rawDescription, 'Market One')
})

test('the full serialized correction response drives filtered totals, categories and insights', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const file = new File(['Date,Description,Amount,Currency\n2026-01-01,Swiggy,-15,INR\n2026-02-01,Swiggy,-25,INR\n2026-02-02,Swiggy,10,INR'], 'fictional.csv')
  const { mapping } = await api.previewImport(file)
  const statement = { transactions: await api.importWithMapping(file, mapping) }
  const store = createCategorization(api.categorize)
  store.run(statement)
  await store.afterPendingWork(async () => {})
  const first = store.correct(statement, () => api.correctCategory(statement.transactions[0].id, 'subscriptions'))
  const second = store.correct(statement, () => api.correctCategory(statement.transactions[0].id, 'groceries'))
  assert.deepEqual(await Promise.all([first, second]), [true, true])
  const { transactions } = store.getSnapshot()
  assert.deepEqual(transactions.map(({ category }) => category), ['groceries', 'groceries', undefined])
  const filtered = filterDates(transactions, { start: '2026-02-01', end: '' })
  const insights = await api.insights(api.aggregate(filtered))
  assert.match(insights[0].text, /Total inflow/)
  assert.match(insights[1].text, /groceries was the largest outflow/)
})

test('an abandoned correction cannot publish into a replaced statement', async () => {
  const statement = { transactions: [row('2026-01-01', -10)] }
  const store = createCategorization(async (rows) => rows)
  store.run(statement)
  await tick()
  const pending = Promise.withResolvers()
  const correction = store.correct(statement, () => pending.promise)
  await tick()
  store.clear()
  pending.resolve([row('2026-01-01', -10, 'shopping')])
  assert.equal(await correction, false)
  assert.equal(store.getSnapshot().status, 'idle')
})
