import Papa from 'papaparse'
import childrenUrl from '../../audit/decarbonization_overlap_audit_children.csv?url'
import groupsUrl from '../../audit/decarbonization_overlap_audit_groups.csv?url'
import binReviewUrl from '../../audit/decarbonization_BIN_3000000_review.csv?url'
import summaryUrl from '../../audit/decarbonization_overlap_audit_summary.md?url'
import type { AuditConfidence, OverlapAudit, OverlapRelationship } from '../types/overlap'

type CsvRow = Record<string, string>

const confidenceValues = new Set<AuditConfidence>(['confirmed', 'likely', 'uncertain'])

const fetchText = async (url: string, label: string): Promise<string> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${label} could not be loaded (${response.status})`)
  return response.text()
}

const parseCsv = (text: string, label: string, requiredColumns: string[]): CsvRow[] => {
  const parsed = Papa.parse<CsvRow>(text, { header: true, skipEmptyLines: true })
  if (parsed.errors.length) {
    const firstError = parsed.errors[0]
    throw new Error(`${label} is invalid: ${firstError.message}`)
  }
  const columns = parsed.meta.fields ?? []
  const missingColumns = requiredColumns.filter(column => !columns.includes(column))
  if (missingColumns.length) throw new Error(`${label} is missing required columns: ${missingColumns.join(', ')}`)
  return parsed.data
}

const requiredValue = (row: CsvRow, column: string, label: string): string => {
  const value = row[column]?.trim()
  if (!value) throw new Error(`${label} has an empty ${column}`)
  return value
}

const optionalValue = (row: CsvRow, column: string): string | null => row[column]?.trim() || null

const numberValue = (row: CsvRow, column: string, label: string): number | null => {
  const value = optionalValue(row, column)
  if (value === null) return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`${label} has an invalid ${column}`)
  return parsed
}

const confidenceValue = (row: CsvRow, label: string): AuditConfidence => {
  const value = requiredValue(row, 'confidence', label).toLowerCase() as AuditConfidence
  if (!confidenceValues.has(value)) throw new Error(`${label} has an unsupported confidence: ${value}`)
  return value
}

const jsonStringArray = (row: CsvRow, column: string, label: string): string[] => {
  const value = optionalValue(row, column)
  if (value === null) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`${label} has invalid JSON in ${column}`)
  }
  if (!Array.isArray(parsed) || parsed.some(item => typeof item !== 'string')) {
    throw new Error(`${label} has an invalid ${column} list`)
  }
  return parsed
}

const parseSummaryValues = (markdown: string): {
  datasetEmissions: number
  screeningExposure: number
  expectedGroups: number
  expectedRelationships: number
} => {
  const row = markdown.split(/\r?\n/).find(line => line.includes('| Emissions savings (tCO2e/year) |'))
  if (!row) throw new Error('The overlap summary has no emissions screening row')
  const cells = row.split('|').slice(1, -1).map(cell => cell.trim())
  const datasetEmissions = Number(cells[1]?.replace(/,/g, ''))
  const screeningExposure = Number(cells[2]?.replace(/,/g, ''))
  if (!Number.isFinite(datasetEmissions) || !Number.isFinite(screeningExposure) || datasetEmissions < 0 || screeningExposure < 0) {
    throw new Error('The overlap summary has invalid emissions values')
  }
  const inventory = markdown.match(/Audit output contains ([\d,]+) candidate aggregate groups and ([\d,]+) parent-child link rows\./)
  if (!inventory) throw new Error('The overlap summary has no audit inventory counts')
  const expectedGroups = Number(inventory[1].replace(/,/g, ''))
  const expectedRelationships = Number(inventory[2].replace(/,/g, ''))
  if (!Number.isInteger(expectedGroups) || !Number.isInteger(expectedRelationships)) {
    throw new Error('The overlap summary has invalid audit inventory counts')
  }
  return { datasetEmissions, screeningExposure, expectedGroups, expectedRelationships }
}

const optionalText = async (url: string, label: string, warnings: string[]): Promise<string | null> => {
  try {
    return await fetchText(url, label)
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : `${label} could not be loaded`)
    return null
  }
}

export const loadOverlapAudit = async (): Promise<OverlapAudit> => {
  const [groupsText, childrenText] = await Promise.all([
    fetchText(groupsUrl, 'Overlap groups audit'),
    fetchText(childrenUrl, 'Overlap child relationships audit'),
  ])
  const groups = parseCsv(groupsText, 'Overlap groups audit', ['audit_group_id', 'confidence', 'parent_property_id', 'child_count'])
  const children = parseCsv(childrenText, 'Overlap child relationships audit', [
    'audit_group_id',
    'confidence',
    'rationale',
    'shared_BINs',
    'shared_BBLs',
    'parent_property_id',
    'parent_property_name',
    'parent_emissions_saved_tco2e',
    'child_property_id',
    'child_property_name',
    'child_emissions_saved_tco2e',
  ])
  if (groups.length === 0 || children.length === 0) throw new Error('The overlap audit contains no group or relationship records')

  const groupsById = new Map<string, CsvRow>()
  for (const group of groups) {
    const groupId = requiredValue(group, 'audit_group_id', 'Overlap groups audit')
    if (groupsById.has(groupId)) throw new Error(`The overlap groups audit repeats group ${groupId}`)
    confidenceValue(group, `Overlap group ${groupId}`)
    requiredValue(group, 'parent_property_id', `Overlap group ${groupId}`)
    const childCount = numberValue(group, 'child_count', `Overlap group ${groupId}`)
    if (childCount === null || !Number.isInteger(childCount) || childCount < 1) {
      throw new Error(`Overlap group ${groupId} has an invalid child_count`)
    }
    groupsById.set(groupId, group)
  }

  const childCounts = new Map<string, number>()
  const relationships: OverlapRelationship[] = children.map((row, index) => {
    const label = `Overlap relationship row ${index + 2}`
    const groupId = requiredValue(row, 'audit_group_id', label)
    const group = groupsById.get(groupId)
    if (!group) throw new Error(`${label} references missing group ${groupId}`)
    const confidence = confidenceValue(row, label)
    const parentPropertyId = requiredValue(row, 'parent_property_id', label)
    if (confidence !== group.confidence.toLowerCase() || parentPropertyId !== group.parent_property_id.trim()) {
      throw new Error(`${label} disagrees with group ${groupId} on confidence or parent property ID`)
    }
    childCounts.set(groupId, (childCounts.get(groupId) ?? 0) + 1)
    return {
      auditGroupId: groupId,
      confidence,
      rationale: requiredValue(row, 'rationale', label),
      sharedBins: jsonStringArray(row, 'shared_BINs', label),
      sharedBbls: jsonStringArray(row, 'shared_BBLs', label),
      parentPropertyId,
      parentPropertyName: optionalValue(row, 'parent_property_name'),
      parentEmissionsSaved: numberValue(row, 'parent_emissions_saved_tco2e', label),
      childPropertyId: requiredValue(row, 'child_property_id', label),
      childPropertyName: optionalValue(row, 'child_property_name'),
      childEmissionsSaved: numberValue(row, 'child_emissions_saved_tco2e', label),
    }
  })

  for (const [groupId, group] of groupsById) {
    const expected = Number(group.child_count)
    const actual = childCounts.get(groupId) ?? 0
    if (expected !== actual) throw new Error(`Overlap group ${groupId} lists ${expected} children but has ${actual} relationship rows`)
  }

  const relationshipsByPropertyId = new Map<string, OverlapRelationship[]>()
  for (const relationship of relationships) {
    for (const propertyId of [relationship.parentPropertyId, relationship.childPropertyId]) {
      const propertyRelationships = relationshipsByPropertyId.get(propertyId) ?? []
      propertyRelationships.push(relationship)
      relationshipsByPropertyId.set(propertyId, propertyRelationships)
    }
  }

  const warnings: string[] = []
  let isComplete = false
  let auditedDatasetEmissionsTco2e: number | null = null
  let screeningExposureTco2e: number | null = null
  const summaryText = await optionalText(summaryUrl, 'Overlap audit summary', warnings)
  if (summaryText !== null) {
    try {
      const summaryValues = parseSummaryValues(summaryText)
      auditedDatasetEmissionsTco2e = summaryValues.datasetEmissions
      screeningExposureTco2e = summaryValues.screeningExposure
      isComplete = groups.length === summaryValues.expectedGroups && children.length === summaryValues.expectedRelationships
      if (!isComplete) {
        warnings.push(`Overlap audit is incomplete: loaded ${groups.length} groups and ${children.length} links; the summary lists ${summaryValues.expectedGroups} groups and ${summaryValues.expectedRelationships} links`)
      }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'The overlap summary is invalid')
    }
  }
  let genericBinReviewRecordCount: number | null = null
  const binReviewText = await optionalText(binReviewUrl, 'BIN 3000000 audit review', warnings)
  if (binReviewText !== null) {
    try {
      genericBinReviewRecordCount = parseCsv(binReviewText, 'BIN 3000000 audit review', ['property_id']).length
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'The BIN 3000000 audit review is invalid')
    }
  }

  return {
    isComplete,
    relationships,
    relationshipsByPropertyId,
    auditedDatasetEmissionsTco2e,
    screeningExposureTco2e,
    genericBinReviewRecordCount,
    warnings,
  }
}
