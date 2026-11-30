import { useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from './components/layout/MainLayout'
import Overview from './pages/Overview'
import BuildingExplorer from './pages/BuildingExplorer'
import BuildingProfile from './pages/BuildingProfile'
import Prioritization from './pages/Prioritization'
import InvestmentScenarios from './pages/InvestmentScenarios'
import { loadBuildings } from './services/buildingService'
import type { Building } from './types/building'

export default function App() {
  const [buildings, setBuildings] = useState<Building[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadBuildings().then(setBuildings).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load data')).finally(() => setLoading(false))
  }, [])

  const context = useMemo(() => ({ buildings, loading, error }), [buildings, loading, error])
  return (
    <MainLayout>
      {loading ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#748078]">Loading building intelligence data…</div>
      ) : error ? (
        <div className="m-8 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : (
        <Routes>
          <Route path="/" element={<Overview {...context} />} />
          <Route path="/explorer" element={<BuildingExplorer {...context} />} />
          <Route path="/buildings/:id" element={<BuildingProfile {...context} />} />
          <Route path="/prioritization" element={<Prioritization {...context} />} />
          <Route path="/scenarios" element={<InvestmentScenarios {...context} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </MainLayout>
  )
}
