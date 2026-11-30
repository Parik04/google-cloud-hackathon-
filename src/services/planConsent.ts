import type { CloudPayload, InferenceSource, Plan } from '../types.ts'
import type { PaisaApi } from './api.ts'
import type { PreparedReceipt } from './financialGoal.ts'
import { localCalendarDate } from './financialPlan.ts'

export type ApprovedPlan = { status: 'complete'; receipt: PreparedReceipt; payload: CloudPayload; plan: Plan; source: InferenceSource;
  generatedOn: string; saveStatus: 'idle' | 'pending' | 'saved' | 'error' }
type Consent = { status: 'idle' }
  | { status: 'pending'; receipt: PreparedReceipt | null }
  | { status: 'error'; receipt: PreparedReceipt; message?: string }
  | ApprovedPlan

export function createPlanConsent(generatePlan: PaisaApi['generatePlan']) {
  const listeners = new Set<() => void>()
  const idle = { status: 'idle' } as const
  let state: Consent = idle
  let saving = false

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
      publish({ status: 'complete', receipt, payload, plan, source, generatedOn: localCalendarDate(new Date()), saveStatus: saving ? 'pending' : 'idle' })
      return true
    } catch (error) {
      const message = error instanceof Error && error.name === 'CloudUnavailableError' ? error.message : undefined
      if (getSnapshot() === request) publish({ status: 'error', receipt, message })
      return false
    } finally {
      const current = getSnapshot()
      if (current.status === 'pending' && !current.receipt) publish(idle)
    }
  }

  async function save(receipt: PreparedReceipt, savePlan: PaisaApi['savePlan']) {
    const current = getSnapshot()
    if (saving || current.status !== 'complete' || current.receipt !== receipt || current.saveStatus === 'saved') return false
    saving = true
    const pending = { ...current, saveStatus: 'pending' } as const
    publish(pending)
    let saved = false
    try {
      await savePlan(current.payload, current.plan)
      saved = true
    } catch {
      // The UI can retry using the same approved data.
    } finally {
      saving = false
      const latest = getSnapshot()
      if (latest === pending) publish({ ...pending, saveStatus: saved ? 'saved' : 'error' })
      else if (latest.status === 'complete' && latest.saveStatus === 'pending') publish({ ...latest, saveStatus: 'idle' })
    }
    return saved
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot,
    invalidate,
    approve,
    save,
  }
}

export type PlanConsent = ReturnType<typeof createPlanConsent>
