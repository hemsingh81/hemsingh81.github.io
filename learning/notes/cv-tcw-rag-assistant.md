---
title: RAG support assistant & AI reference architecture
track: CV
date: 2026-12-01
summary: Publicis Sapient for TCW Group · 2025–2026. The firm's first production RAG application and the reusable AI/LLM integration framework behind it.
---

## At a glance

| | |
|---|---|
| **Company** | Publicis Sapient (contract via Damco Solutions) |
| **Client** | TCW Group, Los Angeles, USA |
| **Dates** | Within May 2025 → Aug 2026 |
| **My role** | Proposed it, defined the reference architecture, delivered the first implementation |
| **Significance** | First production RAG application at the firm |

## The problem

The support team kept answering the **same recurring issues**. The answers already existed, but they were scattered across:

- support emails,
- Confluence runbooks,
- old response threads.

So every repeat question took expensive time to research again. On top of that, the firm had **no standard way to bring LLMs into its applications**: each team would have had to invent its own.

## What I did

- **Spotted the opportunity** and proposed it, turning recurring, high-cost support work into a funded, reusable platform capability.
- **Defined the reference architecture** for connecting the firm's applications to AI/LLM capabilities, built on four pillars: **retrieval, grounding, orchestration and evaluation**.
- **Delivered the first implementation**: a RAG support assistant.
- **Introduced AI-assisted development** across the team: GitHub Copilot adoption, with usage and code-review guidelines.

## Architecture

```mermaid
flowchart LR
  subgraph IDX["Indexing"]
    S1["Support emails"] --> P["Clean · chunk · embed"]
    S2["Confluence runbooks"] --> P
    S3["Past response threads"] --> P
  end
  P --> V[("Chroma DB<br/>vector store")]
  Q["Support engineer<br/>asks a question"] --> W
  subgraph W["LangGraph workflow"]
    R["Retrieve top chunks"] --> GR["Ground & filter"] --> GEN["Generate answer"]
  end
  V --> R
  GEN --> LLM["LLM"]
  GEN --> A["Answer with sources"]
  W -.traces.-> LS["LangSmith<br/>tracing · evaluation datasets · regression checks"]
  APPS["Other firm applications"] -.onboard via the same framework.-> W
```

### The four pillars

1. **Retrieval:** sources are cleaned, chunked and embedded into Chroma DB; at question time the top matching chunks are retrieved.
2. **Grounding:** retrieved chunks are filtered and passed as context, so answers come from the firm's own content and **cite their sources**.
3. **Orchestration:** a LangGraph workflow runs retrieve → ground → generate as explicit steps.
4. **Evaluation:** LangSmith traces every run, and evaluation datasets with regression checks catch quality drops before users see them.

## Tech stack

Python · LangChain · LangGraph · LangSmith · Chroma DB · Embeddings · Semantic search · Prompt design · GitHub Copilot

## Outcomes

- **1st** production RAG application at TCW.
- **The framework** was adopted as the firm's reference pattern for AI integration.
- **Faster** grounded answers to recurring support issues.

## 30-second pitch

> "I noticed the support team kept re-researching the same issues, with the answers sitting in emails, runbooks and old threads. I proposed a RAG assistant, defined a reference architecture for AI integration around retrieval, grounding, orchestration and evaluation, and delivered it on LangChain, LangGraph and Chroma with LangSmith evaluation. It became the firm's first production RAG app, and the framework became the standard way other applications bring in LLMs."

## Questions to be ready for

- How did you chunk emails versus runbooks?
- How do you stop the assistant answering from outside the sources?
- What do your evaluation datasets look like, and what counts as a regression?
- Why Chroma DB? What would make you switch?
- How did you get it funded?
