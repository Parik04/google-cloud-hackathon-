import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTargetSchedule, personalizeApprovedPlan, planFeasibilityLabels, planGoalLabels } from '../src/services/financialPlan.ts'
import { prepareGoalReceipt, goalKinds } from '../src/services/financialGoal.ts'
import { createPlanConsent } from '../src/services/planConsent.ts'
import { createMockService } from '../src/services/mock.ts'

const goal = { kind: 'save_amount', targetAmount: 100, targetDate: '2027-02-28' }
const action = { id: 'shop', category: 'shopping', title: 'Set a shopping limit', detail: 'Plan purchases.', monthlySaving: 4, difficulty: 'medium' }
const plan = { summary: 'Simulated plan.', feasibility: 'stretch', monthlySavingsNeeded: 33.34, actions: [action] }
const outcome = { plan, source: 'none' }
const range = { start: '2026-11-01', end: '2026-11-30' }

test('the plan adapts terminology for all four goals and maps every feasibility status', () => {
  assert.deepEqual(goalKinds.map((kind) => planGoalLabels[kind].monthly), [
    'Monthly savings target', 'Monthly spending reduction', 'Monthly set-aside', 'Monthly debt payoff target',
  ])
  assert.deepEqual(planFeasibilityLabels, { on_track: 'On track', stretch: 'Stretch goal', unrealistic: 'Unlikely at current cash flow' })
})

test('the schedule uses integer cents, ends on the approved date, and caps rounding overage', () => {
  const schedule = buildTargetSchedule(goal, 33.34, '2026-11-30')
  assert.deepEqual(schedule.points.map(({ amount }) => amount), [0, 33.34, 66.68, 100])
  assert.deepEqual(schedule.points.map(({ date }) => date), ['2026-11-30', '2026-12-30', '2027-01-30', '2027-02-28'])
  assert.equal(schedule.points.at(-1).partial, false)
  assert.equal(schedule.shortfall, 0)
  assert.equal(schedule.higherMonthlyTarget, false)
})

test('partial periods, shortfalls, higher generated targets, and invalid values remain explicit', () => {
  const partial = { ...goal, targetDate: '2028-03-05' }
  const schedule = buildTargetSchedule(partial, 30, '2028-01-31')
  assert.deepEqual(schedule.points[1], { month: 1, date: '2028-02-29', amount: 30, partial: false })
  assert.deepEqual(schedule.points[2], { month: 2, date: '2028-03-05', amount: 60, partial: true })
  assert.equal(schedule.shortfall, 40)
  assert.equal(buildTargetSchedule(partial, 70, '2028-01-31').higherMonthlyTarget, true)
  assert.equal(buildTargetSchedule(partial, 0, '2028-01-31'), null)
  assert.equal(buildTargetSchedule(partial, 50, partial.targetDate), null)
})

test('personalization only sees corrected rows from the approved date range and can be retried locally', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const file = new File(['Date,Description,Amount,Currency\n2026-10-01,Swiggy,-999,INR\n2026-11-01,Swiggy,-40,INR\n2026-11-15,Swiggy,25,INR'], 'fictional.csv')
  const { mapping } = await api.previewImport(file)
  const rows = await api.importWithMapping(file, mapping)
  await api.categorize(rows, () => {})
  const corrected = await api.correctCategory(rows[1].id, 'shopping')
  const reviewed = prepareGoalReceipt(api, corrected, range, goal, 3)
  const exact = JSON.stringify(reviewed.payload)
  assert.equal(personalizeApprovedPlan(() => { throw new Error('Fictional error') }, plan, reviewed).status, 'error')
  const result = personalizeApprovedPlan((original, filtered) => {
    assert.equal(original, plan)
    assert.deepEqual(filtered, corrected.slice(1))
    return api.personalize(original, filtered)
  }, plan, reviewed)
  assert.deepEqual(result.merchants.get(action.id), [{ displayName: 'Swiggy', monthlyAverage: 40 }])
  assert.equal(JSON.stringify(reviewed.payload), exact)
  assert(!exact.includes('Swiggy'))
  assert.equal('topMerchants' in plan.actions[0], false)
})

test('saves only the original generated plan and exact approved payload, retries failures, and prevents duplicates', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const reviewed = prepareGoalReceipt(api, [], range, goal, 3)
  const store = createPlanConsent(async () => outcome)
  const calls = []
  const saved = Promise.withResolvers()
  const save = (payload, original) => { calls.push({ payload, original }); return saved.promise }
  assert.equal(await store.save(reviewed, save), false)
  assert.equal(await store.approve(reviewed), true)
  assert.equal(await store.save(reviewed, async () => { throw new Error('Fictional failure') }), false)
  assert.equal(store.getSnapshot().saveStatus, 'error')
  const request = store.save(reviewed, save)
  assert.equal(store.getSnapshot().saveStatus, 'pending')
  assert.equal(await store.save(reviewed, save), false)
  assert.equal(calls[0].payload, reviewed.payload)
  assert.equal(calls[0].original, plan)
  assert(!/topMerchants|merchantKey|rawDescription/.test(JSON.stringify(calls)))
  saved.resolve()
  assert.equal(await request, true)
  assert.equal(store.getSnapshot().saveStatus, 'saved')
  assert.equal(await store.save(reviewed, save), false)
  assert.equal(calls.length, 1)
})

test('replacing approval during a save cannot apply its status to the new plan or start a concurrent save', async () => {
  const { api } = createMockService({ delayScale: 0 })
  const reviewed = prepareGoalReceipt(api, [], range, goal, 3)
  const next = prepareGoalReceipt(api, [], range, { ...goal, targetAmount: 200 }, 3)
  const store = createPlanConsent(async () => outcome)
  const first = Promise.withResolvers()
  await store.approve(reviewed)
  const pending = store.save(reviewed, () => first.promise)
  store.invalidate(next)
  await store.approve(next)
  assert.equal(store.getSnapshot().saveStatus, 'pending')
  assert.equal(await store.save(next, async () => { assert.fail('concurrent write') }), false)
  first.resolve()
  await pending
  assert.equal(store.getSnapshot().saveStatus, 'idle')
  assert.equal(await store.save(next, async () => {}), true)
})
