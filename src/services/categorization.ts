import type { CategorizeProgress, Transaction } from '../types.ts'
import type { PaisaApi } from './api.ts'

type Statement = { transactions: Transaction[] }
type Progress = { done: number; total: number; recent: Transaction[]; feed?: Transaction[]; cloudCalls?: number; onDevice?: number; uncategorized?: number }

export type CategorizationState =
  | { status: 'idle' }
  | ({ statement: Statement } & (
    | ({ status: 'running' } & Progress)
    | ({ status: 'complete'; transactions: Transaction[] } & Progress)
    | { status: 'error'; message: string }
  ))

export function recentTransactions(previous: Transaction[], latest: Transaction[]) {
  const seen = new Set<string>()
  const recent: Transaction[] = []
  for (const transaction of [...latest.toReversed(), ...previous]) {
    if (seen.has(transaction.id)) continue
    seen.add(transaction.id)
    recent.push(transaction)
    if (recent.length === 4) break
  }
  return recent
}

export function createCategorization(categorize: PaisaApi['categorize']) {
  const listeners = new Set<() => void>()
  const idle = { status: 'idle' } as const
  let state: CategorizationState = idle
  let currentRun: object | null = null
  let queue = Promise.resolve()

  function publish(next: CategorizationState) {
    state = next
    for (const listener of listeners) listener()
  }

  function clear() {
    currentRun = null
    if (state !== idle) publish(idle)
  }

  function afterPendingWork<T>(task: () => Promise<T>) {
    const result = queue.then(task)
    queue = result.then(() => undefined, () => undefined)
    return result
  }

  function run(statement: Statement, retry = false) {
    if (state.status !== 'idle' && state.statement === statement && !(retry && state.status === 'error')) return
    const token = {}
    currentRun = token
    let progress: Progress = { done: 0, total: statement.transactions.length, recent: [] }
    publish({ statement, status: 'running', ...progress })

    // The API cannot cancel a call. Let any replaced run settle before starting another.
    void afterPendingWork(async () => {
      if (currentRun !== token) return
      function report(update: CategorizeProgress) {
        if (currentRun !== token || state.status !== 'running') return
        progress = {
          done: update.done,
          total: update.total,
          recent: update.latest.length ? recentTransactions(progress.recent, update.latest) : progress.recent,
          // Every real row in the order it was categorized, so the screen can reveal them at a readable pace.
          feed: update.latest.length ? [...(progress.feed ?? []), ...update.latest] : progress.feed ?? [],
          cloudCalls: update.cloudCalls,
          onDevice: update.bySource?.on_device,
          uncategorized: update.bySource?.uncategorized,
        }
        publish({ statement, status: 'running', ...progress })
      }
      try {
        const transactions = await categorize(statement.transactions, report)
        if (currentRun !== token) return
        publish({
          status: 'complete', statement, transactions, recent: progress.recent, feed: progress.feed,
          done: transactions.length, total: transactions.length,
          cloudCalls: progress.cloudCalls, onDevice: progress.onDevice,
          uncategorized: transactions.filter((t) => t.categorySource === 'uncategorized').length,
        })
      } catch {
        if (currentRun !== token) return
        publish({
          status: 'error', statement,
          message: 'We couldn’t finish organizing your transactions. Your imported statement is still available. Please try again.',
        })
      }
    })
  }

  function correct(statement: Statement, task: () => Promise<Transaction[]>) {
    const token = currentRun
    const stillCurrent = () => currentRun === token && state.status === 'complete' && state.statement === statement
    return afterPendingWork(async () => {
      if (!stillCurrent()) return false
      const transactions = await task()
      if (!stillCurrent() || state.status !== 'complete') return false
      publish({ ...state, transactions })
      return true
    })
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot: () => state,
    isRunning: (statement: Statement) => state.status === 'running' && state.statement === statement,
    afterPendingWork,
    correct,
    run,
    clear,
  }
}

export type Categorization = ReturnType<typeof createCategorization>
