import { useCallback, useLayoutEffect, useState } from 'react'
import { createBrowserRouter, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import type { StatementDraft, StatementResult } from './hooks/useStatementFlow'
import { CategorizationPage } from './pages/CategorizationPage'
import { DashboardPlaceholderPage } from './pages/DashboardPlaceholderPage'
import { ImportPage } from './pages/ImportPage'
import { LandingPage } from './pages/LandingPage'
import { StatementMappingPage } from './pages/StatementMappingPage'
import { StatementPreviewPage } from './pages/StatementPreviewPage'
import { api } from './services/api'
import { createCategorization } from './services/categorization'

const categorization = createCategorization(api.categorize)

function StatementImportFlow() {
  const [draft, setDraft] = useState<StatementDraft | null>(null)
  const [result, setResult] = useState<StatementResult | null>(null)
  const { pathname } = useLocation()
  const [previousPath, setPreviousPath] = useState(pathname)
  if (pathname !== previousPath) {
    setPreviousPath(pathname)
    if ((previousPath === '/categorize' || previousPath === '/dashboard')
      && pathname !== '/categorize' && pathname !== '/dashboard') {
      setResult(null)
      if (pathname === '/import') setDraft(null)
    }
  }
  const clear = useCallback(() => {
    categorization.clear()
    setDraft(null)
    setResult(null)
  }, [])
  useLayoutEffect(() => () => categorization.clear(), [])
  useLayoutEffect(() => {
    const current = categorization.getSnapshot()
    if (current.status !== 'idle' && current.statement !== result) categorization.clear()
  }, [result])
  return <Outlet context={{ draft, setDraft, result, setResult, clear, categorization }} />
}

const router = createBrowserRouter([
  {
    element: <StatementImportFlow />,
    children: [
      { path: '/import', element: <ImportPage /> },
      { path: '/preview', element: <StatementPreviewPage /> },
      { path: '/mapping', element: <StatementMappingPage /> },
      { path: '/categorize', element: <CategorizationPage /> },
      { path: '/dashboard', element: <DashboardPlaceholderPage /> },
    ],
  },
  { path: '*', element: <LandingPage /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
