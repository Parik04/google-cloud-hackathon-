import assert from 'node:assert/strict'
import { test } from 'node:test'
import { goalAmountFormat, goalDurations, goalKinds, goalOptions, defaultGoalDraft, goalTargetDate,
  isCurrentReceipt, parseGoalAmount, prepareGoalReceipt } from '../src/services/financialGoal.ts'
import { createMockService } from '../src/services/mock.ts'

test('the four approved goals have stable API kinds and field labels', () => {
  assert.deepEqual(goalKinds, ['save_amount', 'reduce_spending', 'emergency_fund', 'pay_off_debt'])
  assert.deepEqual(goalKinds.map((kind) => goalOptions[kind].title), ['Save more', 'Spend smarter', 'Emergency fund', 'Pay off debt'])
  assert.equal(new Set(goalKinds.map((kind) => goalOptions[kind].amountLabel)).size, 4)
  assert.deepEqual(defaultGoalDraft, { kind: 'save_amount', amount: '', months: 3 })
  assert.deepEqual(goalDurations, [1, 3, 6, 12, 24])
})

test('a goal requires a valid positive amount at the statement currency precision', () => {
  for (const value of ['', ' ', '0', '0.00', '-1', 'amount', '1e3', '10,00', '1.239', '100000000000000000000']) {
    assert('error' in parseGoalAmount(value, 2), value)
  }
  for (const value of ['1,23,456.78', '123,456.78', '123456.78']) assert.deepEqual(parseGoalAmount(value, 2), { amount: 123456.78 })
  assert.equal(goalAmountFormat('INR').formatter.format(123456.78), '1,23,456.78')
  assert.equal(goalAmountFormat('USD').formatter.format(123456.78), '123,456.78')
  assert.equal(goalAmountFormat('JPY').digits, 0)
  assert('error' in parseGoalAmount('120.50', goalAmountFormat('JPY').digits))
  assert.deepEqual(parseGoalAmount('120', goalAmountFormat('JPY').digits), { amount: 120 })
})

test('duration uses the local calendar date and clamps short or leap months', () => {
  assert.equal(goalTargetDate(new Date(2026, 0, 31, 23, 59), 1), '2026-02-28')
  assert.equal(goalTargetDate(new Date(2028, 0, 31, 0, 1), 1), '2028-02-29')
  assert.equal(goalTargetDate(new Date(2026, 10, 30, 0, 1), 3), '2027-02-28')
  assert.equal(goalTargetDate(new Date(2028, 1, 29), 12), '2029-02-28')
  assert.equal(goalTargetDate(new Date(2026, 7, 5), 24), '2028-08-05')
})

test('receipt handoff passes the corrected date selection to the mock and keeps the exact local payload', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const csv = new File(['Date,Description,Amount,Currency\n2026-09-30,Private September,1000,USD\n2026-10-01,Swiggy,-25.50,USD\n2026-10-02,Private October,108.25,USD'], 'fictional.csv')
  const { mapping } = await api.previewImport(csv)
  const rows = await api.importWithMapping(csv, mapping)
  await api.categorize(rows, () => {})
  const corrected = await api.correctCategory(rows[1].id, 'groceries')
  const selection = { start: '2026-10-01', end: '2026-10-31' }
  let returned
  const localApi = {
    aggregate: api.aggregate,
    buildPayload(aggregate, goal, language) {
      returned = api.buildPayload(aggregate, goal, language)
      return returned
    },
  }
  for (const kind of goalKinds) {
    const goal = { kind, targetAmount: 150.25, targetDate: '2027-02-28' }
    const receipt = prepareGoalReceipt(localApi, corrected, selection, goal, 3)
    assert.equal(receipt.payload, returned)
    assert.deepEqual(receipt.goal, goal)
    assert.deepEqual(receipt.payload.goal, goal)
    assert.equal(receipt.payload.outputLanguage, 'en')
    assert.equal(receipt.payload.aggregates.currency, 'USD')
    assert.deepEqual(receipt.payload.aggregates.months, ['2026-10'])
    assert.deepEqual(receipt.payload.aggregates.income, [110])
    assert.deepEqual(receipt.payload.aggregates.spendByCategory, { groceries: [30] })
    assert(!/Private|Swiggy/.test(JSON.stringify(receipt.payload)))
    assert(isCurrentReceipt(receipt, corrected, selection))
    assert(!isCurrentReceipt(receipt, rows, selection))
    assert(!isCurrentReceipt(receipt, corrected, { ...selection, start: '2026-09-01' }))
    assert(!isCurrentReceipt(null, corrected, selection))
  }
})
