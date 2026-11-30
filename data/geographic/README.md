# Geographic enrichment

`building_coordinates.csv` is a derived lookup for the assessed records loaded by the frontend. It is generated separately from the scored assessment data; the enrichment script does not change score, emissions, cost, or scenario inputs.

## Inputs and coordinate meaning

- [`BUILDING_P` on NYC Open Data](https://data.cityofnewyork.us/City-Government/BUILDING_P/u9wf-3gbt) is the building-centroid point layer. Its `the_geom` field is WKT in longitude/latitude order. NYC's [building-footprint metadata](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md) documents EPSG:2263 as the native coordinate system and EPSG:4326 for NYC Open Data exports. A BIN match is represented by the official building-centroid point, not a computed parcel centroid.
- [`PLUTO` on NYC Open Data](https://data.cityofnewyork.us/City-Government/Primary-Land-Use-Tax-Lot-Output-PLUTO-/64uk-42ks) is the tax-lot export. Its `latitude` and `longitude` fields are WGS 84 approximate tax-lot locations. A BBL fallback is therefore explicitly labeled as a tax-lot location and must not be presented as an exact building location.

## Matching and output

Run `python3 scripts/enrich_geography.py` from the repository root. The command reads `public/decarbonization_scores.csv` and both source exports, then writes `data/geographic/building_coordinates.csv`.

All distinct valid BIN/BBL identifiers are read from the available assessment identifier columns, including semicolon-separated values. BIN footprint locations take precedence; PLUTO locations are used only when no BIN has a footprint match for that assessment. Multiple source features and multiple valid identifiers are retained as separate rows. Invalid identifiers, ambiguous source matches, and unmatched identifiers are retained with a status and blank coordinates rather than receiving an inferred location.

The output includes the requested property and match fields plus available source attributes for map popups. `match_type` is `BIN`, `BBL_fallback`, or `none`; `match_status` is `matched`, `ambiguous`, `unmatched`, or `invalid_identifier`. The script prints coverage, coordinate extent, duplicate, and one-to-many diagnostics as JSON.
