---
title: Construction completion platform
track: CV
date: 2026-12-01
summary: On-site in Kazakhstan for TengizChevroil, I designed four cloud applications and the reporting behind them. They replaced manual paperwork for finishing and handing over construction work on a major oil and gas project.
---

## In short

On a large oil and gas construction project, every finished part of the work has to be checked, certified and formally handed over before it can be used. At TengizChevroil, much of that paperwork was done by hand: certificates, transfers between contractors, exceptions and change requests. I designed and delivered four cloud applications that took over this work, plus dashboards that let leadership see progress at every stage. Manual effort dropped by 60%, errors by 25%, and software updates were released twice as fast.

## At a glance

| | |
|---|---|
| **Employer** | Novus Bolashak |
| **Job title** | System Completion Engineer, Solution Architecture & Database |
| **When** | February 2022 to February 2025 |
| **Client** | TengizChevroil, Kazakhstan (I worked on-site) |
| **Industry** | Energy: oil and gas construction |

## Background

**TengizChevroil** runs the Tengiz oil field in western Kazakhstan. Expanding a field like this is a huge construction effort.

Near the end of construction comes **completion and commissioning**. Each system (for example, a set of pipes, pumps or electrical equipment) must be inspected, tested, signed off and formally handed over before it can run. The usual stages include:

- **Mechanical Completion:** the equipment is fully built and installed.
- **Commissioning:** the equipment is tested to make sure it works as designed.
- **RFO (Ready for Operation):** the system is approved to start real operation.
- **Workdown:** tracking the remaining open items until everything is finished.

## The problem

- **Paper-based, manual workflows.** Commissioning certificates, contract transfers, exceptions and change notices were passed around by hand.
- **Errors.** Manual handling led to mistakes in the data.
- **Hard-to-track approvals.** It was difficult to know who had approved what, and what was still waiting.
- **Little visibility.** Leadership had no up-to-date view of progress across the construction stages.

## What I was responsible for

- The overall design of the platform: how it was split into separate services, how it was hosted on Microsoft Azure, and the agreed rules for how the systems exchange data.
- Designing and delivering four cloud applications.
- The data movement and reporting layer, the database design, and the automated release process.
- Mentoring engineers on Azure, microservices and API design, and presenting design decisions to stakeholders.

## How it works

```mermaid
flowchart TB
  U["Completion engineers and approvers"]
  UI["Approval screens · Angular and jQuery"]
  API["Web APIs · agreed rules for exchanging data"]
  subgraph APPS["Four applications · ASP.NET Core and Azure Functions, hosted on Azure App Services"]
    A1["Commissioning certificates"]
    A2["Contract transfer"]
    A3["Exception handling"]
    A4["Change notice"]
  end
  SQL[("Database · SQL Server and Azure SQL")]
  DOC["Documents · Azure Blob Storage and SharePoint Online"]
  CS["Construction systems"]
  ETL["Data movement with validation · Azure Data Factory and Functions"]
  PBI["Power BI dashboards<br/>Workdown · Mechanical Completion · RFO · Commissioning"]
  L["Leadership"]
  DEV["Azure DevOps · automated build and release"]
  U --> UI --> API --> APPS
  APPS --> SQL
  APPS --> DOC
  CS <-- live data --> API
  CS --> ETL --> SQL
  SQL --> PBI --> L
  DEV -. releases updates .-> APPS
```

### What each part does

- **The four applications** each handle one workflow:
  - **Commissioning certificates:** creating and approving the certificates that confirm a system has been tested.
  - **Contract transfer:** handing over responsibility for work between contracts.
  - **Exception handling:** recording and resolving items that don't meet the requirements.
  - **Change notice:** requesting and approving changes.
- **Approval screens** (built in Angular and jQuery) made complex approval steps simple to use.
- **Web APIs** let the applications exchange data with the other construction systems in real time.
- **Data movement with validation** (Azure Data Factory and Azure Functions) brings data in from the construction systems and checks it before it is saved, which cut errors.
- **Power BI dashboards** show progress for each stage, so leadership can see where things stand at any time.
- **Documents** are stored securely in Azure Blob Storage and SharePoint Online.
- **Azure DevOps** builds, tests and releases updates automatically.

## What I designed

- **How the platform is split into services**, and the Azure hosting setup: App Services, Functions, Blob Storage and Azure SQL.
- **The four applications**, built on ASP.NET Core and Azure Functions.
- **The rules for exchanging data** (API contracts) with the construction systems.
- **The database design** in SQL Server, tuned for speed.
- **The data movement and validation layer** that feeds the Power BI dashboards.
- **The automated build and release pipeline** in Azure DevOps.

## Words used on this page

- **Microservices:** splitting a system into small, separate services, each doing one job.
- **Azure App Services:** Microsoft's cloud service for hosting web applications.
- **Azure Functions:** small pieces of code in the cloud that run when something happens, without managing a server.
- **Azure Data Factory:** Microsoft's cloud tool for moving and transforming data on a schedule.
- **API contract:** the agreed format and rules for how two systems exchange data.
- **CI/CD (continuous integration / continuous delivery):** automatically building, testing and releasing software.
- **Power BI:** Microsoft's tool for interactive reports and dashboards.

## Tools and technology

ASP.NET Core · C# · Azure App Services · Azure Functions · Azure Data Factory · Azure Storage · SQL Server · Angular · jQuery · SharePoint Online · Python · Power BI · Azure DevOps

## Results

- **60% less manual effort** across the completion workflows.
- **25% fewer data errors**, thanks to checking data before saving it.
- **Releases twice as fast** with automated build and release in Azure DevOps.

## How I explain it in an interview

> "I worked on-site at TengizChevroil as the solution architect for their construction completion platform. Certificates, contract transfers, exceptions and change requests were all handled by hand. I designed how the platform was split into services and hosted on Azure, delivered four applications on ASP.NET Core and Azure Functions, and built checked data flows into Power BI so leadership could see progress at each stage. Manual effort dropped by 60%, errors by 25%, and releases became twice as fast."

## Questions to prepare for

- How did you decide where one application ends and the next begins?
- What exactly did the data validation check?
- What did the real-time data exchange with the construction systems involve?
- What did releasing software look like before and after Azure DevOps?
- Explain Mechanical Completion, Commissioning and RFO in simple words.
