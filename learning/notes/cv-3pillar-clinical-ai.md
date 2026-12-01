---
title: AI clinical documentation engine
track: CV
date: 2026-12-01
summary: At 3Pillar Global, I'm the solution architect for an AI system that reads a doctor's visit notes and fills in the structured forms a healthcare records system needs, showing where every answer came from.
---

## In short

After a doctor sees a patient, someone has to turn the visit notes into a neat, structured form inside the hospital's records system. It takes a lot of time. I'm designing an AI system that does this automatically. It reads the notes, fills in each field of the form, and for every answer it shows the exact sentence in the notes that the answer came from. If anything looks wrong, it stops and says why instead of guessing.

## At a glance

| | |
|---|---|
| **Company** | 3Pillar Global |
| **My role** | Solution Architect |
| **When** | 25 August 2026 to now |
| **Client** | A company in the US that makes an electronic health record (EHR) system |
| **Industry** | Healthcare |
| **Stage** | Being built now |

## Background

An **electronic health record (EHR)** system is the software hospitals and clinics use to keep patient records. Each visit is recorded in a **template**: a form with fixed fields such as symptoms, diagnosis, medicines and follow-up plan.

Doctors usually write or dictate free-text notes during the visit, or the visit is recorded as a transcript. Turning that free text into the structured template is slow, repetitive work.

## The problem

AI language models are good at reading text and pulling out information, so they can fill these templates. But healthcare is a high-stakes area, so the system has to meet strict rules:

- **Every answer must be traceable.** A doctor must be able to see exactly where in the notes each value came from.
- **Medical codes must be real.** Diagnoses and procedures are recorded with standard codes (ICD-10 for diagnoses, CPT for procedures). The AI must never suggest a code that doesn't exist.
- **Patient data must stay protected** at every step, including in system logs.
- **No silent mistakes.** If something goes wrong, the system must stop and say so. It must never quietly guess.

## What I'm responsible for

- The overall design of the system and how it connects to the client's EHR platform.
- The sequence of checks that every request must pass through.
- How the system decides how confident it is in each answer.
- The safety rules for patient data.
- The quality check that any change must pass before it is released.

## How it works

```mermaid
flowchart TB
  EHR["Client's EHR system<br/>sends a visit note and starts a run"]
  subgraph AG["The AI engine: every request goes through these 5 steps in order"]
    G["Step 1 · Guard<br/>Checks the note is safe and the right size,<br/>hides patient details, prepares the form"]
    M["Step 2 · Ask the AI model<br/>The model must answer in the form's exact structure"]
    T["Step 3 · Helper tools<br/>Exact calculations and code look-ups"]
    E["Step 4 · Evidence check<br/>Each answer must match a real sentence in the note"]
    O["Step 5 · Result<br/>Completed, Blocked or Failed, always with a reason"]
    G --> M --> T --> E --> O
  end
  EHR --> G
  M <--> AOAI["Azure OpenAI<br/>the AI language model"]
  G -. optional .-> TRI["Field selection step<br/>Azure AI Foundry"]
  T <--> SQL[("Clinical database<br/>Azure SQL")]
  O --> DOC["Doctor sees each field appear<br/>one by one as it is found"]
  ID["Entra ID<br/>controls who and what can access each service"] -.-> AOAI
  ID -.-> SQL
```

### The five steps, one by one

1. **Guard.** Before the AI sees anything, the system loads the note and checks it. It looks for **prompt injection**, which is text hidden in the note that tries to trick the AI into misbehaving. It checks the note isn't too large, hides patient details that the AI doesn't need, and prepares the empty form to be filled. If any check fails, the run is stopped right here, with a reason.
2. **Ask the AI model.** The note is sent to the AI model (Azure OpenAI). The model is forced to answer in the exact structure of the form, so it can't reply with loose text.
3. **Helper tools.** Some things AI models often get wrong, like arithmetic and date calculations. For those, the system uses exact helper functions instead, for example to calculate BMI, work out dates, and look up medical codes.
4. **Evidence check.** Every answer must be linked to a sentence that appears word for word in the original note. The system's **confidence** in an answer comes from how well it matches that sentence, not from the AI's own opinion. Every suggested medical code is checked against the official code list.
5. **Result.** Every run ends with one of three clear outcomes: **Completed**, **Blocked** or **Failed**, always with a reason. It never ends with an unexplained crash.

The doctor doesn't wait for the whole form. Each field appears on screen **as soon as it is found**.

## Important design choices, and why

- **The safety checks are in the code, not in the instructions to the AI.** An AI can sometimes ignore its instructions. Code can't be skipped, so the checks always run.
- **Confidence comes from evidence.** An answer with no matching sentence in the note can never be shown as "high confidence".
- **When in doubt, stop.** In healthcare, a wrong answer is worse than no answer, so the system stops safely and explains why.
- **No patient details in logs.** System logs record what happened during a run, but never the clinical content.
- **Controlled database access.** The engine can reach the clinical database only through approved, controlled routes, and every database change is versioned.
- **A quality gate before release.** Every change is tested against a set of example notes, using LangSmith, before it can go live.

## Words used on this page

- **EHR (electronic health record):** the software that stores patient records.
- **ICD-10 and CPT:** standard code lists. ICD-10 codes describe diagnoses; CPT codes describe medical procedures.
- **PHI (protected health information):** any information that can identify a patient and their health. US law strictly protects it.
- **Prompt injection:** text designed to trick an AI into ignoring its rules.
- **LangChain JS and LangGraph:** libraries for building AI applications that work through a series of steps.
- **LangSmith:** a tool to trace what an AI application did and to measure its quality.
- **Azure OpenAI:** Microsoft's cloud service that runs OpenAI's language models.
- **Entra ID:** Microsoft's identity service. It controls which people and programs can access what.

## Tools and technology

TypeScript · Node.js · LangChain JS · LangGraph · LangSmith · Azure OpenAI · Azure AI Foundry · Azure SQL · Entra ID · ICD-10-CM · CPT

## Results so far

- **Every answer** is linked to a sentence in the original note.
- **It stops safely:** every run ends as Completed, Blocked or Failed, always with a reason.
- **Medical codes are verified** against the official code list before a doctor sees them.

## How I explain it in an interview

> "I'm designing an AI system for a US healthcare records company. It reads a doctor's visit notes and fills in the structured form the records system needs. For every value it fills in, it shows the exact sentence from the notes it came from, so a doctor can check it in a second. Every request goes through five fixed checks written in code, so the AI can't skip them. If anything looks wrong, the system stops and gives a reason instead of guessing."

## Questions to prepare for

- Why put the safety checks in code instead of asking the AI to cite its sources?
- How do you measure whether the AI is filling the forms correctly, and what stops a bad change from going live?
- How is patient data protected at each step, including in logs?
- Why show the fields one by one instead of all at once?
- How do you stop someone tricking the AI through text inside a note?
