---
title: AI Astrologer (personal project)
track: CV
date: 2026-12-01
summary: A personal project. It's a chat assistant you can type or speak to, that can look at a photo or video, and replies in both text and voice. Built to stay hands-on with generative AI.
---

## In short

AI Astrologer is an open-source chat app I built to stay hands-on with generative AI. You can type or speak a question, optionally enter your birth details, and optionally attach a photo or video. The assistant replies in text and also speaks the reply aloud. It remembers the whole conversation, and keeps each user's session separate. It is for entertainment only.

## At a glance

| | |
|---|---|
| **Type** | Personal project, open source |
| **Code** | [github.com/hemsingh81/AI-Astrologer](https://github.com/hemsingh81/AI-Astrologer) |
| **Area** | Generative AI: voice, text and image chat |

## What it does

- **Type or speak** your question. Spoken questions are turned into text automatically.
- **Add birth details** (date, time and place) for a personalised reply.
- **Attach a photo or video**, for example of a palm, for the AI to look at.
- **Get the reply in text and as spoken audio.**
- **Keep the conversation going:** it remembers everything said earlier in the chat.
- **Multiple users at once:** each person's session is kept separate, with no database.

## How it works

```mermaid
flowchart TB
  U["User in a web browser"]
  UI["Chat screen · Gradio<br/>text box, voice recorder, birth details, photo or video"]
  APP["The app · Python"]
  STT["Speech to text · Groq Whisper"]
  AI["AI replies, including photo analysis · Groq chat and vision model"]
  ALT["Alternative AI backend · MiniMax, which can also handle video"]
  TTS["Text to speech · Deepgram"]
  U --> UI --> APP
  APP -- "voice recording" --> STT -- "text" --> APP
  APP -- "full conversation and birth details" --> AI -- "reply text" --> APP
  AI -. "can be swapped for" .-> ALT
  APP -- "reply text" --> TTS -- "audio file" --> APP
  APP -- "reply in text and voice" --> UI
```

### One conversation turn, step by step

1. The browser sends your typed text or voice recording, your birth details and any photo or video.
2. If you spoke, the recording goes to **Groq Whisper**, which turns speech into text.
3. Your message is added to the conversation so far, together with your birth details.
4. The full conversation goes to **Groq's chat and vision model**, which writes the reply and can look at the photo.
5. The reply text goes to **Deepgram**, which turns it into spoken audio.
6. You see the reply in the chat and hear it spoken.

The AI part sits behind one simple interface, so the main backend (Groq) can be swapped for an alternative (MiniMax) by changing two lines of code.

## Engineering quality

- **Packaged with Docker**, so it runs the same way on any machine.
- **Automated tests with pytest.** The tests use fake ("mocked") API calls, so they don't need paid services.
- **Code style checked with Ruff**, enforced automatically.
- **Safe for several users at once:** separate sessions, unique file names and automatic clean-up.
- **Documented** with architecture diagrams, an FAQ and a roadmap.

## Words used on this page

- **Generative AI:** AI that creates new text, images or audio.
- **Multi-modal:** works with more than one kind of input, such as text, voice and images.
- **Speech to text / text to speech:** turning spoken words into text, and text into spoken audio.
- **Gradio:** a Python library for building simple web interfaces for AI apps.
- **Groq:** a cloud service that runs AI models very fast. **Whisper** is a speech-to-text model.
- **Docker:** a tool that packages an app with everything it needs to run.
- **Mocked API calls:** fake responses used in tests instead of calling the real service.

## Tools and technology

Python · Gradio · Groq (chat, vision and Whisper) · MiniMax · Deepgram · Docker · pytest · Ruff · uv

## How I explain it in an interview

> "To stay hands-on with generative AI, I built a chat assistant you can type or talk to. It can look at a photo or video and replies in both text and voice. It remembers the whole conversation and keeps each user's session separate. The AI backend can be swapped with a two-line change, and the app is packaged with Docker and tested with mocked API calls."
