import type { CloudPayload, InferenceSource, Plan } from '../types.ts'
import type { PaisaApi } from './api.ts'
import type { PreparedReceipt } from './financialGoal.ts'

type Consent = { status: 'idle' }
  | { status: 'pending'; receipt: PreparedReceipt | null }
  | { status: 'error'; receipt: PreparedReceipt }
  | { status: 'complete'; receipt: PreparedReceipt; payload: CloudPayload; plan: Plan; source: InferenceSource }

export function createPlanConsent(generatePlan: PaisaApi['generatePlan']) {
  const listeners = new Set<() => void>()
  const idle = { status: 'idle' } as const
  let state: Consent = idle

  function getSnapshot(): Consent { return state }

  function publish(next: Consent) {
    state = next
    listeners.forEach((listener) => listener())
  }

  function invalidate(receipt: PreparedReceipt | null) {
    if (state.status === 'idle' || state.receipt === receipt) return
    // Keep the request locked until it settles, even after its receipt is superseded.
    publish(state.status === 'pending' ? { status: 'pending', receipt: null } : idle)
  }

  async function approve(receipt: PreparedReceipt) {
    if (state.status === 'pending') return false
    if (state.status === 'complete' && state.receipt === receipt) return true
    const request = { status: 'pending', receipt } as const
    const { payload } = receipt
    publish(request)
    try {
      const { plan, source } = await generatePlan(payload)
      if (getSnapshot() !== request) return false
      publish({ status: 'complete', receipt, payload, plan, source })
      return true
    } catch {
      if (getSnapshot() === request) publish({ status: 'error', receipt })
      return false
    } finally {
      const current = getSnapshot()
      if (current.status === 'pending' && !current.receipt) publish(idle)
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot,
    invalidate,
    approve,
  }
}

export type PlanConsent = ReturnType<typeof createPlanConsent>
