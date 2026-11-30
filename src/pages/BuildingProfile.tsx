import { ArrowLeft, ArrowRight, CheckCircle2, Database } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import Header from '../components/layout/Header'
import type { Building } from '../types/building'
import type { OverlapContextProps, OverlapRelationship } from '../types/overlap'
import { formatCurrency, formatNumber, formatScore, getBuildingAddress, upfrontCostPerAnnualTonne } from '../utils/calculations'
import { getRecordRelationships } from '../utils/overlap'
import OverlapStatusBadge, { AuditConfidenceBadge } from '../components/OverlapStatusBadge'

export default function BuildingProfile({
  buildings,
  overlapAudit,
  overlapAuditLoading,
  overlapAuditError,
}: { buildings: Building[] } & OverlapContextProps) {
  const { id } = useParams()
  const index = buildings.findIndex(b => b.id === id)
  const building = buildings[index]
  if (!building) return <div className="p-8"><Header title="Building not found" description="The requested building identifier was not found."/><Link to="/explorer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#176b4d]"><ArrowLeft size={16}/>Back to explorer</Link></div>
  const score = building.score
  const previous = buildings[index - 1]
  const next = buildings[index + 1]
  const costPerAnnualTonne = upfrontCostPerAnnualTonne(building.netCost, building.emissionsSaved)
  const buildingById = new Map(buildings.map(record => [record.propertyId, record]))
  const overlapRelationships = overlapAudit ? getRecordRelationships(overlapAudit, building.propertyId) : []
  const renderAssessmentLink = (propertyId: string, propertyName: string | null) => {
    const matchedBuilding = buildingById.get(propertyId)
    const label = matchedBuilding ? getBuildingAddress(matchedBuilding) : propertyName || `Property ${propertyId}`
    return matchedBuilding
      ? <Link to={`/buildings/${encodeURIComponent(propertyId)}`} className="font-semibold text-[#176b4d] hover:underline">{label}</Link>
      : <span className="font-semibold">{label}</span>
  }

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
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold">Potential parent-child overlap</h2>
              <p className="mt-1 text-xs text-[#748078]">Audit links are assessment relationships, not definitive duplicate findings.</p>
            </div>
            <OverlapStatusBadge propertyId={building.propertyId} audit={overlapAudit} loading={overlapAuditLoading}/>
          </div>
          <p className="mt-3 text-xs leading-5 text-[#748078]">
            The status shows the highest confidence among this property ID’s linked groups. Each relationship below keeps its own audit classification; one confirmed relationship does not make the others confirmed.
          </p>
          {overlapAuditError && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">The overlap audit could not be fully loaded and validated: {overlapAuditError}</p>}
          {overlapAudit && !overlapAudit.isComplete && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Audit completeness could not be verified. Relationships shown are from the loaded rows only; missing matches are not treated as no overlap.</p>}
          {overlapAudit?.warnings.map(warning => <p role="status" key={warning} className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{warning}</p>)}
          {overlapAudit && overlapRelationships.length === 0 && <p className="mt-4 rounded-lg border border-[#e3e9e5] bg-[#f8faf8] p-4 text-sm text-[#748078]">{overlapAudit.isComplete ? 'No parent-child relationship for this property ID was identified in the loaded audit. This does not prove that no overlap exists.' : 'No relationship for this property ID appears in the currently loaded audit rows, but audit completeness could not be verified; this is not evidence of no overlap.'}</p>}
          {overlapAudit && overlapRelationships.length > 0 && (
            <div className="mt-4 space-y-3">
              {overlapRelationships.map((relationship, index) => (
                <OverlapEvidenceCard
                  key={`${relationship.auditGroupId}-${relationship.parentPropertyId}-${relationship.childPropertyId}-${index}`}
                  relationship={relationship}
                  currentPropertyId={building.propertyId}
                  renderAssessmentLink={renderAssessmentLink}
                />
              ))}
            </div>
          )}
        </section>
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

function OverlapEvidenceCard({
  relationship,
  currentPropertyId,
  renderAssessmentLink,
}: {
  relationship: OverlapRelationship
  currentPropertyId: string
  renderAssessmentLink: (propertyId: string, propertyName: string | null) => React.ReactNode
}) {
  const currentRole = currentPropertyId === relationship.parentPropertyId ? 'parent' : 'child'
  return (
    <article className="rounded-lg border border-[#e3e9e5] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">Audit group {relationship.auditGroupId} · this record is the {currentRole} assessment</div>
        <AuditConfidenceBadge confidence={relationship.confidence}/>
      </div>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-[#748078]">Parent assessment</dt><dd className="mt-1">{renderAssessmentLink(relationship.parentPropertyId, relationship.parentPropertyName)} <span className="text-xs text-[#748078]">· ID {relationship.parentPropertyId}</span></dd></div>
        <div><dt className="text-xs text-[#748078]">Child assessment</dt><dd className="mt-1">{renderAssessmentLink(relationship.childPropertyId, relationship.childPropertyName)} <span className="text-xs text-[#748078]">· ID {relationship.childPropertyId}</span></dd></div>
        <div><dt className="text-xs text-[#748078]">Parent annual emissions savings</dt><dd className="mt-1 font-semibold">{relationship.parentEmissionsSaved === null ? 'Unavailable' : `${formatNumber(relationship.parentEmissionsSaved, 2)} tCO₂e/yr`}</dd></div>
        <div><dt className="text-xs text-[#748078]">Child annual emissions savings</dt><dd className="mt-1 font-semibold">{relationship.childEmissionsSaved === null ? 'Unavailable' : `${formatNumber(relationship.childEmissionsSaved, 2)} tCO₂e/yr`}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-[#526057]"><span className="font-semibold">Audit rationale:</span> {relationship.rationale}</p>
      <p className="mt-2 text-xs text-[#748078]">
        Shared identifier evidence: BIN {relationship.sharedBins.length ? relationship.sharedBins.join(', ') : 'none listed'} · BBL {relationship.sharedBbls.length ? relationship.sharedBbls.join(', ') : 'none listed'}.
        Shared identifiers are linkage evidence, not proof of duplication by themselves.
      </p>
    </article>
  )
}
