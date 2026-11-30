import { AlertCircle, ArrowRight, Building2, DollarSign, Leaf, TrendingUp } from 'lucide-react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, ScatterChart, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import Header from '../components/layout/Header'
import type { Building } from '../types/building'
import type { OverlapAudit, OverlapContextProps } from '../types/overlap'
import { average, countObserved, formatCompact, formatCurrency, formatNumber, formatScore, getBuildingAddress, sum } from '../utils/calculations'
import { getHighestRecordConfidence, getRecordRelationships } from '../utils/overlap'

export default function Overview({
  buildings,
  overlapAudit,
  overlapAuditLoading,
  overlapAuditError,
}: { buildings: Building[] } & OverlapContextProps) {
  const avgScore = average(buildings.map(b => b.score))
  const scoreCount = countObserved(buildings.map(b => b.score))
  const highCount = buildings.filter(b => b.priority === 'High').length
  const emissions = sum(buildings.map(b => b.emissionsSaved))
  const emissionsCount = countObserved(buildings.map(b => b.emissionsSaved))
  const investment = sum(buildings.map(b => b.netCost))
  const investmentCount = countObserved(buildings.map(b => b.netCost))
  const propertyIds = new Set(buildings.map(building => building.propertyId))
  const overlapRecordCounts = overlapAudit ? countOverlapRecords(propertyIds, overlapAudit) : null
  const auditBaselineMatches = overlapAudit?.auditedDatasetEmissionsTco2e !== null &&
    overlapAudit?.auditedDatasetEmissionsTco2e !== undefined &&
    emissions !== null &&
    Math.abs(emissions - overlapAudit.auditedDatasetEmissionsTco2e) <= 0.02
  const screeningEstimate = auditBaselineMatches && overlapAudit?.isComplete && emissions !== null && overlapAudit.screeningExposureTco2e !== null
    ? emissions - overlapAudit.screeningExposureTco2e
    : null
  const kpis = [
    { label: 'Buildings analyzed', value: formatNumber(buildings.length), icon: Building2 },
    { label: 'Average score', value: avgScore === null ? 'Unavailable' : `${formatScore(avgScore)} / 100`, detail: `${scoreCount.toLocaleString()} of ${buildings.length.toLocaleString()} buildings with scores`, icon: TrendingUp },
    { label: 'High-priority', value: formatNumber(highCount), icon: Leaf },
    { label: 'Estimated emissions reduction', value: `${formatCompact(emissions)} tCO₂e/yr`, detail: `Based on ${emissionsCount.toLocaleString()} records with annual savings data`, icon: Leaf },
  ]
  const boroughs = ['Manhattan','Bronx','Brooklyn','Queens','Staten Island'].map(name => ({
    name,
    count: buildings.filter(b => b.borough === name).length,
    average: average(buildings.filter(b => b.borough === name).map(b => b.score)),
    scoreCount: countObserved(buildings.filter(b => b.borough === name).map(b => b.score)),
    emissions: sum(buildings.filter(b => b.borough === name).map(b => b.emissionsSaved)),
    emissionsCount: countObserved(buildings.filter(b => b.borough === name).map(b => b.emissionsSaved)),
  }))
  const priorityData = ['High','Medium','Low'].map(name => ({ name, count: buildings.filter(b => b.priority === name).length }))
  const scatter = buildings.filter(b => b.netCost !== null && b.emissionsSaved !== null).slice(0, 3000).map(b => ({ cost: b.netCost! / 1000000, savings: b.emissionsSaved! }))
  const top = [...buildings].filter(b => b.score !== null).sort((a,b) => b.score! - a.score!).slice(0,5)

  return (
    <>
      <Header title="Citywide Overview" description="Building electrification opportunities across New York City" actions={
        <Link to="/explorer" className="rounded-lg bg-[#176b4d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153d32]">Explore buildings</Link>
      } />
      <div className="space-y-5 p-5 lg:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map(({ label, value, detail, icon: Icon }) => (
            <div className="card p-5" key={label}>
              <div className="flex items-center justify-between"><span className="text-sm font-medium text-[#748078]">{label}</span><div className="rounded-lg bg-[#edf5f1] p-2 text-[#176b4d]"><Icon size={18} /></div></div>
              <div className="mt-3 text-2xl font-bold">{value}</div>
              {detail && <div className="mt-1 text-xs text-[#748078]">{detail}</div>}
            </div>
          ))}
        </div>
        <section className="card p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 shrink-0 text-[#9a6700]" size={19}/>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold">Parent-child overlap screening</h2>
              <p className="mt-1 text-xs leading-5 text-[#748078]">
                Records are property-ID assessments, not necessarily unique physical buildings. Repeated BINs or BBLs alone do not prove duplication.
                Record counts use each property ID’s highest linked audit confidence; individual relationships keep their own classifications.
              </p>
            </div>
          </div>
          {overlapAuditError && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Overlap audit unavailable: {overlapAuditError}. Original scored data and totals remain available; overlap statuses are not inferred.</p>}
          {overlapAudit && !overlapAudit.isComplete && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Audit completeness could not be verified. Unmatched records are not classified as having no identified overlap.</p>}
          {overlapAudit && overlapAudit.warnings.map(warning => <p role="status" key={warning} className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{warning}</p>)}
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {[
              { label: `Confirmed overlap records${overlapAudit && !overlapAudit.isComplete ? ' (loaded)' : ''}`, value: overlapAuditLoading ? 'Loading…' : formatNumber(overlapRecordCounts?.confirmed ?? null) },
              { label: `Likely overlap records${overlapAudit && !overlapAudit.isComplete ? ' (loaded)' : ''}`, value: overlapAuditLoading ? 'Loading…' : formatNumber(overlapRecordCounts?.likely ?? null) },
              { label: `Possible overlap records (audit uncertain)${overlapAudit && !overlapAudit.isComplete ? ' (loaded)' : ''}`, value: overlapAuditLoading ? 'Loading…' : formatNumber(overlapRecordCounts?.uncertain ?? null) },
              { label: 'No identified overlap', value: overlapAuditLoading ? 'Loading…' : formatNumber(overlapRecordCounts?.none ?? null) },
              { label: `Potential parent-child relationships${overlapAudit && !overlapAudit.isComplete ? ' loaded' : ''}`, value: overlapAuditLoading ? 'Loading…' : formatNumber(overlapAudit?.relationships.length ?? null) },
              { label: 'Original dataset emissions', value: `${formatNumber(emissions, 2)} tCO₂e/yr` },
              { label: 'Audit-reported overlap exposure', value: `${formatNumber(overlapAudit?.screeningExposureTco2e ?? null, 2)} tCO₂e/yr` },
            ].map(metric => (
              <div key={metric.label} className="rounded-lg bg-[#f8faf8] p-3">
                <div className="text-xs leading-4 text-[#748078]">{metric.label}</div>
                <div className="mt-2 text-sm font-bold">{metric.value}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-[#dfe6e1] bg-[#f8faf8] p-4 text-sm">
            <div className="font-semibold">Conservative overlap-screened estimate</div>
            <div className="mt-1 text-lg font-bold">{screeningEstimate === null ? 'Unavailable' : `${formatNumber(screeningEstimate, 2)} tCO₂e/yr`}</div>
            <p className="mt-1 text-xs leading-5 text-[#748078]">
              Audit-derived screening calculation: original dataset total minus the report’s disjoint confirmed+likely overlap exposure.
              This is not corrected emissions or a verified building-level total.
              {screeningEstimate === null && overlapAudit && !auditBaselineMatches && ' The loaded scored-data total does not match the audit summary baseline, so no screened estimate is calculated.'}
              {screeningEstimate === null && overlapAudit && !overlapAudit.isComplete && ' Audit completeness could not be verified, so no screened estimate is calculated.'}
            </p>
            {overlapAudit?.genericBinReviewRecordCount !== null && overlapAudit?.genericBinReviewRecordCount !== undefined && (
              <p className="mt-2 text-xs text-[#748078]">The dedicated BIN 3000000 review covers {formatNumber(overlapAudit.genericBinReviewRecordCount)} records; that repeated token is not used as proof of overlap.</p>
            )}
          </div>
        </section>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="card p-5 xl:col-span-2">
            <div className="mb-4"><h2 className="font-bold">Average score by borough</h2><p className="text-xs text-[#748078]">Existing final decarbonization score</p></div>
            <div className="h-[250px]"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={boroughs}><CartesianGrid stroke="#edf1ee" vertical={false}/><XAxis dataKey="name" tick={{fontSize:12}}/><YAxis domain={[0,100]} tick={{fontSize:12}} tickFormatter={(value:number)=>value.toFixed(2)}/><Tooltip formatter={(value)=>[formatScore(Number(value)),'Average score']}/><Bar dataKey="average" name="Average score" fill="#176b4d" radius={[5,5,0,0]}/></BarChart>
            </ResponsiveContainer></div>
          </div>
          <div className="card p-5">
            <h2 className="font-bold">Priority distribution</h2>
            <p className="mb-4 text-xs text-[#748078]">Thresholds: High ≥80, Medium ≥50</p>
            <div className="h-[250px]"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData} layout="vertical"><CartesianGrid stroke="#edf1ee" horizontal={false}/><XAxis type="number" tick={{fontSize:12}}/><YAxis type="category" dataKey="name" tick={{fontSize:12}}/><Tooltip/><Bar dataKey="count" fill="#39a978" radius={[0,5,5,0]}/></BarChart>
            </ResponsiveContainer></div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="card p-5 xl:col-span-2">
            <div className="mb-4"><h2 className="font-bold">Investment versus emissions reduction</h2><p className="text-xs text-[#748078]">Up to 3,000 buildings · cost in millions USD</p></div>
            <div className="h-[260px]"><ResponsiveContainer width="100%" height="100%">
              <ScatterChart><CartesianGrid stroke="#edf1ee"/><XAxis type="number" dataKey="cost" name="Investment" unit="M" tick={{fontSize:11}}/><YAxis type="number" dataKey="savings" name="tCO₂e/yr" tick={{fontSize:11}}/><Tooltip/><Scatter data={scatter} fill="#39a978"/></ScatterChart>
            </ResponsiveContainer></div>
          </div>
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Highest-priority buildings</h2><Link to="/prioritization" className="text-xs font-semibold text-[#176b4d]">View rank <ArrowRight className="inline" size={12}/></Link></div>
            <div className="divide-y divide-[#eef2ef]">
              {top.map((b,i) => (
                <Link key={b.id} to={`/buildings/${encodeURIComponent(b.id)}`} className="flex items-center gap-3 py-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#edf5f1] text-xs font-bold text-[#176b4d]">{i+1}</div>
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{getBuildingAddress(b)}</div><div className="text-xs text-[#748078]">{b.borough || 'Borough unavailable'}</div></div>
                  <div className="text-sm font-bold">{formatScore(b.score)}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">Borough comparison</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {boroughs.map(b => <div key={b.name} className="rounded-lg bg-[#f8faf8] p-3"><div className="text-xs font-semibold text-[#748078]">{b.name}</div><div className="mt-2 text-lg font-bold">{formatNumber(b.count)}</div><div className="mt-1 text-xs text-[#748078]">{b.average === null ? 'Score unavailable' : `${formatScore(b.average)} avg score`}</div><div className="mt-1 text-xs text-[#748078]">{formatCompact(b.emissions)} tCO₂e/yr</div><div className="mt-1 text-xs text-[#748078]">{b.emissionsCount.toLocaleString()} of {b.count.toLocaleString()} records with savings data · {b.scoreCount.toLocaleString()} with scores</div></div>)}
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-lg border border-[#dfe8e2] bg-[#edf5f1] p-4 text-sm"><DollarSign className="mt-0.5 shrink-0 text-[#176b4d]" size={18}/><span><strong>Modeled investment:</strong> {formatCurrency(investment)} estimated across {investmentCount.toLocaleString()} records with cost data. Costs and emissions reductions are planning estimates, not guaranteed project outcomes.</span></div>
      </div>
    </>
  )
}

function countOverlapRecords(
  propertyIds: Set<string>,
  audit: OverlapAudit,
): { confirmed: number; likely: number; uncertain: number; none: number | null } {
  const counts = { confirmed: 0, likely: 0, uncertain: 0, none: audit.isComplete ? 0 : null }
  for (const propertyId of propertyIds) {
    const confidence = getHighestRecordConfidence(getRecordRelationships(audit, propertyId))
    if (confidence === null) {
      if (counts.none !== null) counts.none += 1
    } else {
      counts[confidence] += 1
    }
  }
  return counts
}
