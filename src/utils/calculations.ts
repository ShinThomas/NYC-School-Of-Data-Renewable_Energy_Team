import type { Building, Priority } from '../types/building'

export const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const parsed = Number(String(value).replace(/[$,%,\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

export const priorityForScore = (score: number | null): Priority | null => {
  if (score === null) return null
  if (score >= 80) return 'High'
  if (score >= 50) return 'Medium'
  return 'Low'
}

export const average = (values: Array<number | null | undefined>): number | null => {
  const valid = values.filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value))
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null
}

export const countObserved = (values: Array<number | null | undefined>): number =>
  values.filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value)).length

export const sum = (values: Array<number | null | undefined>): number | null => {
  const valid = values.filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value))
  return valid.length ? valid.reduce((total, value) => total + value, 0) : null
}

export const boroughFromBbl = (bbl: string | null): string | null => {
  if (!bbl) return null
  const digit = bbl.replace(/[^0-9]/g, '')[0]
  return ({ '1': 'Manhattan', '2': 'Bronx', '3': 'Brooklyn', '4': 'Queens', '5': 'Staten Island' } as Record<string, string>)[digit] ?? null
}

export const upfrontCostPerAnnualTonne = (cost: number | null, savings: number | null): number | null =>
  cost !== null && savings !== null && savings > 0 ? cost / savings : null

export const formatScore = (score: number | null): string =>
  score === null ? 'Unavailable' : score.toFixed(2)

export const formatNumber = (value: number | null, digits = 0): string =>
  value === null ? 'Unavailable' : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value)

export const formatCurrency = (value: number | null): string =>
  value === null ? 'Unavailable' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)

export const formatCompact = (value: number | null): string =>
  value === null ? 'Unavailable' : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

export const getBuildingAddress = (building: Building): string =>
  building.address || building.propertyName || `Property ${building.propertyId}`
