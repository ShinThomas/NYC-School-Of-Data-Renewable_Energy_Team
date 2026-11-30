import { ArrowLeft, ArrowRight, CheckCircle2, Database } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import Header from '../components/layout/Header'
import type { Building } from '../types/building'
import { formatCurrency, formatNumber, formatScore, getBuildingAddress, upfrontCostPerAnnualTonne } from '../utils/calculations'

export default function BuildingProfile({ buildings }: { buildings: Building[] }) {
  const { id } = useParams()
  const index = buildings.findIndex(b => b.id === id)
  const building = buildings[index]
  if (!building) return <div className="p-8"><Header title="Building not found" description="The requested building identifier was not found."/><Link to="/explorer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#176b4d]"><ArrowLeft size={16}/>Back to explorer</Link></div>
  const score = building.score
  const previous = buildings[index - 1]
  const next = buildings[index + 1]
  const costPerAnnualTonne = upfrontCostPerAnnualTonne(building.netCost, building.emissionsSaved)

  return (
    <>
      <Header title={getBuildingAddress(building)} description={`${building.borough || 'Borough unavailable'} · BIN ${building.bin || 'Unavailable'} · BBL ${building.bbl || 'Unavailable'}`} actions={<Link to="/explorer" className="flex items-center gap-2 rounded-lg border border-[#dfe6e1] bg-white px-3 py-2 text-sm font-semibold"><ArrowLeft size={15}/>Explorer</Link>} />
      <div className="space-y-5 p-5 lg:p-8">
        <div className="grid gap-5 xl:grid-cols-3">
          <div className="card p-5 xl:col-span-2">
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
              {[['Property ID',building.propertyId],['BIN',building.bin || 'Unavailable'],['BBL',building.bbl || 'Unavailable'],['Property type',building.buildingType || 'Unavailable'],['Floor area',building.floorArea === null ? 'Unavailable' : `${formatNumber(building.floorArea)} sq ft`],['Borough',building.borough || 'Unavailable'],['Cost confidence',building.costConfidence || 'Unavailable'],['Feasibility tier',building.feasibilityTier || 'Unavailable']].map(([k,v])=><div key={k}><div className="text-xs text-[#748078]">{k}</div><div className="mt-1 text-sm font-semibold">{v}</div></div>)}
            </div>
          </div>
          <div className="card p-5">
            <div className="text-sm font-medium text-[#748078]">Decarbonization score</div>
            <div className="mt-3 flex items-end justify-between"><div className="text-4xl font-bold text-[#176b4d]">{formatScore(score)}</div><span className={`rounded-full px-2.5 py-1 text-xs font-bold priority-${building.priority?.toLowerCase()}`}>{building.priority || 'Unavailable'} priority</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#edf1ee]"><div className="h-full rounded-full bg-[#176b4d]" style={{width:`${Math.max(0,Math.min(100,score || 0))}%`}}/></div>
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <div className="card p-5"><h2 className="font-bold">Energy & emissions</h2><dl className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><dt className="text-[#748078]">Annual energy use</dt><dd className="font-semibold">{building.energyUse === null ? 'Unavailable' : `${formatNumber(building.energyUse)} kBtu`}</dd></div><div className="flex justify-between"><dt className="text-[#748078]">Current heating emissions</dt><dd className="font-semibold">{building.currentEmissions === null ? 'Unavailable' : `${formatNumber(building.currentEmissions)} tCO₂e`}</dd></div><div className="flex justify-between"><dt className="text-[#748078]">Estimated savings</dt><dd className="font-semibold">{building.emissionsSaved === null ? 'Unavailable' : `${formatNumber(building.emissionsSaved,1)} tCO₂e/yr`}</dd></div></dl></div>
          <div className="card p-5"><h2 className="font-bold">Cost assessment</h2><dl className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><dt className="text-[#748078]">Estimated net upfront cost</dt><dd className="font-semibold">{formatCurrency(building.netCost)}</dd></div><div className="flex justify-between"><dt className="text-[#748078]">Net cost per sq ft</dt><dd className="font-semibold">{building.netCostPerSqft === null ? 'Unavailable' : `$${building.netCostPerSqft.toFixed(2)}`}</dd></div><div className="flex justify-between"><dt className="text-[#748078]">Upfront cost per annual tonne reduced</dt><dd className="font-semibold">{costPerAnnualTonne === null ? 'Unavailable' : `$${formatNumber(costPerAnnualTonne,0)} per (tCO₂e/yr)`}</dd></div></dl><p className="mt-3 text-xs text-[#748078]">Estimated net upfront cost divided by estimated annual emissions savings. This is not a lifetime abatement cost.</p></div>
          <div className="card p-5"><h2 className="font-bold">Assessment dimensions</h2><p className="mt-2 text-sm text-[#748078]">Only the final score is available in the connected CSV. Component emissions, readiness, fossil-fuel dependence, infrastructure, and investment-efficiency scores are not present.</p></div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2"><Database size={18} className="text-[#176b4d]"/><h2 className="font-bold">Evidence and data provenance</h2></div>
          {building.evidence.ll87Address || building.evidence.auditDate || building.evidence.heatingType ? (
            <div className="mt-4 rounded-lg border border-[#e3e9e5] p-4">
              <div className="flex items-start justify-between"><div><div className="text-sm font-semibold">LL87 audit record</div><div className="mt-1 text-xs text-[#748078]">{building.evidence.ll87Address || building.evidence.ll87Name || 'Address unavailable'} · {building.evidence.auditDate || 'Date unavailable'}</div></div><span className="rounded-full bg-[#edf5f1] px-2 py-1 text-xs font-semibold text-[#176b4d]">Recorded evidence</span></div>
              <div className="mt-3 text-sm text-[#748078]">{building.evidence.heatingType || 'Heating type unavailable'} · {building.evidence.heatingFuel || 'Fuel type unavailable'}</div>
            </div>
          ) : (
            <div className="mt-4 flex gap-3 rounded-lg border border-dashed border-[#dfe6e1] bg-[#f8faf8] p-4 text-sm text-[#748078]"><CheckCircle2 className="shrink-0 text-[#39a978]" size={18}/><span>No building-level source evidence is connected for this record. Additional LL84, LL87, DOB NOW, permit, and installed-equipment records are not available in the consolidated CSV.</span></div>
          )}
        </div>
        <div className="flex justify-between"><div>{previous && <Link to={`/buildings/${encodeURIComponent(previous.id)}`} className="flex items-center gap-2 text-sm font-semibold text-[#176b4d]"><ArrowLeft size={15}/>Previous building</Link>}</div><div>{next && <Link to={`/buildings/${encodeURIComponent(next.id)}`} className="flex items-center gap-2 text-sm font-semibold text-[#176b4d]">Next building<ArrowRight size={15}/></Link>}</div></div>
      </div>
    </>
  )
}
