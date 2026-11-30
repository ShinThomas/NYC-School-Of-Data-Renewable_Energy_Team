# Decarbonization parent/child overlap audit

## Scope and input

- Audited `data/decarbonization_scores.csv` (27,258 records; SHA-256 `db81a6bd15ce70ce09ac79d18455b604416c6e244ebe3865b19c9f2a6d7cc457`).
- `public/decarbonization_scores.csv` is byte-identical to the audited CSV: **true**.
- No source CSV, scoring methodology, pipeline, or frontend files were modified.
- Emissions measure: `emissions_saved_by_heat_pump_tco2e`. Investment fields are the separate net-cost alternatives `price_ashp_net` and `price_gshp_net`; they are not added together. Score is `final_decarbonization_score` and is not additive.

## Method and confidence

- Candidate aggregate records were identified by an explicit “parent” label, aggregate-name terms (campus/complex/group/estate/gardens/center/etc.), multiple non-placeholder BIN/BBL identifiers, or LL87 evidence of multiple buildings/shared energy.
- Potential children are other rows sharing at least one exact BIN or BBL. Repeated BBL alone is only a linkage clue, not proof: same-lot buildings can be legitimate separate records. The group report preserves the shared identifier type/value and all linked rows for review.
- Address fields use `ll87_Building Street Address`; they are blank where the source CSV has no LL87 address. `property_name` is retained for every record.
- BIN `3000000` is excluded from joins because it occurs as a repeated token across different properties/lots; see the dedicated review CSV. It is retained in source identifier fields in the reports.
- **Confirmed**: explicit parent label and the linked children’s emissions sum matches parent emissions within 1%. **Likely**: explicit parent within 10%, or aggregate-name/LL87 evidence with emissions matching within 1%. **Uncertain**: candidate signal and identifier link exist, but emissions or relationship evidence does not meet those thresholds. These are audit labels, not automatic exclusions.
- “Confirmed” means high-confidence record-level evidence under these rules; it is not external verification of source-assessment lineage. The source CSV does not provide authoritative parent-child lineage.
- `overlap_ratio = min(parent savings, child savings sum) / max(parent savings, child savings sum)`. The directional child/parent ratio is also provided. Per-group potentially duplicated totals use the smaller of parent and child-sum emissions/costs.

## Baseline and candidate exposure

| Metric | Current dataset total | Conservative disjoint confirmed + likely estimate | Share of total |
|---|---:|---:|---:|
| Emissions savings (tCO2e/year) | 5,129,525.51 | 309,416.37 | 6.03% |
| ASHP net-cost estimate ($) | 78,431,961,123.70 | 3,076,040,978.88 | 3.92% |
| GSHP net-cost estimate ($) | 112,870,669,003.78 | 4,462,831,761.52 | 3.95% |
| Floor area (sq ft; context only) | 3,109,341,421 | - | - |

- The disjoint estimate selects 568 groups and ensures no source property_id is used twice. It is a transparent conservative screening estimate, not a verified correction to totals.
- The group-level gross candidate sums below are not additive if candidate groups share records; the selected disjoint estimate avoids that double counting. Costs are scenario alternatives and should be interpreted separately.

| Disjoint confidence | Selected groups | Emissions overlap (tCO2e/year) | ASHP overlap ($) | GSHP overlap ($) |
|---|---:|---:|---:|---:|
| Confirmed | 139 | 55,899.47 | 556,159,194.53 | 820,015,875.72 |
| Likely | 429 | 253,516.91 | 2,519,881,784.34 | 3,642,815,885.80 |

| Confidence | Candidate groups | Gross emissions overlap (tCO2e/year; non-additive) | Gross ASHP overlap ($; non-additive) | Gross GSHP overlap ($; non-additive) |
|---|---:|---:|---:|---:|
| Confirmed | 140 | 56,174.12 | 557,347,797.86 | 821,457,091.04 |
| Likely | 456 | 268,238.41 | 2,625,874,165.98 | 3,795,413,171.54 |
| Uncertain | 1,529 | 723,760.72 | 9,237,030,122.70 | 13,645,931,835.05 |

