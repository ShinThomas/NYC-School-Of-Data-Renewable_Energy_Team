export type AuditConfidence = 'confirmed' | 'likely' | 'uncertain'

export interface OverlapRelationship {
  auditGroupId: string
  confidence: AuditConfidence
  rationale: string
  sharedBins: string[]
  sharedBbls: string[]
  parentPropertyId: string
  parentPropertyName: string | null
  parentEmissionsSaved: number | null
  childPropertyId: string
  childPropertyName: string | null
  childEmissionsSaved: number | null
}

export interface OverlapAudit {
  isComplete: boolean
  relationships: OverlapRelationship[]
  relationshipsByPropertyId: ReadonlyMap<string, OverlapRelationship[]>
  auditedDatasetEmissionsTco2e: number | null
  screeningExposureTco2e: number | null
  genericBinReviewRecordCount: number | null
  warnings: string[]
}

export interface OverlapContextProps {
  overlapAudit: OverlapAudit | null
  overlapAuditLoading: boolean
  overlapAuditError: string | null
}
