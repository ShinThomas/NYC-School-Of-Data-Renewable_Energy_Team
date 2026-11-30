import unittest

from scripts.enrich_geography import (
    enrich_assessment,
    normalize_bbl,
    normalize_bin,
    parse_point_wkt,
)


class IdentifierNormalizationTests(unittest.TestCase):
    def test_normalizes_formatted_and_excel_numeric_identifiers(self):
        self.assertEqual(normalize_bin("1041824.0"), "1041824")
        self.assertEqual(normalize_bbl("1-02180-0406"), "1021800406")
        self.assertEqual(normalize_bbl("1013920028.0"), "1013920028")

    def test_rejects_placeholders_and_invalid_boroughs(self):
        self.assertIsNone(normalize_bin("1000000"))
        self.assertIsNone(normalize_bin("0000000"))
        self.assertIsNone(normalize_bbl("1000000000"))
        self.assertIsNone(normalize_bbl("0000000000"))

    def test_parses_building_centroid_point_order_as_lon_lat(self):
        self.assertEqual(parse_point_wkt("POINT (-73.98 40.75)"), (40.75, -73.98))


class GeographicMatchingTests(unittest.TestCase):
    def test_expands_all_semicolon_bins_and_preserves_distinct_locations(self):
        assessment = {"property_id": "p1", "BIN": "1041824;1041832"}
        footprints = {
            "1041824": [{"latitude": 40.7, "longitude": -73.9, "source_feature_id": "f1",
                         "building_name": "", "construction_year": "", "height_roof": "",
                         "geometry_source": "", "bbl": ""}],
            "1041832": [{"latitude": 40.71, "longitude": -73.91, "source_feature_id": "f2",
                         "building_name": "", "construction_year": "", "height_roof": "",
                         "geometry_source": "", "bbl": ""}],
        }
        rows = enrich_assessment(assessment, footprints, {})
        self.assertEqual([row["BIN"] for row in rows], ["1041824", "1041832"])
        self.assertEqual([row["match_type"] for row in rows], ["BIN", "BIN"])

    def test_uses_bbl_only_when_no_bin_has_a_footprint_match(self):
        assessment = {"property_id": "p2", "BIN": "1041824", "BBL": "1013920028"}
        pluto = {
            "1013920028": [{"latitude": 40.72, "longitude": -73.92, "address": "Example",
                            "building_class": "A1", "num_floors": "2", "num_buildings": "1"}]
        }
        rows = enrich_assessment(assessment, {}, pluto)
        location = next(row for row in rows if row["latitude"])
        self.assertEqual(location["match_type"], "BBL_fallback")
        self.assertEqual(location["match_status"], "matched")

    def test_expands_all_semicolon_bbls_for_fallback(self):
        assessment = {"property_id": "p5", "BIN": "1041824", "BBL": "1013920028;1013920046"}
        pluto = {
            "1013920028": [{"latitude": 40.72, "longitude": -73.92, "address": "First",
                            "building_class": "A1", "num_floors": "2", "num_buildings": "1"}],
            "1013920046": [{"latitude": 40.73, "longitude": -73.93, "address": "Second",
                            "building_class": "A2", "num_floors": "3", "num_buildings": "1"}],
        }
        rows = enrich_assessment(assessment, {}, pluto)
        locations = [row for row in rows if row["latitude"]]
        self.assertEqual([row["BBL"] for row in locations], ["1013920028", "1013920046"])
        self.assertTrue(all(row["match_type"] == "BBL_fallback" for row in locations))

    def test_footprint_match_takes_precedence_over_bbl_fallback(self):
        assessment = {"property_id": "p6", "BIN": "1041824", "BBL": "1013920028"}
        footprint = {
            "1041824": [{"latitude": 40.7, "longitude": -73.9, "source_feature_id": "f1",
                         "building_name": "", "construction_year": "", "height_roof": "",
                         "geometry_source": "", "bbl": "1013920028"}]
        }
        pluto = {
            "1013920028": [{"latitude": 40.72, "longitude": -73.92, "address": "Example",
                            "building_class": "A1", "num_floors": "2", "num_buildings": "1"}]
        }
        rows = enrich_assessment(assessment, footprint, pluto)
        locations = [row for row in rows if row["latitude"]]
        self.assertEqual(len(locations), 1)
        self.assertEqual(locations[0]["match_type"], "BIN")
        self.assertEqual(locations[0]["latitude"], "40.7")

    def test_keeps_ambiguous_bin_candidates_and_unmatched_record(self):
        assessment = {"property_id": "p3", "BIN": "1041824"}
        candidates = [
            {"latitude": 40.7, "longitude": -73.9, "source_feature_id": "f1",
             "building_name": "", "construction_year": "", "height_roof": "",
             "geometry_source": "", "bbl": ""},
            {"latitude": 40.71, "longitude": -73.91, "source_feature_id": "f2",
             "building_name": "", "construction_year": "", "height_roof": "",
             "geometry_source": "", "bbl": ""},
        ]
        ambiguous_rows = enrich_assessment(assessment, {"1041824": candidates}, {})
        self.assertEqual(len(ambiguous_rows), 2)
        self.assertTrue(all(row["match_status"] == "ambiguous" for row in ambiguous_rows))

        unmatched_rows = enrich_assessment({"property_id": "p4", "BIN": "1000000"}, {}, {})
        self.assertEqual(unmatched_rows[0]["match_status"], "invalid_identifier")
        self.assertFalse(unmatched_rows[0]["latitude"])


if __name__ == "__main__":
    unittest.main()
