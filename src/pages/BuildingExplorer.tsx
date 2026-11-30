import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Map as MapIcon, List, Search, RotateCcw } from 'lucide-react'
import Header from '../components/layout/Header'
import { loadGeographicLocations } from '../services/geographicService'
import type { Building, GeographicLocation } from '../types/building'
import type { OverlapContextProps } from '../types/overlap'
import { formatScore, getBuildingAddress } from '../utils/calculations'
import OverlapStatusBadge from '../components/OverlapStatusBadge'

const BuildingMap = lazy(() => import('../components/BuildingMap'))

const BOROUGH_NAMES: Record<string, string> = {
  '1': 'Manhattan',
  '2': 'Bronx',
  '3': 'Brooklyn',
  '4': 'Queens',
  '5': 'Staten Island',
}

const locationBorough = (location: GeographicLocation): string | null => {
  const boroughCode = location.bbl?.[0] || location.bin?.[0]
  return BOROUGH_NAMES[boroughCode ?? ''] ?? null
}

export default function BuildingExplorer({
  buildings,
  overlapAudit,
  overlapAuditLoading,
  overlapAuditError,
}: { buildings: Building[] } & OverlapContextProps) {
  const [layout, setLayout] = useState<'map'|'list'>('map')
  const [geographicLocations, setGeographicLocations] = useState<GeographicLocation[]>([])
  const [geographyLoading, setGeographyLoading] = useState(true)
  const [geographyError, setGeographyError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [borough, setBorough] = useState('')
  const [type, setType] = useState('')
  const [priority, setPriority] = useState('')
  const [minScore, setMinScore] = useState('')
  const [maxScore, setMaxScore] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    let active = true
    loadGeographicLocations()
      .then(data => { if (active) setGeographicLocations(data) })
      .catch(error => { if (active) setGeographyError(error instanceof Error ? error.message : 'Unable to load geographic data') })
      .finally(() => { if (active) setGeographyLoading(false) })
    return () => { active = false }
  }, [])
  const locationsByProperty = useMemo(() => {
    const grouped = new Map<string, GeographicLocation[]>()
    geographicLocations.forEach(location => {
      const propertyLocations = grouped.get(location.propertyId) ?? []
      propertyLocations.push(location)
      grouped.set(location.propertyId, propertyLocations)
    })
    return grouped
  }, [geographicLocations])
  const boroughs = useMemo(() => [...new Set(buildings.map(b => b.borough).filter((v): v is string => !!v))].sort(), [buildings])
  const types = useMemo(() => [...new Set(buildings.map(b => b.buildingType).filter((v): v is string => !!v))].sort(), [buildings])
  const filtered = useMemo(() => buildings.filter(b => {
    const hay = `${getBuildingAddress(b)} ${b.bin || ''} ${b.bbl || ''}`.toLowerCase()
    const hasBoroughLocation = (locationsByProperty.get(b.propertyId) ?? []).some(location => locationBorough(location) === borough)
    return (!search || hay.includes(search.toLowerCase())) && (!borough || b.borough === borough || hasBoroughLocation) &&
      (!type || b.buildingType === type) && (!priority || b.priority === priority) &&
      (!minScore || (b.score !== null && b.score >= Number(minScore))) &&
      (!maxScore || (b.score !== null && b.score <= Number(maxScore)))
  }), [buildings, locationsByProperty, search, borough, type, priority, minScore, maxScore])
  const pageSize = 50
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pages)
  const pageBuildings = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  useEffect(() => {
    setPage(1)
  }, [search, borough, type, priority, minScore, maxScore])
  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])
  const reset = () => { setSearch(''); setBorough(''); setType(''); setPriority(''); setMinScore(''); setMaxScore('') }

  return (
    <>
      <Header title="Building Explorer" description="Map and filter buildings with decarbonization assessments" />
      <div className="grid gap-5 p-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:p-8">
        <aside className="card h-fit p-4">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-bold">Filters</h2><button onClick={reset} className="flex items-center gap-1 text-xs font-semibold text-[#176b4d]"><RotateCcw size={13}/>Reset</button></div>
          <label className="relative block"><Search className="absolute left-3 top-2.5 text-[#748078]" size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Address, BIN, or BBL" className="w-full rounded-lg border border-[#dfe6e1] py-2 pl-9 pr-3 text-sm"/></label>
          <div className="mt-3 space-y-3">
            <label className="block text-xs font-semibold text-[#748078]">Borough<select value={borough} onChange={e=>setBorough(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All boroughs</option>{boroughs.map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="block text-xs font-semibold text-[#748078]">Building type<select value={type} onChange={e=>setType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All types</option>{types.map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="block text-xs font-semibold text-[#748078]">Priority<select value={priority} onChange={e=>setPriority(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></label>
            <div><div className="text-xs font-semibold text-[#748078]">Decarbonization score</div><div className="mt-1 grid grid-cols-2 gap-2"><input type="number" min="0" max="100" value={minScore} onChange={e=>setMinScore(e.target.value)} placeholder="Min" className="w-full rounded-lg border border-[#dfe6e1] p-2 text-sm"/><input type="number" min="0" max="100" value={maxScore} onChange={e=>setMaxScore(e.target.value)} placeholder="Max" className="w-full rounded-lg border border-[#dfe6e1] p-2 text-sm"/></div></div>
          </div>
        </aside>
        <section>
          <p className="mb-3 text-xs leading-5 text-[#748078]">
            Overlap labels summarize audit findings by property ID; “No identified overlap” means no relationship was found in the loaded audit, not that overlap is impossible.
            {overlapAuditError && ` Audit unavailable: ${overlapAuditError}`}
          </p>
          <div className="mb-3 flex items-center justify-between"><div className="text-sm font-semibold">{filtered.length.toLocaleString()} buildings</div><div className="flex rounded-lg border border-[#dfe6e1] bg-white p-1"><button onClick={()=>setLayout('map')} className={`rounded-md p-1.5 ${layout==='map'?'bg-[#edf5f1] text-[#176b4d]':''}`} aria-label="Map layout"><MapIcon size={17}/></button><button onClick={()=>setLayout('list')} className={`rounded-md p-1.5 ${layout==='list'?'bg-[#edf5f1] text-[#176b4d]':''}`} aria-label="List layout"><List size={17}/></button></div></div>
          {layout === 'map' ? (
            <div className="card overflow-hidden">
              {geographyLoading ? (
                <div className="flex h-[280px] items-center justify-center text-sm text-[#748078] sm:h-[520px]">Loading geographic locations…</div>
              ) : geographyError ? (
                <div role="status" className="flex h-[280px] items-center justify-center px-6 text-center text-sm text-red-700 sm:h-[520px]">
                  Geographic map unavailable: {geographyError}. Assessment data and the Explorer list remain available.
                </div>
              ) : (
                <Suspense fallback={<div className="flex h-[280px] items-center justify-center text-sm text-[#748078] sm:h-[520px]">Loading map…</div>}>
                  <BuildingMap buildings={filtered} locations={geographicLocations} borough={borough} />
                </Suspense>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#e3e9e5] px-4 py-3 text-xs">
                <span className="font-semibold">Score</span>
                <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#176b4d]"/>High ≥80</span>
                <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#d49b2a]"/>Medium 50–79</span>
                <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#b42318]"/>Low &lt;50</span>
                <span><i className="building-map-legend-bin mr-1 inline-block"/>Building centroid</span>
                <span><i className="building-map-legend-bbl mr-1 inline-block"/>Approximate tax lot</span>
                <span className="text-[#748078]">Click clustered markers to zoom in</span>
              </div>
            </div>
          ) : (
            <div className="card max-h-[580px] divide-y divide-[#eef2ef] overflow-auto">
              {pageBuildings.map(b=><Link key={b.id} to={`/buildings/${encodeURIComponent(b.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[#f8faf8]"><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{getBuildingAddress(b)}</div><div className="mt-1 text-xs text-[#748078]">{b.borough || 'Borough unavailable'} · BIN {b.bin || 'Unavailable'}</div></div><OverlapStatusBadge propertyId={b.propertyId} audit={overlapAudit} loading={overlapAuditLoading}/><span className={`rounded-full px-2 py-1 text-xs font-bold priority-${b.priority?.toLowerCase()}`}>{formatScore(b.score)}</span></Link>)}
            </div>
          )}
          {layout === 'list' && <div className="mt-3 flex items-center justify-between text-xs"><span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length.toLocaleString()} buildings</span><div className="flex items-center gap-2"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded-md border border-[#dfe6e1] bg-white px-3 py-1.5 disabled:opacity-40">Previous</button><span>Page {currentPage} of {pages}</span><button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="rounded-md border border-[#dfe6e1] bg-white px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
        </section>
      </div>
    </>
  )
}
