import { CATEGORIES } from '../types.ts'
import type { CategorizeProgress, Category, CloudPayload, OnDeviceStatus, Plan, Transaction } from '../types.ts'
import type { PaisaApi } from './api.ts'
import { mapMockCsv, previewMockCsv, readMockCsv } from './mockCsv.ts'
import { aggregateMockTransactions, buildMockPayload, generateMockPlan, mockInsights, personalizeMockPlan } from './mockFinance.ts'
import { mockSampleCategories } from './mockSample.ts'

export { createMockSampleFile } from './mockSample.ts'

const rules: readonly (readonly [RegExp, Category])[] = [
  [/\b(?:payroll|salary)\b/, 'income'],
  [/\brent\b/, 'housing'],
  [/\b(?:bigbasket|dmart|blinkit|zepto)\b/, 'groceries'],
  [/\b(?:swiggy|zomato)\b/, 'dining_delivery'],
  [/\b(?:uber|ola cabs|metro)\b/, 'transport'],
  [/\b(?:netflix|spotify|amazon prime)\b/, 'subscriptions'],
  [/\b(?:electricity|broadband)\b/, 'utilities_bills'],
]
const downloadSteps = [0, 20, 45, 70, 90, 100]

type MockOptions = {
  delayScale?: number
  now?: () => Date
  deviceStatus?: Exclude<OnDeviceStatus, 'downloading'>
}

function merchantRuleKey({ merchantKey, amount }: Transaction) {
  return `${amount < 0 ? 'out' : amount > 0 ? 'in' : 'zero'}:${merchantKey}`
}

function copyTransactions(txns: Transaction[]) {
  return txns.map((txn) => ({ ...txn }))
}

function categorizeMockTransaction(
  txn: Transaction,
  corrections: ReadonlyMap<string, Category>,
  cache: Map<string, Category>,
  modelAvailable: boolean,
): Transaction {
  const key = merchantRuleKey(txn)
  const correction = corrections.get(key)
  if (correction) return { ...txn, category: correction, categorySource: 'user' }
  if (txn.category) return txn
  if (txn.amount === 0) return txn
  const cached = cache.get(key)
  if (cached) return { ...txn, category: cached, categorySource: 'cache' }

  const rule = rules.find(([pattern, category]) => (
    (category === 'income' ? txn.amount > 0 : txn.amount < 0) && pattern.test(txn.merchantKey)
  ))?.[1]
  if (rule) return { ...txn, category: rule, categorySource: 'rule' }

  const simulated = modelAvailable ? mockSampleCategories.get(txn.merchantKey) : undefined
  if (simulated && (simulated === 'income' ? txn.amount > 0 : txn.amount < 0)) {
    cache.set(key, simulated)
    // Use the contract's on-device badge for fixture matches. No model is called.
    return { ...txn, category: simulated, categorySource: 'on_device' }
  }
  return { ...txn, categorySource: 'uncategorized' }
}

