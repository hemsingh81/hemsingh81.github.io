---
title: Investment reporting & Aladdin data platform
track: CV
date: 2026-12-01
summary: For TCW Group, an investment firm in Los Angeles, I designed the system that collects investment data every day and produces reports in time for the start of the trading day.
---

## In short

TCW's investment teams need fresh reports every morning, before the stock market opens. Those reports are built from data held in BlackRock's Aladdin platform. The old process was fragile, and every new report needed its own custom code. I designed a reliable daily data pipeline and one shared way of building reports. After that, reports were ready before the market opened every day, and new reports were quicker to build.

## At a glance

| | |
|---|---|
| **Employer** | Publicis Sapient (contract through Damco Solutions) |
| **Job title** | Technical Manager, working as Solution Architect |
| **When** | May 2025 to 24 August 2026 |
| **Client** | TCW Group, Los Angeles, USA |
| **Industry** | Asset management (managing investments for clients) |
| **Teams I built for** | Emerging Markets and Equity investment teams |

## Background

**TCW Group** is an asset management firm based in Los Angeles. It manages investments on behalf of its clients.

**BlackRock Aladdin** is an investment management platform that many large investment firms use. It holds a firm's portfolios (what the firm owns), positions (how much of each investment it holds) and transactions (what it bought and sold).

Investment teams use daily reports built from this data to make decisions, so the reports must be ready **before the market opens**.

## The problem

- **The daily data process was fragile.** If one step failed or ran late, the morning reports were at risk.
- **Every new report needed its own code.** Developers kept writing similar code again and again, which made new reports slow to build.
- **Database changes were done by hand** on two different database platforms, which made changes hard to track.

## What I was responsible for

- The full technical design: the screens users see, the services behind them and the data pipeline underneath.
- Leading and mentoring the engineering team across all three areas.
- Keeping the live system healthy: investigating incidents, finding their root causes, speeding up slow database queries, and fixing data that didn't match, all within the agreed time limits.

## How it works

```mermaid
flowchart TB
  ALD["BlackRock Aladdin<br/>portfolios, positions and transactions"]
  subgraph ORCH["Schedulers run each step in the right order every day"]
    ADF["Azure Data Factory"]
    TID["Tidal"]
    AF["Apache Airflow"]
  end
  ETL["Data collection services · Python FastAPI<br/>check the data, retry on failure, confirm totals match"]
  SQL[("SQL Server and Azure SQL")]
  SF[("Snowflake")]
  GEN["Database script generator<br/>one standard way to make database changes"]
  API["Web API · ASP.NET<br/>one shared pattern for every report"]
  UI["Report screens · React"]
  U["Investment teams"]
  ALD --> ETL
  ORCH -. starts and watches .-> ETL
  ETL --> SQL
  ETL --> SF
  GEN -. changes .-> SQL
  GEN -. changes .-> SF
  SQL --> API
  SF --> API
  API --> UI --> U
  ORCH -. alerts on failure .-> OPS["Support team"]
```

### The daily cycle, step by step

1. **Collect.** Services written in Python (FastAPI) pull the latest portfolio, position and transaction data from Aladdin.
2. **Check.** The data is checked automatically. If a request fails for a temporary reason, it is retried. Totals are compared with the source to confirm nothing was lost or doubled. This is called **reconciliation**.
3. **Store.** The checked data is loaded into two databases: SQL Server / Azure SQL and Snowflake.
4. **Report.** The reports read from these databases and are ready for the investment teams before the market opens.

Three schedulers (Azure Data Factory, Tidal and Apache Airflow) run these steps. Each step starts only when the steps it depends on have finished. Every step writes clear logs, and the support team is alerted automatically if anything fails.

## What I designed

- **The data collection services** that pull data from Aladdin, with automatic checks, retries and reconciliation.
- **The scheduling layer** across the three schedulers, so each step runs in the right order, with logging and automatic failure alerts.
- **One shared pattern for reports.** I replaced separate code for every report with one standard way of building the Web API and server code behind a report, now used by every reporting module. The report screens are built in React on top of it.
- **A database script generator** that creates database changes and data-access code in one standard way for both Azure SQL and Snowflake. This made every change easier to track and release.

## Words used on this page

- **Pipeline:** a series of automatic steps that move data from one place to another.
- **ETL (extract, transform, load):** collecting data from a source, cleaning or reshaping it, and loading it into a database.
- **Reconciliation:** checking that the data you loaded matches the source, for example that the totals agree.
- **Scheduler (orchestrator):** a tool that runs jobs at set times and in the right order.
- **Web API:** a service that other programs call to get or send data.
- **Snowflake:** a cloud data warehouse built for large-scale reporting and analysis.
- **Pre-market window:** the time before the stock market opens, when reports must be ready.

## Tools and technology

ASP.NET · C# · Web API · React · Python · FastAPI · BlackRock Aladdin API · Azure Data Factory · Tidal · Apache Airflow · SQL Server · Azure SQL · Snowflake · Git · Agile

## Results

- **Reports ready on time:** they landed before the market opened, every day.
- **One pattern for all reports:** no more separate code for each report, so new reports are faster to build.
- **One path for database changes:** schema changes go through one standard route on both SQL Server and Snowflake, so they are easier to track.

## How I explain it in an interview

> "At TCW I owned the design of the investment reporting platform for the Emerging Markets and Equity teams. I rebuilt the daily data collection from BlackRock Aladdin with automatic checks and reconciliation, and set up scheduling so every step ran in the right order with alerts on failure. As a result, reports were ready before the market opened every day. I also replaced the separate code for each report with one shared pattern that every reporting module now uses."

## Questions to prepare for

- Why three schedulers? What job did each one do?
- How does reconciliation work, and what happens when the numbers don't match?
- Why both SQL Server and Snowflake? What data lives where?
- What exactly did the shared report pattern standardise?
- Talk through a production incident you investigated and fixed.
