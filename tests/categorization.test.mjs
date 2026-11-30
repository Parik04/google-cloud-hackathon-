import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCategorization, recentTransactions } from '../src/services/categorization.ts'

const row = (id, category) => ({
  id, category, date: '2026-11-01', amount: -5, displayName: `Fictional ${id}`,
  rawDescription: `Fictional ${id}`, merchantKey: `fictional ${id}`,
  categorySource: category ? 'rule' : 'uncategorized',
})
const deferred = () => Promise.withResolvers()
const turn = () => new Promise((resolve) => setImmediate(resolve))
const progress = (done, total, latest) => ({
  done, total, latest, bySource: { rule: 0, cache: 0, on_device: 0, user: 0, uncategorized: done }, cloudCalls: 0,
})

test('keeps at most four real entries newest-first and deduplicates by transaction ID', () => {
  const previous = [row('c'), row('b'), row('a')]
  const latest = [row('d'), row('b', 'groceries'), row('e')]
  const result = recentTransactions(previous, latest)
  assert.deepEqual(result.map(({ id }) => id), ['e', 'b', 'd', 'c'])
  assert.equal(result[1].category, 'groceries')
  assert.equal(result[0].category, undefined)
  assert.deepEqual(latest.map(({ id }) => id), ['d', 'b', 'e'])
})

test('deduplicates starts and waits for the resolved promise even when progress is 100%', async () => {
  const response = deferred()
  const statement = { transactions: [row('one')] }
  let calls = 0
  const tracker = createCategorization((input, report) => {
    calls++
    assert.equal(input, statement.transactions)
    report(progress(1, 1, input))
    return response.promise
  })
  tracker.run(statement)
  tracker.run(statement)
  await turn()
  assert.equal(calls, 1)
  assert.equal(tracker.getSnapshot().done, 1)
  assert.equal(tracker.getSnapshot().status, 'running')
  response.resolve([row('one', 'shopping')])
  await turn()
  tracker.run(statement)
  await turn()
  assert.equal(calls, 1)
  assert.equal(tracker.getSnapshot().status, 'complete')
  assert.equal(tracker.getSnapshot().transactions[0].category, 'shopping')
  assert.equal(statement.transactions[0].category, undefined)
})

test('preserves the original statement after failure and resets progress only on explicit retry', async () => {
  let response = deferred()
  let calls = 0
  const statement = { transactions: [row('a'), row('b')] }
  const tracker = createCategorization((input, report) => {
    calls++
    if (calls === 1) report(progress(1, 2, input.slice(0, 1)))
    return response.promise
  })
  tracker.run(statement)
  await turn()
  assert.equal(tracker.getSnapshot().recent.length, 1)
  response.reject(new Error('synthetic failure'))
  await turn()
  assert.equal(tracker.getSnapshot().status, 'error')
  assert.equal(tracker.getSnapshot().statement, statement)
  tracker.run(statement)
  await turn()
  assert.equal(calls, 1)
  response = deferred()
  tracker.run(statement, true)
  tracker.run(statement, true)
  assert.deepEqual(tracker.getSnapshot(), { status: 'running', statement, done: 0, total: 2, recent: [] })
  await turn()
  assert.equal(calls, 2)
  response.resolve(statement.transactions)
  await turn()
  assert.equal(tracker.getSnapshot().status, 'complete')
})

test('ignores stale callbacks and serializes requests when leaving or replacing the statement', async () => {
  const oldStatement = { transactions: [row('old')] }
  const nextStatement = { transactions: [row('new')] }
  const oldResponse = deferred()
  const nextResponse = deferred()
  const calls = []
  let staleProgress
  const tracker = createCategorization((input, report) => {
    calls.push(input)
    if (input === oldStatement.transactions) {
      staleProgress = report
      return oldResponse.promise
    }
    return nextResponse.promise
  })
  tracker.run(oldStatement)
  await turn()
  tracker.clear()
  staleProgress(progress(1, 1, oldStatement.transactions))
  assert.equal(tracker.getSnapshot().status, 'idle')
  tracker.run(nextStatement)
  staleProgress(progress(1, 1, oldStatement.transactions))
  await turn()
  assert.equal(calls.length, 1)
  assert.equal(tracker.getSnapshot().recent.length, 0)
  oldResponse.resolve(oldStatement.transactions)
  await turn()
  assert.equal(calls.length, 2)
  assert.equal(tracker.getSnapshot().statement, nextStatement)
  nextResponse.resolve(nextStatement.transactions)
  await turn()
  assert.deepEqual(tracker.getSnapshot().transactions, nextStatement.transactions)
})

test('abandoning analysis releases the navigation guard and waits before importing the confirmed mapping', async () => {
  const original = { transactions: [row('original')] }
  const remapped = { transactions: [row('remapped')] }
  const order = []
  const oldResponse = deferred()
  const tracker = createCategorization((input) => {
    order.push(input[0].id)
    return input === original.transactions ? oldResponse.promise : Promise.resolve(input)
  })
  assert.equal(tracker.isRunning(original), false)
  tracker.run(original)
  assert.equal(tracker.isRunning(original), true)
  assert.equal(tracker.isRunning(remapped), false)
  await turn()

  tracker.clear()
  const reimport = tracker.afterPendingWork(async () => {
    order.push('import confirmed mapping')
    return remapped
  })
  await turn()
  assert.deepEqual(order, ['original'])
  assert.equal(tracker.isRunning(original), false)
  oldResponse.resolve(original.transactions)
  tracker.run(await reimport)
  await turn()
  assert.deepEqual(order, ['original', 'import confirmed mapping', 'remapped'])
  assert.equal(tracker.getSnapshot().statement, remapped)
  assert.equal(tracker.getSnapshot().status, 'complete')
  assert.equal(tracker.isRunning(remapped), false)
})

test('a failed import after leaving does not block a later import or categorization', async () => {
  const tracker = createCategorization(async (input) => input)
  await assert.rejects(tracker.afterPendingWork(async () => { throw new Error('mapping failed') }), /mapping failed/)
  const statement = await tracker.afterPendingWork(async () => ({ transactions: [row('retry')] }))
  tracker.run(statement)
  await turn()
  assert.equal(tracker.getSnapshot().status, 'complete')
  assert.equal(tracker.getSnapshot().statement, statement)
})

test('handles the initial empty update without inventing feed entries or completion', async () => {
  const response = deferred()
  const statement = { transactions: [] }
  const tracker = createCategorization((_, report) => {
    report(progress(0, 0, []))
    return response.promise
  })
  tracker.run(statement)
  await turn()
  assert.deepEqual(tracker.getSnapshot(), { status: 'running', statement, done: 0, total: 0, recent: [], feed: [], cloudCalls: 0, onDevice: 0, uncategorized: 0 })
  response.resolve([])
  await turn()
  assert.equal(tracker.getSnapshot().status, 'complete')
})
