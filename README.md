# NYC School of Data - Renewable Energy Civic Data Project

## Project Overview
We are exploring renewable energy in New York City through a civic data project.

Current stage: brainstorming questions and evaluating potential datasets.

## Research Question
To be determined after initial dataset exploration.

## Data Sources
Add sources as we evaluate them.

| Dataset | Provider / Link | Geography | Time Coverage | Status |
|---------|-----------------|-----------|---------------|--------|
| TBD     | TBD             | TBD       | TBD           | Exploring |

Document relevant units, update frequency, access requirements, and usage restrictions for selected datasets.

## Repository Structure

```text
├── README.md
├── .gitignore
├── requirements.txt
├── data/
│   ├── README.md
│   ├── raw/
│   └── processed/
├── notebooks/
├── src/
├── outputs/
└── docs/
```

| Folder | Purpose |
|--------|---------|
| `data/` | Dataset documentation, raw data, and cleaned data |
| `notebooks/` | Exploratory analysis and working notebooks |
| `src/` | Reusable collection, cleaning, and analysis code |
| `outputs/` | Generated figures, tables, and results |
| `docs/` | Project planning, decisions, and supporting documentation |


## Getting Started
Setup instructions will be added once we choose our tools.

Planned steps:
1. Clone the repository.
2. Create a project environment.
3. Install dependencies.
4. Obtain the required datasets.
5. Run the analysis.


## Findings and Deliverables
To be updated as analysis progresses.

## Assessment records and overlap audit

The dashboard dataset contains property-ID assessments; a property ID does not necessarily represent one unique physical building. The overlap audit links candidate parent and child assessments for review, but its confidence labels are not external verification or automatic deduplication. Repeated BINs or BBLs alone are not proof of duplication.

The frontend loads the audit files in `audit/` separately from the scored CSV. Its conservative overlap-screened emissions estimate is an audit-derived screening calculation, not corrected emissions or a verified building-level total. The original scored records, scoring methodology, emissions values, costs, and scenario selection remain unchanged.


## Team

| Name               | Role                | Email               |
|--------------------|---------------------|---------------------|
| Thomas Shin        | Project Manager     | thshin@bu.edu       |
| Dhiraj Patel       | Project Lead        | dhirajp@bu.edu      |
| Julia Haus         | Developer           | jphaus@bu.edu       |
| Mahika Kasarabada  | Developer           | mkasa26@bu.edu      |
| Sophia Ye          | Developer           | sophiaye@bu.edu     |
| Nina Chiladze      | Developer           | nina25@bu.edu       |


