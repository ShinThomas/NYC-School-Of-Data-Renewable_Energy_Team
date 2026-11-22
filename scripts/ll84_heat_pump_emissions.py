
from pathlib import Path
import numpy as np
import pandas as pd

MONTHLY_FILE = Path('data/LL84_Monthly.csv')
ANNUAL_FILE = Path('data/LL84_Annual.csv')
OUT = Path('results/fixed_2024')

YEAR = 2024
GAS_EFFICIENCY = 0.85
HEAT_PUMP_COP = 2.5
GAS_EF_KG_PER_KBTU = 0.0664
ELECTRIC_EF_KG_PER_KBTU = 0.0282
KBTU_PER_KWH = 3.412


def normalize_id(series):
    s = series.astype('string').str.strip()
    s = s.str.replace(r'\.0+$', '', regex=True)
    s = s.mask(s.eq('') | s.str.lower().isin(['nan', 'none', '<na>']))
    return s


def numbers(series):
    return pd.to_numeric(
        series.astype('string')
        .str.replace(',', '', regex=False)
        .str.strip(),
        errors='coerce'
    )


def month_number(series):
    raw = series.astype('string').str.strip()
    numeric = pd.to_numeric(raw, errors='coerce')

    names = {
        'jan': 1, 'feb': 2, 'mar': 3,
        'apr': 4, 'may': 5, 'jun': 6,
        'jul': 7, 'aug': 8, 'sep': 9,
        'oct': 10, 'nov': 11, 'dec': 12
    }

    token = raw.str.lower().str.extract(
        r'(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)',
        expand=False
    )

    parsed = numeric.where(
        numeric.between(1, 12),
        token.map(names)
    )

    remaining = parsed.isna() & raw.notna()

    if remaining.any():
        parsed.loc[remaining] = pd.to_datetime(
            raw.loc[remaining],
            errors='coerce'
        ).dt.month

    return pd.to_numeric(parsed, errors='coerce')


