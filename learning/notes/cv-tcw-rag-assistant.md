---
title: RAG support assistant & AI reference architecture
track: CV
date: 2026-12-01
summary: At TCW Group, I proposed and built the firm's first live AI assistant that answers support questions from the firm's own documents, and the standard design other applications now follow to add AI.
---

## In short

TCW's support team kept answering the same questions again and again. The answers already existed, but they were spread across old emails, Confluence pages and past conversations, so every repeat question took time to research. I proposed an AI assistant that searches all of that material and answers with references to its sources. It became the firm's first live application of this kind. I also wrote the standard design the firm now uses whenever an application needs to use AI.

## At a glance

| | |
|---|---|
| **Employer** | Publicis Sapient (contract through Damco Solutions) |
| **Client** | TCW Group, Los Angeles, USA |
| **When** | During my TCW engagement, May 2025 to August 2026 |
| **My role** | Spotted the need, proposed it, designed the standard approach, built the first version |
| **Why it matters** | The first production RAG application at the firm |

## Background

**RAG (retrieval-augmented generation)** is a way of using an AI language model with your own documents. Instead of relying on what the model learned during training, the system first **searches your documents** for the most relevant pieces, then gives those pieces to the model and asks it to answer **using only them**. This keeps answers accurate and up to date, and lets every answer point to its sources.

## The problem

- The support team kept getting **the same recurring issues**.
- The answers existed, but they were **scattered** across support emails, Confluence runbooks (step-by-step guides for known problems) and old response threads.
- So every repeat question meant **researching it again**, which was slow and expensive.
- The firm also had **no standard way to add AI** to its applications, so each team would have had to work it out alone.

## What I did

- **Spotted the opportunity and proposed it.** I turned a recurring, costly support problem into a funded project that other teams could reuse.
- **Designed a standard approach** (a "reference architecture") for connecting the firm's applications to AI, built on four parts: **retrieval, grounding, orchestration and evaluation**. Each is explained below.
- **Built the first application** on this design: the support assistant.
- **Brought AI-assisted coding to the team.** I led the rollout of GitHub Copilot and wrote the guidelines for using it and reviewing its code.

## How it works

```mermaid
flowchart TB
  subgraph PREP["Preparing the knowledge · done ahead of time"]
    S1["Support emails"]
    S2["Confluence runbooks"]
    S3["Past response threads"]
    P["Clean the text, split it into small pieces,<br/>turn each piece into numbers that capture its meaning"]
    S1 --> P
    S2 --> P
    S3 --> P
  end
  V[("Chroma DB<br/>stores the pieces for fast meaning-based search")]
  P --> V
  Q["A support engineer asks a question"]
  subgraph FLOW["Answering · LangGraph runs these steps in order"]
    R["1 · Find the most relevant pieces"]
    GR["2 · Keep only the useful ones"]
    GEN["3 · Ask the AI to answer using only those pieces"]
    R --> GR --> GEN
  end
  Q --> R
  V --> R
  GEN <--> LLM["AI language model"]
  GEN --> A["Answer, with links to its sources"]
  FLOW -. every run recorded .-> LS["LangSmith<br/>records each run and tests answer quality"]
  APPS["Other applications at the firm"] -. follow the same design .-> FLOW
```

### The four parts of the standard design

1. **Retrieval: finding the right information.** Emails, runbooks and old threads are cleaned and split into small pieces ("chunks"). Each piece is turned into an **embedding**, a list of numbers that captures its meaning, and stored in **Chroma DB**. When someone asks a question, the system finds the pieces closest in meaning to it.
2. **Grounding: answering only from that information.** The selected pieces are given to the AI model, which is told to answer using only them. Every answer **cites its sources**, so the engineer can check it.
3. **Orchestration: running the steps in order.** **LangGraph** runs the steps (find, filter, answer) as a clear, step-by-step workflow.
4. **Evaluation: checking quality.** **LangSmith** records every run. A set of test questions with known good answers is run regularly to catch any drop in quality before users notice it.

## Words used on this page

- **RAG:** searching your own documents first, then letting the AI answer from what it found.
- **Chunk:** a small piece of a longer document.
- **Embedding:** a list of numbers that represents the meaning of a piece of text, so similar meanings can be found quickly.
- **Vector database (Chroma DB):** a database designed to store embeddings and search them by meaning.
- **Reference architecture:** a standard, reusable design that other projects follow.
- **LangChain and LangGraph:** libraries for building AI applications as a series of steps.
- **LangSmith:** a tool to trace AI application runs and measure their quality.
- **GitHub Copilot:** an AI assistant that suggests code while developers type.

## Tools and technology

Python · LangChain · LangGraph · LangSmith · Chroma DB · Embeddings · Semantic search · Prompt design · GitHub Copilot

## Results

- **First:** the first production RAG application at TCW.
- **Adopted:** the design became the firm's standard pattern for adding AI to applications.
- **Faster:** the support team gets accurate, sourced answers to recurring issues.

## How I explain it in an interview

> "I noticed our support team kept researching the same issues, while the answers were sitting in old emails, runbooks and threads. I proposed an AI assistant that searches all of that and answers with its sources. I designed it around four parts (find the right information, answer only from it, run the steps in a clear order, and test the quality) and built it with LangChain, LangGraph, Chroma DB and LangSmith. It became the firm's first live RAG application, and the design became the firm's standard for adding AI to other applications."

## Questions to prepare for

- How did you split emails compared with runbooks into pieces?
- How do you stop the assistant answering from outside its sources?
- What do your test question sets look like, and what counts as a drop in quality?
- Why Chroma DB? What would make you choose something else?
- How did you get the project approved and funded?