export function createMockService({
  delayScale = 1,
  now = () => new Date(),
  deviceStatus: initialDeviceStatus = 'available',
}: MockOptions = {}) {
  let status: OnDeviceStatus = initialDeviceStatus
  let deviceRevision = 0
  let financialRevision = 0
  let currency = 'INR'
  let transactions: Transaction[] = []
  let cache = new Map<string, Category>()
  const corrections = new Map<string, Category>()
  const savedPlans: { payload: CloudPayload; plan: Plan }[] = []

  const wait = (ms: number) => delayScale > 0
    ? new Promise<void>((resolve) => setTimeout(resolve, Math.round(ms * delayScale)))
    : Promise.resolve()

  function requireCurrentFinancialData(revision: number) {
    if (revision !== financialRevision) {
      throw new Error('The active mock statement changed before the operation finished. Try again.')
    }
  }

  function clearFinancialData() {
    financialRevision++
    currency = 'INR'
    transactions = []
    cache.clear()
    corrections.clear()
    savedPlans.length = 0
  }

  function reset() {
    clearFinancialData()
    deviceRevision++
    status = initialDeviceStatus
  }

  const api: PaisaApi = {
    async onDeviceStatus() {
      await wait(320)
      return status
    },

    async startOnDeviceDownload(onProgress) {
      if (status === 'unavailable') throw new Error('The simulated on-device model is unavailable.')
      if (status === 'downloading') throw new Error('A simulated download is already in progress.')
      if (status === 'available') {
        await wait(320)
        onProgress(100)
        return
      }

      const revision = deviceRevision
      status = 'downloading'
      try {
        for (const step of downloadSteps) {
          await wait(210)
          if (revision !== deviceRevision) throw new Error('The simulated model download was reset.')
          onProgress(step)
        }
        if (revision !== deviceRevision) throw new Error('The simulated model download was reset.')
        status = 'available'
      } finally {
        if (revision === deviceRevision && status === 'downloading') status = 'downloadable'
      }
    },

    async previewImport(file) {
      await wait(420)
      return previewMockCsv(await readMockCsv(file))
    },

    async importWithMapping(file, mapping) {
      const revision = financialRevision
      const selectedMapping = { ...mapping }
      await wait(520)
      const imported = mapMockCsv(await readMockCsv(file), selectedMapping, revision + 1)
      requireCurrentFinancialData(revision)
      financialRevision++
      currency = selectedMapping.currency
      transactions = imported
      return copyTransactions(imported)
    },

    async categorize(txns, onProgress) {
      const revision = financialRevision
      const snapshot = copyTransactions(txns)
      const nextCache = new Map(cache)
      const modelAvailable = status === 'available'
      const result: Transaction[] = []
      const bySource: CategorizeProgress['bySource'] = {
        rule: 0, cache: 0, on_device: 0, user: 0, uncategorized: 0,
      }
      const report = (latest: Transaction[]) => onProgress({
        done: result.length,
        total: snapshot.length,
        bySource: { ...bySource },
        cloudCalls: 0,
        latest: copyTransactions(latest),
      })

      report([])
      const batchSize = Math.max(1, Math.ceil(snapshot.length / 10))
      for (let offset = 0; offset < snapshot.length; offset += batchSize) {
        await wait(340)
        requireCurrentFinancialData(revision)
        const latest = snapshot.slice(offset, offset + batchSize).map(
          (txn) => categorizeMockTransaction(txn, corrections, nextCache, modelAvailable),
        )
        for (const txn of latest) bySource[txn.categorySource]++
        result.push(...latest)
        report(latest)
      }

      requireCurrentFinancialData(revision)
      financialRevision++
      transactions = result
      cache = nextCache
      return copyTransactions(result)
    },

    async correctCategory(txnId, category) {
      const revision = financialRevision
      await wait(350)
      requireCurrentFinancialData(revision)
      if (!CATEGORIES.includes(category)) throw new Error('Choose a valid transaction category.')
      const target = transactions.find((txn) => txn.id === txnId)
      if (!target) throw new Error('The transaction is no longer in the active mock statement.')
      const key = merchantRuleKey(target)
      corrections.set(key, category)
      cache.delete(key)
      transactions = transactions.map((txn) => merchantRuleKey(txn) === key
        ? { ...txn, category, categorySource: 'user' }
        : txn,
      )
      financialRevision++
      return copyTransactions(transactions)
    },

    aggregate(txns) {
      return aggregateMockTransactions(txns, currency)
    },

    async insights(agg) {
      const snapshot = structuredClone(agg)
      await wait(510)
      return mockInsights(snapshot)
    },

    buildPayload: buildMockPayload,

    async generatePlan(payload) {
      const snapshot = structuredClone(payload)
      await wait(1550)
      return { plan: generateMockPlan(snapshot, now()), source: 'none' }
    },

    personalize: personalizeMockPlan,

    async savePlan(payload, plan) {
      const revision = financialRevision
      const receipt = buildMockPayload(payload.aggregates, payload.goal, payload.outputLanguage)
      const copy = structuredClone(plan)
      await wait(440)
      requireCurrentFinancialData(revision)
      savedPlans.push({ payload: receipt, plan: copy })
    },

    async deleteAllLocalData() {
      clearFinancialData()
      await wait(380)
    },
  }
  return { api, reset }
}

export const { api: mockApi, reset: resetMockData } = createMockService()
