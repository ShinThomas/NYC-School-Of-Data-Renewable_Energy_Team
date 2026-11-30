import { useMemo, useState } from 'react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, Calculator } from 'lucide-react'
import { Link } from 'react-router-dom'
import Header from '../components/layout/Header'
import type { Building } from '../types/building'
import type { OverlapContextProps, OverlapRelationship } from '../types/overlap'
import { average, countObserved, formatCurrency, formatNumber, formatScore, getBuildingAddress, sum } from '../utils/calculations'
import { getSelectedRelationships } from '../utils/overlap'
import { AuditConfidenceBadge } from '../components/OverlapStatusBadge'

type Strategy = 'Maximum emissions reduction' | 'Cost efficiency' | 'Balanced'

function selectBuildings(buildings: Building[], budget: number, limit: number, minScore: number, borough: string, strategy: Strategy): Building[] {
  const candidates = buildings.filter(b =>
    b.netCost !== null && b.netCost > 0 && b.emissionsSaved !== null &&
    (b.score !== null && b.score >= minScore) && (!borough || b.borough === borough)
  )
  const ranked = [...candidates].sort((a,b) => {
    const efficiencyA=(a.emissionsSaved||0)/a.netCost!
    const efficiencyB=(b.emissionsSaved||0)/b.netCost!
    if(strategy==='Maximum emissions reduction') return (b.emissionsSaved||0)-(a.emissionsSaved||0)
    if(strategy==='Cost efficiency') return efficiencyB-efficiencyA
    const scoreA=(a.score||0)/100 + 0.7*efficiencyA*100000
    const scoreB=(b.score||0)/100 + 0.7*efficiencyB*100000
    return scoreB-scoreA
  })
  const selected: Building[]=[]; let invested=0
  for(const building of ranked){
    if(selected.length>=limit) break
    if(invested+building.netCost!<=budget){selected.push(building); invested+=building.netCost!}
  }
  return selected
}

