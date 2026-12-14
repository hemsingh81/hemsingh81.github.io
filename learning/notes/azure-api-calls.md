---
title: Calling the model · requests, payloads and responses
track: Azure AI Playbook
date: 2026-12-01
summary: Everything that happens on the wire when your code talks to a model on Azure, covering every way to call it, Chat Completions versus the Responses API, every request field, the full response anatomy, streaming, structured output, tools, images, async, batch, realtime, errors and retries.
---

## In short

Every AI feature you will ever build boils down to one thing: **an HTTP request goes out, a response comes back**. This page opens that envelope. You'll see every way to call a model on Azure, every field you can put in the request, every field that comes back, and what to do with each one, from `finish_reason` to `cached_tokens`. Master this page and nothing in an AI SDK will ever feel like magic again.

> **Related tracks:** [RAG and LLM Applications: Ch 3 · Production prompt and context engineering](#rag-context-engineering); [RAG and LLM Applications: Ch 9 · Tool calling, MCP and structured workflows](#rag-tool-calling).

## The hook: the letter and the reply

Tuesday, 11:20. Sameer flags his third odd draft of the morning. It ends: *"We're sorry about the rattle, Priya, and we'll send a replacement as soon as"*. Nothing after "as". Nandini opens the logs: HTTP 200 on every call. "So it worked?" asks Sameer. It didn't. The reason was in every response, in a field nobody read.

Imagine you're writing a letter to a brilliant but very literal pen pal who lives inside a data centre.

- The **envelope** is the HTTP request: the address (endpoint), your ID badge (authentication) and the stamp (which deployment pays for it).
- The **letter** is the payload: who's speaking (roles), what you want (messages), and how you'd like the reply written (temperature, length, format).
- The **reply** is the response: the answer itself, plus a little slip of paper stapled to the back that says *why* the pen pal stopped writing (`finish_reason`), how many words it read and wrote (`usage`), and whether the post office's safety inspector opened the letter (content filter results).

Most developers read the answer and throw away the slip. That's where all the bugs hide.

> **Aha!** The answer text is the least interesting part of a response for an engineer. The **slip** tells you whether the answer is complete, whether it was cut off, what it cost and whether it was filtered. Production code reads the slip first.

In [Chapter 2](#azure-workbench) you made your first keyless call. Now let's take that call apart, field by field, for the **AirPure Support Copilot** and Priya's ticket:

```plaintext
Hi, I ordered the AirPure 300 air purifier (order #A-55821) on March 3rd.
It arrived yesterday but the fan makes a loud rattling noise. This is the
second time this happens!! I want a replacement, not a refund.
- Priya
```

## Part 1: Every way to call a model on Azure

There are many doors into the same room. They all end up as the same HTTPS request, so pick the door that fits your app.

**In plain English:** whatever you use, the same thing happens. Your code sends one HTTPS `POST`, with a token and a JSON body naming a deployment, to your Foundry resource. SDKs and frameworks only write that request for you.

Here's how every door ends up as that one request:

```mermaid
flowchart TB
  subgraph doors["Pick a door"]
    curl["curl<br/>raw HTTPS"]
    sdk["OpenAI SDK<br/>Python, TypeScript, .NET"]
    fw["Agent Framework, Semantic Kernel,<br/>LangChain, LlamaIndex"]
  end
  curl --> req["HTTPS POST to /openai/v1/...<br/>bearer token, model = deployment name"]
  sdk --> req
  fw -->|"calls it for you"| req
  req --> fdy["Microsoft Foundry<br/>your resource"]
  fdy --> oai["Azure OpenAI deployment<br/>chat-main"]
  fdy --> cat["Foundry Models deployment<br/>Llama, Mistral, DeepSeek, Phi"]
```

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **REST with curl** | Raw HTTPS `POST` to `/openai/v1/...` | Debugging, learning, scripts, proving "it's not the SDK" | You write retries, streaming parsing and types yourself |
| **OpenAI Python SDK** on the Azure v1 endpoint | Standard `OpenAI()` client with `base_url` pointing at your resource | Most Python apps, notebooks, FastAPI services | Pass your **deployment** name as `model` |
| **OpenAI JavaScript / TypeScript SDK** | Same `OpenAI` client in Node or the browser backend | Node services, Next.js API routes | Never call from the browser with a key; keep calls server-side |
| **OpenAI .NET SDK** (`OpenAI` package) | `ChatClient` / `ResponsesClient` with the v1 endpoint and a bearer token policy | ASP.NET Core, Azure Functions in C# | Package names and preview flags change; pin versions |
| **Foundry Models endpoint** (non-OpenAI models) | Models from the Foundry catalogue (Llama, Mistral, DeepSeek, Phi and others) sold by Azure are exposed through an OpenAI-compatible endpoint on your Foundry resource | Swapping in non-OpenAI models with almost the same code | Not every model supports every feature (tools, JSON schema, images); check the model card |
| **Azure AI Inference SDK** (`azure-ai-inference`) | Microsoft's model-agnostic beta client from earlier Foundry samples | Nothing new: migrating old code off it | **Retired.** Learn gave its retirement date as 26 August 2026 (one migration page said 30 May 2026); both dates have now passed. Move to the OpenAI SDK on the `/openai/v1/` endpoint |
| **Microsoft Agent Framework / Semantic Kernel** | A higher-level orchestration layer that calls the same API for you | Agents, tools, multi-step workflows ([Chapter 4](#azure-agents)) | You still need to understand this page to debug them |
| **LangChain / LlamaIndex** | Third-party frameworks with Azure OpenAI connectors | Teams already invested in those ecosystems | Another abstraction layer; versions move fast |

**How to choose:** start with the **OpenAI SDK on the v1 endpoint** in your main language. The v1 API (`https://<resource>.openai.azure.com/openai/v1/`) needs **no `api-version` parameter** and works with the standard `OpenAI()` client rather than the older `AzureOpenAI()` client, with automatic Entra token refresh. If an old sample passes `api_version="2024-..."` to `AzureOpenAI()`, it predates v1; the shape below replaces it. Add Agent Framework or Semantic Kernel only when you need agents or orchestration. Reach for curl whenever something "mysteriously" fails, because it removes every layer between you and the truth.

> **Watch out!** Azure OpenAI **"On Your Data"** (the old `data_sources` extension that bolted Azure AI Search onto chat calls) was **retired on 14 October 2026**. If you find it in an old sample, don't copy it. Build retrieval yourself ([Chapter 3](#azure-rag-search)) or use Foundry IQ knowledge bases.

> **Watch out!** The older **Assistants API** is **retired**. Its replacements are the **Responses API** and **Foundry Agent Service**, and Microsoft Learn has a migration guide. If an old sample creates "assistants", "threads" and "runs", don't copy it.

> **Boundary check:** "OpenAI-compatible" means the same request shape, not the same features or behaviour. Swapping the deployment name is a **model change**, so it needs the eval suite, not just a passing build.

**Edge cases and exceptions:**

- **A base URL without `/openai/v1/`.** The SDK builds the wrong path, and the 404s look like a missing deployment. Copy the base URL exactly, trailing slash included.
- **Catalogue models behind the same endpoint.** A Llama or Mistral deployment may reject `json_schema`, tools or images that an OpenAI deployment accepts. Feature-test each deployment.

> **Mini-challenge:** a teammate copies a sample that passes `model="gpt-5.6"`. AirPure's deployment of that model is called `chat-main`. What comes back?

<details><summary>Answer</summary>

A **404** with `DeploymentNotFound`. On Azure, `model` is the **deployment** name; the family name means nothing to the router. curl makes this obvious in one line, which is why it's the first debugging tool.

</details>

### The raw request, with curl

Strip away every SDK and this is all that's happening:

```bash
# Shape only: check the endpoint and deployment names in your Foundry resource.
TOKEN=$(az account get-access-token --scope https://ai.azure.com/.default --query accessToken -o tsv)

curl -s "https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/chat/completions" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
        "model": "chat-main",
        "messages": [
          {"role": "system", "content": "Summarise the support ticket in one sentence."},
          {"role": "user", "content": "The AirPure 300 fan rattles. Second time! Order A-55821. I want a replacement."}
        ],
        "max_completion_tokens": 100
      }'
```

> **Try this yourself:** run that curl, then add `-i` to see the response **headers**. Look for `x-request-id` (or `apim-request-id`), `x-ratelimit-remaining-tokens` and `x-ratelimit-remaining-requests`. Those headers are free monitoring you're probably ignoring.

### Authentication options

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Entra ID, your user** | `DefaultAzureCredential` finds your `az login` | Local development | Needs the **Cognitive Services OpenAI User** role |
| **Entra ID, managed identity** | The same code finds the app's managed identity in Azure | Every production workload | Role assignment can take minutes to apply |
| **Entra ID, service principal / workload identity** | A federated identity for CI or Kubernetes | Pipelines, AKS | Prefer federation over client secrets |
| **API key** | `api-key` header (or `api_key=` in the SDK) | Quick demos where Entra isn't possible | Keys leak, never expire on their own, and bypass per-user audit. Store in Key Vault if you must |

**The everyday analogy:** a staff badge versus a shared door code. The badge says who you are, can be switched off for one person, and expires. The door code works for anyone who overheard it, until someone remembers to change it.

The keyless pattern you set up in [Chapter 2](#azure-workbench) is the one to use everywhere:

```python
# pip install openai azure-identity
# Shape only: check names against the SDK version you install.
from openai import OpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

token_provider = get_bearer_token_provider(
    DefaultAzureCredential(), "https://ai.azure.com/.default"
)

client = OpenAI(
    base_url="https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/",
    api_key=token_provider,     # a function that returns fresh tokens
)
```

And in TypeScript:

```ts
// npm install openai @azure/identity
// Shape only: check names against the SDK version you install.
import OpenAI from "openai";
import { DefaultAzureCredential, getBearerTokenProvider } from "@azure/identity";

const tokenProvider = getBearerTokenProvider(
  new DefaultAzureCredential(), "https://ai.azure.com/.default");

const client = new OpenAI({
  baseURL: "https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/",
  apiKey: tokenProvider,
});
```

**Edge cases and exceptions:**

- **`DefaultAzureCredential` picks the wrong identity.** Locally it may find environment variables or another tenant's sign-in before your `az login`. In production, prefer the specific managed identity credential so a misconfiguration fails loudly.
- **A role assigned a minute ago.** You still get 401 or 403 while it propagates. Wait; don't "fix" it by switching to a key.

## Part 2: Chat Completions vs the Responses API

Here's the first real decision. Azure gives you two main "letter formats" for text generation.

**In plain English:** Chat Completions makes you send the whole conversation every time. The Responses API can remember earlier turns for you, return typed items (text, tool calls, reasoning) and run built-in tools.

> **Aha!** **Chat Completions** is like a **phone call with no memory**: every call, you read the whole conversation back from the beginning. The **Responses API** is like a **case file at a help desk**: you can hand over the case number (`previous_response_id`) and the desk remembers the rest, including any tools it used along the way.

| | **Chat Completions** | **Responses API** |
|---|---|---|
| Endpoint | `POST /openai/v1/chat/completions` | `POST /openai/v1/responses` |
| Input | `messages`: a list of `{role, content}` | `input`: a string or a list of items, plus `instructions` |
| State | Stateless: you resend history every time | Optional server-side state with `previous_response_id` (and `store`) |
| Output shape | `choices[0].message` | `output`: a list of typed items (messages, tool calls, reasoning); `output_text` helper |
| Tools | Your own functions, but the newest reasoning models restrict or reject `tools` here (see Part 3) | Your own functions plus built-in tools such as file search, code interpreter and MCP (availability varies by model and region) |
| Reasoning models | Works, but reasoning is not carried between turns | Designed for them: reasoning items can carry over between turns |
| Structured output | `response_format` | `text.format` |
| Length cap | `max_completion_tokens` (older: `max_tokens`) | `max_output_tokens` |
| Streaming | Chunks with `delta` | Typed events, such as `response.output_text.delta` |
| Best for | Simple stateless calls, existing code, maximum compatibility with non-OpenAI models | New apps, multi-turn assistants, tool use, reasoning models |

**How to choose:** for **new** OpenAI-model work on Azure, use the **Responses API**: Microsoft's own guidance is "for Azure OpenAI models we recommend using the Responses API", and it's the only way to call tools on some GPT-6 models. Chat Completions is still supported, and stays the right choice when you need the widest compatibility (many catalogue models only speak the chat format), when you already have working code, or when you want to own all state yourself.

### The same call, side by side

Here's the AirPure summary call in both styles:

```python
# Shape only: check names against the SDK version you install.
TICKET = "Hi, I ordered the AirPure 300 air purifier (order #A-55821)... I want a replacement, not a refund. - Priya"

# Chat Completions: you own the whole conversation
chat = client.chat.completions.create(
    model="chat-main",                      # deployment name
    messages=[
        {"role": "system", "content": "You are AirPure's support assistant. Summarise the ticket in one sentence."},
        {"role": "user", "content": TICKET},
    ],
    max_completion_tokens=120,
)
print(chat.choices[0].message.content)

# Responses API: instructions + input, optional server-side state
resp = client.responses.create(
    model="chat-main",
    instructions="You are AirPure's support assistant. Summarise the ticket in one sentence.",
    input=TICKET,
    max_output_tokens=120,
)
print(resp.output_text)
```

### Multi-turn: carrying state

With Chat Completions, **you** resend the history. With Responses, you can chain:

```python
# Responses API: the follow-up only sends the new question
first = client.responses.create(model="chat-main", input=TICKET,
                                instructions="Summarise the ticket.")
follow_up = client.responses.create(
    model="chat-main",
    previous_response_id=first.id,          # "here's my case number"
    input="Which order number did she mention?",
)
print(follow_up.output_text)                 # "A-55821"
```

> **Watch out!** `previous_response_id` doesn't make the conversation **free**. The earlier turns still count as **input tokens** on every call; the server just resends them for you. Long chats still need summarising ([Tokens and cost engineering](#azure-tokens-cost)).

The same two-turn conversation both ways. Notice that the earlier turns are billed as input either way:

```mermaid
sequenceDiagram
  participant App as Your app
  participant API as Azure OpenAI
  Note over App,API: Chat Completions, you resend the history
  App->>API: system + ticket
  API-->>App: summary
  App->>API: system + ticket + summary + new question
  API-->>App: A-55821
  Note over App,API: Responses API, you hand over the case number
  App->>API: instructions + ticket
  API-->>App: summary, with its response id
  App->>API: previous_response_id + new question
  API->>API: adds the earlier turns, billed as input tokens
  API-->>App: A-55821
```

**A worked example, with illustrative numbers:** a three-turn chat about Priya's ticket. The system prompt plus the ticket is 450 tokens.

| Turn | New text | Input tokens billed | Output |
|---|---|---|---|
| 1 | Instructions and ticket | 450 | 60 |
| 2 | A 20-token question | 450 + 60 + 20 = 530 | 10 |
| 3 | A 25-token question | 530 + 10 + 25 = 565 | 40 |

That's **1,545** input tokens on either API (before any prompt-cache discount). `previous_response_id` saves you bandwidth and bookkeeping, not tokens.

> **Watch out!** Server-side state means the service **stores** responses: 30 days by default at the time of writing. If your data rules say "store nothing", set `store=False` and manage history yourself (reasoning items then come back with `encrypted_content` so you can pass them along). Check the current retention period and your privacy agreement. Very long chains can be shrunk with the Responses **compaction** feature (shape only — check the current docs).

> **Boundary check:** a response chain lives only as long as the stored responses. `store=False`, the end of the retention period or a deletion request all break it. Keep your own copy of anything you must be able to rebuild.

**Edge cases and exceptions:**

- **`instructions` don't carry over.** With `previous_response_id`, the earlier call's `instructions` aren't reused (OpenAI's API reference says so; check the current Azure docs). Send them on every call, as the tool loop in Part 7 does.
- **Branches.** Two follow-ups from the same response id make two branches. Fine for "regenerate"; confusing if your UI assumes one line of history. Store which id each turn continued from.

> **Mini-challenge:** to satisfy a "store nothing" rule, Nandini's team sets `store=False` but keeps chaining with `previous_response_id`. What happens on turn 2?

<details><summary>Answer</summary>

It fails: the service kept nothing to look up, so the call returns an error (check the current docs for the exact code). With `store=False` you resend the history yourself as input items, passing reasoning items back with their `encrypted_content`.

</details>

## Part 3: The request payload, field by field

Now the letter itself. This is the master table. Bookmark it.

**In plain English:** the request body is a settings sheet. A few fields are essential (`model`, the messages, a length cap); the rest tune randomness, format, tools and streaming, and each model family accepts a different subset.

**Legend:** CC = Chat Completions name, R = Responses name. **Reasoning** = whether reasoning models (the GPT-5.x and GPT-6.x families; the older o-series retired on 2026-11-19) accept it. Support changes per model, so always check the model's page.

| Field | What it does | Typical value | Reasoning models |
|---|---|---|---|
| `model` | **Your deployment name**, not the model's family name | `"chat-main"` | Yes |
| `messages` (CC) / `input` (R) | The conversation. Roles: `system`, `developer`, `user`, `assistant`, `tool` | List of messages | Yes (use `developer` instead of `system` on many) |
| `instructions` (R) | The system/developer instructions as a separate field | `"You are AirPure's assistant..."` | Yes |
| `temperature` | Randomness, 0 to 2. Low = consistent, high = creative | `0` to `0.3` for extraction, `0.7` for drafting | **Not supported** on GPT-5.x; some GPT-6 models accept it (Learn is inconsistent, so test yours) |
| `top_p` | Nucleus sampling: only consider the top tokens whose probability adds up to `p`. Change this **or** temperature, not both | `1` (default) | **Not supported** on GPT-5.x; some GPT-6 models accept it (as above) |
| `max_tokens` (CC, older) | Cap on output tokens | `300` | **Not supported**: use `max_completion_tokens` |
| `max_completion_tokens` (CC) / `max_output_tokens` (R) | Cap on output tokens **including hidden reasoning tokens** | `300` for a form; much more for reasoning | Yes, and it must leave room for reasoning |
| `stop` | Up to a few strings where generation stops | `["\n\nCustomer:"]` | Often not supported |
| `seed` | Best-effort repeatability: same seed + same inputs → usually the same output | `42` | Varies |
| `n` | Number of alternative answers in one call | `1` | Often not supported; and every extra `n` is billed |
| `presence_penalty` | Nudges the model towards **new topics** (−2 to 2) | `0` | **Not supported** |
| `frequency_penalty` | Discourages **repeating the same words** (−2 to 2) | `0` to `0.5` | **Not supported** |
| `logit_bias` | Push specific token ids up or down (−100 to 100) | `{"1734": -100}` to ban a token | **Not supported** |
| `logprobs` / `top_logprobs` | Return the probability of each output token (and the top alternatives) | `true`, `3` | **Not supported** on GPT-5.x; `logprobs` may work on some GPT-6 models (check) |
| `response_format` (CC) / `text.format` (R) | `text`, `json_object` (valid JSON, any shape) or `json_schema` with `strict: true` (exact shape) | `json_schema` + strict | Yes |
| `tools` | Functions (and, in R, built-in tools) the model may call | List of tool definitions | Yes on R. On CC, some newer models reject it (see below) |
| `tool_choice` | `auto`, `none`, `required`, or force one named tool | `"auto"` | Yes |
| `parallel_tool_calls` | Let the model request several tool calls in one turn | `true` / `false` | Varies |
| `stream` | Send the answer in pieces as it's generated | `true` for UIs | Yes |
| `stream_options.include_usage` (CC) | Add a final chunk with token usage when streaming | `{"include_usage": true}` | Yes |
| `reasoning_effort` (CC) / `reasoning.effort` (R) | How hard a reasoning model thinks: `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`, depending on the model (see below) | `"low"` for simple jobs | **Only** reasoning models |
| `verbosity` | How long and detailed the visible answer is: `low`, `medium` or `high` | `"low"` for forms | Reasoning models that support it |
| `user` / `safety_identifier` | A stable, **non-personal** id for the end user, used for abuse monitoring. Newer OpenAI SDKs use `safety_identifier`; Azure support for that name isn't confirmed, so check the current docs | A hashed user id | Yes |
| `store` | Whether the service keeps the response (R; also some CC features) | `false` if you must store nothing | Yes |
| `metadata` | Your own key-value tags on the request | `{"run_id": "r-123", "tenant": "airpure"}` | Yes |
| `previous_response_id` (R) | Continue from an earlier response | `"resp_abc..."` | Yes |

> **Aha!** `temperature` is the **creativity dial** and `top_p` is the **guest list**. Temperature changes how adventurous the model is when picking the next word; top_p decides which words are even allowed into the room. Turning both at once is like adjusting the bass and the equaliser at the same time: you'll never know which knob fixed the sound.

> **Watch out!** The most common reasoning-model bug: you set `max_completion_tokens=200`, the model spends all 200 on **hidden reasoning**, and you get back an **empty answer** with `finish_reason: "length"`. Reasoning models need a much bigger budget, or a lower `reasoning_effort`.

**A worked example, with illustrative numbers:** the ticket form needs about 80 visible tokens. On a GPT-5.x deployment at `reasoning_effort: "low"`, the model may spend a few hundred hidden tokens first. A cap of 200 risks an empty answer; a cap of 1,500 costs nothing extra if unused, because you pay for tokens produced, not for the cap (though the cap does count towards rate-limit estimates, see Part 9).

> **Boundary check:** `temperature: 0` and a `seed` make output **more** repeatable, not identical. Backend changes (watch `system_fingerprint`) can still shift a token, so tests must tolerate small differences.

> **Mini-challenge:** the team moves the extraction request below, unchanged, to a GPT-5.x deployment. What happens, and what else needs changing?

<details><summary>Answer</summary>

An **HTTP 400**: GPT-5.x rejects `temperature`. Remove it, and raise `max_completion_tokens` from 400, because hidden reasoning now shares that budget. Keep a parameter profile per deployment so shared request code never sends a field a model refuses.

</details>

### Reasoning-model rules, as of December 2026

These rules come from Microsoft Learn's reasoning-models page and change with almost every model release. Treat them as a checklist to verify, not a contract.

| Rule | Detail |
|---|---|
| **Effort values depend on the model** | `max`: GPT-6 and GPT-5.6, Responses only. `xhigh`: GPT-6, GPT-5.6, GPT-5.5, GPT-5.4. `minimal`: original GPT-5 models only. `none`: rejected by `gpt-6-astra`, `gpt-6.1-sol` and the `gpt-6.2` models |
| **Defaults differ** | `gpt-5.1` defaults to `none` (no reasoning), so pass an effort level if you want it to think. GPT-6 models don't default to `none` |
| **Unsupported parameters** | On GPT-5.x: `temperature`, `top_p`, `presence_penalty`, `frequency_penalty`, `logprobs`, `top_logprobs`, `logit_bias` and `max_tokens`. Learn's GPT-6 table ticks `temperature`, `top_p` and `logprobs`, but its prose says only GPT-6 Astra supports them, so test the exact model |
| **Tools on Chat Completions** | `gpt-6-astra`, `gpt-6.1-sol` and `gpt-6.2-*` **fail whenever `tools` is sent** on Chat Completions. GPT-5.6, `gpt-6-sol`, `gpt-6-luna` and `gpt-6.1-terra` accept tools there only with `reasoning_effort: none`. Use the **Responses API** for tool calling |
| **Length cap** | `max_completion_tokens` (CC) or `max_output_tokens` (R). Reasoning tokens count towards it and are billed as output |
| **Roles** | A `developer` message is treated as a `system` message. Send one or the other, not both |
| **Raw reasoning** | You can ask for reasoning **summaries**; extracting the raw reasoning is prohibited |

> **Interview tip:** "Which parameters does a reasoning model accept?" has no fixed answer any more. The strong answer is: "It depends on the model and the API, so we pin model versions, test each parameter in the eval suite, and use the Responses API for anything with tools."

### A full request, cleanly laid out

Here's the AirPure extraction request as raw JSON (Chat Completions, strict structured output):

```json
{
  "model": "chat-main",
  "messages": [
    {
      "role": "system",
      "content": "You are AirPure's ticket assistant. Fill the form from the ticket only. If a value is not in the ticket, use null."
    },
    {
      "role": "user",
      "content": "Hi, I ordered the AirPure 300 air purifier (order #A-55821) on March 3rd. It arrived yesterday but the fan makes a loud rattling noise. This is the second time this happens!! I want a replacement, not a refund. - Priya"
    }
  ],
  "temperature": 0,
  "max_completion_tokens": 400,
  "seed": 42,
  "response_format": {
    "type": "json_schema",
    "json_schema": {
      "name": "ticket_form",
      "strict": true,
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": ["summary", "product", "order_number", "issue_type", "priority", "mood"],
        "properties": {
          "summary": { "type": "string" },
          "product": { "type": ["string", "null"] },
          "order_number": { "type": ["string", "null"] },
          "issue_type": { "type": "string", "enum": ["damaged_or_defective", "delivery", "billing", "how_to", "other"] },
          "priority": { "type": "string", "enum": ["low", "normal", "high"] },
          "mood": { "type": "string", "enum": ["happy", "neutral", "frustrated", "angry"] }
        }
      }
    }
  },
  "user": "u_7f3a9c",
  "metadata": { "run_id": "run-20261201-0001", "feature": "ticket-form" }
}
```

What each part is doing for you:

| Part | Why it's there |
|---|---|
| `model: "chat-main"` | The deployment, which decides the model **and** the quota bucket you're billed from |
| System message | Fixed rules. Keep it **identical** across calls so prompt caching can kick in ([Tokens and cost engineering](#azure-tokens-cost)) |
| User message | The variable part, **last** |
| `temperature: 0` | Extraction wants the same answer every time, not creativity |
| `max_completion_tokens: 400` | A ceiling, so a runaway answer can't burn money |
| `seed` | Makes debugging repeatable (best effort, not a guarantee) |
| `strict: true` schema | The model **must** return exactly this shape: no missing keys, no extra keys, dropdown values only |
| `user` | A pseudonymous id for abuse monitoring, never an email or a name |
| `metadata` | Ties the call back to your run logs |

## Part 4: The response, opened up

Here's a typical response to that request, from Azure:

```json
{
  "id": "chatcmpl-AbC123",
  "object": "chat.completion",
  "created": 1764576000,
  "model": "<model-and-version-that-answered>",
  "system_fingerprint": "fp_abc123",
  "prompt_filter_results": [
    {
      "prompt_index": 0,
      "content_filter_results": {
        "hate": { "filtered": false, "severity": "safe" },
        "self_harm": { "filtered": false, "severity": "safe" },
        "sexual": { "filtered": false, "severity": "safe" },
        "violence": { "filtered": false, "severity": "safe" },
        "jailbreak": { "filtered": false, "detected": false }
      }
    }
  ],
  "choices": [
    {
      "index": 0,
      "finish_reason": "stop",
      "message": {
        "role": "assistant",
        "content": "{\"summary\":\"AirPure 300 arrived with a rattling fan for the second time; customer wants a replacement.\",\"product\":\"AirPure 300\",\"order_number\":\"A-55821\",\"issue_type\":\"damaged_or_defective\",\"priority\":\"high\",\"mood\":\"frustrated\"}",
        "refusal": null,
        "tool_calls": null
      },
      "content_filter_results": {
        "hate": { "filtered": false, "severity": "safe" },
        "self_harm": { "filtered": false, "severity": "safe" },
        "sexual": { "filtered": false, "severity": "safe" },
        "violence": { "filtered": false, "severity": "safe" },
        "protected_material_text": { "filtered": false, "detected": false }
      }
    }
  ],
  "usage": {
    "prompt_tokens": 412,
    "completion_tokens": 71,
    "total_tokens": 483,
    "prompt_tokens_details": { "cached_tokens": 0 },
    "completion_tokens_details": { "reasoning_tokens": 0 }
  }
}
```

(The exact `model` string, the filter categories and the numbers will differ for you. That's an illustrative response, not a record.)

**In plain English:** the response is the answer plus a receipt. The receipt says why the model stopped, what was filtered, which model version answered and exactly how many tokens you're paying for.

### Every field, and what to do with it

| Field | What it tells you | What your code should do |
|---|---|---|
| `id` | A unique id for this completion | Log it with your run id; quote it in support tickets to Microsoft |
| `model` | The **underlying model version** that answered (not your deployment name) | Log it. When behaviour changes overnight, this is the first thing you check |
| `system_fingerprint` | A fingerprint of the backend configuration | Log it; if outputs change with the same `seed`, compare fingerprints |
| `prompt_filter_results` | Azure's safety check on **your input**, per category | Usually log only the categories that triggered, never the content |
| `choices[]` | One entry per `n` | Almost always use `choices[0]` |
| `message.content` | The answer text (here, a JSON string) | Parse it; validate it; never trust it blindly ([Chapter 6](#azure-production)) |
| `message.refusal` | Set when the model refuses under structured output | Treat as a clean "can't do", with a reason code |
| `message.tool_calls` | The model wants you to run functions | Run them (safely) and send back results; see Part 7 |
| `finish_reason` | **Why the model stopped** | Branch on it, every time (next section) |
| `content_filter_results` | Azure's safety check on **the output** | If filtered, handle it as its own outcome |
| `usage.prompt_tokens` | Input tokens billed | Log; feed your cost dashboard |
| `usage.prompt_tokens_details.cached_tokens` | How many input tokens hit the prompt cache (billed at a discount) | Log; if it's always 0 on prompts over 1,024 tokens, your prefix isn't stable |
| `cache_write_tokens` (GPT-5.6 and later; its exact place in `usage` is shape only — check the current docs) | How many tokens were **written** to the cache, which can be charged | Log next to `cached_tokens`; writes with no later reads are pure cost |
| `usage.completion_tokens` | Output tokens billed, **including** hidden reasoning | Log |
| `usage.completion_tokens_details.reasoning_tokens` | Hidden "thinking" tokens inside `completion_tokens` | Log; if large, consider a lower `reasoning_effort` |

In the **Responses API** the same information is shaped differently: `output` is a list of items (`message`, `function_call`, `reasoning`), `status` replaces some `finish_reason` cases (`completed`, `incomplete` with `incomplete_details.reason`, `failed`), and usage lives in `usage.input_tokens`, `usage.output_tokens`, `usage.input_tokens_details.cached_tokens` and `usage.output_tokens_details.reasoning_tokens`. A Responses call can also return HTTP 200 with `status: "incomplete"`, and a streamed call can deliver an `error` event after a 200, so check `status`, not just the HTTP code.

### Prompt caching: what the usage fields tell you

Prompt caching is on by default for supported models. It only kicks in when the prompt is **at least 1,024 tokens** and its **first 1,024 tokens are identical** to a recent call; caches are never shared across subscriptions. How it behaves depends on the model generation:

| | GPT-5.5 and earlier | GPT-5.6 and later |
|---|---|---|
| **Hits reported in** | `cached_tokens` (CC: `prompt_tokens_details`; R: `input_tokens_details`) | The same, plus `cache_write_tokens` for writes |
| **Granularity** | After the first 1,024 tokens, hits come in 128-token steps | No 128-token rounding |
| **Control** | Automatic; `prompt_cache_key` is a routing hint; `prompt_cache_retention` is `in_memory` or `24h` on supported models | Optional **explicit breakpoints**: `prompt_cache_breakpoint: {"mode": "explicit"}` on a content block, plus `prompt_cache_options` with `mode` (`implicit` by default, or `explicit`) and `ttl` (`30m` by default, or `12h` on Responses only) |
| **Cost of writes** | Not reported | Cache writes can be charged on Standard deployments |

> **Watch out!** Send the breakpoint fields to an older model and you get an **HTTP 400**. Keep caching options behind a per-deployment setting, not hard-coded in shared request code. Exact field placement is shape only — check the current docs. [Tokens and cost engineering](#azure-tokens-cost) covers how to lay out prompts so the cache actually hits.

**A worked example, with illustrative numbers:** Priya's slip says 412 in, 71 out, 483 total, nothing cached. Now give AirPure a fixed 1,300-token system prompt and send two tickets a minute apart. On a GPT-5.5-or-earlier model, the second call can report `cached_tokens: 1280`: the first 1,024 tokens plus two whole 128-token steps. The last 20 tokens of the prefix don't fill a step, so they're billed normally. On GPT-5.6 and later there's no 128-token rounding.

> **Boundary check:** the slip tells you what happened on **this** call: complete or cut off, filtered or not, what it cost. It says nothing about whether the answer is **true**. A `stop` with every filter `safe` can still carry a wrong order number.

**Edge cases and exceptions:**

- **The `model` string changes overnight.** A deployment set to auto-update moves to a new model version, and the first sign is a new `model` value. Pin the version for anything behind an eval gate, and alert on change.
- **A refusal ends in `stop`.** Under structured output, a refusal arrives with `finish_reason: "stop"` and `message.refusal` set, which is why `read_slip` checks it first.

> **Mini-challenge:** AirPure's system prompt is 3,000 tokens and never changes, yet `cached_tokens` is always 0. The prompt starts with `Current time: 2026-12-14 11:20:07`. Why?

<details><summary>Answer</summary>

The cache needs the first 1,024 tokens to be **identical**, and the timestamp changes every call, so the very first tokens never match. Move volatile values (time, ticket id, customer name) to the end, after the fixed rules.

</details>

### Reading the slip: handling every `finish_reason`

> **Aha!** `finish_reason` is the pen pal telling you **why they put the pen down**. "I finished" (`stop`), "I ran out of paper" (`length`), "I need you to look something up" (`tool_calls`), or "the inspector took the letter" (`content_filter`). Each one needs a different reaction.

| `finish_reason` | Meaning | The right reaction |
|---|---|---|
| `stop` | The model finished naturally (or hit a stop sequence) | Validate and use the answer |
| `length` | Hit `max_completion_tokens` or the context limit; **the answer is cut off** | Don't parse half a JSON. Record a reason code; raise the cap, shorten the input or lower reasoning effort |
| `tool_calls` | The model wants to call one or more tools | Execute them under your rules, append results, call again |
| `content_filter` | Azure's content filter removed or blocked output | Return a safe fallback; log the category, not the text |
| `null` (while streaming) | Not finished yet | Keep reading chunks |

```python
# Shape only: check names against the SDK version you install.
import json

def read_slip(completion):
    choice = completion.choices[0]
    reason = choice.finish_reason

    if reason == "stop":
        if choice.message.refusal:
            return {"outcome": "refused", "reason_code": "MODEL_REFUSED"}
        return {"outcome": "ok", "form": json.loads(choice.message.content)}

    if reason == "length":
        return {"outcome": "failed", "reason_code": "OUTPUT_TRUNCATED"}

    if reason == "tool_calls":
        return {"outcome": "needs_tools", "calls": choice.message.tool_calls}

    if reason == "content_filter":
        return {"outcome": "blocked", "reason_code": "OUTPUT_FILTERED"}

    return {"outcome": "failed", "reason_code": f"UNKNOWN_FINISH_{reason}"}
```

> **Watch out!** If the **prompt** itself trips the content filter, you don't get a `finish_reason` at all. You get an **HTTP 400** error with an error code such as `content_filter`. Handle that in your error path, not your answer path (Part 10).

> **Try this yourself:** send Priya's ticket with `max_completion_tokens=5`. Watch `finish_reason` become `length`, and see what `json.loads` does to half a JSON. Now you'll never forget to check it.

## Part 5: Streaming, so users see words immediately

Waiting eight seconds for a full reply feels broken. Seeing the first words in half a second feels magical. Same model, same total time.

> **Aha!** Streaming is like a **waiter bringing dishes as they're ready** instead of holding the whole order until dessert is plated. The meal doesn't arrive faster overall, but nobody stares at an empty table.

Under the hood, streaming uses **server-sent events (SSE)**: the HTTP response stays open and the server sends small `data:` lines, each a JSON **chunk** with a `delta` (the new piece), ending with `data: [DONE]`.

```mermaid
flowchart TB
  A["Your code sends request<br/>stream: true"] --> B["First chunk<br/>may carry only filter results, empty choices"]
  B --> C["Content chunks<br/>delta.content pieces"]
  C --> D["Last content chunk<br/>finish_reason set"]
  D --> E["Usage chunk<br/>only with include_usage, empty choices"]
  E --> F["data: DONE"]
```

```python
# Shape only: check names against the SDK version you install.
stream = client.chat.completions.create(
    model="chat-main",
    messages=[
        {"role": "system", "content": "Draft a warm, short reply to this customer."},
        {"role": "user", "content": TICKET},
    ],
    stream=True,
    stream_options={"include_usage": True},   # final chunk carries token usage
    max_completion_tokens=300,
)

parts, finish_reason, usage = [], None, None
for chunk in stream:
    if chunk.usage:                            # the usage-only chunk
        usage = chunk.usage
    if not chunk.choices:                      # Azure may send filter-only chunks
        continue
    choice = chunk.choices[0]
    if choice.delta and choice.delta.content:
        parts.append(choice.delta.content)
        print(choice.delta.content, end="", flush=True)
    if choice.finish_reason:
        finish_reason = choice.finish_reason

reply = "".join(parts)
```

> **Watch out!** On Azure, some chunks arrive with an **empty `choices` list** (for example, content filter annotations or the final usage chunk). Code that blindly reads `chunk.choices[0]` will crash on the first chunk. Always check.

**A worked example:** the log line in Part 11 shows time to first token 410 ms and total 2,340 ms. Without streaming, Sameer stares at a spinner for 2.3 seconds. With it, words appear in 0.4 seconds. Same tokens, same cost, very different feeling.

### Assembling streamed tool calls

When the model streams a tool call, the **arguments arrive in fragments**, like a jigsaw puzzle delivered one piece at a time. You stitch them together by `index`:

```python
# Shape only.
calls = {}   # index -> {"id", "name", "arguments"}
for chunk in stream:
    if not chunk.choices:
        continue
    for tc in (chunk.choices[0].delta.tool_calls or []):
        slot = calls.setdefault(tc.index, {"id": None, "name": "", "arguments": ""})
        if tc.id:
            slot["id"] = tc.id
        if tc.function and tc.function.name:
            slot["name"] += tc.function.name
        if tc.function and tc.function.arguments:
            slot["arguments"] += tc.function.arguments
# Only json.loads(slot["arguments"]) once finish_reason == "tool_calls"
```

### Streaming the Responses API

The Responses API streams **typed events**, which is easier to route:

```python
# Shape only.
with client.responses.stream(model="chat-main", input=TICKET,
                             instructions="Draft a warm, short reply.") as stream:
    for event in stream:
        if event.type == "response.output_text.delta":
            print(event.delta, end="", flush=True)
        elif event.type == "response.completed":
            usage = event.response.usage
```

### Streaming to the browser

Your backend relays the stream to the browser. In **FastAPI**:

```python
# Shape only.
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

app = FastAPI()

@app.post("/tickets/{ticket_id}/reply-draft")
async def reply_draft(ticket_id: str):
    ticket = await load_ticket(ticket_id)            # load by id, never trust the browser's copy
    async def events():
        stream = await aclient.chat.completions.create(
            model="chat-main", stream=True, max_completion_tokens=300,
            messages=[{"role": "system", "content": REPLY_RULES},
                      {"role": "user", "content": ticket.text}])
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield f"data: {json.dumps({'text': chunk.choices[0].delta.content})}\n\n"
        yield "event: done\ndata: {}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")
```

And in **ASP.NET Core** (C#):

```csharp
// Shape only: check names against the package versions you install.
app.MapPost("/tickets/{id}/reply-draft",
    async (string id, HttpResponse res, ChatClient chat, ITicketStore tickets, CancellationToken ct) =>
{
    res.Headers.ContentType = "text/event-stream";
    var ticket = await tickets.LoadAsync(id, ct);
    await foreach (var update in chat.CompleteChatStreamingAsync(
        [new SystemChatMessage(ReplyRules), new UserChatMessage(ticket.Text)],
        cancellationToken: ct))                         // tab closed: stop paying for tokens
    {
        foreach (var part in update.ContentUpdate)
        {
            await res.WriteAsync($"data: {JsonSerializer.Serialize(new { text = part.Text })}\n\n", ct);
            await res.Body.FlushAsync(ct);
        }
    }
});
```

> **Watch out!** Proxies and gateways love to **buffer** responses, which silently turns your beautiful stream into one big blob at the end. Check API Management, Front Door and any reverse proxy for response buffering settings, and send a heartbeat comment line (`: ping`) every 15 seconds or so on long streams.

| Streaming option | Best for | Watch out |
|---|---|---|
| **No streaming** | Back-end jobs, extraction, batch | Users wait for the whole answer |
| **Stream text** | Chat replies, drafts | You can't validate the full answer until it's complete |
| **Stream structured fields** | Forms that fill in live | Partial JSON isn't valid JSON; show fields only once each is complete |
| **Responses typed events** | Rich UIs with tool and reasoning progress | More event types to handle |

> **Boundary check:** streaming changes when the user sees words, not how long generation takes or what it costs. And you show text before you can validate it, so never stream anything your code must check first, such as the support form.

**Edge cases and exceptions:**

- **Filtering mid-stream.** Content filtering runs on streams too, so a stream can end with `content_filter` after words were shown. The UI needs a "this reply was withdrawn" state. Check the current docs for how your filter mode annotates chunks.
- **The tab closes.** If the relay keeps reading upstream, generation and billing carry on for a reader who has gone. Pass the request's cancellation token upstream, as the ASP.NET Core relay does. Background on SSE versus WebSockets: [System Design Q7](#sd-interview-tier1/h-q7-websockets-vs-server-sent-events-vs-long-polling-which-would-you-use-for-live-features).

> **Mini-challenge:** a teammate deletes `CancellationToken ct` from the ASP.NET Core relay "to simplify it". Every day, 200 agents open a draft and close the tab after the first line. What changes on the bill?

<details><summary>Answer</summary>

Each abandoned draft now generates to the end, so you pay full output tokens for 200 replies nobody reads. Nothing breaks visibly, which is why it survives code review. Keep the token, and add a test that cancels mid-stream.

</details>

## Part 6: Structured outputs, end to end

In [Chapter 1](#azure-how-ai-thinks) you met structured output. Here's the full production loop: define the shape once in **Pydantic**, let the SDK turn it into a strict JSON schema, and get typed objects back.

**The everyday analogy:** a paper form with boxes instead of a blank sheet. The boxes force the shape of the answer; they don't make the answer true.

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Plain text** | Ask nicely for a format | Free-text replies | Parsing breaks the first time the model gets chatty |
| **JSON mode** (`json_object`) | Guarantees valid JSON, not your shape | Quick experiments | Keys may be missing or extra; you must say "JSON" in the prompt |
| **Structured outputs** (`json_schema`, `strict: true`) | The model is constrained to your exact schema | Any data your code consumes | Schema rules below |
| **Tool calling with strict schemas** | The model fills function arguments; set `"strict": true` on the function definition | When the model must decide **whether** to call something | Same schema rules apply to arguments; not supported together with parallel tool calls, so set `parallel_tool_calls: false` |

**Where the schema goes:** Chat Completions uses `response_format: {"type": "json_schema", "json_schema": {"name", "strict": true, "schema"}}`. The Responses API uses `text.format`, with `type`, `name`, `schema` and `strict` side by side (not nested under `json_schema`).

| Strict-schema rule | Detail |
|---|---|
| **Every field required** | List every property in `required`; make a field optional with a null type, such as `["string", "null"]` |
| **No extra keys** | `additionalProperties: false` on **every** object |
| **Root** | Must be an object, not `anyOf` |
| **Size** | Up to 100 object properties in total and 5 levels of nesting |
| **Unsupported keywords** | Strings: `minLength`, `maxLength`, `pattern`, `format`. Numbers: `minimum`, `maximum`, `multipleOf`. Objects: `patternProperties`. Arrays: `minItems`, `maxItems`, `uniqueItems`. Check these in your own code instead |
| **Supported** | `enum`, `$defs`, `$ref` and recursion |
| **Not available with** | Parallel function calls, Foundry Agent Service, `gpt-audio` models, and the retired Assistants and On Your Data features |
| **Refusals** | `message.refusal` on Chat Completions; a `refusal` content item on Responses |

```python
# Shape only: in recent SDKs the helpers are client.chat.completions.parse / client.responses.parse;
# older versions used client.beta.chat.completions.parse.
from typing import Literal, Optional
from pydantic import BaseModel

class TicketForm(BaseModel):
    summary: str
    product: Optional[str]
    order_number: Optional[str]
    issue_type: Literal["damaged_or_defective", "delivery", "billing", "how_to", "other"]
    priority: Literal["low", "normal", "high"]
    mood: Literal["happy", "neutral", "frustrated", "angry"]

# Chat Completions
result = client.chat.completions.parse(
    model="chat-main",
    messages=[{"role": "system", "content": FORM_RULES},
              {"role": "user", "content": TICKET}],
    response_format=TicketForm,
    temperature=0,
)
msg = result.choices[0].message
form: TicketForm | None = msg.parsed          # a real TicketForm object
if msg.refusal:
    ...                                       # handle a refusal as its own outcome

# Responses API
r = client.responses.parse(
    model="chat-main",
    instructions=FORM_RULES,
    input=TICKET,
    text_format=TicketForm,
)
form = r.output_parsed
```

> **Aha!** Strict structured output removes **shape** errors, not **truth** errors. The model can still fill `order_number` with a perfectly formatted number that isn't in the ticket. That's why [Chapter 6](#azure-production) checks every value against the source.

**A worked example:** send Priya's ticket with the order number removed. Because the schema allows `["string", "null"]` and the rules say "use null", `order_number` comes back `null`. Make it plain `"string"` and strict mode must produce *some* string, and the easiest string to produce is a plausible fake.

> **Boundary check:** a schema is a contract with every consumer. Adding an enum value such as `warranty_claim` breaks code that switches on the old list, so version the schema like an API.

**Edge cases and exceptions:**

- **Truncation beats strictness.** A `length` stop mid-object gives invalid JSON, even in strict mode. Check `finish_reason` before parsing.
- **A new schema's first call** can be slower while the service prepares it (check the current docs). Warm it up in a deployment step, not on a customer's ticket.

> **Mini-challenge:** someone adds `"pattern": "^A-\\d{5}$"` to `order_number` in the strict schema. What happens?

<details><summary>Answer</summary>

The request is rejected: `pattern` is an unsupported keyword in strict mode. Remove it and check the format in code after parsing, then check the value against the ticket text.

</details>

## Part 7: The tool-calling round trip

Tools let the model **ask your code** to do something: look up an order, check a warranty. The model never runs anything itself. It writes a request; you decide whether to honour it.

**The everyday analogy:** a ward round. The consultant writes orders on the chart; the nurse carries them out and writes the results back; next round, the consultant reads the chart and decides again. Nothing happens to the patient that a nurse didn't do.

```mermaid
flowchart TB
  A["Call 1<br/>messages + tool definitions"] --> B{"finish_reason"}
  B -- "tool_calls" --> C["Your code checks and runs<br/>lookup_order A-55821"]
  C --> D["Append assistant message with tool_calls<br/>plus a tool message per call"]
  D --> E["Call 2<br/>same tools, longer messages"]
  E --> B
  B -- "stop" --> F["Final answer"]
```

```python
# Shape only: check names against the SDK version you install.
tools = [{
    "type": "function",
    "function": {
        "name": "lookup_order",
        "description": "Get delivery status and warranty for one order the current customer owns.",
        "strict": True,
        "parameters": {
            "type": "object",
            "additionalProperties": False,
            "required": ["order_number"],
            # No "pattern" here: strict schemas don't support it. Check the format in run_tool_safely.
            "properties": {"order_number": {"type": "string"}},
        },
    },
}]

messages = [{"role": "system", "content": "You help AirPure customers. Use tools for order facts."},
            {"role": "user", "content": TICKET}]

for _ in range(3):                                   # a hard limit on tool rounds
    out = client.chat.completions.create(model="chat-main", messages=messages,
                                         tools=tools, tool_choice="auto")
    choice = out.choices[0]
    if choice.finish_reason != "tool_calls":
        break
    messages.append(choice.message)                  # keep the model's request in history
    for call in choice.message.tool_calls:
        args = json.loads(call.function.arguments)
        result = run_tool_safely(call.function.name, args, customer_id=session.customer_id)
        messages.append({"role": "tool", "tool_call_id": call.id, "content": json.dumps(result)})

print(choice.message.content)
```

Three rules hide in that loop:

1. **Append the assistant message** that contains `tool_calls` before the tool results, or the API rejects the next call.
2. **Every `tool_call_id` needs a matching `tool` message.** With `parallel_tool_calls`, that's several.
3. **Scope comes from the session**, never from the model (`customer_id=session.customer_id`). [Chapter 4](#azure-agents) explains why.

> **Watch out!** That loop is Chat Completions, and it works on many models, but not all. As of December 2026, `gpt-6-astra`, `gpt-6.1-sol` and the `gpt-6.2` models reject any request on Chat Completions that includes `tools`, and several other GPT-5.6 and GPT-6 models only accept tools there with `reasoning_effort: "none"`. Microsoft recommends the **Responses API** for tool calling.

The same round trip on the Responses API. Tool calls arrive as `function_call` items in `output`, and you answer each with a `function_call_output` item:

```python
# Shape only: check names against the SDK version you install.
resp_tools = [{
    "type": "function", "name": "lookup_order", "strict": True,
    "description": "Get delivery status and warranty for one order the current customer owns.",
    "parameters": {"type": "object", "additionalProperties": False,
                   "required": ["order_number"],
                   "properties": {"order_number": {"type": "string"}}},
}]

resp = client.responses.create(model="chat-main", input=TICKET, tools=resp_tools,
                               instructions="You help AirPure customers. Use tools for order facts.")
for _ in range(3):                                   # the same hard limit on tool rounds
    calls = [item for item in resp.output if item.type == "function_call"]
    if not calls:
        break
    results = [{"type": "function_call_output", "call_id": c.call_id,
                "output": json.dumps(run_tool_safely(c.name, json.loads(c.arguments),
                                                     customer_id=session.customer_id))}
               for c in calls]
    resp = client.responses.create(model="chat-main", previous_response_id=resp.id,
                                   input=results, tools=resp_tools,
                                   instructions="You help AirPure customers. Use tools for order facts.")  # not carried over

print(resp.output_text)
```

| `tool_choice` | Behaviour | Use when |
|---|---|---|
| `"auto"` | The model decides | Normal agents |
| `"none"` | Tools are visible but can't be called | You want a final answer now |
| `"required"` | Must call at least one tool | The answer is useless without data |
| `{"type": "function", "function": {"name": "lookup_order"}}` | Must call this tool | A fixed workflow step |

> **Watch out!** Tool definitions are **input tokens** on every call. Twenty tools with long descriptions can quietly add thousands of tokens per request. Hide tools that don't apply.

**A worked example, with illustrative numbers:** call 1 carries 600 input tokens, about 150 of them the tool definition. The model replies with a 25-token tool call; `lookup_order` returns 60 tokens of JSON. Call 2 therefore carries 600 + 25 + 60 = **685** input tokens. Every round adds its request and its result to the next call.

> **Boundary check:** the round limit stops runaway loops, but it doesn't make the last answer useful. If round 3 still asks for a tool, `choice.message.content` is `None`. Treat that as its own outcome (`TOOL_LIMIT`), not a blank reply. Deeper guards: [Loop guards, the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers).

**Edge cases and exceptions:**

- **Bad arguments.** Without strict mode, `json.loads` can fail on the arguments. Answer that `tool_call_id` with an error result the model can read, rather than crashing the loop.
- **One of two parallel calls fails.** Every `tool_call_id` still needs a `tool` message. Send the failure as data.

> **Mini-challenge:** someone changes `tool_choice="auto"` to `"required"` in the Chat Completions loop "so it always checks the order". What happens to Priya's ticket?

<details><summary>Answer</summary>

Every call must now call a tool, so the model can never give its final answer. The loop burns all three rounds and prints `None`. Use `required` (or a named tool) on the first round only, then switch back to `auto`.

</details>

## Part 8: Multimodal payloads, images in the request

Customers send photos. A message's `content` can be a **list of parts**: text plus images.

```python
# Shape only.
import base64

with open("rattling_unit.jpg", "rb") as f:
    b64 = base64.b64encode(f.read()).decode()

out = client.chat.completions.create(
    model="chat-vision",                         # a deployment of an image-capable model
    messages=[{
        "role": "user",
        "content": [
            {"type": "text", "text": "Is this AirPure unit visibly damaged? Answer yes, no or unclear."},
            {"type": "image_url",
             "image_url": {"url": f"data:image/jpeg;base64,{b64}", "detail": "low"}},
        ],
    }],
    max_completion_tokens=50,
)
```

| Image option | How it works | Best for | Watch out |
|---|---|---|---|
| **Public or SAS URL** | `image_url.url = "https://..."` | Large images already in Blob Storage | The service must reach the URL; SAS tokens must not expire mid-request; don't leak SAS links into logs |
| **Base64 data URL** | `data:image/jpeg;base64,...` | Uploads straight from your app | Request size grows by about a third |
| **`detail: "low"`** | Small, fixed token cost | "Is there a crack?" type questions | Fine text is unreadable |
| **`detail: "high"`** | Image is tiled; cost grows with size | Reading labels and serial numbers | Many more input tokens ([Tokens and cost engineering](#azure-tokens-cost)) |
| **`detail: "auto"`** | The service picks | Defaults | Unpredictable cost |

In the Responses API, the parts are `{"type": "input_text", ...}` and `{"type": "input_image", "image_url": ...}`. [Chapter 5](#azure-beyond-text) covers vision, speech and documents in depth.

**A worked example:** a 3 MB photo of Priya's unit becomes about 4 MB of base64, because encoding adds about a third. Upload it to Blob Storage once and pass a short-lived SAS URL instead, and the request stays small.

> **Boundary check:** `detail: "low"` is cheap because the model sees a small version. It can't read a serial number, and no prompt will make it. For exact characters, use OCR ([Chapter 5](#azure-beyond-text)).

**Edge cases and exceptions:**

- **Hidden metadata.** Phone photos can carry GPS location in EXIF data. Strip it before storing or sending.
- **A URL the service can't reach.** A SAS link to a storage account locked to your private network may be unreachable for the model service. Send base64, or check the current docs for your network setup.

> **Mini-challenge:** Sameer asks the vision deployment to read the serial number from a sticker photo sent with `detail: "low"`, and gets `AP300-2026-0047119`. The sticker says `...0047719`. What do you change?

<details><summary>Answer</summary>

Stop asking a language model for exact characters. `detail: "high"` would help it see, but nothing makes it exact. Read the sticker with OCR, check the format with a regex, then look the serial up in the product registry ([Chapter 5](#azure-beyond-text) builds it).

</details>

## Part 9: Async, concurrency, batch and realtime

### Async and concurrency

A support queue doesn't come one ticket at a time. Use the **async client** and a **semaphore** so you go fast without stampeding your quota.

```python
# Shape only.
import asyncio
from openai import AsyncOpenAI
from azure.identity.aio import DefaultAzureCredential as AsyncCredential
from azure.identity.aio import get_bearer_token_provider as aio_token_provider

aclient = AsyncOpenAI(
    base_url="https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/",
    api_key=aio_token_provider(AsyncCredential(), "https://ai.azure.com/.default"),
)

gate = asyncio.Semaphore(8)                       # at most 8 calls in flight

async def fill_form(ticket):
    async with gate:
        return await aclient.chat.completions.parse(
            model="chat-main", response_format=TicketForm, temperature=0,
            messages=[{"role": "system", "content": FORM_RULES},
                      {"role": "user", "content": ticket.text}])

results = await asyncio.gather(*(fill_form(t) for t in tickets), return_exceptions=True)
```

> **Aha!** A semaphore is a **nightclub bouncer**: only eight people on the dance floor at once. Without one, `asyncio.gather` over 5,000 tickets sends 5,000 requests in the same second, and your quota answers with 5,000 HTTP 429s.

**A worked example: sizing the bouncer.** From this page's own numbers, a form call takes about 2.3 seconds and uses about 483 tokens. One slot therefore handles about 26 calls a minute, roughly 12,400 tokens a minute. With an illustrative quota of 100,000 tokens per minute, 100,000 ÷ 12,400 ≈ **8 slots**. Hence the 8.

> **Boundary check:** a semaphore caps calls **per process**. Run four replicas and you have 32 calls in flight against the same quota. Share the budget across replicas (a gateway limit in API Management, or divide the cap by the replica count).

**Edge cases and exceptions:**

- **The cap counts against quota.** Azure's rate limiter estimates each request's tokens, including your output cap, so a generous `max_completion_tokens` can trigger 429s even when real usage is low. Check the current quota docs.
- **Batch output order.** Results can come back in any order. Always join on `custom_id`, never on line number.

> **Mini-challenge:** the form job runs fine on one replica. Autoscaling adds three more during a backlog, and 429s jump. Nothing in the code changed. Why?

<details><summary>Answer</summary>

Each replica has its own `Semaphore(8)`, so four replicas send up to 32 calls at once against a quota sized for 8. Cap concurrency where all replicas share it, at the gateway, or size each replica's semaphore from the total budget.

</details>

### The four ways to run, compared

| Mode | How it works | Best for | Watch out |
|---|---|---|---|
| **Synchronous** | One request, wait for the answer | Simple APIs, scripts | Wastes threads while waiting |
| **Async + concurrency** | Many in flight, capped by a semaphore | Real-time queues, bursts | Size the cap to your TPM and RPM quota |
| **Batch API** | Upload a file of requests; results within a target window | Backlogs, nightly re-processing, evaluations | Not real time; needs a **batch deployment** type |
| **Realtime API** | A persistent WebSocket or WebRTC session streaming audio and text both ways | Live voice agents | Different models, different pricing; see [Chapter 5](#azure-beyond-text) |

### Batch API, step by step

> **Real-world scenario:** AirPure's marketing team wants every ticket from the last year re-classified with the new issue types: 600,000 tickets, and nobody needs the answer in under a second. That's a batch job, at a fraction of the real-time price.

The input is a **JSONL** file: one request per line, each with your own `custom_id`.

```plaintext
{"custom_id": "ticket-000001", "method": "POST", "url": "/chat/completions", "body": {"model": "chat-batch", "temperature": 0, "messages": [{"role": "system", "content": "Classify the ticket..."}, {"role": "user", "content": "My filter light stays red..."}]}}
{"custom_id": "ticket-000002", "method": "POST", "url": "/chat/completions", "body": {"model": "chat-batch", "temperature": 0, "messages": [{"role": "system", "content": "Classify the ticket..."}, {"role": "user", "content": "Where is my order A-55821?"}]}}
```

```python
# Shape only: check the endpoint path and names against the docs for your SDK version.
import time

batch_file = client.files.create(file=open("tickets.jsonl", "rb"), purpose="batch")

job = client.batches.create(
    input_file_id=batch_file.id,
    endpoint="/chat/completions",
    completion_window="24h",
)

while job.status not in ("completed", "failed", "expired", "cancelled"):
    time.sleep(60)                                # validating -> in_progress -> finalizing
    job = client.batches.retrieve(job.id)

if job.output_file_id:
    for line in client.files.content(job.output_file_id).text.splitlines():
        row = json.loads(line)
        save_result(row["custom_id"], row["response"]["body"])
if job.error_file_id:
    ...                                           # some lines can fail while others succeed
```

Here are the statuses that polling loop waits through:

```mermaid
stateDiagram-v2
  [*] --> validating: batches.create
  validating --> in_progress: input file accepted
  validating --> failed: input file rejected
  in_progress --> finalizing: all lines processed
  in_progress --> expired: window ran out
  in_progress --> cancelled: you cancel the job
  finalizing --> completed
  completed --> [*]: read the output file and the error file
  failed --> [*]
  expired --> [*]
  cancelled --> [*]
```

> **Watch out!** Batch needs a deployment of the **Global Batch** or **Data Zone Batch** type, with its own quota measured in **enqueued tokens**. The `model` inside each line must be that batch deployment's name. And always read the **error file**: a batch can "complete" with some lines failed.

## Part 10: Errors, retries and timeouts

Every network call fails eventually. The question is whether it fails **politely**.

**In plain English:** errors split into two families. "Your request is wrong" (400, 401, 403, 404) never improves with retries. "Not now" (408, 429, 5xx) usually does, if you wait sensibly.

| Status | Common cause on Azure | Retry? | What to do |
|---|---|---|---|
| **400** `context_length_exceeded` | Input plus `max_completion_tokens` is bigger than the model's context window | No | Trim history, reduce retrieved chunks, summarise |
| **400** `content_filter` | Your **prompt** tripped the content filter (including Prompt Shields) | No | Return a safe outcome with a reason code; log the category |
| **400** other | Bad schema, unsupported parameter (such as `temperature` on a GPT-5.x reasoning model, `tools` on Chat Completions with some GPT-6 models, or cache breakpoints on a model older than GPT-5.6) | No | Fix the request; this is a bug |
| **401** | Missing or expired token, wrong token scope, wrong key | No (refresh token once) | Check the scope `https://ai.azure.com/.default` and the credential chain |
| **403** | Identity lacks the role, or network rules block you (firewall, private endpoint) | No | Check role assignments and networking |
| **404** `DeploymentNotFound` | Wrong deployment name, wrong resource, or still deploying | No | Use the **deployment** name; check the endpoint |
| **408** / timeout | Long generation or network trouble | Yes, with care | Set sensible timeouts; stream long answers |
| **429** | Over your TPM or RPM quota | Yes | Honour the `retry-after` (or `retry-after-ms`) header; back off; spread load |
| **500 / 502 / 503** | Service-side or gateway problem | Yes | Exponential backoff with jitter; fail over to another deployment |

The OpenAI SDK already retries **408, 409, 429 and 5xx** a couple of times with backoff and respects `retry-after`. Configure it explicitly rather than stacking your own loop on top:

```python
# Shape only.
from openai import OpenAI, APITimeoutError, RateLimitError, APIStatusError, BadRequestError

client = OpenAI(
    base_url="https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/",
    api_key=token_provider,
    max_retries=3,                       # SDK-level retries with backoff
    timeout=30.0,                        # seconds for the whole request
)

try:
    out = client.with_options(timeout=60.0).chat.completions.create(...)
except BadRequestError as e:
    code = getattr(e, "code", None)      # e.g. "context_length_exceeded", "content_filter"
    outcome = {"outcome": "failed", "reason_code": f"BAD_REQUEST_{code}"}
except RateLimitError:
    outcome = {"outcome": "failed", "reason_code": "RATE_LIMITED"}
except APITimeoutError:
    outcome = {"outcome": "failed", "reason_code": "MODEL_TIMEOUT"}
except APIStatusError as e:
    outcome = {"outcome": "failed", "reason_code": f"HTTP_{e.status_code}"}
```

If you need custom behaviour (for example, a fallback deployment), turn the SDK's retries off and use **tenacity**:

```python
# Shape only.
from tenacity import retry, stop_after_attempt, wait_random_exponential, retry_if_exception_type
from openai import RateLimitError, APIConnectionError, InternalServerError

@retry(
    retry=retry_if_exception_type((RateLimitError, APIConnectionError, InternalServerError)),
    wait=wait_random_exponential(multiplier=1, max=30),   # jitter stops thundering herds
    stop=stop_after_attempt(4),
    reraise=True,
)
def call_model(**kwargs):
    return client.with_options(max_retries=0).chat.completions.create(**kwargs)
```

> **Watch out!** **Retries multiply.** SDK retries × your tenacity retries × an API Management retry policy × a client retry in the browser can turn one click into 64 calls during an outage. Pick **one** layer to own retries.

**A worked example:** SDK `max_retries=3` (4 attempts) × tenacity `stop_after_attempt(4)` × an API Management policy that tries twice × a browser that retries once (2) = 4 × 4 × 2 × 2 = **64** calls from one click. In a quota outage, every one is a 429 that makes the queue longer. The full pattern is in [Design Patterns: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter).

> **Aha!** A 429 is not an error, it's **traffic control**. The fix is rarely "retry harder". It's "spread the load" (more deployments, regions or an API Management load balancer, see [Chapter 6](#azure-production)), "send less" (shorter prompts) or "buy lanes" (provisioned throughput).

> **Boundary check:** retry only what is safe to repeat. A model call is safe (it only produces text); an action after it may not be. And never retry a 400: the same request fails the same way, and costs you a quota slot each time.

> **Mini-challenge:** Azure returns a 429 with `retry-after: 20`. The tenacity decorator above waits a random 1 to 30 seconds. What goes wrong?

<details><summary>Answer</summary>

tenacity doesn't read the header, so it may retry after 3 seconds into another 429, spending attempts while the quota is still empty. Either let the SDK own retries (it honours `retry-after`), or write a wait function that reads the header first. More in [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter).

</details>

### Timeouts: choose them on purpose

| Call type | Suggested starting timeout | Why |
|---|---|---|
| Small model triage, short output | 10 to 15 s | Should be fast; slow means trouble |
| Form extraction | 30 to 60 s | Output is bounded by the schema |
| Long drafts | Stream, plus 60 to 120 s | Users see progress while it runs |
| Reasoning models | 120 s or more, or Responses background mode where available | Thinking takes time |
| Batch | Not applicable | Poll the job instead |

These are starting points: measure your own p95 latency and set timeouts just above it.

### Idempotency: the double-charge trap

If a request times out on **your** side, it may still have completed on Azure's side. You're billed for it, and if your retry triggers a **side effect** twice (sending an email, creating a replacement order), the customer gets two. The model API has no built-in idempotency key for chat calls, so:

- Make **tools and actions idempotent** with your own key, such as `replacement:{order_id}:{ticket_id}` ([Chapter 4](#azure-agents)).
- Keep model calls themselves **pure**: they only produce text; side effects happen in your code after checks.
- Store a **run id** and the final outcome, so a retry can see "already done".

Here's the trap in time order, and how your own idempotency key defuses it:

```mermaid
sequenceDiagram
  participant Code as Your code
  participant AOAI as Azure OpenAI
  participant Orders as Order system
  Code->>AOAI: model call
  Note over Code: times out on your side
  AOAI->>AOAI: finishes anyway, and bills it
  Code->>AOAI: retry
  AOAI-->>Code: answer
  Code->>Orders: create replacement, with a key for this order and ticket
  Orders-->>Code: created
  Code->>Orders: the same action again after another retry, same key
  Orders-->>Code: already done, nothing new created
```

## Part 11: Logging the right fields (and never the content)

**The everyday analogy:** a hospital observation chart. Pulse, temperature and times, enough to spot trouble at a glance; never the patient's diary.

Every call should leave a **one-line, content-free** trail. This is what you log:

| Log this | Example | Why |
|---|---|---|
| Your run id and ticket id | `run-20261201-0001`, `T-9912` | Follow one request end to end |
| Deployment and returned `model` | `chat-main`, model version string | Explains behaviour changes |
| `response.id` and request id header | `chatcmpl-...`, `x-request-id` | Support cases with Microsoft |
| Token counts, including cached and reasoning | `412 / 0 / 71 / 0` | Cost and drift |
| Latency, time to first token | `2,340 ms`, `410 ms` | Performance |
| `finish_reason` / reason code | `stop`, `OUTPUT_TRUNCATED` | Quality and alerts |
| Filter categories triggered | `violence:low` | Safety monitoring |
| Retry count | `1` | Hidden cost and quota pressure |

**Never log:** the prompt, the ticket text, the model's answer, tool arguments containing personal data, or API keys. Content belongs only in a trace store your privacy agreement allows ([Chapter 6](#azure-production)).

```python
# Shape only.
log.info(json.dumps({
    "event": "model_call_finished",
    "run_id": run_id, "deployment": "chat-main", "model": out.model,
    "response_id": out.id, "finish_reason": out.choices[0].finish_reason,
    "prompt_tokens": out.usage.prompt_tokens,
    "cached_tokens": out.usage.prompt_tokens_details.cached_tokens,
    "completion_tokens": out.usage.completion_tokens,
    "reasoning_tokens": out.usage.completion_tokens_details.reasoning_tokens,
    "latency_ms": elapsed_ms,
}))
```

> **Boundary check:** content-free logs can tell you **that** a reply was bad, not **why**. For that you need a separate, access-controlled trace store with short retention, which [Chapter 6](#azure-production) sets up.

**Edge cases and exceptions:**

- **Missing detail objects.** Some responses return `prompt_tokens_details` or `completion_tokens_details` as `None`, and the log line itself throws. Guard each nested field.
- **Exception messages.** Logging `str(e)` can drag request details into the log. Log the status and error code; keep messages in the trace store.

> **Mini-challenge:** Nandini asks for the first 50 characters of each reply in the log line, "just for debugging". What do you say?

<details><summary>Answer</summary>

No: 50 characters of a reply to Priya is content, often with her name in it, and logs have wider access and longer retention than a trace store. Log the response id and trace id; anyone allowed to see content follows the id into the trace store.

</details>

## The Azure architecture at a glance

Here's where every call on this page travels in production. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  U(["Users"]) --> FD["Front Door + WAF<br/>public entry"]
  FD --> APP["Support Copilot API<br/>Container Apps"]
  APP -->|"Entra token, no API key"| GW["API Management<br/>AI gateway: token limits, retries, routing"]
  GW --> M1["Foundry Models<br/>chat deployment, region A"]
  GW --> M2["Foundry Models<br/>chat deployment, region B"]
  GW --> BT["Azure OpenAI Batch<br/>overnight jobs"]
  APP -.->|"keyless calls"| MI["Managed identity"]
  APP --> KV["Key Vault<br/>only for third-party secrets"]
  APP --> AI["Application Insights<br/>one log line per call, no content"]
  GW -.->|"token metrics"| AI
```

## Putting it together: one robust call

Here's the shape every production call in the AirPure Support Copilot follows:

```mermaid
flowchart TB
  A["Build payload<br/>stable prefix first, ticket last"] --> B["Call with timeout<br/>one retry layer"]
  B -- "HTTP error" --> E["Map to reason code<br/>429, 400 filter, 401, 404"]
  B -- "200 OK" --> C{"finish_reason"}
  C -- "stop" --> D["Parse and validate<br/>then checks in code"]
  C -- "length" --> E
  C -- "content_filter" --> E
  C -- "tool_calls" --> T["Run tools safely<br/>loop with a round limit"]
  T --> B
  D --> L["Log one content-free line<br/>tokens, latency, ids"]
  E --> L
```

> **Real-world scenario:** a team launched a reply drafter that worked perfectly in testing. In week two, longer tickets started producing replies that ended mid-sentence. Nobody checked `finish_reason`, so `length` cut-offs were shown to customers as finished replies. One `if` statement and one alert on the `OUTPUT_TRUNCATED` reason code would have caught it on day one. (An illustrative composite, but a very common failure.)

## Mini-challenges

> **Mini-challenge 1:** Write the same AirPure summary call three ways: curl, Chat Completions and the Responses API. Compare the JSON that comes back. Where does each one put the token usage?

> **Mini-challenge 2:** Deliberately trigger every `finish_reason` you can: `stop`, `length` (tiny cap), `tool_calls` (offer a tool) and a 400 error (unsupported parameter on a reasoning model). Make your `read_slip` function return a clean reason code for each.

> **Mini-challenge 3:** Stream a reply with `include_usage` and print the token counts from the final chunk. Then send a long, fixed system prompt (over 1,024 tokens) twice in a row and watch `cached_tokens` change.

> **Mini-challenge 4:** Build a batch file of 100 synthetic tickets, run it through a Global Batch deployment, and compare the per-ticket cost and total time with your async version.

### Check yourself

1. What goes in the `model` field on Azure: the model name or the deployment name?

<details><summary>Answer</summary>

The **deployment** name, such as `chat-main`. It picks the model and the quota you're billed from.

</details>

2. Why might a reasoning model return an empty answer with `finish_reason: "length"`?

<details><summary>Answer</summary>

It spent the whole output cap on hidden reasoning tokens. Raise the cap or lower `reasoning_effort`.

</details>

3. Where does Azure report the content filter's verdict on your **input**? And on the **output**?

<details><summary>Answer</summary>

Input: `prompt_filter_results` (or a 400 `content_filter` error if the prompt is blocked). Output: `content_filter_results` on each choice, and `finish_reason: "content_filter"` if output was removed.

</details>

4. Which three things must be true for the next call to succeed after the model requests two tool calls?

<details><summary>Answer</summary>

The assistant message with both `tool_calls` is appended first; two `tool` messages follow; and each one's `tool_call_id` matches one of the calls.

</details>

5. Why is "retry in four layers" dangerous?

<details><summary>Answer</summary>

Retries multiply: 4 × 4 × 2 × 2 is 64 calls from one click, all hitting a quota that's already full.

</details>

6. You're building a new multi-turn assistant with tools on a GPT-6 model. Chat Completions or Responses?

<details><summary>Answer</summary>

Responses. Some GPT-6 models reject `tools` on Chat Completions, and Responses carries reasoning between turns.

</details>

## Sources

- Microsoft Learn: *Azure OpenAI in Microsoft Foundry Models v1 API* (API version lifecycle): https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle
- Microsoft Learn: *Use the Azure OpenAI Responses API*: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses
- Microsoft Learn: *Azure OpenAI reasoning models* (supported and unsupported parameters, effort levels, tool restrictions on Chat Completions): https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning
- Microsoft Learn: *How to use structured outputs*: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs, and *How to use function calling* with Azure OpenAI
- Microsoft Learn: *Migrate from the Azure AI Inference SDK to the OpenAI SDK*: https://learn.microsoft.com/en-us/azure/foundry/how-to/model-inference-to-openai-migration
- Microsoft Learn: *Assistants API (classic)*, retirement notice and migration to Foundry Agent Service: https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/assistant
- Microsoft Learn: *Getting started with Azure OpenAI global batch deployments*
- Microsoft Learn: *Content filtering* (annotations, `prompt_filter_results`, `content_filter` errors)
- Microsoft Learn: *Prompt caching with Azure OpenAI in Microsoft Foundry Models*: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching
- Microsoft Learn: *Endpoints for Microsoft Foundry Models*: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/endpoints
- Microsoft Learn: *Azure OpenAI On Your Data (classic)*, retirement notice: https://learn.microsoft.com/en-us/azure/foundry-classic/openai/concepts/use-your-data
- OpenAI Python SDK documentation (retries, timeouts, `parse` helpers, streaming)

Product names, parameter support and API shapes change often: check Microsoft Learn for the model and SDK version you use.
