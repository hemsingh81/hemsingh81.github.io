---
title: Note title
track: Track name
date: 2026-12-01
summary: One line that says what this note covers.
---

<!--
How to publish a note:
1. Copy this file to learning/notes/<slug>.md  (lower-case, dashes, e.g. airflow-dag-design.md)
2. Write it in Markdown below.
3. In learning/js/data/courses.js, add   md: "<slug>"   to the matching topic.
4. Run learning/tools/build-search-index.py and build-lessons.py, then learning/tools/publish.sh "message". It opens in the Learning Lab at /learning/#<slug>
-->

## First section

Normal **Markdown**: lists, tables, links, `inline code`, quotes.

```csharp
// Code blocks are highlighted by language
var app = WebApplication.Create(args);
```

```mermaid
flowchart LR
  A[Diagrams] --> B[use mermaid blocks]
```
