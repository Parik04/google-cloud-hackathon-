import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMockSampleFile, createMockService, mockApi, resetMockData } from '../src/services/mock.ts'

const now = () => new Date('2026-11-29T12:00:00Z')
const fastMock = (options = {}) => createMockService({ delayScale: 0, now, ...options })
const csv = (text) => new File([text], 'fictional.csv', { type: 'text/csv' })
const goal = { kind: 'save_amount', targetAmount: 15000, targetDate: '2026-12-29' }
const noProgress = () => {}
const cents = (amount) => Math.round(amount * 100)
const sumCents = (values) => values.reduce((sum, value) => sum + cents(value), 0)

async function importFile(api, file = createMockSampleFile()) {
  const { mapping } = await api.previewImport(file)
  return api.importWithMapping(file, mapping)
}

test('exports the shared 13-method mock and a separate reset helper', () => {
  const methods = [
    'onDeviceStatus', 'startOnDeviceDownload', 'previewImport', 'importWithMapping',
    'categorize', 'correctCategory', 'aggregate', 'insights', 'buildPayload', 'generatePlan',
    'personalize', 'savePlan', 'deleteAllLocalData',
  ]
  assert.deepEqual(Object.keys(mockApi).sort(), methods.sort())
  assert(methods.every((method) => typeof mockApi[method] === 'function'))
  assert.equal(typeof resetMockData, 'function')
})

test('the default mock exposes a pending state before completing an async request', async () => {
  const { api } = createMockService()
  let completed = false
  const status = api.onDeviceStatus().then((value) => {
    completed = true
    return value
  })
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(completed, false)
  assert.equal(await status, 'available')
})

test('imports the 120-row INR sample and categorizes it in ten offline batches', async (context) => {
  const network = context.mock.method(globalThis, 'fetch', () => assert.fail('Mock mode attempted a network request'))
  const { api } = fastMock()
  const file = createMockSampleFile()
  const preview = await api.previewImport(file)
  assert.deepEqual(preview.headers, ['Date', 'Description', 'Amount', 'Currency'])
  assert.equal(preview.sampleRows.length, 5)
  assert.deepEqual(preview.mapping, {
    date: 'Date', description: 'Description', amount: 'Amount', dateFormat: 'YMD', currency: 'INR', source: 'heuristic',
  })
  assert.deepEqual(preview.warnings, [])

  const rows = await api.importWithMapping(file, preview.mapping)
  assert.equal(rows.length, 120)
  assert.equal(new Set(rows.map((row) => row.id)).size, 120)
  assert(rows.every((row) => row.category === undefined && row.categorySource === 'uncategorized'))
  assert(rows.some((row) => row.rawDescription === 'Tata 1mg, Pharmacy'))

  const progress = []
  const categorized = await api.categorize(rows, (update) => {
    progress.push(structuredClone(update))
    if (update.latest.length) update.latest[0].amount = 0
    update.bySource.rule = -1
  })
  assert.equal(progress.length, 11)
  for (const [index, update] of progress.entries()) {
    assert.equal(update.done, index * 12)
    assert.equal(update.total, 120)
    assert.equal(update.cloudCalls, 0)
    assert.equal(update.latest.length, index === 0 ? 0 : 12)
    assert.equal(Object.values(update.bySource).reduce((sum, count) => sum + count, 0), update.done)
  }
  assert(progress.at(-1).bySource.rule > 0)
  assert(progress.at(-1).bySource.on_device > 0)
  assert(progress.at(-1).bySource.cache > 0)
  assert.deepEqual(categorized.map(({ amount }) => amount), rows.map(({ amount }) => amount))
  assert(rows.every(({ category }) => category === undefined))
  assert.equal(network.mock.callCount(), 0)

  const agg = api.aggregate(categorized)
  assert.deepEqual(agg.months, ['2026-08', '2026-09', '2026-10'])
  assert.deepEqual(agg.income, [82760, 82760, 82760])
  assert.deepEqual(agg.subscriptions, { count: 3, monthlyTotal: 917 })
  for (const [index, month] of agg.months.entries()) {
    const spending = categorized.filter((row) => row.date.startsWith(month) && row.amount < 0)
    assert.equal(sumCents(Object.values(agg.spendByCategory).map((amounts) => amounts[index])), -sumCents(spending.map(({ amount }) => amount)))
  }
  assert.equal(
    agg.savingsRate,
    (sumCents(agg.income) - sumCents(Object.values(agg.spendByCategory).flat())) / sumCents(agg.income),
  )
})