def main():
    for p in (MONTHLY_FILE, ANNUAL_FILE):
        if not p.is_file():
            raise FileNotFoundError(
                f'Missing {p}; run from your project root.'
            )

    OUT.mkdir(parents=True, exist_ok=True)

    monthly = pd.read_csv(MONTHLY_FILE, low_memory=False)

    required = [
        'Calendar Year',
        'Month',
        'Property Id',
        'Property Name',
        'Parent Property ID',
        'Parent Property Name',
        'Natural Gas Use - Monthly (kBtu)'
    ]

    missing = set(required) - set(monthly.columns)

    if missing:
        raise ValueError(
            f'Missing monthly columns: {sorted(missing)}'
        )

    monthly = monthly[required].rename(columns={
        'Calendar Year': 'year',
        'Month': 'month',
        'Property Id': 'property_id',
        'Property Name': 'property_name',
        'Parent Property ID': 'parent_property_id',
        'Parent Property Name': 'parent_property_name',
        'Natural Gas Use - Monthly (kBtu)': 'gas_kbtu'
    }).copy()

    monthly['year'] = numbers(monthly['year'])
    monthly['month_num'] = month_number(monthly['month'])
    monthly['property_id'] = normalize_id(monthly['property_id'])
    monthly['gas_kbtu'] = numbers(monthly['gas_kbtu'])

    monthly = monthly.loc[
        monthly['year'].eq(YEAR)
    ].copy()

    print(f'{YEAR} monthly rows: {len(monthly):,}')
    print('Unparsed months:', int(monthly['month_num'].isna().sum()))
    print('Missing gas values:', int(monthly['gas_kbtu'].isna().sum()))

    monthly = monthly.dropna(
        subset=['property_id', 'month_num', 'gas_kbtu']
    )

    monthly = monthly.loc[
        monthly['gas_kbtu'].ge(0)
    ].copy()

    dup = monthly.duplicated(
        ['property_id', 'month_num'],
        keep=False
    )

    print(
        'Duplicate property-month rows excluded:',
        int(dup.sum())
    )

    monthly = monthly.loc[~dup].copy()

    complete = monthly.groupby(
        'property_id'
    )['month_num'].nunique()

    complete_ids = complete.index[complete.eq(12)]

    monthly = monthly.loc[
        monthly['property_id'].isin(complete_ids)
    ].copy()

    print('Properties with 12 valid months:', len(complete_ids))

    baseline = (
        monthly.loc[monthly['month_num'].isin([6, 7, 8])]
        .groupby('property_id')['gas_kbtu']
        .mean()
        .rename('monthly_baseline_kbtu')
    )

    monthly = monthly.join(
        baseline,
        on='property_id'
    )

    monthly['heating_gas_kbtu'] = (
        monthly['gas_kbtu']
        - monthly['monthly_baseline_kbtu']
    ).clip(lower=0)

    buildings = monthly.groupby(
        'property_id',
        as_index=False
    ).agg(
        property_name=('property_name', 'first'),
        parent_property_id=('parent_property_id', 'first'),
        parent_property_name=('parent_property_name', 'first'),
        annual_gas_kbtu=('gas_kbtu', 'sum'),
        heating_gas_kbtu=('heating_gas_kbtu', 'sum'),
        monthly_baseline_kbtu=('monthly_baseline_kbtu', 'first')
    )

    buildings = buildings.loc[
        buildings['annual_gas_kbtu'].gt(0)
    ].copy()

    buildings['heating_share_pct'] = (
        100
        * buildings['heating_gas_kbtu']
        / buildings['annual_gas_kbtu']
    )

    buildings['heating_demand_kbtu'] = (
        buildings['heating_gas_kbtu']
        * GAS_EFFICIENCY
    )

    buildings['hp_electricity_kbtu'] = (
        buildings['heating_demand_kbtu']
        / HEAT_PUMP_COP
    )

    buildings['hp_electricity_kwh'] = (
        buildings['hp_electricity_kbtu']
        / KBTU_PER_KWH
    )

    buildings['current_heating_gas_emissions_tco2e'] = (
        buildings['heating_gas_kbtu']
        * GAS_EF_KG_PER_KBTU
        / 1000
    )

    buildings['heat_pump_heating_emissions_tco2e'] = (
        buildings['hp_electricity_kbtu']
        * ELECTRIC_EF_KG_PER_KBTU
        / 1000
    )

    buildings['emissions_saved_by_heat_pump_tco2e'] = (
        buildings['current_heating_gas_emissions_tco2e']
        - buildings['heat_pump_heating_emissions_tco2e']
    )

    buildings['net_saved_tons'] = (
        buildings['emissions_saved_by_heat_pump_tco2e']
    )

    buildings['electricity_mwh'] = (
        buildings['hp_electricity_kwh'] / 1000
    )

    buildings['reduction_pct'] = np.where(
        buildings['current_heating_gas_emissions_tco2e'].gt(0),
        100
        * buildings['net_saved_tons']
        / buildings['current_heating_gas_emissions_tco2e'],
        np.nan
    )

    annual = pd.read_csv(
        ANNUAL_FILE,
        low_memory=False
    )

    id_col = 'Property ID'
    year_col = 'Calendar Year'
    type_col = 'Primary Property Type - Self Selected'
    area_col = 'Property GFA - Self-Reported (ft²)'

    required_annual = [
        id_col, year_col, type_col, area_col
    ]

    missing = set(required_annual) - set(annual.columns)

    if missing:
        raise ValueError(
            f'Missing annual LL84 columns: {sorted(missing)}'
        )

    annual = annual.loc[
        numbers(annual[year_col]).eq(YEAR),
        [id_col, type_col, area_col]
    ].copy()

    annual.columns = [
        'property_id',
        'building_type',
        'Total Floor Area'
    ]

    annual['property_id'] = normalize_id(
        annual['property_id']
    )

    annual['Total Floor Area'] = numbers(
        annual['Total Floor Area']
    )

    annual.loc[
        annual['Total Floor Area'].le(0),
        'Total Floor Area'
    ] = np.nan

    annual = annual.dropna(
        subset=['property_id']
    )

    duplicate_ids = annual['property_id'].duplicated(
        keep=False
    )

    print(
        'Duplicate annual Property IDs:',
        int(duplicate_ids.sum())
    )

    if duplicate_ids.any():
        annual.loc[duplicate_ids].to_csv(
            OUT / 'duplicate_annual_ids.csv',
            index=False
        )

        raise ValueError(
            'Annual Property IDs are duplicated; '
            'see duplicate_annual_ids.csv.'
        )

    combined = buildings.merge(
        annual,
        on='property_id',
        how='left',
        validate='one_to_one',
        indicator=True
    )

    print('Properties analyzed:', len(combined))

    print(
        'Matched annual LL84 IDs:',
        int(combined['_merge'].eq('both').sum())
    )

    print(
        'Unmatched annual LL84 IDs:',
        int(combined['_merge'].eq('left_only').sum())
    )

    print(
        'With valid square footage:',
        int(combined['Total Floor Area'].notna().sum())
    )

    print(
        'Missing square footage:',
        int(combined['Total Floor Area'].isna().sum())
    )

    combined['building_type'] = (
        combined['building_type'].fillna('Unknown')
    )

    combined.drop(
        columns='_merge',
        inplace=True
    )

    assert combined['property_id'].is_unique, (
        'Property IDs must be unique in output'
    )

    assert np.allclose(
        combined['current_heating_gas_emissions_tco2e']
        - combined['heat_pump_heating_emissions_tco2e'],
        combined['emissions_saved_by_heat_pump_tco2e']
    ), 'Emissions accounting failed'

    share = combined.rename(
        columns={'property_id': 'Property ID'}
    )[
        [
            'Property ID',
            'property_name',
            'building_type',
            'Total Floor Area',
            'current_heating_gas_emissions_tco2e',
            'heat_pump_heating_emissions_tco2e',
            'emissions_saved_by_heat_pump_tco2e',
            'electricity_mwh',
            'heating_share_pct'
        ]
    ].copy()

    share.to_csv(
        OUT / 'property_emissions_for_merge.csv',
        index=False
    )

    combined.to_csv(
        OUT / 'combined_property_emissions.csv',
        index=False
    )

    combined.loc[
        combined['Total Floor Area'].isna(),
        ['property_id', 'property_name', 'building_type']
    ].to_csv(
        OUT / 'missing_square_footage.csv',
        index=False
    )

    category = combined.groupby(
        'building_type',
        dropna=False
    ).agg(
        property_count=('property_id', 'nunique'),
        total_saved_tons=('net_saved_tons', 'sum'),
        median_saved_tons=('net_saved_tons', 'median'),
        mean_saved_tons=('net_saved_tons', 'mean'),
        electricity_mwh=('electricity_mwh', 'sum'),
        median_heating_share=('heating_share_pct', 'median')
    ).reset_index()

    category['share_of_total_pct'] = (
        100
        * category['total_saved_tons']
        / combined['net_saved_tons'].sum()
    )

    category = category.sort_values(
        'total_saved_tons',
        ascending=False
    )

    category.to_csv(
        OUT / 'emissions_by_building_type.csv',
        index=False
    )

    combined.nlargest(
        10,
        'net_saved_tons'
    ).to_csv(
        OUT / 'top10_heat_pump_candidates.csv',
        index=False
    )

    sensitivity = []

    for cop in [2.0, 2.5, 3.0, 3.5]:
        hp_kbtu = buildings['heating_demand_kbtu'] / cop

        saved = (
            buildings['current_heating_gas_emissions_tco2e']
            - hp_kbtu * ELECTRIC_EF_KG_PER_KBTU / 1000
        )

        sensitivity.append({
            'COP': cop,
            'Total Savings (tons CO2e)': saved.sum(),
            'Additional Electricity (MWh)': (
                hp_kbtu / KBTU_PER_KWH
            ).sum() / 1000
        })

    pd.DataFrame(sensitivity).to_csv(
        OUT / 'cop_sensitivity.csv',
        index=False
    )

    print(
        '\nTOTAL ANNUAL SAVINGS (metric tons CO2e):',
        round(combined['net_saved_tons'].sum(), 2)
    )

    print(
        'TOTAL ADDITIONAL ELECTRICITY (MWh):',
        round(combined['electricity_mwh'].sum(), 2)
    )

    print(
        'MEDIAN SAVINGS (metric tons CO2e):',
        round(combined['net_saved_tons'].median(), 2)
    )

    print('Saved outputs in:', OUT.resolve())

    print(
        'NOTE: emissions columns represent heating-related '
        'natural gas displacement, not whole-building emissions.'
    )


if __name__ == '__main__':
    main()
