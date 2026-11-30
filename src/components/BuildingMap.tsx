import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import type { Building, GeographicLocation } from '../types/building'
import { formatCurrency, formatNumber, formatScore, getBuildingAddress } from '../utils/calculations'

const markerIcons = new Map<string, L.DivIcon>()
const BOROUGH_NAMES: Record<string, string> = {
  '1': 'Manhattan',
  '2': 'Bronx',
  '3': 'Brooklyn',
  '4': 'Queens',
  '5': 'Staten Island',
}

const getMarkerIcon = (source: 'building' | 'tax-lot', priority: string): L.DivIcon => {
  const key = `${source}-${priority}`
  const cached = markerIcons.get(key)
  if (cached) return cached
  const icon = L.divIcon({
    className: 'geographic-marker-wrapper',
    html: `<span class="geographic-marker geographic-marker--${source} geographic-marker--${priority}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
  markerIcons.set(key, icon)
  return icon
}

const boroughForLocation = (location: GeographicLocation): string | null => {
  const boroughCode = location.bbl?.[0] || location.bin?.[0]
  return BOROUGH_NAMES[boroughCode ?? ''] ?? null
}

function FitMapToLocations({ positions }: { positions: L.LatLngExpression[] }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length === 0) return
    const bounds = L.latLngBounds(positions)
    if (positions.length === 1) map.setView(positions[0], 15)
    else map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 })
  }, [map, positions])
  return null
}

export default function BuildingMap({
  buildings,
  locations,
  borough,
}: {
  buildings: Building[]
  locations: GeographicLocation[]
  borough: string
}) {
  const locationsByProperty = useMemo(() => {
    const grouped = new Map<string, GeographicLocation[]>()
    locations.forEach(location => {
      const existing = grouped.get(location.propertyId) ?? []
      existing.push(location)
      grouped.set(location.propertyId, existing)
    })
    return grouped
  }, [locations])

  const markers = useMemo(() => buildings.flatMap(building =>
    (locationsByProperty.get(building.propertyId) ?? [])
      .filter(location =>
        location.latitude !== null &&
        location.longitude !== null &&
        (!borough || boroughForLocation(location) === borough))
      .map(location => ({ building, location })),
  ), [buildings, borough, locationsByProperty])

  const positions = useMemo(
    () => markers.map(({ location }) => [location.latitude!, location.longitude!] as L.LatLngExpression),
    [markers],
  )

  if (markers.length === 0) {
    return (
      <div className="flex h-[280px] items-center justify-center bg-[#f8faf8] px-6 text-center sm:h-[520px]">
        <p className="max-w-md text-sm text-[#748078]">
          {locations.length === 0
            ? 'No geographic locations are available for the current selection. Unmatched assessments remain in the Explorer list.'
            : 'No mapped locations match the current Explorer filters.'}
        </p>
      </div>
    )
  }

  return (
    <MapContainer
      center={[40.7128, -74.006]}
      zoom={10}
      scrollWheelZoom
      className="h-[280px] sm:h-[520px]"
      aria-label="Map of NYC building assessments"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitMapToLocations positions={positions} />
      <MarkerClusterGroup chunkedLoading maxClusterRadius={45} showCoverageOnHover={false} spiderfyOnMaxZoom>
        {markers.map(({ building, location }, index) => {
          const markerSource = location.matchType === 'BBL_fallback' ? 'tax-lot' : 'building'
          const priority = building.priority?.toLowerCase() ?? 'unknown'
          const markerKey = [
            building.propertyId,
            location.matchType,
            location.bin,
            location.bbl,
            location.sourceFeatureId,
            location.latitude,
            location.longitude,
            index,
          ].join(':')
          const address = location.address || building.address
          return (
            <Marker
              key={markerKey}
              position={[location.latitude!, location.longitude!]}
              icon={getMarkerIcon(markerSource, priority)}
              title={`${getBuildingAddress(building)} · ${location.matchType}`}
            >
              <Popup>
                <div className="min-w-[220px] space-y-2 text-sm">
                  <div>
                    <Link to={`/buildings/${encodeURIComponent(building.propertyId)}`} className="font-semibold text-[#176b4d]">
                      {building.propertyName || getBuildingAddress(building)}
                    </Link>
                    <div className="text-xs text-[#748078]">Property ID {building.propertyId}</div>
                  </div>
                  {address && <div>{address}</div>}
                  {(location.buildingName || location.constructionYear || location.buildingClass || location.numFloors) && (
                    <div className="text-xs text-[#526057]">
                      {location.buildingName && <div>Building: {location.buildingName}</div>}
                      {location.buildingClass && <div>PLUTO class: {location.buildingClass}</div>}
                      {location.constructionYear && <div>Construction year: {location.constructionYear}</div>}
                      {location.numFloors && <div>Floors: {location.numFloors}</div>}
                    </div>
                  )}
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-[#748078]">Score</dt><dd className="font-semibold">{formatScore(building.score)}</dd>
                    <dt className="text-[#748078]">Est. annual savings</dt><dd>{building.emissionsSaved === null ? 'Unavailable' : `${formatNumber(building.emissionsSaved, 1)} tCO₂e`}</dd>
                    <dt className="text-[#748078]">Est. net cost</dt><dd>{formatCurrency(building.netCost)}</dd>
                    <dt className="text-[#748078]">Match</dt><dd>{location.matchType === 'BBL_fallback' ? 'BBL fallback' : 'Building BIN'}{location.matchStatus === 'ambiguous' ? ' · ambiguous source match' : ''}</dd>
                  </dl>
                  {location.matchType === 'BBL_fallback' && (
                    <p className="border-t border-[#e3e9e5] pt-2 text-xs text-[#8a5a00]">
                      Approximate tax-lot location; this marker does not identify an exact building location.
                    </p>
                  )}
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MarkerClusterGroup>
    </MapContainer>
  )
}
