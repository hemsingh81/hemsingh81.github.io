---
title: Investment reporting & Aladdin data platform
track: CV
date: 2026-12-01
summary: Publicis Sapient for TCW Group · Solution Architect · May 2025 → Aug 2026. Daily investment reporting built on BlackRock Aladdin data, landed before market open.
---

## At a glance

| | |
|---|---|
| **Company** | Publicis Sapient (contract via Damco Solutions) |
| **Title** | Technical Manager, working as Solution Architect |
| **Dates** | May 2025 → 24 Aug 2026 |
| **Client** | TCW Group, Los Angeles, USA |
| **Domain** | Asset management · investment reporting |
| **Teams served** | Emerging Markets and Equity |

## The problem

TCW's Emerging Markets and Equity teams rely on **daily investment reports** built from BlackRock Aladdin data, and those reports have to be ready **before the market opens**.

- Fragile pipelines put that deadline at risk.
- Each new report needed its own bespoke code, so every new one was slow to build.
- Schema changes on SQL Server and Snowflake were done by hand, with poor traceability.

## What I owned

- End-to-end solution design: application tier, Web API layer and the data pipeline beneath it.
- Leading and mentoring the engineering team across application, API and data workstreams.
- Production governance: incident triage, root-cause analysis, slow-query tuning and data-discrepancy fixes within SLAs.

## Architecture

```mermaid
flowchart LR
  ALD["BlackRock Aladdin API<br/>portfolios · positions · transactions"] --> ETL["FastAPI ETL services<br/>validate · retry · reconcile"]
  ETL --> SQL[("SQL Server / Azure SQL")]
  ETL --> SF[("Snowflake")]
  GEN["DB utility generator"] -.scripts & data access.-> SQL
  GEN -.-> SF
  SQL --> API["ASP.NET Web API<br/>shared controller pattern"]
  SF --> API
  API --> UI["React report screens"]
  UI --> U["Reporting users"]
  subgraph ORCH["Orchestration · daily cycle"]
    ADF["Azure Data Factory"]
    TID["Tidal"]
    AF["Apache Airflow DAGs"]
  end
  ORCH -.schedules & sequences.-> ETL
  ORCH -.alerts & logs.-> OPS["Production support"]
```

### The daily cycle

1. **Extract** portfolio, position and transaction data from the Aladdin API.
2. **Validate and reconcile**, with retries for transient failures.
3. **Load** SQL Server / Azure SQL and Snowflake.
4. **Publish** reports before market open.

## What I designed

- **FastAPI ETL services** that ingest from Aladdin into SQL Server and Snowflake, with automated validation, retry logic and reconciliation checks.
- **A dependency-aware orchestration layer** across Azure Data Factory, Tidal and Apache Airflow DAGs: each step waits for what it depends on, with structured logging and automatic failure alerts.
- **A shared Web API and controller pattern** reused by every reporting module, replacing duplicated per-report code. React report screens sit on top.
- **A cross-platform database utility generator** for Azure SQL and Snowflake that standardises script and data-access generation: one repeatable path from schema change to release.

## Tech stack

ASP.NET · C# · RESTful Web API · React JS · Python · FastAPI · BlackRock Aladdin API · Azure Data Factory · Tidal · Apache Airflow · SQL Server · Azure SQL · Snowflake · Git · Agile

## Outcomes

- **Pre-market:** reports landed inside the window, every day.
- **One pattern** for every reporting module, with no per-report code, so new reports build faster.
- **One path** from schema change to release on both SQL Server and Snowflake, with better change traceability.

## 30-second pitch

> "At TCW I owned the architecture of the investment-reporting platform for the Emerging Markets and Equity teams. I rebuilt the Aladdin ingestion as FastAPI ETL services with validation and reconciliation, put a dependency-aware orchestration layer across ADF, Tidal and Airflow so reports landed before market open every day, and replaced per-report code with one shared Web API pattern that every module now reuses."

## Questions to be ready for

- Why three orchestrators (ADF, Tidal, Airflow)? What does each one own?
- How does reconciliation work, and what happens when it fails?
- Why both SQL Server and Snowflake? What lives where?
- What did the shared controller pattern standardise?
- Walk through a production incident you triaged.