test('handles quoted and multiline CSV fields, debit/credit columns, and regional dates', async () => {
  const { api } = fastMock()
  const file = csv('\uFEFFPosting Date;Narration;Withdrawal;Deposit;CCY\r\n'
    + '31/08/2026;"Corner shop; ""special""\nfictional";"1,234.56";;USD\r\n'
    + '01/09/2026;"Fictional payroll";;2500.75;USD')
  const preview = await api.previewImport(file)
  assert.equal(preview.mapping.dateFormat, 'DMY')
  assert.equal(preview.mapping.currency, 'USD')
  assert.equal(preview.mapping.debit, 'Withdrawal')
  assert.equal(preview.mapping.credit, 'Deposit')
  const rows = await api.importWithMapping(file, preview.mapping)
  assert.deepEqual(rows.map((row) => [row.date, row.amount]), [['2026-08-31', -1234.56], ['2026-09-01', 2500.75]])
  assert.equal(rows[0].rawDescription, 'Corner shop; "special"\nfictional')
  assert.equal(api.aggregate(rows).currency, 'USD')

  const signed = csv('Date\tDescription\tAmount\n10/31/2026\tFictional rent\t(₹1,23,456.78)\n'
    + '11/01/2026\tFictional refund\t₹0.01 CR')
  const signedPreview = await api.previewImport(signed)
  assert.equal(signedPreview.mapping.dateFormat, 'MDY')
  assert.deepEqual((await api.importWithMapping(signed, signedPreview.mapping)).map(({ amount }) => amount), [-123456.78, 0.01])
})

test('gives actionable errors for invalid files, mappings, dates, amounts, and currencies', async () => {
  const { api } = fastMock()
  await assert.rejects(api.previewImport(csv('')), /header and at least one/)
  await assert.rejects(api.previewImport(csv('Date,date,Amount\n2026-08-01,hello,10')), /unique/)
  await assert.rejects(api.previewImport(csv('Date,Description,Amount\n2026-08-01,hello')), /different number/)
  await assert.rejects(api.previewImport(csv('Date,Description,Amount\n2026-08-01,"hello,10')), /unclosed quote/)

  const ambiguous = await api.previewImport(csv('Date,Memo,Amount\n04/05/2026,Fictional shop,-10'))
  assert(ambiguous.warnings.some((warning) => /day-first or month-first/.test(warning)))
  const manual = csv('When,Details,Value\n2026-08-01,Fictional shop,-10')
  const { mapping, warnings } = await api.previewImport(manual)
  assert(warnings.some((warning) => /Select a date/.test(warning)))
  await assert.rejects(api.importWithMapping(manual, mapping), /Map date and description/)
  const edited = { ...mapping, date: 'When', amount: 'Value', dateFormat: 'YMD', source: 'user' }
  assert.equal((await api.importWithMapping(manual, edited))[0].amount, -10)
  await assert.rejects(api.importWithMapping(manual, { ...edited, amount: 'Details' }), /different, existing/)
  await assert.rejects(api.importWithMapping(manual, { ...edited, currency: 'rupees' }), /three-letter/)
  await assert.rejects(importFile(api, csv('Date,Description,Amount\n2026-02-30,Fictional shop,-10')), /invalid date/)
  await assert.rejects(importFile(api, csv('Date,Description,Amount\n2026-02-28,,-10')), /missing a description/)
  await assert.rejects(importFile(api, csv('Date,Description,Amount\n2026-02-28,Fictional shop,12oops')), /invalid amount/)
  await assert.rejects(importFile(api, csv('Date,Description,Debit,Credit\n2026-02-28,Fictional shop,10,15')), /debit\/credit pair/)
  await assert.rejects(importFile(api, csv('Date,Description,Amount,Currency\n2026-08-01,Fictional shop,1,INR\n2026-08-02,Fictional shop,1,USD')), /one currency/)
  assert.equal(api.aggregate([]).currency, 'INR')
})

