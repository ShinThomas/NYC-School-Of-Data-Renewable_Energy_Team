import Papa from 'papaparse'
import geographicCsvUrl from '../../data/geographic/building_coordinates.csv?url'
import type { GeographicLocation } from '../types/building'

const MATCH_TYPES = ['BIN', 'BBL_fallback', 'none'] as const
const MATCH_STATUSES = ['matched', 'ambiguous', 'unmatched', 'invalid_identifier'] as const

const isMatchType = (value: string | null): value is GeographicLocation['matchType'] =>
  MATCH_TYPES.some(matchType => matchType === value)

const isMatchStatus = (value: string | null): value is GeographicLocation['matchStatus'] =>
  MATCH_STATUSES.some(matchStatus => matchStatus === value)

const cleanString = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text && text !== 'nan' && text !== 'NaN' ? text : null
}

const parseCoordinate = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const coordinate = Number(value)
  return Number.isFinite(coordinate) ? coordinate : null
}

export const loadGeographicLocations = async (): Promise<GeographicLocation[]> => {
  const response = await fetch(geographicCsvUrl)
  if (!response.ok) throw new Error(`Could not load geographic data (${response.status})`)
  const csv = await response.text()
  const parsed = Papa.parse<Record<string, unknown>>(csv, { header: true, skipEmptyLines: true })
  if (parsed.errors.length) {
    const details = parsed.errors.slice(0, 5).map(error => {
      const row = error.row === undefined ? '' : ` (row ${error.row + 1})`
      return `${error.message}${row}`
    })
    const remaining = parsed.errors.length > details.length ? `; and ${parsed.errors.length - details.length} more` : ''
    throw new Error(`Geographic CSV validation failed: ${details.join('; ')}${remaining}`)
  }
  const requiredFields = ['property_id', 'BIN', 'BBL', 'latitude', 'longitude', 'geography_source', 'match_type', 'match_status']
  const missingFields = requiredFields.filter(field => !parsed.meta.fields?.includes(field))
  if (missingFields.length) throw new Error(`Geographic CSV is missing required columns: ${missingFields.join(', ')}`)

  return parsed.data.map((row, index) => {
    const latitude = parseCoordinate(row.latitude)
    const longitude = parseCoordinate(row.longitude)
    if ((latitude === null) !== (longitude === null)) {
      throw new Error(`Geographic CSV row ${index + 2} has only one coordinate`)
    }
    if (latitude !== null && longitude !== null &&
      (latitude < 40.47 || latitude > 40.93 || longitude < -74.27 || longitude > -73.68)) {
      throw new Error(`Geographic CSV row ${index + 2} is outside the NYC coordinate extent`)
    }
    const matchType = cleanString(row.match_type)
    const matchStatus = cleanString(row.match_status)
    if (!isMatchType(matchType)) {
      throw new Error(`Geographic CSV row ${index + 2} has an invalid match_type`)
    }
    if (!isMatchStatus(matchStatus)) {
      throw new Error(`Geographic CSV row ${index + 2} has an invalid match_status`)
    }
    const propertyId = cleanString(row.property_id)
    if (!propertyId) throw new Error(`Geographic CSV row ${index + 2} has no property_id`)
    return {
      propertyId,
      bin: cleanString(row.BIN),
      bbl: cleanString(row.BBL),
      latitude,
      longitude,
      geographySource: cleanString(row.geography_source),
      matchType,
      matchStatus,
      sourceFeatureId: cleanString(row.source_feature_id),
      buildingName: cleanString(row.building_name),
      constructionYear: cleanString(row.construction_year),
      heightRoof: cleanString(row.height_roof),
      geometrySource: cleanString(row.geometry_source),
      address: cleanString(row.address),
      buildingClass: cleanString(row.building_class),
      numFloors: cleanString(row.num_floors),
      numBuildings: cleanString(row.num_buildings),
    }
  })
}