## Key findings

- 461 rows have “parent” in `property_name`; 203 have at least one linked record in this audit.
- Audit output contains 2,125 candidate aggregate groups and 4,624 parent-child link rows. Broad multi-ID-only candidates are intentionally retained as uncertain rather than assumed duplicates.
- **Lee Gardens (BBL 3022447501)**: parent 15276410 and 29 linked child records. Parent savings 333.3584 tCO2e/year versus child sum 333.3584; overlap ratio 1.000000. Parent/child floor area: 253,508/308,000 sq ft; ASHP net cost: $2,928,800/$2,366,400; GSHP net cost: $4,860,800/$4,415,000. If overlapping, the smaller represented amount is 333.3584 tCO2e/year, $2,366,400 ASHP, and $4,415,000 GSHP. Classified **confirmed**.
- BIN `3000000` appears in 13 rows and is associated with 79 distinct BBL values in the source records. It is not safe to use as a join key; details are in `decarbonization_BIN_3000000_review.csv`.
- Shared BBL groups are not automatically called duplicates. The audit compares property names, BIN/BBL lists, LL87 building-count/shared-energy fields, emissions, floor area, costs and scores; mismatched totals remain uncertain.

## Highest confirmed candidate groups

| Parent property_id | Parent name | Linked children | Emissions parent / child sum | Overlap | Potential duplicated emissions |
|---|---|---:|---:|---:|---:|
| 21991950 | Morningside Campus Parent | 3 | 4,666.41 / 4,673.96 | 0.9984 | 4,666.41 |
| 16090085 | 440/458-464 Neptune Avenue & 2915 West 5th Street - Parent Property | 2 | 3,406.67 / 3,410.90 | 0.9988 | 3,406.67 |
| 65465492 | AKAM - Concord Village - PARENT | 1 | 2,891.78 / 2,891.78 | 1.0000 | 2,891.78 |
| 65412792 | AKAM - Park City 3 and 4 Apartments, Inc - PARENT | 1 | 2,555.55 / 2,555.55 | 1.0000 | 2,555.55 |
| 16090037 | 2928-2944 West 5th Street - Parent Property | 1 | 2,376.39 / 2,376.39 | 1.0000 | 2,376.39 |
| 33926831 | DEPM 1774 - PARENT - 54-17 31st Ave | 10 | 1,623.06 / 1,627.25 | 0.9974 | 1,623.06 |
| 16090248 | Columbia University Teachers College - Parent Property | 2 | 1,522.03 / 1,522.08 | 1.0000 | 1,522.03 |
| 5794902 | 331-333 Beach 32nd Street (Parent Property) | 1 | 1,384.18 / 1,384.18 | 1.0000 | 1,384.18 |
| 25112007 | 265-275 Cherry Street (Parent Property) | 1 | 1,344.48 / 1,344.63 | 0.9999 | 1,344.48 |
| 33911686 | Northridge Coop Section II (PARENT) | 3 | 1,207.57 / 1,207.57 | 1.0000 | 1,207.57 |
| 56756293 | St. John the Divine (Parent Property) | 1 | 1,140.23 / 1,140.23 | 1.0000 | 1,140.23 |
| 20579415 | Evergreen Gardens Inc. Parent | 1 | 1,081.12 / 1,081.12 | 1.0000 | 1,081.12 |

## Recommended treatment

Do not exclude records solely because BIN/BBL values repeat. Review confirmed and likely groups as candidate alternate assessment grains; determine whether the reporting unit is a property, tax lot, or individual building, then choose one representation per verified overlap. Keep uncertain groups unresolved until source assessment lineage or authoritative building/lot relationships are available. Recompute totals only after that review; this report does not change production data.

## Files

- `decarbonization_overlap_audit_groups.csv`: one row per candidate aggregate, including child arrays and group-level comparisons.
- `decarbonization_overlap_audit_children.csv`: one row per parent-child identifier link with per-record emissions, cost, floor-area and score fields.
- `decarbonization_BIN_3000000_review.csv`: source records containing BIN `3000000`.
