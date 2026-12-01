---
title: Chevron Data Quality Tool & Vale
track: CV
date: 2026-12-01
summary: In my first years at Sapient, I built C# and ASP.NET applications for Chevron and Vale that connected to a commodity trading system, and made their database queries faster.
---

## In short

My first role at Sapient was with energy and mining clients: Chevron in Houston and Vale in Canada. I built C# and ASP.NET applications that connected to **Right Angle**, a commodity trading and risk system made by Solarc, including a **Data Quality Tool** for Chevron. I also tuned SQL Server queries to remove slow spots.

## At a glance

| | |
|---|---|
| **Employer** | Sapient (now Publicis Sapient) |
| **Job title** | Associate Technology L2 |
| **When** | July 2009 to April 2012 |
| **Clients** | Chevron, Houston (Data Quality Tool) and Vale Limited, Canada |
| **Industries** | Energy and mining |

## Background

- **Chevron** is a global energy company with major operations in Houston.
- **Vale** is a global mining company. Vale Limited is its Canadian business.
- **Solarc Right Angle** is software that energy and commodity companies use to manage trading, contracts and risk. This kind of software is called **CTRM** (commodity trading and risk management).

## What I did

- **Built C# / ASP.NET applications** that connect to Solarc Right Angle, for energy and mining clients.
- **Built the Chevron Data Quality Tool.**
- **Tuned SQL Server queries** to remove performance bottlenecks (the slowest points in the system).

## General shape of the solution

```mermaid
flowchart TB
  RA["Solarc Right Angle<br/>commodity trading and risk system"]
  APP["Applications · C# and ASP.NET"]
  DB[("Database · SQL Server, with tuned queries")]
  U["Business users"]
  RA <--> APP
  APP --> DB
  APP --> U
```

> This diagram shows only the general shape described in my CV. The exact details aren't written down here yet.

## Words used on this page

- **CTRM:** software that helps commodity companies manage trading, contracts and risk.
- **Bottleneck:** the slowest point in a system, which holds everything else back.
- **Query tuning:** rewriting database queries or adding indexes so they run faster.

## Tools and technology

C# · ASP.NET · SQL Server · T-SQL · Solarc Right Angle

## How I explain it in an interview

> "My first years at Sapient were with energy and mining clients, Chevron in Houston and Vale in Canada. I built C# and ASP.NET applications that connected to the Solarc Right Angle trading system, including a data quality tool for Chevron, and tuned SQL Server queries to remove slow spots."

## Still to add

- What the Data Quality Tool checked, and who used it.
- What the Vale integration did.
- One performance fix, with before and after numbers.
