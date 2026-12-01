---
title: Chevron Data Quality Tool & Vale
track: CV
date: 2026-12-01
summary: Sapient · Associate Technology L2 · Jul 2009 → Apr 2012. C# / ASP.NET applications integrating with Solarc Right Angle for energy and mining clients.
---

## At a glance

| | |
|---|---|
| **Company** | Sapient (now Publicis Sapient) |
| **Title** | Associate Technology L2 |
| **Dates** | Jul 2009 → Apr 2012 |
| **Clients** | Chevron, Houston (Data Quality Tool) · Vale Limited, Canada |
| **Domain** | Energy · mining · commodity trading |

## What I did

- Built **C# / ASP.NET applications** integrating with **Solarc Right Angle**, a commodity trading and risk management (CTRM) system, for energy and mining clients.
- Built the **Chevron Data Quality Tool**.
- **Tuned SQL Server queries** to remove performance bottlenecks.

## Typical architecture

```mermaid
flowchart LR
  RA["Solarc Right Angle<br/>trading & risk system"] <--> APP["C# / ASP.NET<br/>applications"]
  APP --> DB[("SQL Server<br/>tuned queries")]
  APP --> U["Business users"]
  DQ["Data quality rules"] --> APP
```

> General shape from the CV. The details still need to be filled in.

## Tech stack

C# · ASP.NET · SQL Server · T-SQL · Solarc Right Angle

## 30-second pitch

> "My first years at Sapient were on energy and mining clients, Chevron in Houston and Vale in Canada, building C# and ASP.NET applications that integrated with the Solarc Right Angle trading system, including a data quality tool for Chevron, and tuning SQL Server queries to remove bottlenecks."

## To fill in

- What the Data Quality Tool checked and who used it.
- What the Vale integration did.
- One performance fix and its before/after.
