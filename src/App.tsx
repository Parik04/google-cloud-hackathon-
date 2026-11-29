import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ImportPage } from './pages/ImportPage'
import { LandingPage } from './pages/LandingPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/import" element={<ImportPage />} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </BrowserRouter>
  )
}