export default function InvestmentScenarios({
  buildings,
  overlapAudit,
  overlapAuditLoading,
  overlapAuditError,
}: { buildings: Building[] } & OverlapContextProps) {
  const [budget,setBudget]=useState(50_000_000)
  const [borough,setBorough]=useState('')
  const [minScore,setMinScore]=useState(50)
  const [limit,setLimit]=useState(100)
  const boroughs=[...new Set(buildings.map(b=>b.borough).filter((v):v is string=>!!v))].sort()
  const eligibleCost=(b: Building)=>b.netCost!==null&&b.netCost>0&&b.emissionsSaved!==null&&(b.score!==null&&b.score>=minScore)&&(!borough||b.borough===borough)
  const eligible=buildings.filter(eligibleCost)
  const strategies: Strategy[]=['Maximum emissions reduction','Cost efficiency','Balanced']
  const results=useMemo(()=>Object.fromEntries(strategies.map(strategy=>{
    const selected=selectBuildings(buildings,budget,limit,minScore,borough,strategy)
    return [strategy,selected]
  })) as Record<Strategy,Building[]>,[buildings,budget,limit,minScore,borough])

  const overlapFindings = overlapAudit ? strategies.flatMap(strategy => {
    const selectedIds = new Set(results[strategy].map(building => building.propertyId))
    return getSelectedRelationships(selectedIds, overlapAudit).map(relationship => ({ strategy, relationship }))
  }) : []
  const buildingById = new Map(buildings.map(building => [building.propertyId, building]))
  const selected=results['Maximum emissions reduction']
  const investment=sum(selected.map(b=>b.netCost))
  const savings=sum(selected.map(b=>b.emissionsSaved))
  const invested=investment??0
  const selectedScoreCount=countObserved(selected.map(b=>b.score))
  const selectedCostCount=countObserved(selected.map(b=>b.netCost))
  const selectedSavingsCount=countObserved(selected.map(b=>b.emissionsSaved))
  const score=average(selected.map(b=>b.score))
  const comparison=strategies.map(strategy=>{const rows=results[strategy];const cost=sum(rows.map(b=>b.netCost));const reduction=sum(rows.map(b=>b.emissionsSaved));return {name:strategy,investment:(cost??0)/1000000,reduction}})
  const allocation=[{name:'Selected investment',value:invested/1000000},{name:'Remaining budget',value:Math.max(0,(budget-invested)/1000000)}]
  const boroughChart=['Manhattan','Bronx','Brooklyn','Queens','Staten Island'].map(name=>({name,count:selected.filter(b=>b.borough===name).length,reduction:sum(selected.filter(b=>b.borough===name).map(b=>b.emissionsSaved))}))
  const kpis=[
    {label:'Buildings selected',value:formatNumber(selected.length),detail:'Matching the scenario controls'},
    {label:'Estimated investment',value:formatCurrency(investment),detail:`Based on ${selectedCostCount.toLocaleString()} selected records with cost data`},
    {label:'Remaining budget',value:formatCurrency(Math.max(0,budget-invested)),detail:'After estimated selected investment'},
    {label:'Emissions reduction',value:`${formatNumber(savings,1)} tCO₂e/yr`,detail:`Based on ${selectedSavingsCount.toLocaleString()} selected records with annual savings data`},
    {label:'Average score',value:score===null?'Unavailable':`${formatScore(score)} / 100`,detail:`Based on ${selectedScoreCount.toLocaleString()} selected records with scores`},
  ]

  return (
    <>
      <Header title="Investment Scenarios" description="Model budget-constrained building electrification strategies" />
      <div className="grid gap-5 p-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:p-8">
        <aside className="card h-fit p-4">
          <div className="mb-4 flex items-center gap-2"><Calculator size={17} className="text-[#176b4d]"/><h2 className="font-bold">Scenario controls</h2></div>
          <label className="block text-xs font-semibold text-[#748078]">Total budget<div className="mt-2 flex items-center gap-2"><input type="range" min="1000000" max="500000000" step="1000000" value={budget} onChange={e=>setBudget(Number(e.target.value))} className="w-full accent-[#176b4d]"/><input type="number" value={budget} onChange={e=>setBudget(Number(e.target.value)||0)} className="w-28 rounded-lg border border-[#dfe6e1] p-2 text-sm"/></div><div className="mt-1 text-sm text-[#202923]">{formatCurrency(budget)}</div></label>
          <div className="mt-4 space-y-3"><label className="block text-xs font-semibold text-[#748078]">Borough<select value={borough} onChange={e=>setBorough(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All boroughs</option>{boroughs.map(v=><option key={v}>{v}</option>)}</select></label><label className="block text-xs font-semibold text-[#748078]">Minimum score<input type="number" min="0" max="100" value={minScore} onChange={e=>setMinScore(Number(e.target.value)||0)} className="mt-1 w-full rounded-lg border border-[#dfe6e1] p-2 text-sm"/></label><label className="block text-xs font-semibold text-[#748078]">Maximum buildings<input type="number" min="1" value={limit} onChange={e=>setLimit(Math.max(1,Number(e.target.value)||1))} className="mt-1 w-full rounded-lg border border-[#dfe6e1] p-2 text-sm"/></label></div>
          {eligible.length===0&&<div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><AlertCircle size={16} className="shrink-0"/>No buildings have both cost and emissions-savings fields matching this scenario.</div>}
        </aside>
        <section className="space-y-5">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            {kpis.map(({label,value,detail})=><div className="card p-4" key={label}><div className="text-xs text-[#748078]">{label}</div><div className="mt-2 text-lg font-bold">{value}</div><div className="mt-1 text-xs text-[#748078]">{detail}</div></div>)}
          </div>
          <section className="card p-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 shrink-0 text-amber-700" size={18}/>
              <div className="min-w-0 flex-1">
                <h2 className="font-bold">Parent-child assessment overlap check</h2>
                <p className="mt-1 text-xs leading-5 text-[#748078]">A finding is shown only when both assessments in an audited relationship are selected by the same strategy. Selection and optimization results are not changed.</p>
              </div>
            </div>
            {overlapAudit && !overlapAudit.isComplete && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Audit completeness could not be verified. Any listed pairs come from loaded rows only; missing matches are not treated as no overlap.</p>}
            {overlapAuditLoading && <p className="mt-4 text-sm text-[#748078]">Loading overlap audit; scenario selections have not been checked yet.</p>}
            {!overlapAuditLoading && !overlapAudit && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Selected assessments cannot be checked because the overlap audit is unavailable{overlapAuditError ? `: ${overlapAuditError}` : '.'}</p>}
            {overlapAudit && overlapFindings.length === 0 && <p className="mt-4 rounded-lg border border-[#e3e9e5] bg-[#f8faf8] p-3 text-sm text-[#748078]">{overlapAudit.isComplete ? 'No linked parent-child assessments were found together in the current selections. This is not proof that no overlap exists.' : 'No linked pair was found in the loaded audit rows, but audit completeness could not be verified; selected assessments cannot be conclusively cleared.'}</p>}
            {overlapAudit && overlapFindings.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">{overlapFindings.length} strategy-specific audit finding{overlapFindings.length === 1 ? '' : 's'} appear across the current selections. These records remain selected; no records or calculations were changed.</p>
                <ul className="mt-3 space-y-3">
                  {overlapFindings.map(({ strategy, relationship }, index) => (
                    <ScenarioOverlapFinding
                      key={`${strategy}-${relationship.auditGroupId}-${relationship.parentPropertyId}-${relationship.childPropertyId}-${index}`}
                      strategy={strategy}
                      relationship={relationship}
                      buildingById={buildingById}
                    />
                  ))}
                </ul>
              </div>
            )}
            {overlapAudit?.warnings.map(warning => <p role="status" key={warning} className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{warning}</p>)}
          </section>
          <div className="grid gap-5 xl:grid-cols-2">
            <div className="card p-5"><h2 className="font-bold">Budget allocation</h2><div className="h-[230px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={allocation} layout="vertical"><CartesianGrid stroke="#edf1ee" horizontal={false}/><XAxis type="number" tick={{fontSize:11}}/><YAxis type="category" dataKey="name" width={125} tick={{fontSize:11}}/><Tooltip/><Bar dataKey="value" name="Million USD" fill="#176b4d" radius={[0,5,5,0]}/></BarChart></ResponsiveContainer></div></div>
            <div className="card p-5"><h2 className="font-bold">Selected buildings by borough</h2><div className="h-[230px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={boroughChart}><CartesianGrid stroke="#edf1ee" vertical={false}/><XAxis dataKey="name" tick={{fontSize:10}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Bar dataKey="count" name="Buildings" fill="#39a978" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></div>
          </div>
          <div className="card p-5"><h2 className="font-bold">Strategy comparison</h2><p className="mt-1 text-xs text-[#748078]">Greedy budget-constrained ordering. It does not guarantee the global optimum.</p><div className="mt-4 grid gap-3 md:grid-cols-3">{comparison.map(r=><div key={r.name} className="rounded-lg border border-[#e3e9e5] p-4"><div className="text-sm font-semibold">{r.name}</div><div className="mt-3 text-xs text-[#748078]">Buildings</div><div className="text-xl font-bold">{formatNumber(results[r.name as Strategy].length)}</div><div className="mt-2 text-xs text-[#748078]">Estimated reduction</div><div className="text-sm font-bold">{formatNumber(r.reduction,1)} tCO₂e/yr</div></div>)}</div></div>
          <div className="card overflow-hidden"><div className="border-b border-[#e3e9e5] px-5 py-4"><h2 className="font-bold">Selected buildings · Maximum emissions reduction</h2></div><div className="max-h-[360px] overflow-auto divide-y divide-[#eef2ef]">{selected.slice(0,100).map((b,i)=><div key={`${b.id}-${i}`} className="grid grid-cols-[1fr_auto] items-center px-5 py-3"><div><div className="text-sm font-semibold">{getBuildingAddress(b)}</div><div className="text-xs text-[#748078]">{b.borough||'Borough unavailable'} · Score {formatScore(b.score)}</div></div><div className="text-right text-sm"><div className="font-semibold">{formatCurrency(b.netCost)}</div><div className="text-xs text-[#748078]">{b.emissionsSaved===null?'N/A':`${formatNumber(b.emissionsSaved,1)} tCO₂e/yr`}</div></div></div>)}</div></div>
          <div className="rounded-lg border border-[#dfe6e1] bg-white p-4 text-xs text-[#748078]"><strong className="text-[#202923]">Model assumptions:</strong> Selection uses estimated net heat-pump cost and estimated emissions savings from the CSV. Results are modeled estimates, not completed projects or guaranteed outcomes. The greedy algorithm fills the budget in descending strategy priority and skips buildings that would exceed it.</div>
        </section>
      </div>
    </>
  )
}

function ScenarioOverlapFinding({
  strategy,
  relationship,
  buildingById,
}: {
  strategy: Strategy
  relationship: OverlapRelationship
  buildingById: Map<string, Building>
}) {
  const parent = buildingById.get(relationship.parentPropertyId)
  const child = buildingById.get(relationship.childPropertyId)
  const parentLabel = parent ? getBuildingAddress(parent) : relationship.parentPropertyName || `Property ${relationship.parentPropertyId}`
  const childLabel = child ? getBuildingAddress(child) : relationship.childPropertyName || `Property ${relationship.childPropertyId}`
  return (
    <li className="rounded-lg border border-amber-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-[#526057]">{strategy} · audit group {relationship.auditGroupId}</div>
        <AuditConfidenceBadge confidence={relationship.confidence}/>
      </div>
      <div className="mt-2 text-sm">
        Parent: {parent ? <Link to={`/buildings/${encodeURIComponent(parent.id)}`} className="font-semibold text-[#176b4d] hover:underline">{parentLabel}</Link> : <span className="font-semibold">{parentLabel}</span>}
        <span className="text-xs text-[#748078]"> · ID {relationship.parentPropertyId}</span>
      </div>
      <div className="mt-1 text-sm">
        Child: {child ? <Link to={`/buildings/${encodeURIComponent(child.id)}`} className="font-semibold text-[#176b4d] hover:underline">{childLabel}</Link> : <span className="font-semibold">{childLabel}</span>}
        <span className="text-xs text-[#748078]"> · ID {relationship.childPropertyId}</span>
      </div>
    </li>
  )
}
