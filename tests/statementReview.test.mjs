import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readMockCsv, previewMockCsv, mapMockCsv } from '../src/services/mockCsv.ts'
import { createMockSampleFile } from '../src/services/mockSample.ts'
import { assessStatement, createReviewSelection } from '../src/services/statementReview.ts'

async function review(input) {
  const csv = await readMockCsv(typeof input === 'string' ? new File([input], 'fictional.csv') : input)
  const preview = previewMockCsv(csv)
  const selection = createReviewSelection(preview)
  return { csv, preview, selection, assess: (changes = {}) => assessStatement(csv, preview, { ...selection, ...changes }) }
}

test('recognizes the trusted sample as safe for automatic import', async () => {
  const { csv, preview, assess } = await review(createMockSampleFile())
  assert.equal(preview.warnings.length, 0)
  const { errors, uncertain, mapping } = assess()
  assert.deepEqual(errors, {})
  assert.equal(uncertain.size, 0)
  assert.equal(mapMockCsv(csv, mapping, 1).length, 120)
})

test('flags competing columns, ambiguous dates, and fallback currency until corrected', async () => {
  const { assess } = await review('Date,Posting Date,Memo,Amount\n02/04/2026,03/04/2026,Fictional,-20')
  const initial = assess()
  assert.deepEqual([...initial.uncertain], ['date', 'dateFormat', 'currency'])
  const fixed = assess({ date: 'Posting Date', dateFormat: 'MDY', currency: 'GBP', confirmed: { date: true, dateFormat: true, currency: true } })
  assert.equal(fixed.uncertain.size, 0)
  assert.equal(fixed.mapping.date, 'Posting Date')
  assert.equal(fixed.mapping.dateFormat, 'MDY')
  assert.equal(fixed.mapping.currency, 'GBP')
  assert.equal(fixed.mapping.source, 'user')
})

test('validates missing and duplicate columns and competing amount approaches', async () => {
  const missing = await review('When,Memo,Amount\n2026-10-01,Fictional,-1')
  assert.match(missing.assess().errors.date, /Choose a transaction date/)
  const duplicates = await review('Date,Memo,Amount,Debit,Credit\n2026-10-01,Fictional,-10,10,')
  assert(duplicates.assess().uncertain.has('amountMode'))
  assert.match(duplicates.assess({ description: 'Date' }).errors.description, /already used/)
  const split = duplicates.assess({ amountMode: 'split', confirmed: { amountMode: true, currency: true } })
  assert.deepEqual(split.errors, {})
  assert.equal(split.mapping.amount, undefined)
  assert.equal(split.mapping.debit, 'Debit')
  assert.equal(split.mapping.credit, 'Credit')
})

test('accepts debit-only or credit-only files with correctly signed transactions', async () => {
  for (const [header, amount] of [['Debit', -12.5], ['Credit', 12.5]]) {
    const { csv, assess } = await review(`Date,Memo,${header},Currency\n2026-10-01,Fictional,12.50,INR`)
    const { errors, mapping } = assess()
    assert.deepEqual(errors, {})
    assert.equal(mapMockCsv(csv, mapping, 1)[0].amount, amount)
  }
})

test('validates rows beyond the preview and blocks unsupported mixed currencies', async () => {
  const rows = Array.from({ length: 5 }, () => '2026-10-01,Fictional,10,INR').join('\n')
  const invalid = await review(`Date,Memo,Amount,Currency\n${rows}\n2026-10-01,Fictional,oops,INR`)
  assert.equal(invalid.preview.sampleRows.length, 5)
  assert.match(invalid.assess().errors.amount, /data row 6/)
  const invalidDate = await review('Date,Memo,Amount,Currency\n31/04/2026,Fictional,10,INR')
  assert.match(invalidDate.assess().errors.dateFormat, /do not match/)
  const mixed = await review('Date,Memo,Amount,Currency\n2026-10-01,Fictional,10,USD\n2026-10-02,Fictional,15,INR')
  assert.match(mixed.assess({ currencyColumn: '', currency: 'INR', confirmed: { currency: true } }).errors.currency, /multiple currencies/)
})

test('resolves an optional custom currency column into the existing contract', async () => {
  const { assess } = await review('Date,Memo,Amount,Units\n2026-10-01,Fictional,-2,EUR')
  const { mapping, errors, uncertain } = assess({ currencyColumn: 'Units' })
  assert.deepEqual(errors, {})
  assert.equal(uncertain.size, 0)
  assert.equal(mapping.currency, 'EUR')
  assert(!Object.hasOwn(mapping, 'currencyColumn'))
})

test('requires confirmation of a selected ambiguous currency column but allows leaving it unmapped', async () => {
  const { csv, assess } = await review('Date,Description,Amount,Currency,Currency Code\n2026-11-01,Fictional,-415.00,INR,INR')
  assert(assess().uncertain.has('currencyColumn'))
  const { errors, uncertain, mapping } = assess({ currencyColumn: '' })
  assert.deepEqual(errors, {})
  assert.equal(uncertain.size, 0)
  assert.equal(mapMockCsv(csv, mapping, 1).length, 1)

  const mixed = await review('Date,Description,Amount,Currency,Currency Code\n2026-11-01,Fictional,-415.00,INR,EUR')
  assert.match(mixed.assess({ currencyColumn: '' }).errors.currency, /multiple currencies/)
})
