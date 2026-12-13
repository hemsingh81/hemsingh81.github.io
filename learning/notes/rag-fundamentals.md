---
title: RAG fundamentals
track: RAG & LLM applications
date: 2026-11-30
summary: The end-to-end pipeline behind a Retrieval-Augmented Generation app: ingest, chunk, embed, retrieve, ground, evaluate.
---

## In short

- **RAG in one sentence:** find the relevant pieces of your own content at question time, then hand them to the model as context, so the answer comes from your data and not the model's memory.
- **Two halves:** indexing runs offline (load, chunk, embed, store); querying runs online (embed the question, retrieve, ground, generate).
- **The levers that matter most:** how you chunk, how you retrieve (vector plus keyword, then rerank) and whether you measure it on real questions.
- **This page is a ten-minute primer.** Each section ends where a full chapter of this track begins; the table at the end tells you which one to read next.

## Why RAG

A language model only knows what it was trained on. Retrieval-Augmented Generation (RAG) fixes that at question time: **find the relevant pieces of your own content, then hand them to the model as context** so the answer is grounded in your data, not the model's memory.

> Rule of thumb: if the answer lives in documents you own and changes over time, reach for RAG before fine-tuning.

## The pipeline

```mermaid
flowchart TD
  subgraph Indexing["Indexing, offline"]
    A["Sources: emails, runbooks, threads"] --> B["Chunk"] --> C["Embed"]
  end
  subgraph Query["Querying, online"]
    Q["User question"] --> E["Embed query"]
  end
  C --> D[("Vector DB: Chroma")]
  E --> D
  D --> F["Top-k chunks"] --> G["Prompt plus context"] --> H["LLM answer with sources"]
```

There are two halves:

1. **Indexing (offline):** load sources, split into chunks, turn each chunk into an embedding vector, store it.
2. **Querying (online):** embed the question, find the nearest chunks, put them in the prompt, generate.

## Chunking

Chunk size is the single biggest quality lever.

| Choice | Effect |
|---|---|
| Small chunks (200–400 tokens) | Precise matches, but may miss surrounding context |
| Large chunks (800–1,500 tokens) | More context, but noisier retrieval and higher cost |
| Overlap (10–20%) | Stops an answer being cut in half at a boundary |

Split on structure first (headings, paragraphs, email boundaries), then by size.

## A minimal LangChain version

```python
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma  # pip install langchain-chroma
from langchain_openai import OpenAIEmbeddings, ChatOpenAI

splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=120)
chunks = splitter.split_documents(docs)

store = Chroma.from_documents(chunks, OpenAIEmbeddings(), persist_directory="./index")
retriever = store.as_retriever(search_kwargs={"k": 4})

question = "How do we restart the nightly ingestion job?"
context = "\n\n".join(d.page_content for d in retriever.invoke(question))

llm = ChatOpenAI(model="your-small-chat-model", temperature=0)  # a current small model; see the RAG cheat sheet for names
answer = llm.invoke(
    f"Answer only from the context. If it isn't there, say so.\n\n"
    f"Context:\n{context}\n\nQuestion: {question}"
)
```

## Grounding the answer

- Tell the model to answer **only** from the context, and to say when it can't.
- Return the source of each chunk (file, email subject, runbook page) and show it with the answer.
- Keep `temperature` at 0 for support-style answers.

## Evaluating it

You can't improve what you don't measure. Build a small set of real questions with known good answers, then track:

- **Retrieval hit rate:** did the right chunk appear in the top-k?
- **Faithfulness:** does the answer stick to the retrieved context?
- **Answer relevance:** does it actually answer the question?

Tools like LangSmith let you run that set after every change to chunking, prompts or models, so regressions show up before users see them.

## Running it on Azure

Here's the same pipeline mapped to Azure services. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  DOCS["Blob Storage<br/>source documents"] --> ING["Ingestion<br/>Azure Functions"]
  ING --> EMB["Foundry Models<br/>embedding deployment"]
  ING --> IDX["Azure AI Search<br/>vector and keyword index"]
  U(["Users"]) --> APP["RAG API<br/>App Service"]
  APP --> IDX
  APP --> LLM["Foundry Models<br/>chat deployment"]
  APP --> CS["Content Safety"]
  APP -.-> MON["Application Insights<br/>traces and evaluations"]
```

## Checklist

- [ ] Sources cleaned (signatures, disclaimers, quoted replies removed)
- [ ] Chunking tuned on real questions
- [ ] Sources shown with every answer
- [ ] "I don't know" path tested
- [ ] Evaluation set runs on every change

## Where to go next

| You want to… | Read |
|---|---|
| See the whole track's story and map first | [The DocuMind AI story](#rag-story) |
| Parse PDFs, tables and scans properly before chunking | [Ch 4 · Ingestion and layout-aware parsing](#rag-ingestion) |
| Choose chunk sizes and metadata with evidence | [Ch 5 · Chunking and metadata](#rag-chunking) |
| Understand embeddings, similarity and vector indexes | [Ch 6 · Embeddings and vector indexes](#rag-embeddings-indexes) |
| Get the right chunks into the top results | [Ch 7 · Hybrid search and reranking](#rag-hybrid-rerank) |
| Write the grounding prompt well | [Ch 3 · Prompt and context engineering](#rag-context-engineering) |
| Measure retrieval and faithfulness properly | [Evaluating RAG](#llmops-rag-eval) in the LLMOps track |
| Build the same thing step by step on Azure, from zero | [Giving AI your data (RAG)](#azure-rag-search) in the Azure AI Playbook |

## Sources

- Microsoft Learn: Retrieval Augmented Generation (RAG) in Azure AI Search — https://learn.microsoft.com/azure/search/retrieval-augmented-generation-overview
- Microsoft Learn: Vector search in Azure AI Search — https://learn.microsoft.com/azure/search/vector-search-overview
- LangChain documentation: retrieval concepts — https://python.langchain.com/docs/concepts/retrieval/
- Lewis et al., "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" (2020) — https://arxiv.org/abs/2005.11401
