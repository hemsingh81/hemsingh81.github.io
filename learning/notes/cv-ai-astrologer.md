---
title: AI Astrologer (personal project)
track: CV
date: 2026-12-01
summary: A multi-modal GenAI assistant handling voice, text and image/video input. Open source on GitHub.
---

## At a glance

| | |
|---|---|
| **Type** | Personal project |
| **Code** | [github.com/hemsingh81/AI-Astrologer](https://github.com/hemsingh81/AI-Astrologer) |
| **Domain** | Generative AI · conversational assistants |

## What it does

A web-based conversational assistant that:

- accepts **voice, text and image/video** input,
- does **real-time speech-to-text and text-to-speech**,
- keeps **multi-turn memory** with **per-session isolation**,
- has **swappable LLM backends**.

## Architecture

```mermaid
flowchart LR
  U["User"] --> UI["Gradio web UI<br/>voice · text · image/video"]
  UI --> STT["Speech-to-text<br/>Whisper on Groq / Deepgram"]
  STT --> CORE["Conversation core<br/>multi-turn memory · per-session isolation"]
  UI --> CORE
  CORE <--> LLM["Swappable LLM backend<br/>Groq · MiniMax"]
  CORE --> TTS["Text-to-speech"]
  TTS --> UI
```

## Engineering

- **Containerised** with Docker.
- **Unit-tested** with pytest, using mocked API calls so tests don't hit paid services.
- **Linted** with Ruff.

## Tech stack

Python · Gradio · Groq (LLM + Whisper) · MiniMax · Deepgram · Docker · pytest · Ruff

## 30-second pitch

> "To stay hands-on with GenAI, I built a multi-modal assistant: voice, text and image input, real-time speech in and out, multi-turn memory isolated per session, and LLM backends you can swap. It's containerised with Docker and unit-tested with mocked API calls."
