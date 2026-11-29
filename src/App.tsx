import { useCallback, useLayoutEffect, useState } from 'react'
import { createBrowserRouter, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import type { StatementDraft, StatementResult } from './hooks/useStatementFlow'
import { CategorizationPage } from './pages/CategorizationPage'
import { DashboardPage } from './pages/DashboardPage'
import { GoalPage } from './pages/GoalPage'
import { ImportPage } from './pages/ImportPage'
import { LandingPage } from './pages/LandingPage'
import { PlanPage } from './pages/PlanPage'
import { ReceiptPage } from './pages/ReceiptPage'
import { StatementMappingPage } from './pages/StatementMappingPage'
import { StatementPreviewPage } from './pages/StatementPreviewPage'
import { api } from './services/api'
import { createCategorization } from './services/categorization'
import { allDates } from './services/dashboard'
import type { DateRange } from './services/dashboard'
import { defaultGoalDraft } from './services/financialGoal'
import type { PreparedReceipt } from './services/financialGoal'
import { createPlanConsent } from './services/planConsent'

const categorization = createCategorization(api.categorize)
const planConsent = createPlanConsent(api.generatePlan)
const completedRoutes = new Set(['/categorize', '/dashboard', '/goal', '/receipt', '/plan'])

function StatementImportFlow() {
  const [draft, setDraft] = useState<StatementDraft | null>(null)
  const [result, setResult] = useState<StatementResult | null>(null)
  const [dashboardRange, setDashboardRange] = useState(allDates)
  const [goalDraft, setGoalDraft] = useState(defaultGoalDraft)
  const [receipt, setReceipt] = useState<PreparedReceipt | null>(null)
  const { pathname } = useLocation()
  const [previousPath, setPreviousPath] = useState(pathname)
  if (pathname !== previousPath) {
    setPreviousPath(pathname)
    if (completedRoutes.has(previousPath) && !completedRoutes.has(pathname)) {
      setResult(null)
      setDashboardRange(allDates)
      setGoalDraft(defaultGoalDraft)
      setReceipt(null)
      if (pathname === '/import') setDraft(null)
    }
  }
  const clear = useCallback(() => {
    categorization.clear()
    setDraft(null)
    setResult(null)
    setDashboardRange(allDates)
    setGoalDraft(defaultGoalDraft)
    setReceipt(null)
  }, [])
  const changeDashboardRange = useCallback((range: DateRange) => {
    setDashboardRange(range)
    setReceipt(null)
  }, [])
  useLayoutEffect(() => () => {
    categorization.clear()
    planConsent.invalidate(null)
  }, [])
  useLayoutEffect(() => {
    const current = categorization.getSnapshot()
    if (current.status !== 'idle' && current.statement !== result) categorization.clear()
  }, [result])
  useLayoutEffect(() => {
    planConsent.invalidate(receipt)
    if (!receipt) return
    return categorization.subscribe(() => {
      const current = categorization.getSnapshot()
      if (current.status !== 'complete' || current.transactions !== receipt.transactions) {
        planConsent.invalidate(null)
        setReceipt(null)
      }
    })
  }, [receipt])
  return <Outlet context={{ draft, setDraft, result, setResult, clear, categorization, dashboardRange, setDashboardRange: changeDashboardRange,
    goalDraft, setGoalDraft, receipt, setReceipt, planConsent }} />
}

const router = createBrowserRouter([
  {
    element: <StatementImportFlow />,
    children: [
      { path: '/import', element: <ImportPage /> },
      { path: '/preview', element: <StatementPreviewPage /> },
      { path: '/mapping', element: <StatementMappingPage /> },
      { path: '/categorize', element: <CategorizationPage /> },
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/goal', element: <GoalPage /> },
      { path: '/receipt', element: <ReceiptPage /> },
      { path: '/plan', element: <PlanPage /> },
    ],
  },
  { path: '*', element: <LandingPage /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
