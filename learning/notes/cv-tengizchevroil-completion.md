---
title: Construction completion platform
track: CV
date: 2026-12-01
summary: Novus Bolashak for TengizChevroil, Kazakhstan · System Completion Engineer, Solution Architecture & Database · Feb 2022 → Feb 2025 (on-site).
---

## At a glance

| | |
|---|---|
| **Company** | Novus Bolashak |
| **Title** | System Completion Engineer, Solution Architecture & Database |
| **Dates** | Feb 2022 → Feb 2025 |
| **Client** | TengizChevroil, Kazakhstan (on-site) |
| **Domain** | Energy · oil & gas · construction completion and commissioning |

## The problem

Construction completion and commissioning on a major oil & gas project ran on **manual, error-prone workflows**:

- commissioning certificates, contract transfers, exceptions and change notices moved by hand,
- approvals were hard to track,
- leadership had little real-time view of progress across construction phases.

## What I owned

- Solution architecture for the construction-completion platform: microservices decomposition, Azure hosting topology and the integration contracts between systems.
- Design and delivery of four cloud applications.
- The ETL and orchestration layer, the SQL Server data model, and CI/CD.
- Mentoring engineers on Azure, microservices and API design; presenting architecture decisions to stakeholders.

## Architecture

```mermaid
flowchart LR
  U["Completion engineers<br/>& approvers"] --> UI["Angular / jQuery<br/>approval interfaces"]
  UI --> API["RESTful API contracts"]
  subgraph APPS["Four apps · ASP.NET Core & Azure Functions on App Services"]
    A1["Commissioning certificates"]
    A2["Contract transfer"]
    A3["Exception handling"]
    A4["Change notice"]
  end
  API --> APPS
  APPS --> SQL[("Azure SQL / SQL Server")]
  APPS --> DOC["Blob Storage &<br/>SharePoint Online"]
  CS["Construction systems"] <-->|real-time| API
  CS --> ETL["ADF & Functions ETL<br/>with validation"] --> SQL
  SQL --> PBI["Power BI<br/>Workdown · Mechanical Completion · RFO · Commissioning"]
  PBI --> L["Leadership"]
  DEV["Azure DevOps CI/CD"] -.releases.-> APPS
```

## What I designed

- **Microservices decomposition and Azure hosting:** App Services, Functions, Blob Storage and Azure SQL, plus the integration contracts between systems.
- **Four cloud applications** on ASP.NET Core and Azure Functions:
  - commissioning certificates,
  - contract transfer,
  - exception handling,
  - change notice.
- **RESTful API contracts** for real-time data exchange with construction systems, and Angular / jQuery front ends that made complex approvals usable.
- **ETL on Azure Data Factory and Functions** with validation, feeding Power BI dashboards for Workdown, Mechanical Completion, RFO (Ready for Operation) and Commissioning.
- **SQL Server schemas** modelled and optimised for these workflows.
- **Azure DevOps CI/CD** and release strategy; Blob Storage and SharePoint Online for secure documents.

## Tech stack

ASP.NET Core · C# · Azure App Services · Azure Functions · Azure Data Factory · Azure Storage · SQL Server · Angular · jQuery · SharePoint Online · Python · Power BI · Azure DevOps

## Outcomes

- **60%** less manual effort across completion workflows.
- **25%** fewer processing errors through validated ETL.
- **2×** faster release cycle with Azure DevOps CI/CD.

## 30-second pitch

> "On-site at TengizChevroil, I was the solution architect for the construction-completion platform. Commissioning certificates, contract transfers, exceptions and change notices all moved by hand. I designed the microservices and Azure topology, delivered four apps on ASP.NET Core and Functions, and built validated ETL into Power BI so leadership could see progress by phase. Manual effort dropped 60%, errors 25%, and releases became twice as fast."

## Questions to be ready for

- How did you decide the service boundaries between the four apps?
- What did the validation in the ETL actually check?
- What did "real-time exchange with construction systems" involve?
- What was the release process before and after Azure DevOps?
- What is RFO and Mechanical Completion, in plain words?
