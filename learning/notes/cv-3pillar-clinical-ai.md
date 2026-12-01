---
title: AI clinical documentation engine
track: CV
date: 2026-12-01
summary: 3Pillar Global · Solution Architect · Aug 2026 → present. An AI engine that turns clinical encounter notes into structured EHR template fields, with every value bound to evidence.
---

## At a glance

| | |
|---|---|
| **Company** | 3Pillar Global |
| **Role** | Solution Architect |
| **Dates** | 25 Aug 2026 → present |
| **Client** | A US healthcare EHR platform |
| **Domain** | Healthcare · clinical documentation · patient data (PHI) |
| **Status** | In active build |

## The problem

Clinicians spend hours turning encounter notes and visit transcripts into the structured note templates the EHR needs. An AI engine can fill those fields, but in healthcare it has to be **trustworthy by construction**:

- every value must be traceable to the source note,
- suggested diagnosis and procedure codes (ICD-10, CPT) must be real and verified,
- patient data must be protected end to end,
- and the system must never fail silently or guess.

## What I own

- The solution architecture of the engine and how it plugs into the EHR platform.
- The agent design: the fixed sequence of checks every request runs through.
- The evidence and confidence model, the guardrails, and the data-access rules.
- Quality: the evaluation gate that extraction changes must pass.

## Architecture

```mermaid
flowchart LR
  EHR["EHR platform API<br/>starts a run"] --> G
  subgraph AG["Agent · LangChain JS · fixed check sequence"]
    G["1 Guard<br/>injection scan · size · masking"] --> M["2 Model call<br/>structured output"]
    M --> T["3 Tool call<br/>BMI · dates · code lookup"]
    T --> E["4 Evidence<br/>quote binding · confidence · code check"]
    E --> O["5 Outcome<br/>Completed / Blocked / Failed + reason"]
  end
  M <--> AOAI["Azure OpenAI"]
  G -.optional.-> TRI["AI field triage<br/>Azure AI Foundry"]
  T <--> SQL[("Azure SQL<br/>governed access")]
  O --> C["Clinician<br/>fields streamed one by one"]
  ID["Entra ID"] -.secures.-> AOAI
  ID -.secures.-> SQL
```

### How a run works

1. **Guard.** Loads the note, scans it for prompt injection, checks size limits, masks patient data and builds the target template structure. If anything fails here, the run is blocked with a reason and goes straight to the outcome step.
2. **Model call.** Sends the note to Azure OpenAI with the output forced into the template's exact structure, so the model can't return free text.
3. **Tool calls.** Deterministic helpers for things models get wrong: BMI, date maths, and ICD-10 / CPT lookups.
4. **Evidence.** Every extracted value is bound to a **verbatim quote** in the note. Confidence comes from how well the value matches that quote, not from the model's opinion of itself. Codes are verified against the code set.
5. **Outcome.** Every run ends as **Completed, Blocked or Failed**, always with a reason code, never an unhandled error.

Fields are **streamed back to the clinician one by one** as they are found, instead of waiting for the whole template.

## Key design decisions

- **Checks live in code, not in the prompt.** The guard, evidence and outcome steps are middleware the model can't skip or talk its way around.
- **Confidence from evidence, not the model.** A value with no matching quote can't be shown as high confidence.
- **Fail closed.** When something is wrong, the run stops safely with a reason rather than guessing.
- **No clinical values in logs.** Structured logs carry run metadata only.
- **Governed data access.** The engine reaches the clinical database only through controlled access paths, with versioned schema changes.
- **Evaluation gate.** Extraction changes are measured against a dataset (LangSmith) before they ship.

## Tech stack

TypeScript · Node.js · LangChain JS · LangGraph · LangSmith · Azure OpenAI · Azure AI Foundry · Azure SQL · Entra ID · ICD-10-CM · CPT

## Outcomes so far

- **Every value** is bound to a quote in the source note.
- **Stops safely:** each run ends Completed, Blocked or Failed, always with a reason.
- **Verified codes:** ICD-10 and CPT suggestions are checked against the code set before they're shown.

## 30-second pitch

> "I'm architecting an AI clinical documentation engine for a US EHR platform. It reads an encounter note, fills the structured template field by field, and every value is tied to a quote from the note, so a clinician can see exactly where it came from. Every request goes through a fixed sequence of checks in code (guarding, evidence, outcome), so the system either completes, or stops safely with a reason. It never guesses."

## Questions to be ready for

- Why bind evidence in code rather than ask the model for citations?
- How do you measure extraction quality, and what blocks a release?
- How is patient data protected at each step, including logs?
- Why streaming field by field?
- How do you stop prompt injection inside a clinical note?
