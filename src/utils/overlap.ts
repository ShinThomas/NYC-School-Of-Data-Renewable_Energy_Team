import type { AuditConfidence, OverlapAudit, OverlapRelationship } from '../types/overlap'

const confidenceRank: Record<AuditConfidence, number> = {
  uncertain: 1,
  likely: 2,
  confirmed: 3,
}

export const getRecordRelationships = (audit: OverlapAudit, propertyId: string): OverlapRelationship[] =>
  audit.relationshipsByPropertyId.get(propertyId) ?? []

export const getHighestRecordConfidence = (relationships: OverlapRelationship[]): AuditConfidence | null =>
  relationships.reduce<AuditConfidence | null>((highest, relationship) =>
    highest === null || confidenceRank[relationship.confidence] > confidenceRank[highest]
      ? relationship.confidence
      : highest, null)

export const getSelectedRelationships = (
  propertyIds: Set<string>,
  audit: OverlapAudit,
): OverlapRelationship[] => audit.relationships.filter(relationship =>
  propertyIds.has(relationship.parentPropertyId) && propertyIds.has(relationship.childPropertyId))

export const confidenceLabel = (confidence: AuditConfidence): string => ({
  confirmed: 'Confirmed overlap',
  likely: 'Likely overlap',
  uncertain: 'Possible overlap',
})[confidence]
