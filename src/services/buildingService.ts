import Papa from 'papaparse'
import type { Building } from '../types/building'
import { boroughFromBbl, priorityForScore, toNumber } from '../utils/calculations'

const cleanString = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text && text !== 'nan' && text !== 'NaN' ? text : null
}

const normalizeBuilding = (row: Record<string, unknown>, index: number): Building => {
  const propertyId = cleanString(row.property_id) || String(index)
  const score = toNumber(row.final_decarbonization_score)
  const bbl = cleanString(row.BBL) || cleanString(row.bbl)
  const bin = cleanString(row.BIN) || cleanString(row.bin)
  const address = cleanString(row['ll87_Building Street Address'])
  const propertyName = cleanString(row.property_name)
  return {
    id: propertyId,
    propertyId,
    propertyName,
    address,
    bin,
    bbl,
    borough: boroughFromBbl(bbl),
    buildingType: cleanString(row.building_type),
    floorArea: toNumber(row['Total Floor Area']) ?? toNumber(row['ll87_Total Floor Area']) ?? toNumber(row.gfa),
    score,
    priority: priorityForScore(score),
    emissionsSaved: toNumber(row.emissions_saved_by_heat_pump_tco2e),
    currentEmissions: toNumber(row.current_heating_gas_emissions_tco2e),
    energyUse: toNumber(row['ll87_Total Annual Energy Use (kBtu)']),
    netCost: toNumber(row.price_ashp_net),
    netCostPerSqft: toNumber(row.price_ashp_net_per_sqft),
    costConfidence: cleanString(row.price_confidence),
    feasibilityTier: cleanString(row.feasibility_tier),
    costEfficiency: toNumber(row.confidence_adjusted_tco2e_saved_per_million_dollars),
    latitude: null,
    longitude: null,
    evidence: {
      ll87Address: address,
      ll87Name: cleanString(row['ll87_Building Name']),
      auditDate: cleanString(row['ll87_Date of Completion for Level 2 Audit']),
      heatingType: cleanString(row['ll87_Heating Plant Type 1']),
      heatingFuel: cleanString(row['ll87_Fuel Type: Heating Plant 1']),
    },
    raw: row,
  }
}

export const loadBuildings = async (): Promise<Building[]> => {
  const response = await fetch('/decarbonization_scores.csv')
  if (!response.ok) throw new Error(`Could not load building data (${response.status})`)
  const csv = await response.text()
  const parsed = Papa.parse<Record<string, unknown>>(csv, { header: true, skipEmptyLines: true })
  if (parsed.errors.length) {
    const details = parsed.errors.slice(0, 5).map(error => {
      const row = error.row === undefined ? '' : ` (row ${error.row + 1})`
      return `${error.message}${row}`
    })
    const remaining = parsed.errors.length > details.length ? `; and ${parsed.errors.length - details.length} more` : ''
    throw new Error(`CSV validation failed: ${details.join('; ')}${remaining}`)
  }
  return parsed.data.map(normalizeBuilding)
}
