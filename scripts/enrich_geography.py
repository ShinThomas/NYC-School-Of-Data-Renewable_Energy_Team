#!/usr/bin/env python3
"""Build a separate property-to-geography lookup from NYC source exports."""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
SCORED_CSV = ROOT / "public" / "decarbonization_scores.csv"
FOOTPRINT_CSV = ROOT / "data" / "geographic" / "BUILDING_P_20261130.csv"
PLUTO_CSV = ROOT / "data" / "geographic" / "Primary_Land_Use_Tax_Lot_Output_(PLUTO)_20261130.csv"
OUTPUT_CSV = ROOT / "data" / "geographic" / "building_coordinates.csv"

BIN_FIELDS = ("BIN", "bin", "BIN_ll87")
BBL_FIELDS = ("BBL", "bbl", "BBL_ll87")
OUTPUT_FIELDS = (
    "property_id",
    "BIN",
    "BBL",
    "latitude",
    "longitude",
    "geography_source",
    "match_type",
    "match_status",
    "source_feature_id",
    "building_name",
    "construction_year",
    "height_roof",
    "geometry_source",
    "address",
    "building_class",
    "num_floors",
    "num_buildings",
)

# NYC's approximate outer coordinate envelope; source-level identifiers provide
# the match, while this guard only rejects coordinates clearly outside the city.
NYC_EXTENT = (40.47, 40.93, -74.27, -73.68)
POINT_PATTERN = re.compile(
    r"^\s*POINT\s*\(\s*"
    r"([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s+"
    r"([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)"
    r"\s*\)\s*$",
    re.IGNORECASE,
)


def _strip_excel_decimal(token: str) -> str:
    return re.sub(r"\.0+$", "", token.strip())


def normalize_bin(value: str) -> str | None:
    token = _strip_excel_decimal(value)
    if not token.isdigit():
        return None
    if len(token) != 7 or token[0] not in "12345" or token[1:] == "000000":
        return None
    return token


def normalize_bbl(value: str) -> str | None:
    token = _strip_excel_decimal(value)
    formatted = re.fullmatch(r"([1-5])-(\d{1,5})-(\d{1,4})", token)
    if formatted:
        token = f"{formatted.group(1)}{formatted.group(2).zfill(5)}{formatted.group(3).zfill(4)}"
    if not token.isdigit():
        return None
    if len(token) != 10 or token[0] not in "12345" or token[1:] == "000000000":
        return None
    return token


def collect_identifiers(row: dict[str, str], fields: tuple[str, ...], normalizer: Any) -> list[tuple[str | None, str]]:
    identifiers: list[tuple[str | None, str]] = []
    seen: set[str] = set()
    for field in fields:
        for raw in (row.get(field) or "").split(";"):
            token = raw.strip()
            if not token:
                continue
            normalized = normalizer(token)
            key = normalized if normalized is not None else f"invalid:{token.casefold()}"
            if key not in seen:
                seen.add(key)
                identifiers.append((normalized, token))
    return identifiers


def in_nyc_extent(latitude: float, longitude: float) -> bool:
    min_lat, max_lat, min_lon, max_lon = NYC_EXTENT
    return min_lat <= latitude <= max_lat and min_lon <= longitude <= max_lon


def parse_point_wkt(value: str) -> tuple[float, float] | None:
    match = POINT_PATTERN.fullmatch(value or "")
    if not match:
        return None
    longitude, latitude = (float(part) for part in match.groups())
    if not math.isfinite(latitude) or not math.isfinite(longitude):
        return None
    return latitude, longitude


def _number(value: str | None) -> float | None:
    if not value:
        return None
    try:
        parsed = float(value.replace(",", "").strip())
    except ValueError:
        return None
    return parsed if math.isfinite(parsed) else None


def _read_csv(path: Path):
    handle = path.open(newline="", encoding="utf-8-sig")
    return handle, csv.DictReader(handle)