test('corrects merchant categories, remembers corrections, and clears them on deletion', async () => {
  const { api } = fastMock()
  const file = csv('Date,Description,Amount\n2026-08-01,Swiggy,-100\n2026-08-03,UPI Swiggy,-200\n2026-08-04,Swiggy,20')
  const original = await importFile(api, file)
  const categorized = await api.categorize(original, noProgress)
  await assert.rejects(api.correctCategory('missing', 'other'), /no longer/)
  await assert.rejects(api.correctCategory(categorized[0].id, 'invalid'), /valid transaction category/)
  const corrected = await api.correctCategory(categorized[0].id, 'groceries')
  assert.deepEqual(corrected.map(({ category }) => category), ['groceries', 'groceries', undefined])
  assert.equal(corrected[1].categorySource, 'user')
  assert.equal(categorized[0].category, 'dining_delivery')
  const reimported = await importFile(api, file)
  assert.notEqual(reimported[0].id, original[0].id)
  await assert.rejects(api.correctCategory(original[0].id, 'other'), /no longer/)
  assert.equal((await api.categorize(reimported, noProgress))[0].categorySource, 'user')
  await api.deleteAllLocalData()
  await assert.rejects(api.correctCategory(reimported[0].id, 'other'), /no longer/)
  assert.equal((await api.categorize(await importFile(api, file), noProgress))[0].category, 'dining_delivery')
})

test('simulates model availability and downloads, and falls back to rules when unavailable', async () => {
  const { api, reset } = fastMock({ deviceStatus: 'downloadable' })
  assert.equal(await api.onDeviceStatus(), 'downloadable')
  const steps = []
  const download = api.startOnDeviceDownload((step) => steps.push(step))
  assert.equal(await api.onDeviceStatus(), 'downloading')
  await assert.rejects(api.startOnDeviceDownload(noProgress), /already in progress/)
  await download
  assert.deepEqual(steps, [0, 20, 45, 70, 90, 100])
  assert.equal(await api.onDeviceStatus(), 'available')
  const alreadyAvailable = []
  await api.startOnDeviceDownload((step) => alreadyAvailable.push(step))
  assert.deepEqual(alreadyAvailable, [100])
  await api.deleteAllLocalData()
  assert.equal(await api.onDeviceStatus(), 'available')
  reset()
  assert.equal(await api.onDeviceStatus(), 'downloadable')
  await assert.rejects(api.startOnDeviceDownload(() => { throw new Error('progress callback failed') }), /callback failed/)
  assert.equal(await api.onDeviceStatus(), 'downloadable')
  const cancelled = api.startOnDeviceDownload(noProgress)
  reset()
  await assert.rejects(cancelled, /download was reset/)

  const { api: unavailable } = fastMock({ deviceStatus: 'unavailable' })
  await assert.rejects(unavailable.startOnDeviceDownload(noProgress), /unavailable/)
  const result = await unavailable.categorize(await importFile(unavailable), noProgress)
  assert(result.some(({ categorySource }) => categorySource === 'rule'))
  assert(result.some(({ categorySource }) => categorySource === 'uncategorized'))
  assert(result.every(({ categorySource }) => categorySource !== 'on_device'))
})

test('constructs a rounded privacy receipt with only contract fields', async () => {
  const { api } = fastMock()
  const categorized = await api.categorize(await importFile(api), noProgress)
  const agg = api.aggregate(categorized)
  const privateText = 'Fictional private note'
  const withExtras = {
    ...agg,
    rawDescription: privateText,
    subscriptions: { ...agg.subscriptions, merchantKey: privateText },
    spendByCategory: { ...agg.spendByCategory, [privateText]: [1, 2, 3] },
  }
  const payload = api.buildPayload(withExtras, { ...goal, targetAmount: 15005.25, note: privateText }, 'hi-IN')
  assert.deepEqual(Object.keys(payload), ['aggregates', 'goal', 'outputLanguage'])
  assert(!JSON.stringify(payload).includes(privateText))
  assert.equal(payload.goal.targetAmount, 15005.25)
  assert.equal(payload.outputLanguage, 'hi-IN')
  assert.deepEqual(payload.aggregates.subscriptions, { count: 3, monthlyTotal: 920 })
  assert([...payload.aggregates.income, ...Object.values(payload.aggregates.spendByCategory).flat()]
    .every((amount) => amount % 10 === 0))
  assert.notEqual(payload.aggregates.months, agg.months)
  assert.throws(() => api.buildPayload(agg, { ...goal, targetAmount: -10 }, 'en'), /positive/)
  assert.throws(() => api.buildPayload(agg, { ...goal, targetDate: '2026-02-30' }, 'en'), /valid goal date/)
  assert.throws(() => api.buildPayload(agg, goal, 'not a language'), /language code/)
  assert.throws(() => api.buildPayload({ ...agg, income: [] }, goal, 'en'), /match the statement months/)
})

