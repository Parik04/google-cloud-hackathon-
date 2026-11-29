import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPlanConsent } from '../src/services/planConsent.ts'
import { prepareGoalReceipt } from '../src/services/financialGoal.ts'
import { createMockService } from '../src/services/mock.ts'

const range = { start: '', end: '' }
const goal = { kind: 'save_amount', targetAmount: 123.45, targetDate: '2027-02-28' }
const samplePlan = { plan: { feasibility: 'on_track', monthlySavingsNeeded: 10, summary: 'Fictional plan.', actions: [] }, source: 'none' }

function receipt() {
  const { api } = createMockService({ delayScale: 0 })
  return prepareGoalReceipt(api, [], range, goal, 3)
}

test('generation waits for approval, sends the same payload object and suppresses duplicate requests', async () => {
  const reviewed = receipt()
  const response = Promise.withResolvers()
  const calls = []
  const consent = createPlanConsent((payload) => { calls.push(payload); return response.promise })

  consent.invalidate(reviewed)
  assert.equal(consent.getSnapshot().status, 'idle')
  assert.deepEqual(calls, [])
  const request = consent.approve(reviewed)
  assert.equal(consent.getSnapshot().status, 'pending')
  assert.equal(await consent.approve(reviewed), false)
  assert.equal(calls.length, 1)
  assert.equal(calls[0], reviewed.payload)
  assert.equal(reviewed.months, 3)
  assert.deepEqual(Object.keys(reviewed.payload.goal), ['kind', 'targetAmount', 'targetDate'])
  response.resolve(samplePlan)
  assert.equal(await request, true)
  assert.equal(consent.getSnapshot().payload, reviewed.payload)
  assert.equal(consent.getSnapshot().plan, samplePlan.plan)
  assert.equal(await consent.approve(reviewed), true)
  assert.equal(calls.length, 1)
})

test('a failure allows explicit retry of the reviewed payload', async () => {
  const reviewed = receipt()
  const calls = []
  const consent = createPlanConsent(async (payload) => {
    calls.push(payload)
    if (calls.length === 1) throw new Error('Fictional failure')
    return samplePlan
  })
  assert.equal(await consent.approve(reviewed), false)
  assert.equal(consent.getSnapshot().status, 'error')
  assert.equal(await consent.approve(reviewed), true)
  assert.equal(calls.length, 2)
  assert(calls.every((payload) => payload === reviewed.payload))
})

test('a superseded in-flight response cannot restore a plan or authorize the replacement payload', async () => {
  const old = receipt()
  const updated = receipt()
  const response = Promise.withResolvers()
  const calls = []
  const consent = createPlanConsent((payload) => { calls.push(payload); return response.promise })
  const request = consent.approve(old)
  consent.invalidate(updated)
  assert.equal(await consent.approve(updated), false)
  response.resolve(samplePlan)
  assert.equal(await request, false)
  assert.equal(consent.getSnapshot().status, 'idle')
  assert.equal(calls.length, 1)
  assert.equal(await consent.approve(updated), true)
  assert.equal(consent.getSnapshot().payload, updated.payload)
  consent.invalidate(null)
  assert.equal(consent.getSnapshot().status, 'idle')
})

test('the exact mock receipt contains aggregate month labels and excludes rows, descriptions and merchant keys', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const csv = new File(['Date,Description,Amount,Currency\n2026-11-17,Private fictional merchant,-16.25,INR'], 'bank.csv')
  const { mapping } = await api.previewImport(csv)
  const rows = await api.importWithMapping(csv, mapping)
  const { payload } = prepareGoalReceipt(api, rows, range, goal, 3)
  const exact = JSON.stringify(payload, null, 2)
  assert.deepEqual(JSON.parse(exact), payload)
  assert.deepEqual(payload.aggregates.months, ['2026-11'])
  assert.deepEqual(payload.aggregates.spendByCategory, { other: [20] })
  assert.equal(payload.goal.targetAmount, 123.45)
  assert(!exact.includes('2026-11-17'))
  assert(!/merchant|bank\.csv|transactions|id|rawDescription/.test(exact))
})