def load_footprint_index(
    path: Path, requested_bins: set[str]
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, int]]:
    handle, reader = _read_csv(path)
    try:
        required = {"the_geom", "BIN"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{path} is missing required columns: {', '.join(sorted(missing))}")
        index: dict[str, list[dict[str, Any]]] = defaultdict(list)
        seen_features: set[tuple[str, ...]] = set()
        stats = {
            "rows": 0,
            "invalid_geometry": 0,
            "outside_extent": 0,
            "duplicate_feature_rows": 0,
            "matched_rows": 0,
        }
        for row in reader:
            stats["rows"] += 1
            bin_id = normalize_bin(row.get("BIN") or "")
            if bin_id not in requested_bins:
                continue
            point = parse_point_wkt(row.get("the_geom") or "")
            if point is None:
                stats["invalid_geometry"] += 1
                continue
            latitude, longitude = point
            if not in_nyc_extent(latitude, longitude):
                stats["outside_extent"] += 1
                continue
            feature_id = (row.get("DOITT_ID") or "").strip()
            building_name = (row.get("NAME") or "").strip()
            construction_year = (row.get("Construction Year") or "").replace(",", "").strip()
            height_roof = (row.get("Height Roof") or "").strip()
            geometry_source = (row.get("Geometry Source") or "").strip()
            base_bbl = normalize_bbl(row.get("BASE_BBL") or "")
            mappluto_bbl = normalize_bbl(row.get("Map Pluto BBL") or "")
            associated_bbl = base_bbl or mappluto_bbl or ""
            dedupe_key = (
                bin_id,
                feature_id or f"{latitude:.8f},{longitude:.8f}",
                f"{latitude:.12f},{longitude:.12f}",
                building_name,
                construction_year,
                height_roof,
                geometry_source,
                associated_bbl,
            )
            if dedupe_key in seen_features:
                stats["duplicate_feature_rows"] += 1
                continue
            seen_features.add(dedupe_key)
            index[bin_id].append(
                {
                    "bin": bin_id,
                    "latitude": latitude,
                    "longitude": longitude,
                    "source_feature_id": feature_id,
                    "building_name": building_name,
                    "construction_year": construction_year,
                    "height_roof": height_roof,
                    "geometry_source": geometry_source,
                    "bbl": associated_bbl,
                }
            )
            stats["matched_rows"] += 1
        return dict(index), stats
    finally:
        handle.close()


def load_pluto_index(
    path: Path, requested_bbls: set[str]
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, int]]:
    handle, reader = _read_csv(path)
    try:
        required = {"BBL", "latitude", "longitude"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{path} is missing required columns: {', '.join(sorted(missing))}")
        index: dict[str, list[dict[str, Any]]] = defaultdict(list)
        seen: set[tuple[str, float, float, str, str, str, str]] = set()
        stats = {
            "rows": 0,
            "invalid_coordinates": 0,
            "outside_extent": 0,
            "duplicate_coordinate_rows": 0,
            "matched_rows": 0,
        }
        for row in reader:
            stats["rows"] += 1
            bbl_id = normalize_bbl(row.get("BBL") or "")
            if bbl_id not in requested_bbls:
                continue
            latitude = _number(row.get("latitude"))
            longitude = _number(row.get("longitude"))
            if latitude is None or longitude is None:
                stats["invalid_coordinates"] += 1
                continue
            if not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
                stats["invalid_coordinates"] += 1
                continue
            if not in_nyc_extent(latitude, longitude):
                stats["outside_extent"] += 1
                continue
            address = (row.get("address") or "").strip()
            building_class = (row.get("bldgclass") or "").strip()
            num_floors = (row.get("numfloors") or "").strip()
            num_buildings = (row.get("numbldgs") or "").strip()
            dedupe_key = (bbl_id, latitude, longitude, address, building_class, num_floors, num_buildings)
            if dedupe_key in seen:
                stats["duplicate_coordinate_rows"] += 1
                continue
            seen.add(dedupe_key)
            index[bbl_id].append(
                {
                    "bbl": bbl_id,
                    "latitude": latitude,
                    "longitude": longitude,
                    "address": address,
                    "building_class": building_class,
                    "num_floors": num_floors,
                    "num_buildings": num_buildings,
                }
            )
            stats["matched_rows"] += 1
        return dict(index), stats
    finally:
        handle.close()


def _joined(ids: list[tuple[str | None, str]], valid_only: bool = True) -> str:
    values = [normalized or raw for normalized, raw in ids if normalized is not None or not valid_only]
    return ";".join(dict.fromkeys(values))


def _base_row(property_id: str, bin_value: str = "", bbl_value: str = "") -> dict[str, str]:
    return {field: "" for field in OUTPUT_FIELDS} | {
        "property_id": property_id.strip(),
        "BIN": bin_value,
        "BBL": bbl_value,
    }


def enrich_assessment(
    assessment: dict[str, str],
    footprint_index: dict[str, list[dict[str, Any]]],
    pluto_index: dict[str, list[dict[str, Any]]],
) -> list[dict[str, str]]:
    property_id = (assessment.get("property_id") or "").strip()
    bins = collect_identifiers(assessment, BIN_FIELDS, normalize_bin)
    bbls = collect_identifiers(assessment, BBL_FIELDS, normalize_bbl)
    bin_matches = [(value, footprint_index.get(value, [])) for value, _ in bins if value and footprint_index.get(value)]
    rows: list[dict[str, str]] = []

    if bin_matches:
        all_bbls = _joined(bbls)
        for bin_id, candidates in bin_matches:
            for candidate in candidates:
                associated_bbl = candidate["bbl"] or all_bbls
                row = _base_row(property_id, bin_id, associated_bbl)
                row.update(
                    {
                        "latitude": str(candidate["latitude"]),
                        "longitude": str(candidate["longitude"]),
                        "geography_source": "NYC Building Footprints (BUILDING_P centroid point)",
                        "match_type": "BIN",
                        "match_status": "ambiguous" if len(candidates) > 1 else "matched",
                        "source_feature_id": candidate["source_feature_id"],
                        "building_name": candidate["building_name"],
                        "construction_year": candidate["construction_year"],
                        "height_roof": candidate["height_roof"],
                        "geometry_source": candidate["geometry_source"],
                    }
                )
                if associated_bbl and associated_bbl in pluto_index and len(pluto_index[associated_bbl]) == 1:
                    row.update(
                        {
                            "address": pluto_index[associated_bbl][0]["address"],
                            "building_class": pluto_index[associated_bbl][0]["building_class"],
                            "num_floors": pluto_index[associated_bbl][0]["num_floors"],
                            "num_buildings": pluto_index[associated_bbl][0]["num_buildings"],
                        }
                    )
                rows.append(row)
        matched_bin_ids = {bin_id for bin_id, _ in bin_matches}
        for bin_id, raw in bins:
            if bin_id and bin_id not in matched_bin_ids:
                row = _base_row(property_id, bin_id, _joined(bbls))
                row.update({"match_type": "BIN", "match_status": "unmatched"})
                rows.append(row)
            elif bin_id is None:
                row = _base_row(property_id, raw, _joined(bbls))
                row.update({"match_type": "BIN", "match_status": "invalid_identifier"})
                rows.append(row)
        return rows

    for bbl_id, raw in bbls:
        candidates = pluto_index.get(bbl_id, []) if bbl_id else []
        if candidates:
            for candidate in candidates:
                row = _base_row(property_id, _joined(bins), bbl_id)
                row.update(
                    {
                        "latitude": str(candidate["latitude"]),
                        "longitude": str(candidate["longitude"]),
                        "geography_source": "NYC PLUTO (approximate tax-lot location)",
                        "match_type": "BBL_fallback",
                        "match_status": "ambiguous" if len(candidates) > 1 else "matched",
                        "address": candidate["address"],
                        "building_class": candidate["building_class"],
                        "num_floors": candidate["num_floors"],
                        "num_buildings": candidate["num_buildings"],
                    }
                )
                rows.append(row)
        elif bbl_id:
            row = _base_row(property_id, _joined(bins), bbl_id)
            row.update({"match_type": "BBL_fallback", "match_status": "unmatched"})
            rows.append(row)
        else:
            row = _base_row(property_id, raw, "")
            row.update({"match_type": "BBL_fallback", "match_status": "invalid_identifier"})
            rows.append(row)

    matched_bin_ids = {bin_id for bin_id, _ in bin_matches}
    for bin_id, raw in bins:
        if bin_id and bin_id not in matched_bin_ids:
            row = _base_row(property_id, bin_id, _joined(bbls))
            row.update({"match_type": "BIN", "match_status": "unmatched"})
            rows.append(row)
        elif bin_id is None:
            row = _base_row(property_id, raw, _joined(bbls))
            row.update({"match_type": "BIN", "match_status": "invalid_identifier"})
            rows.append(row)

    if not rows:
        row = _base_row(property_id, _joined(bins, valid_only=False), _joined(bbls, valid_only=False))
        row.update({"match_type": "none", "match_status": "unmatched"})
        rows.append(row)
    return rows


def _coverage_report(
    assessments: list[dict[str, str]],
    output_rows: list[dict[str, str]],
    footprint_index: dict[str, list[dict[str, Any]]],
    pluto_index: dict[str, list[dict[str, Any]]],
    source_stats: dict[str, dict[str, int]],
) -> dict[str, Any]:
    by_property: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in output_rows:
        by_property[row["property_id"]].append(row)
    bin_matched = {
        row["property_id"]
        for row in output_rows
        if row["match_type"] == "BIN" and row["latitude"]
    }
    bbl_fallback = {
        row["property_id"]
        for row in output_rows
        if row["match_type"] == "BBL_fallback" and row["latitude"]
    }
    ambiguous = {
        property_id
        for property_id, rows in by_property.items()
        if any(row["match_status"] == "ambiguous" for row in rows)
    }
    matched = bin_matched | bbl_fallback
    output_coordinates = [
        (float(row["latitude"]), float(row["longitude"]))
        for row in output_rows
        if row["latitude"] and row["longitude"]
    ]
    unique_locations: dict[str, set[tuple[float, float]]] = defaultdict(set)
    property_bins: dict[str, set[str]] = defaultdict(set)
    property_bbls: dict[str, set[str]] = defaultdict(set)
    bin_properties: dict[str, set[str]] = defaultdict(set)
    bbl_properties: dict[str, set[str]] = defaultdict(set)
    for row in output_rows:
        if row["BIN"]:
            property_bins[row["property_id"]].add(row["BIN"])
            bin_properties[row["BIN"]].add(row["property_id"])
        if row["BBL"]:
            property_bbls[row["property_id"]].add(row["BBL"])
            bbl_properties[row["BBL"]].add(row["property_id"])
        if row["latitude"] and row["longitude"]:
            unique_locations[row["property_id"]].add((float(row["latitude"]), float(row["longitude"])))
    exact_rows = Counter(tuple(row[field] for field in OUTPUT_FIELDS) for row in output_rows)
    status_counts = Counter(row["match_status"] for row in output_rows)
    partially_matched = {
        property_id
        for property_id, rows in by_property.items()
        if property_id in matched and any(row["match_status"] in {"unmatched", "invalid_identifier"} for row in rows)
    }
    invalid_output_coordinates = sum(
        not in_nyc_extent(latitude, longitude) for latitude, longitude in output_coordinates
    )

    def percentage(count: int) -> float:
        return round(count / len(assessments) * 100, 2) if assessments else 0.0

    return {
        "assessment_records": len(assessments),
        "bin_matched_records": len(bin_matched),
        "bin_match_coverage_percent": percentage(len(bin_matched)),
        "bbl_fallback_records": len(bbl_fallback),
        "bbl_fallback_coverage_percent": percentage(len(bbl_fallback)),
        "unmatched_records": len({row["property_id"] for row in assessments} - matched),
        "ambiguous_records": len(ambiguous),
        "partially_matched_records": len(partially_matched),
        "unmatched_identifier_rows": status_counts["unmatched"],
        "invalid_identifier_rows": status_counts["invalid_identifier"],
        "records_with_multiple_locations": sum(len(locations) > 1 for locations in unique_locations.values()),
        "records_with_multiple_BINs": sum(len(ids) > 1 for ids in property_bins.values()),
        "records_with_multiple_BBLs": sum(len(ids) > 1 for ids in property_bbls.values()),
        "coordinate_rows": len(output_coordinates),
        "output_rows": len(output_rows),
        "duplicate_output_rows": sum(count - 1 for count in exact_rows.values() if count > 1),
        "BINs_linked_to_multiple_property_ids": sum(len(properties) > 1 for properties in bin_properties.values()),
        "BBLs_linked_to_multiple_property_ids": sum(len(properties) > 1 for properties in bbl_properties.values()),
        "coordinates_outside_nyc_extent": invalid_output_coordinates,
        "coordinate_bounds": {
            "latitude_min": min((lat for lat, _ in output_coordinates), default=None),
            "latitude_max": max((lat for lat, _ in output_coordinates), default=None),
            "longitude_min": min((lon for _, lon in output_coordinates), default=None),
            "longitude_max": max((lon for _, lon in output_coordinates), default=None),
        },
        "one_to_many_BINs_in_footprints": sum(len(candidates) > 1 for candidates in footprint_index.values()),
        "one_to_many_BBLs_in_PLUTO": sum(len(candidates) > 1 for candidates in pluto_index.values()),
        "source_validation": source_stats,
    }


def build_lookup(
    scored_path: Path, footprint_path: Path, pluto_path: Path
) -> tuple[list[dict[str, str]], dict[str, Any]]:
    handle, reader = _read_csv(scored_path)
    try:
        required = {"property_id"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{scored_path} is missing required columns: {', '.join(sorted(missing))}")
        assessments = list(reader)
    finally:
        handle.close()

    bin_ids = {
        value
        for assessment in assessments
        for value, _ in collect_identifiers(assessment, BIN_FIELDS, normalize_bin)
        if value is not None
    }
    bbl_ids = {
        value
        for assessment in assessments
        for value, _ in collect_identifiers(assessment, BBL_FIELDS, normalize_bbl)
        if value is not None
    }
    footprint_index, footprint_stats = load_footprint_index(footprint_path, bin_ids)
    pluto_index, pluto_stats = load_pluto_index(pluto_path, bbl_ids)
    output_rows = [
        row
        for assessment in assessments
        for row in enrich_assessment(assessment, footprint_index, pluto_index)
    ]
    summary = _coverage_report(
        assessments,
        output_rows,
        footprint_index,
        pluto_index,
        {"footprints": footprint_stats, "pluto": pluto_stats},
    )
    return output_rows, summary


def write_lookup(path: Path, rows: list[dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        "w", newline="", encoding="utf-8", dir=path.parent, delete=False
    ) as temporary:
        temporary_path = Path(temporary.name)
        writer = csv.DictWriter(temporary, fieldnames=OUTPUT_FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    temporary_path.chmod(0o644)
    temporary_path.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scored", type=Path, default=SCORED_CSV)
    parser.add_argument("--footprints", type=Path, default=FOOTPRINT_CSV)
    parser.add_argument("--pluto", type=Path, default=PLUTO_CSV)
    parser.add_argument("--output", type=Path, default=OUTPUT_CSV)
    args = parser.parse_args()
    try:
        rows, summary = build_lookup(args.scored, args.footprints, args.pluto)
        write_lookup(args.output, rows)
    except (OSError, ValueError, csv.Error) as error:
        print(f"Geographic enrichment failed: {error}", file=sys.stderr)
        return 1
    print(json.dumps({"output": str(args.output), **summary}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
