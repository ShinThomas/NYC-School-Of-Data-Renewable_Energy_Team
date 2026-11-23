
from pathlib import Path
import re
import pandas as pd

base = Path("/Users/ninachiladze/current")
output_dir = base / "results/ll84_ll87_merge"
output_dir.mkdir(parents=True, exist_ok=True)

ll87_columns = [
    "Property ID",
    "BIN",
    "Borough/Block/Lot (BBL)",
    "current_emissions_tco2",
    "heat_pump_emissions_tco2",
    "emissions_saved_by_heat_pump_tco2",
    "Building Name",
    "Building Street Address",
    "Number of Buildings on Lot",
    "Total Floor Area",
    "Gross Floor Area",
    "Total Conditioned Floor Area",
    "Date of Completion for Level 2 Audit",
    "Year benchmarked (full year prior to audit)",
    "Heating Plant Type 1",
    "Fuel Type: Heating Plant 1",
    "Rated Efficiency: Heating Plant 1",
    "Heating Plant Type 2",
    "Fuel Type: Heating Plant 2",
    "Rated Efficiency: Heating Plant 2",
    "Heating System Type: HVAC Sys 1",
    "Heating System Fuel Type: HVAC Sys 1",
    "Heating System Rated Efficiency: HVAC Sys 1",
    "Total Space Heating (kBtu)",
    "Total Annual Energy Use (kBtu)",
    "gas_heating_kbtu",
    "has_boiler",
    "Shared Energy systems or Meters for Multiple Buildings on a  Single lot"
]

ll84 = pd.read_csv(
    base / "results/fixed_2024/property_emissions_for_merge.csv",
    low_memory=False
)

ll87 = pd.read_csv(
    base / "data/emissions_ranking.csv",
    usecols=ll87_columns,
    low_memory=False
)

def clean_identifiers(value, length):
    if pd.isna(value):
        return []

    identifiers = []

    for part in str(value).split(";"):
        part = part.strip()

        if re.fullmatch(r"\d+\.0+", part):
            part = part.split(".")[0]

        digits = re.sub(r"\D", "", part)

        if len(digits) == length:
            identifiers.append(digits)

    return list(dict.fromkeys(identifiers))


def make_pairs(column):
    left = ll87[["Property ID", column]].explode(column)
    right = ll84[["Property ID", column]].explode(column)

    pairs = left.dropna(subset=[column]).merge(
        right.dropna(subset=[column]),
        on=column,
        suffixes=("_ll87", "_ll84")
    )

    return pairs[
        ["Property ID_ll87", "Property ID_ll84"]
    ].drop_duplicates()


def unique_pairs(pairs):
    ll87_counts = pairs.groupby(
        "Property ID_ll87"
    )["Property ID_ll84"].transform("nunique")

    ll84_counts = pairs.groupby(
        "Property ID_ll84"
    )["Property ID_ll87"].transform("nunique")

    return pairs[(ll87_counts == 1) & (ll84_counts == 1)].copy()


for dataset, bbl_column in [
    (ll84, "BBL"),
    (ll87, "Borough/Block/Lot (BBL)")
]:
    dataset["clean_bbl"] = dataset[bbl_column].apply(
        lambda value: clean_identifiers(value, 10)
    )
    dataset["clean_bin"] = dataset["BIN"].apply(
        lambda value: clean_identifiers(value, 7)
    )

bbl_pairs = make_pairs("clean_bbl")
bin_pairs = make_pairs("clean_bin")

agreed_pairs = bbl_pairs.merge(
    bin_pairs,
    on=["Property ID_ll87", "Property ID_ll84"],
    validate="one_to_one"
)

validated_pairs = unique_pairs(agreed_pairs)

ll84 = ll84.drop(
    columns=["clean_bbl", "clean_bin"]
).rename(columns={"Property ID": "Property ID_ll84"})

ll87 = ll87[ll87_columns].rename(
    columns={
        column: {
            "Property ID": "Property ID_ll87",
            "BIN": "BIN_ll87",
            "Borough/Block/Lot (BBL)": "BBL_ll87",
            "current_emissions_tco2": "ll87_current_emissions_tco2",
            "heat_pump_emissions_tco2": "ll87_heat_pump_emissions_tco2",
            "emissions_saved_by_heat_pump_tco2": "ll87_emissions_saved_tco2"
        }.get(column, f"ll87_{column}")
        for column in ll87_columns
    }
)

assert ll84["Property ID_ll84"].is_unique
assert ll87["Property ID_ll87"].is_unique

merged = ll84.merge(
    validated_pairs,
    on="Property ID_ll84",
    how="left",
    validate="one_to_one"
).merge(
    ll87,
    on="Property ID_ll87",
    how="left",
    validate="many_to_one"
)

merged["match_status"] = merged["Property ID_ll87"].notna().map({
    True: "BBL_and_BIN_one_to_one",
    False: "LL84_only"
})

assert len(merged) == len(ll84)
assert merged["Property ID_ll84"].is_unique
assert merged["Property ID_ll87"].dropna().is_unique

matched = merged[merged["Property ID_ll87"].notna()].copy()

def identifiers_overlap(row, first, second, length):
    return bool(
        set(clean_identifiers(row[first], length))
        & set(clean_identifiers(row[second], length))
    )

assert matched.apply(
    lambda row: identifiers_overlap(row, "BBL", "BBL_ll87", 10),
    axis=1
).all()

assert matched.apply(
    lambda row: identifiers_overlap(row, "BIN", "BIN_ll87", 7),
    axis=1
).all()

ll84_savings = "emissions_saved_by_heat_pump_tco2e"
ll87_savings = "ll87_emissions_saved_tco2"

filtered = matched[
    matched[ll84_savings].le(matched[ll84_savings].quantile(0.99))
    & matched[ll87_savings].le(matched[ll87_savings].quantile(0.99))
].copy()

full_path = output_dir / "merged_ll84_ll87_full.csv"
filtered_path = output_dir / "merged_ll84_ll87_no_outliers.csv"

merged.to_csv(full_path, index=False)
filtered.to_csv(filtered_path, index=False)

print("MERGE SUMMARY")
print("LL84 properties:", len(ll84))
print("LL87 properties:", len(ll87))
print("Validated matches:", len(matched))
print("Unmatched LL84 properties:", len(merged) - len(matched))
print("Final columns:", len(merged.columns))

print("DATA VALIDATION")
print("Missing LL84 emissions:", merged[ll84_savings].isna().sum())
print("Missing LL87 emissions:", merged[ll87_savings].isna().sum())
print("Missing floor area:", merged["Total Floor Area"].isna().sum())
print("Duplicate LL84 IDs:", merged["Property ID_ll84"].duplicated().sum())
print("Duplicate matched LL87 IDs:", matched["Property ID_ll87"].duplicated().sum())

print("EMISSIONS COMPARISON")
print("Original correlation:", matched[ll84_savings].corr(matched[ll87_savings]))
print("Filtered properties:", len(filtered))
print("Filtered correlation:", filtered[ll84_savings].corr(filtered[ll87_savings]))

print("All validation checks passed")
print("Full dataset:", full_path)
print("Filtered dataset:", filtered_path)