test('generates consistent simulated insights, goals, and locally personalized plans', async (context) => {
  const network = context.mock.method(globalThis, 'fetch', () => assert.fail('Mock mode attempted a network request'))
  const { api } = fastMock()
  const rows = await api.categorize(await importFile(api), noProgress)
  const agg = api.aggregate(rows)
  const insights = await api.insights(agg)
  assert.equal(insights.length, 3)
  assert(insights.every((insight) => insight.source === 'none' && insight.text.startsWith('Simulated insight.')))
  assert.match((await api.insights(api.aggregate([])))[0].text, /Import a statement/)

  const ordinary = api.buildPayload(agg, goal, 'en')
  const result = await api.generatePlan(ordinary)
  assert.equal(result.source, 'none')
  assert.match(result.plan.summary, /^Simulated plan\./)
  assert.equal(result.plan.feasibility, 'on_track')
  assert.equal(result.plan.monthlySavingsNeeded, 15000)
  assert.deepEqual(result.plan.actions, [])

  const stretch = api.buildPayload(agg, { ...goal, kind: 'reduce_spending', targetAmount: 1500 }, 'en')
  const { plan } = await api.generatePlan(stretch)
  assert.equal(plan.feasibility, 'stretch')
  assert.equal(sumCents(plan.actions.map((action) => action.monthlySaving)), cents(plan.monthlySavingsNeeded))
  for (const action of plan.actions) {
    const average = sumCents(stretch.aggregates.spendByCategory[action.category]) / agg.months.length
    assert(cents(action.monthlySaving) <= average)
  }
  const personalized = api.personalize(plan, rows)
  assert(personalized.every((action) => action.topMerchants.length <= 3))
  const withDining = personalized.find(({ category }) => category === 'dining_delivery')
  assert(withDining?.topMerchants.some(({ displayName }) => displayName === 'Swiggy'))
  const swiggy = withDining.topMerchants.find(({ displayName }) => displayName === 'Swiggy')
  assert.equal(cents(swiggy.monthlyAverage), Math.round(-sumCents(rows.filter(({ merchantKey }) => merchantKey === 'swiggy').map(({ amount }) => amount)) / 3))
  assert(plan.actions.every((action) => !Object.hasOwn(action, 'topMerchants')))
  await api.savePlan(stretch, plan)

  const unrealistic = api.buildPayload(agg, { ...goal, kind: 'emergency_fund', targetAmount: 1_000_000 }, 'en')
  assert.equal((await api.generatePlan(unrealistic)).plan.feasibility, 'unrealistic')
  const debt = api.buildPayload(agg, { ...goal, kind: 'pay_off_debt', targetAmount: 30000.01, targetDate: '2027-01-29' }, 'en')
  assert.equal((await api.generatePlan(debt)).plan.monthlySavingsNeeded, 15000.01)
  await assert.rejects(api.generatePlan({ ...ordinary, goal: { ...goal, targetDate: '2026-11-28' } }), /future/)
  assert.equal(network.mock.callCount(), 0)
})

test('clears the active statement and prevents pending work from restoring deleted data', async () => {
  const { api, reset } = fastMock()
  const rows = await importFile(api)
  const pending = api.categorize(rows, noProgress)
  await api.deleteAllLocalData()
  await assert.rejects(pending, /active mock statement changed/)
  await assert.rejects(api.correctCategory(rows[0].id, 'other'), /no longer/)
  const agg = api.aggregate([])
  assert.deepEqual(agg, {
    currency: 'INR', months: [], income: [], spendByCategory: {}, savingsRate: 0, subscriptions: { count: 0, monthlyTotal: 0 },
  })
  const payload = api.buildPayload(agg, goal, 'en')
  const { plan } = await api.generatePlan(payload)
  const saving = api.savePlan(payload, plan)
  reset()
  await assert.rejects(saving, /active mock statement changed/)
  assert.equal((await importFile(api)).length, 120)
})

test('handles empty and deficit statements without invalid savings rates', async () => {
  const { api } = fastMock()
  const updates = []
  assert.deepEqual(await api.categorize([], (update) => updates.push(update)), [])
  assert.equal(updates.length, 1)
  assert.equal(updates[0].done, 0)
  assert.equal(updates[0].cloudCalls, 0)
  const rows = await importFile(api, csv('Date,Description,Amount\n2026-08-01,Fictional payroll,0.01\n2026-08-02,Fictional fee,-0.02'))
  const agg = api.aggregate(rows)
  assert.equal(agg.savingsRate, 0)
  assert.deepEqual(agg.income, [0.01])
  assert.deepEqual(agg.spendByCategory, { other: [0.02] })
})
