import type { AuditConfidence, OverlapAudit } from '../types/overlap'
import { confidenceLabel, getHighestRecordConfidence, getRecordRelationships } from '../utils/overlap'

const confidenceStyles: Record<AuditConfidence, string> = {
  confirmed: 'border-red-200 bg-red-50 text-red-800',
  likely: 'border-amber-200 bg-amber-50 text-amber-800',
  uncertain: 'border-yellow-200 bg-yellow-50 text-yellow-800',
}

export function AuditConfidenceBadge({ confidence }: { confidence: AuditConfidence }) {
  return <span className={`whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-semibold ${confidenceStyles[confidence]}`}>{confidenceLabel(confidence)} <span className="font-normal">({confidence})</span></span>
}

export default function OverlapStatusBadge({
  propertyId,
  audit,
  loading,
}: {
  propertyId: string
  audit: OverlapAudit | null
  loading: boolean
}) {
  if (loading) {
    return <span className="whitespace-nowrap rounded-full border border-[#dfe6e1] bg-[#f8faf8] px-2 py-1 text-[11px] font-semibold text-[#748078]">Overlap audit loading</span>
  }
  if (!audit) {
    return <span title="The audit could not be fully loaded and validated, so this record cannot be classified." className="whitespace-nowrap rounded-full border border-[#dfe6e1] bg-[#f8faf8] px-2 py-1 text-[11px] font-semibold text-[#748078]">Overlap audit unavailable</span>
  }

  const relationships = getRecordRelationships(audit, propertyId)
  const confidence = getHighestRecordConfidence(relationships)
  if (confidence === null) {
    if (!audit.isComplete) {
      return <span title="The audit data is incomplete or could not be verified; no relationship in the loaded rows is not evidence of no overlap." className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800">Audit incomplete</span>
    }
    return <span title="No relationship for this property ID was identified in the loaded audit; this is not proof that no overlap exists." className="whitespace-nowrap rounded-full border border-[#dfe6e1] bg-white px-2 py-1 text-[11px] font-semibold text-[#526057]">No identified overlap</span>
  }
  return (
    <span title={`Highest confidence across ${relationships.length} linked audit relationship${relationships.length === 1 ? '' : 's'}${audit.isComplete ? '' : ' in the incomplete loaded audit'}. Each relationship retains its own confidence classification.`}>
      <AuditConfidenceBadge confidence={confidence}/>
    </span>
  )
}
