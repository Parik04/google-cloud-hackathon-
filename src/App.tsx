import { useCallback, useState } from 'react'
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom'
import type { StatementDraft, StatementResult } from './hooks/useStatementFlow'
import { ImportPage } from './pages/ImportPage'
import { LandingPage } from './pages/LandingPage'
import { StatementMappingPage } from './pages/StatementMappingPage'
import { StatementPreviewPage } from './pages/StatementPreviewPage'

function StatementImportFlow() {
  const [draft, setDraft] = useState<StatementDraft | null>(null)
  const [result, setResult] = useState<StatementResult | null>(null)
  const clear = useCallback(() => {
    setDraft(null)
    setResult(null)
  }, [])
  return <Outlet context={{ draft, setDraft, result, setResult, clear }} />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<StatementImportFlow />}>
          <Route path="/import" element={<ImportPage />} />
          <Route path="/preview" element={<StatementPreviewPage />} />
          <Route path="/mapping" element={<StatementMappingPage />} />
        </Route>
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </BrowserRouter>
  )
}
