export type Priority = 'High' | 'Medium' | 'Low'

export interface GeographicLocation {
  propertyId: string
  bin: string | null
  bbl: string | null
  latitude: number | null
  longitude: number | null
  geographySource: string | null
  matchType: 'BIN' | 'BBL_fallback' | 'none'
  matchStatus: 'matched' | 'ambiguous' | 'unmatched' | 'invalid_identifier'
  sourceFeatureId: string | null
  buildingName: string | null
  constructionYear: string | null
  heightRoof: string | null
  geometrySource: string | null
  address: string | null
  buildingClass: string | null
  numFloors: string | null
  numBuildings: string | null
}

export interface Building {
  id: string
  propertyId: string
  propertyName: string | null
  address: string | null
  bin: string | null
  bbl: string | null
  borough: string | null
  buildingType: string | null
  floorArea: number | null
  score: number | null
  priority: Priority | null
  emissionsSaved: number | null
  currentEmissions: number | null
  energyUse: number | null
  netCost: number | null
  netCostPerSqft: number | null
  costConfidence: string | null
  feasibilityTier: string | null
  costEfficiency: number | null
  latitude: number | null
  longitude: number | null
  evidence: {
    ll87Address: string | null
    ll87Name: string | null
    auditDate: string | null
    heatingType: string | null
    heatingFuel: string | null
  }
  raw: Record<string, unknown>
}
