---
title: Calling the model · requests, payloads and responses
track: Azure AI Playbook
date: 2026-12-01
summary: What is sent and what comes back when your code calls a model on Azure. It covers every way to call it, Chat Completions and the Responses API, every request field, every part of the response, streaming, structured output, tools, images, async, batch, realtime, errors and retries.
---

A letter arrives, and it stops in the middle of a. No page is missing. The post office says that everything went well. After this page, you can read every part of a request and a response, and you know where to look when an answer is strange.

## Learning objectives

After reading this page, you'll be able to:

- Choose a way to call a model on Azure
- Compare Chat Completions with the Responses API
- Read the response and handle every finish reason
- Use streaming, structured output, tools and images
- Retry failed calls safely and log the right fields

## In short

Every AI feature you will ever build comes down to one thing. **Your code sends an HTTP request, and a response comes back.** This page looks inside both.

You will see:

- every way to call a model on Azure;
- every field you can put in the request;
- every field that comes back, and what to do with it, from `finish_reason` to `cached_tokens`.

Learn this page well. Then an AI SDK (ready-made code library) will never look like magic to you again.

> **Related tracks:** [RAG and LLM Applications: Ch 3 · Production prompt and context engineering](#rag-context-engineering); [RAG and LLM Applications: Ch 9 · Tool calling, MCP and structured workflows](#rag-tool-calling).

## Words you need

| Word | Simple meaning |
|---|---|
| Payload | The data inside a request: the JSON body |
| Endpoint | The web address you send the request to |
| Deployment | Your own named, running copy of a model in Azure |
| Token | A small piece of text. Models count and bill in tokens. |
| Reasoning model | A model that thinks in hidden tokens before it answers |
| Entra ID | The Azure sign-in and identity service |
| Stateless | The server remembers nothing between calls |
| Streaming | The answer arrives in small pieces while it is written |
| JSON Schema | A description of the exact shape JSON data must have |
| Tool call | The model asks your code to run a function |
| Rate limit | The most requests or tokens you may use in a set time |
| Backoff | Waiting a bit longer before each new try |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Content filter | A safety check on what goes in and what comes out |

## The hook: the letter and the reply

Tuesday, 11:20. Pankaj reports the third strange draft reply of the morning. It ends: *"We're sorry about the rattle, Geeta, and we'll send a replacement as soon as"*.

There is nothing after "as". Kavya opens the logs. Every call shows HTTP 200 (success).

"So it worked?" asks Pankaj. It did not. The reason was in every response, in a field that nobody read.

Think of a letter to a pen friend who lives inside a data centre. This friend is very clever, but takes every word exactly as written.

- The **envelope** is the HTTP request. It has the address (endpoint), your ID badge (authentication) and the stamp (which deployment pays for it).
- The **letter** is the payload. It says who is speaking (roles) and what you want (messages). It also says how to write the reply (temperature, length, format).
- The **reply** is the response. It has the answer and a small note attached at the back. The note says:
  - *why* the friend stopped writing (`finish_reason`);
  - how many words the friend read and wrote (`usage`);
  - whether the safety inspector at the post office opened the letter (content filter results).

Most developers read the answer and throw away the note. Most hidden bugs are in the note.

> **Aha!** For an engineer, the answer text is the least interesting part of a response. The **note** tells you whether the answer is complete or cut off, what it cost and whether it was filtered. Production code reads the note first.

In [Chapter 2](#azure-workbench) you made your first keyless call (a call with no API key). Now we look at that call field by field. We use the **AirPure Support Copilot** (our support assistant product) and Geeta's ticket:

```plaintext
Hi, I ordered the AirPure 300 air purifier (order #A-55821) on March 3rd.
It arrived yesterday but the fan makes a loud rattling noise. This is the
second time this happens!! I want a replacement, not a refund.
- Geeta
```

## Part 1: Every way to call a model on Azure

You can call a model in several ways, but all of them send the same kind of request. This part helps you pick one and sign in.

**In plain English:** whatever you use, the same thing happens. Your code sends one HTTPS `POST` to your Foundry resource. It has a token and a JSON body that names a deployment. SDKs and frameworks only write that request for you.

This is how every option ends as that one request:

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
| **REST with curl** | Raw HTTPS `POST` to `/openai/v1/...` | Finding bugs, learning, scripts. Proving "it's not the SDK" | You write retries, stream reading and types yourself |
| **OpenAI Python SDK** on the Azure v1 endpoint | Standard `OpenAI()` client with `base_url` pointing at your resource | Most Python apps, notebooks, FastAPI services | Pass your **deployment** name as `model` |
| **OpenAI JavaScript / TypeScript SDK** | Same `OpenAI` client in Node or the browser backend | Node services, Next.js API routes | Never call from the browser with a key. Keep calls on the server. |
| **OpenAI .NET SDK** (`OpenAI` package) | `ChatClient` / `ResponsesClient` with the v1 endpoint and a bearer token policy | ASP.NET Core, Azure Functions in C# | Package names and preview flags change. Fix (pin) your versions. |
| **Foundry Models endpoint** (non-OpenAI models) | Azure sells some models from the Foundry catalogue (Llama, Mistral, DeepSeek, Phi and others). You call them on your Foundry resource, through an endpoint that works like OpenAI's. | Changing to non-OpenAI models with almost the same code | Not every model supports every feature (tools, JSON schema, images). Check the model card. |
| **Azure AI Inference SDK** (`azure-ai-inference`) | Microsoft's beta client that works with any model, from earlier Foundry samples | Nothing new. Only for moving old code away from it | **Retired.** Learn gave its retirement date as 26 August 2026 (one migration page said 30 May 2026). Both dates have now passed. Move to the OpenAI SDK on the `/openai/v1/` endpoint |
| **Microsoft Agent Framework / Semantic Kernel** | A higher layer that manages the steps and calls the same API for you | Agents, tools, workflows with many steps ([Chapter 4](#azure-agents)) | You still need to understand this page to find their bugs |
| **LangChain / LlamaIndex** | Frameworks from other companies, with Azure OpenAI connectors | Teams that already use them a lot | One more layer on top. Versions change fast. |

**How to choose:**

- Start with the **OpenAI SDK on the v1 endpoint** in your main language.
- The v1 API (`https://<resource>.openai.azure.com/openai/v1/`) needs **no `api-version` parameter**.
- It works with the standard `OpenAI()` client, not the older `AzureOpenAI()` client. Entra tokens refresh automatically.
- An old sample may pass `api_version="2024-..."` to `AzureOpenAI()`. That sample is older than v1. Use the shape below in its place.
- Add Agent Framework or Semantic Kernel only when you need agents or many-step workflows.
- When something fails for no clear reason, use curl. It removes every layer between you and what really happens.

> **Watch out!** Azure OpenAI **"On Your Data"** was **retired on 14 October 2026**. It was the old `data_sources` extension that added Azure AI Search to chat calls. If you find it in an old sample, do not copy it. Build the search step yourself ([Chapter 3](#azure-rag-search)) or use Foundry IQ knowledge bases.

> **Watch out!** The older **Assistants API** is **retired**. The **Responses API** and **Foundry Agent Service** replace it. Microsoft Learn has a guide for moving your code. If an old sample creates "assistants", "threads" and "runs", do not copy it.

> **Boundary check:** "OpenAI-compatible" means the request has the same shape. It does not mean the features or behaviour are the same. A new deployment name is a **model change**. So you need to run the eval suite (quality tests), not only a successful build.

**Edge cases and exceptions:**

- **A base URL without `/openai/v1/`.** The SDK builds the wrong path. You get 404 errors that look like a missing deployment. Copy the base URL exactly, including the last slash.
- **Catalogue models behind the same endpoint.** A Llama or Mistral deployment may reject `json_schema`, tools or images that an OpenAI deployment accepts. Test the features on each deployment.

> **Mini-challenge:** a team member copies a sample that passes `model="gpt-5.6"`. AirPure's deployment of that model is called `chat-main`. What comes back?

<details><summary>Answer</summary>

A **404** with `DeploymentNotFound`. On Azure, `model` is the **deployment** name. The family name means nothing to the router. curl shows this clearly in one line. That is why it is the first tool for finding bugs.

</details>

### The raw request, with curl

Remove every SDK, and this is all that happens:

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

> **Try this yourself:** run that curl. Then add `-i` to see the response **headers**. Look for `x-request-id` (or `apim-request-id`), `x-ratelimit-remaining-tokens` and `x-ratelimit-remaining-requests`. These headers are free monitoring data that you are probably not using.

### Authentication options

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Entra ID, your user** | `DefaultAzureCredential` finds your `az login` | Development on your own machine | Needs the **Cognitive Services OpenAI User** role |
| **Entra ID, managed identity** | The same code finds the app's managed identity in Azure | Every production app | A new role can take minutes to start working |
| **Entra ID, service principal / workload identity** | A federated identity (trusted without a stored password) for CI or Kubernetes | Pipelines, AKS | Prefer federation to client secrets |
| **API key** | `api-key` header (or `api_key=` in the SDK) | Quick demos where Entra is not possible | Keys can leak. They never expire on their own. They do not record which user called. If you must use one, store it in Key Vault. |

**The everyday example:** compare a staff badge with a door code that everyone shares. The badge says who you are. It can be switched off for one person, and it expires. The door code works for anyone who heard it, until someone remembers to change it.

"Can't we take the key for now?" asks a second developer. "It's only one line."

"And when it leaks, who used it?" you ask.

"The key doesn't tell us," they say. "And it never expires on its own." So the shared door code stays out of AirPure's code.

You set up the keyless pattern in [Chapter 2](#azure-workbench). Use it everywhere:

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

- **`DefaultAzureCredential` picks the wrong identity.** On your machine it may find environment variables, or a sign-in for another tenant, before your `az login`. In production, use the specific managed identity credential. Then a wrong setup fails clearly.
- **A role given one minute ago.** You still get 401 or 403 while Azure spreads the change. Wait. Do not "fix" it by changing to a key.

## Part 2: Chat Completions vs the Responses API

Azure has two main formats for creating text. The big difference is who keeps the conversation history.

**In plain English:** with Chat Completions, you send the whole conversation every time. The Responses API can remember earlier turns for you. It returns typed items (text, tool calls, reasoning) and can run built-in tools.

> **Aha!** **Chat Completions** is like a **phone call with no memory**. On every call, you read the whole conversation again from the start. The **Responses API** is like a **case file at a help desk**. You give the case number (`previous_response_id`). The desk remembers the rest, including any tools it used.

| | **Chat Completions** | **Responses API** |
|---|---|---|
| Endpoint | `POST /openai/v1/chat/completions` | `POST /openai/v1/responses` |
| Input | `messages`: a list of `{role, content}` | `input`: a string or a list of items, plus `instructions` |
| State | Stateless: you send the history again every time | The server can keep the state, with `previous_response_id` (and `store`) |
| Output shape | `choices[0].message` | `output`: a list of typed items (messages, tool calls, reasoning). There is an `output_text` helper |
| Tools | Your own functions. The newest reasoning models limit or reject `tools` here (see Part 3) | Your own functions plus built-in tools, such as file search, code interpreter and MCP. What is available depends on the model and region. |
| Reasoning models | Works, but reasoning is not kept between turns | Made for them: reasoning items can pass from one turn to the next |
| Structured output | `response_format` | `text.format` |
| Length cap | `max_completion_tokens` (older: `max_tokens`) | `max_output_tokens` |
| Streaming | Chunks with `delta` | Typed events, such as `response.output_text.delta` |
| Best for | Simple calls with no state, existing code, widest support for non-OpenAI models | New apps, assistants with many turns, tool use, reasoning models |

**How to choose:**

- For **new** work with OpenAI models on Azure, use the **Responses API**.
- Microsoft's own advice is: "for Azure OpenAI models we recommend using the Responses API".
- On some GPT-6 models, it is the only way to call tools.
- Chat Completions is still supported. It is still the right choice when:
  - you need it to work with the most models (many catalogue models only support the chat format);
  - you already have working code;
  - you want to manage all the state yourself.

### The same call, side by side

This is the AirPure summary call in both styles:

```python
# Shape only: check names against the SDK version you install.
TICKET = "Hi, I ordered the AirPure 300 air purifier (order #A-55821)... I want a replacement, not a refund. - Geeta"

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

With Chat Completions, **you** send the history again. With Responses, you can link each call to the one before:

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

> **Watch out!** `previous_response_id` does not make the conversation **free**. The earlier turns still count as **input tokens** on every call. The server only sends them again for you. Long chats still need to be summarised ([Tokens and cost engineering](#azure-tokens-cost)).

Here is the same two-turn conversation in both styles. In both, you pay for the earlier turns as input:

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

**A worked example, with illustrative numbers:** a three-turn chat about Geeta's ticket. The system prompt plus the ticket is 450 tokens.

| Turn | New text | Input tokens billed | Output |
|---|---|---|---|
| 1 | Instructions and ticket | 450 | 60 |
| 2 | A 20-token question | 450 + 60 + 20 = 530 | 10 |
| 3 | A 25-token question | 530 + 10 + 25 = 565 | 40 |

That is **1,545** input tokens on either API (before any prompt-cache discount).

"But the server remembers the first question," says Kavya. "Why do we pay for it again?"

"Because the model reads it again," you say. `previous_response_id` saves network traffic and record keeping. It does not save tokens.

> **Watch out!** When the server keeps the state, the service **stores** your responses. At the time of writing, it keeps them for 30 days by default. Check the current period and your privacy agreement.
>
> - If your data rules say "store nothing", set `store=False` and manage the history yourself. Reasoning items then come back with `encrypted_content`, so you can send them back.
> - Very long chains can be made smaller with the Responses **compaction** feature (shape only — check the current docs).

> **Boundary check:** a response chain lives only as long as the stored responses. It breaks if you use `store=False`, if the storage period ends, or if someone asks to delete the data. Keep your own copy of anything you must be able to build again.

**Edge cases and exceptions:**

- **`instructions` do not carry over.** With `previous_response_id`, the `instructions` from the earlier call are not used again. OpenAI's API reference says so; check the current Azure docs. Send them on every call, as the tool loop in Part 7 does.
- **Branches.** Two follow-up calls from the same response id make two branches. This is fine for "regenerate". It is confusing if your UI expects one line of history. Store which id each turn continued from.

> **Mini-challenge:** Kavya's team has a "store nothing" rule. They set `store=False` but still link calls with `previous_response_id`. What happens on turn 2?

<details><summary>Answer</summary>

It fails. The service kept nothing to find, so the call returns an error (check the current docs for the exact code). With `store=False`, you send the history yourself as input items. Pass the reasoning items back with their `encrypted_content`.

</details>

## Part 3: The request payload, field by field

"Must I know all of these?" asks a second developer, and scrolls down the table.

"No," you say. "Save a link to it. Start with three: the deployment, the messages and a length cap."

**In plain English:** the request body is a list of settings. A few fields are essential (`model`, the messages, a length cap). The others control randomness, format, tools and streaming. Each model family accepts a different set of them.

**Key to the table:** CC = the Chat Completions name. R = the Responses name. **Reasoning** = whether reasoning models accept the field. These are the GPT-5.x and GPT-6.x families. The older o-series retired on 2026-11-19. Support is different for each model, so always check the model's page.

| Field | What it does | Typical value | Reasoning models |
|---|---|---|---|
| `model` | **Your deployment name**, not the model's family name | `"chat-main"` | Yes |
| `messages` (CC) / `input` (R) | The conversation. Roles: `system`, `developer`, `user`, `assistant`, `tool` | List of messages | Yes (on many, use `developer` in place of `system`) |
| `instructions` (R) | The system/developer instructions as a separate field | `"You are AirPure's assistant..."` | Yes |
| `temperature` | Randomness, 0 to 2. Low = same answers each time. High = creative | `0` to `0.3` to pull out facts, `0.7` to draft text | **Not supported** on GPT-5.x. Some GPT-6 models accept it (Learn does not agree with itself, so test yours) |
| `top_p` | Nucleus sampling: only use the most likely tokens whose probabilities add up to `p`. Change this **or** temperature, not both | `1` (default) | **Not supported** on GPT-5.x. Some GPT-6 models accept it (as above) |
| `max_tokens` (CC, older) | Cap on output tokens | `300` | **Not supported**: use `max_completion_tokens` |
| `max_completion_tokens` (CC) / `max_output_tokens` (R) | Cap on output tokens **including hidden reasoning tokens** | `300` for a form; much more for reasoning | Yes, and it must leave room for reasoning |
| `stop` | A few text strings. The model stops writing when it produces one | `["\n\nCustomer:"]` | Often not supported |
| `seed` | Tries to repeat results: same seed + same inputs → usually the same output | `42` | Varies |
| `n` | Number of different answers in one call | `1` | Often not supported. You pay for every extra `n` |
| `presence_penalty` | Pushes the model a little towards **new topics** (−2 to 2) | `0` | **Not supported** |
| `frequency_penalty` | Makes it less likely to **repeat the same words** (−2 to 2) | `0` to `0.5` | **Not supported** |
| `logit_bias` | Makes chosen token ids more or less likely (−100 to 100) | `{"1734": -100}` to ban a token | **Not supported** |
| `logprobs` / `top_logprobs` | Return the probability of each output token (and the other top choices) | `true`, `3` | **Not supported** on GPT-5.x. `logprobs` may work on some GPT-6 models (check) |
| `response_format` (CC) / `text.format` (R) | `text`, `json_object` (valid JSON, any shape) or `json_schema` with `strict: true` (exact shape) | `json_schema` + strict | Yes |
| `tools` | Functions (and, in R, built-in tools) that the model may call | List of tool definitions | Yes on R. On CC, some newer models reject it (see below) |
| `tool_choice` | `auto`, `none`, `required`, or force one named tool | `"auto"` | Yes |
| `parallel_tool_calls` | Let the model ask for several tool calls in one turn | `true` / `false` | Varies |
| `stream` | Send the answer in pieces while it is being written | `true` for UIs | Yes |
| `stream_options.include_usage` (CC) | Add a last chunk with token counts when streaming | `{"include_usage": true}` | Yes |
| `reasoning_effort` (CC) / `reasoning.effort` (R) | How hard a reasoning model thinks: `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`. It depends on the model (see below) | `"low"` for simple jobs | **Only** reasoning models |
| `verbosity` | How long and detailed the visible answer is: `low`, `medium` or `high` | `"low"` for forms | Reasoning models that support it |
| `user` / `safety_identifier` | A fixed id for the end user that is **not personal data**, used to watch for misuse. Newer OpenAI SDKs use `safety_identifier`. It is not confirmed that Azure supports that name, so check the current docs | A hashed (scrambled) user id | Yes |
| `store` | Whether the service keeps the response (R; also some CC features) | `false` if you must store nothing | Yes |
| `metadata` | Your own key-value tags on the request | `{"run_id": "r-123", "tenant": "airpure"}` | Yes |
| `previous_response_id` (R) | Continue from an earlier response | `"resp_abc..."` | Yes |

> **Aha!** Think of `temperature` as the **creativity dial** and `top_p` as the **guest list**. Temperature changes how adventurous the model is when it picks the next word. top_p decides which words are even allowed to be picked. If you change both together, you will never know which one fixed the problem.

> **Watch out!** This is the most common bug with reasoning models. You set `max_completion_tokens=200`. The model uses all 200 on **hidden reasoning**. You get an **empty answer** with `finish_reason: "length"`. Reasoning models need a much bigger limit, or a lower `reasoning_effort`.

**A worked example, with illustrative numbers:** the ticket form needs about 80 visible tokens. On a GPT-5.x deployment at `reasoning_effort: "low"`, the model may first use a few hundred hidden tokens.

- A cap of 200 risks an empty answer.
- A cap of 1,500 costs nothing extra if unused, because you pay for tokens produced, not for the cap.
- But the cap does count towards rate-limit estimates (see Part 9).

> **Boundary check:** `temperature: 0` and a `seed` make output **more** likely to repeat, but not always the same. Changes on the server side (watch `system_fingerprint`) can still change a token. So your tests must accept small differences.

> **Mini-challenge:** the team moves the extraction request below to a GPT-5.x deployment with no changes. What happens, and what else must change?

<details><summary>Answer</summary>

An **HTTP 400** error: GPT-5.x rejects `temperature`. Remove it. Also raise `max_completion_tokens` from 400, because hidden reasoning now uses the same limit. Keep a list of allowed settings for each deployment. Then shared request code never sends a field that a model refuses.

</details>

### Reasoning-model rules, as of December 2026

These rules come from Microsoft Learn's page on reasoning models. They change with almost every model release. Use them as a list to check, not as a promise.

| Rule | Detail |
|---|---|
| **Effort values depend on the model** | `max`: GPT-6 and GPT-5.6, Responses only. `xhigh`: GPT-6, GPT-5.6, GPT-5.5, GPT-5.4. `minimal`: original GPT-5 models only. `none`: rejected by `gpt-6-astra`, `gpt-6.1-sol` and the `gpt-6.2` models |
| **Defaults differ** | `gpt-5.1` defaults to `none` (no reasoning), so pass an effort level if you want it to think. GPT-6 models don't default to `none` |
| **Unsupported parameters** | On GPT-5.x: `temperature`, `top_p`, `presence_penalty`, `frequency_penalty`, `logprobs`, `top_logprobs`, `logit_bias` and `max_tokens`. Learn's GPT-6 table ticks `temperature`, `top_p` and `logprobs`, but its prose says only GPT-6 Astra supports them, so test the exact model |
| **Tools on Chat Completions** | `gpt-6-astra`, `gpt-6.1-sol` and `gpt-6.2-*` **fail whenever `tools` is sent** on Chat Completions. GPT-5.6 accepts tools there when `reasoning_effort` is `none` or not sent. `gpt-6-sol`, `gpt-6-luna` and `gpt-6.1-terra` accept them only with `none`. Use the **Responses API** for tool calling |
| **Length cap** | `max_completion_tokens` (CC) or `max_output_tokens` (R). Reasoning tokens count towards it and are billed as output |
| **Roles** | A `developer` message is treated as a `system` message. Send one or the other, not both |
| **Raw reasoning** | You can ask for reasoning **summaries**; extracting the raw reasoning is prohibited |

> **Interview tip:** "Which parameters does a reasoning model accept?" No longer has one fixed answer. A strong answer is: "It depends on the model and the API. So we fix (pin) model versions and test each parameter in the eval suite. We use the Responses API for anything with tools."

### A full request, cleanly laid out

Here is the AirPure extraction request as raw JSON (Chat Completions, strict structured output). Look for Geeta: she is in one place only.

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
      "content": "Hi, I ordered the AirPure 300 air purifier (order #A-55821) on March 3rd. It arrived yesterday but the fan makes a loud rattling noise. This is the second time this happens!! I want a replacement, not a refund. - Geeta"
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

"Where is Geeta in all this?" asks Kavya.

"Only in the user message," you say. "For the next customer, that text changes, and so does the user id. The rules above it stay the same."

What each part does for you:

| Part | Why it is there |
|---|---|
| `model: "chat-main"` | The deployment. It decides the model **and** the quota (usage limit pool) you are billed from |
| System message | Fixed rules. Keep it **exactly the same** across calls so prompt caching can work ([Tokens and cost engineering](#azure-tokens-cost)) |
| User message | The part that changes, placed **last** |
| `temperature: 0` | Pulling out facts needs the same answer every time, not creativity |
| `max_completion_tokens: 400` | An upper limit, so a very long answer cannot waste money |
| `seed` | Helps you repeat a result when finding bugs (it tries, with no guarantee) |
| `strict: true` schema | The model **must** return exactly this shape: no missing keys, no extra keys, only values from the lists |
| `user` | A made-up id for watching misuse, never an email or a name |
| `metadata` | Links the call to your run logs |

## Part 4: The response, opened up

"I only want the text," says a second developer. "One line of code, and I'm finished."

"That one line gave Pankaj half a sentence," you say.

> [!IMPORTANT]
> A successful HTTP status does not mean the answer is complete. Check `finish_reason` on every response.

Here is a typical response to that request, from Azure:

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

(Your exact `model` string, filter categories and numbers will be different. This is an illustrative response, not a real record.)

**In plain English:** the response is the answer plus a receipt. The receipt says why the model stopped, what was filtered and which model version answered. It also says exactly how many tokens you are paying for.

### Every field, and what to do with it

| Field | What it tells you | What your code should do |
|---|---|---|
| `id` | A unique id for this completion | Log it with your run id. Give it in support tickets to Microsoft |
| `model` | The **real model version** that answered (not your deployment name) | Log it. If behaviour changes suddenly, check this first |
| `system_fingerprint` | A code for the server setup | Log it. If outputs change with the same `seed`, compare these codes |
| `prompt_filter_results` | Azure's safety check on **your input**, per category | Usually log only the categories that were triggered, never the content |
| `choices[]` | One entry per `n` | Almost always use `choices[0]` |
| `message.content` | The answer text (here, a JSON string) | Parse it (read it into data). Check it. Never trust it without checking ([Chapter 6](#azure-production)) |
| `message.refusal` | Set when the model refuses under structured output | Treat it as a clear "can't do", with a reason code |
| `message.tool_calls` | The model wants you to run functions | Run them (safely) and send back the results. See Part 7 |
| `finish_reason` | **Why the model stopped** | Choose what to do based on it, every time (next section) |
| `content_filter_results` | Azure's safety check on **the output** | If filtered, treat it as its own kind of result |
| `usage.prompt_tokens` | Input tokens billed | Log it. Send it to your cost dashboard |
| `usage.prompt_tokens_details.cached_tokens` | How many input tokens were found in the prompt cache (stored earlier text, billed cheaper) | Log it. If it is always 0 on prompts over 1,024 tokens, the start of your prompt keeps changing |
| `cache_write_tokens` (GPT-5.6 and later. Its exact place in `usage` is shape only — check the current docs) | How many tokens were **written** to the cache. This can cost money | Log it next to `cached_tokens`. Writing without any later reading is only cost |
| `usage.completion_tokens` | Output tokens billed, **including** hidden reasoning | Log it |
| `usage.completion_tokens_details.reasoning_tokens` | Hidden "thinking" tokens inside `completion_tokens` | Log it. If large, think about a lower `reasoning_effort` |

In the **Responses API** the same information has a different shape:

- `output` is a list of items (`message`, `function_call`, `reasoning`).
- `status` replaces some `finish_reason` cases: `completed`, `incomplete` with `incomplete_details.reason`, or `failed`.
- Usage is in `usage.input_tokens`, `usage.output_tokens`, `usage.input_tokens_details.cached_tokens` and `usage.output_tokens_details.reasoning_tokens`.

A Responses call can also return HTTP 200 with `status: "incomplete"`. A streamed call can send an `error` event after a 200. So check `status`, not only the HTTP code. For example, Pankaj's half sentence would arrive here with a 200 and the status `incomplete`.

### Prompt caching: what the usage fields tell you

Prompt caching is on by default for supported models. It works only when the prompt is **at least 1,024 tokens**. Also, its **first 1,024 tokens must be the same** as in a recent call. Caches are never shared between subscriptions. The behaviour depends on the model generation:

| | GPT-5.5 and earlier | GPT-5.6 and later |
|---|---|---|
| **Hits reported in** | `cached_tokens` (CC: `prompt_tokens_details`. R: `input_tokens_details`) | The same, plus `cache_write_tokens` for writes |
| **Step size** | After the first 1,024 tokens, hits come in steps of 128 tokens | No rounding to 128 tokens |
| **Control** | Automatic. `prompt_cache_key` is a hint for choosing the server. `prompt_cache_retention` is `in_memory` or `24h` on supported models | You can add **explicit breakpoints** (marks that say where to cache): `prompt_cache_breakpoint: {"mode": "explicit"}` on a content block. There is also `prompt_cache_options` with `mode` (`implicit` by default, or `explicit`) and `ttl` (time to live: `30m` by default, or `12h` on Responses only) |
| **Cost of writes** | Not reported | Cache writes can be charged on Standard deployments |

> **Watch out!** If you send the breakpoint fields to an older model, you get an **HTTP 400**. Put caching options in a setting for each deployment. Do not write them into shared request code. The exact place of each field is shape only — check the current docs. [Tokens and cost engineering](#azure-tokens-cost) shows how to arrange prompts so the cache really works.

"Nothing cached," Kavya reads in the usage note of Geeta's ticket. "Is the cache broken?"

"No," you say. "Only 412 tokens went in. The cache needs at least 1,024."

**A worked example, with illustrative numbers:** Geeta's usage note says 412 in, 71 out, 483 total. Now give AirPure a fixed system prompt of 1,300 tokens and send two tickets one minute apart.

- On a GPT-5.5-or-earlier model, the second call can report `cached_tokens: 1280`.
- That is the first 1,024 tokens plus two full steps of 128 tokens.
- The last 20 tokens of the fixed start do not fill a step, so you pay the normal price for them.
- On GPT-5.6 and later there is no rounding to 128 tokens.

> **Boundary check:** the usage note tells you what happened on **this** call: complete or cut off, filtered or not, and what it cost. It does not say whether the answer is **true**. A `stop` with every filter `safe` can still have a wrong order number.

**Edge cases and exceptions:**

- **The `model` string changes suddenly.** A deployment set to auto-update moves to a new model version. The first sign is a new `model` value. For example, the drafts suddenly sound different, and nobody at AirPure has changed a line. Fix (pin) the version for anything protected by an eval gate (a quality check before release). Send an alert when it changes.
- **A refusal ends in `stop`.** With structured output, a refusal arrives with `finish_reason: "stop"` and `message.refusal` set. That is why `read_slip` checks it first.

> **Mini-challenge:** AirPure's system prompt is 3,000 tokens and never changes. But `cached_tokens` is always 0. The prompt starts with `Current time: 2026-12-14 11:20:07`. Why?

<details><summary>Answer</summary>

The cache needs the first 1,024 tokens to be **exactly the same**. The time changes on every call, so even the first tokens never match. Move changing values (time, ticket id, customer name) to the end, after the fixed rules.

</details>

### Reading the slip: handling every `finish_reason`

> **Aha!** `finish_reason` is the pen friend telling you **why they stopped writing**. "I finished" (`stop`). "I ran out of paper" (`length`). "I need you to look something up" (`tool_calls`). "The inspector took the letter" (`content_filter`). Each one needs a different action.

| `finish_reason` | Meaning | The right reaction |
|---|---|---|
| `stop` | The model finished normally (or reached a stop sequence) | Check the answer and use it |
| `length` | Reached `max_completion_tokens` or the context limit. **The answer is cut off** | Do not parse half a JSON. Save a reason code. Raise the cap, make the input shorter or lower the reasoning effort |
| `tool_calls` | The model wants to call one or more tools | Run them under your rules, add the results, call again |
| `content_filter` | Azure's content filter removed or blocked output | Return a safe backup reply. Log the category, not the text |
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

> **Watch out!** If the **prompt** itself triggers the content filter, you get no `finish_reason` at all. You get an **HTTP 400** error with an error code such as `content_filter`. Handle it in your error code, not in your answer code (Part 10).

> **Try this yourself:** send Geeta's ticket with `max_completion_tokens=5`. Watch `finish_reason` become `length`. See what `json.loads` does with half a JSON. After this, you will never forget to check it.

## Part 5: Streaming, so users see words immediately

**Streaming** sends the reply in small pieces as the model writes it. Users see words sooner, although the total time stays the same.

Waiting eight seconds for a full reply feels broken. Seeing the first words in half a second feels very fast.

> **Aha!** Streaming is like a **waiter who brings each dish when it is ready**. He does not wait until the dessert is ready too. The meal does not arrive faster in total, but nobody sits at an empty table.

Streaming uses **server-sent events (SSE)**:

- the HTTP response stays open;
- the server sends small `data:` lines;
- each line is a JSON **chunk** with a `delta` (the new piece);
- the stream ends with `data: [DONE]`.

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

> **Watch out!** On Azure, some chunks arrive with an **empty `choices` list**. Examples are content filter notes or the last usage chunk. Code that reads `chunk.choices[0]` without checking will crash on the first chunk. Always check.

**A worked example:** the log line in Part 11 shows time to first token 410 ms and total 2,340 ms. Without streaming, Pankaj watches a loading spinner for 2.3 seconds. With streaming, words appear in 0.4 seconds.

"Did you make it faster?" asks Pankaj.

"No," you say. "It takes just as long, and it costs the same. But now you can read while you wait."

### Assembling streamed tool calls

When the model streams a tool call, the **arguments arrive in small pieces**. It is like a jigsaw puzzle that arrives one piece at a time. You join the pieces by `index`:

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

The Responses API streams **typed events**, which are easier to handle:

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

Your backend passes the stream on to the browser. In **FastAPI**:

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

> **Watch out!** Proxies and gateways often **buffer** responses (hold them until complete). This turns your stream into one big block at the end, with no error. Check API Management, Front Door and any reverse proxy for response buffering settings. On long streams, send a small "still alive" comment line (`: ping`) every 15 seconds or so.

| Streaming option | Best for | Watch out |
|---|---|---|
| **No streaming** | Back-end jobs, extraction, batch | Users wait for the whole answer |
| **Stream text** | Chat replies, drafts | You cannot check the full answer until it is complete |
| **Stream structured fields** | Forms that fill in while you watch | Half a JSON is not valid JSON. Show each field only when it is complete |
| **Responses typed events** | Rich UIs that show tool and reasoning progress | More event types to handle |

> **Boundary check:** streaming changes when the user sees words. It does not change how long writing takes or what it costs. Also, you show text before you can check it. So never stream anything that your code must check first, such as the support form.

**Edge cases and exceptions:**

- **Filtering in the middle of a stream.** Content filtering runs on streams too. So a stream can end with `content_filter` after words were already shown. The UI needs a "this reply was withdrawn" state. Check the current docs for how your filter mode marks chunks.
- **The tab closes.** If your server keeps reading from the model, writing and billing continue for a reader who has left. Pass the request's cancellation token (a stop signal) to the model call, as the ASP.NET Core code does. To learn about SSE and WebSockets, see [System Design Q7](#sd-interview-tier1/h-q7-websockets-vs-server-sent-events-vs-long-polling-which-would-you-use-for-live-features).

> **Mini-challenge:** a team member deletes `CancellationToken ct` from the ASP.NET Core code "to make it simpler". Every day, 200 agents open a draft and close the tab after the first line. What changes on the bill?

<details><summary>Answer</summary>

Now each unused draft is written to the end. So you pay full output tokens for 200 replies that nobody reads. Nothing visibly breaks, so code review does not catch it. Keep the token. Add a test that cancels in the middle of a stream.

</details>

## Part 6: Structured outputs, end to end

**Structured output** means the reply follows a shape that you define. Your code can then read it safely.

In [Chapter 1](#azure-how-ai-thinks) you learned about structured output. Here is the full production method. Define the shape once in **Pydantic** (a Python library for data shapes). Let the SDK turn it into a strict JSON schema. You get typed objects back.

**The everyday example:** a paper form with boxes, not an empty sheet. The boxes force the shape of the answer. They do not make the answer true.

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Plain text** | Ask politely for a format | Free-text replies | Reading it breaks the first time the model adds extra chat |
| **JSON mode** (`json_object`) | Promises valid JSON, not your shape | Quick tests | Keys may be missing or extra. You must write "JSON" in the prompt |
| **Structured outputs** (`json_schema`, `strict: true`) | The model is forced to follow your exact schema | Any data your code reads | See the schema rules below |
| **Tool calling with strict schemas** | The model fills function arguments. Set `"strict": true` on the function definition | When the model must decide **whether** to call something | The same schema rules apply to arguments. It does not work with parallel tool calls, so set `parallel_tool_calls: false` |

**Where the schema goes:**

- Chat Completions uses `response_format: {"type": "json_schema", "json_schema": {"name", "strict": true, "schema"}}`.
- The Responses API uses `text.format`. Here `type`, `name`, `schema` and `strict` sit side by side (not inside `json_schema`).

| Strict-schema rule | Detail |
|---|---|
| **Every field required** | List every property in `required`. To make a field optional, allow null, such as `["string", "null"]` |
| **No extra keys** | `additionalProperties: false` on **every** object |
| **Root** | Must be an object, not `anyOf` |
| **Size** | Up to 100 object properties in total and 5 levels of nesting |
| **Keywords not supported** | Strings: `minLength`, `maxLength`, `pattern`, `format`. Numbers: `minimum`, `maximum`, `multipleOf`. Objects: `patternProperties`. Arrays: `minItems`, `maxItems`, `uniqueItems`. Check these in your own code |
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

> **Aha!** Strict structured output removes **shape** errors, not **truth** errors. The model can still fill `order_number` with a well-formed number that is not in the ticket. That is why [Chapter 6](#azure-production) checks every value against the source.

**A worked example:** send Geeta's ticket with the order number removed. The schema allows `["string", "null"]` and the rules say "use null". So `order_number` comes back `null`. If you make it plain `"string"`, strict mode must produce *some* string. The easiest string to produce is a believable fake.

> **Boundary check:** a schema is an agreement with every program that reads the data. A new enum value (allowed value), such as `warranty_claim`, breaks code that only expects the old list. So give the schema version numbers, like an API.

**Edge cases and exceptions:**

- **A cut-off beats strict mode.** A `length` stop in the middle of an object gives invalid JSON, even in strict mode. Check `finish_reason` before you parse.
- **The first call with a new schema** can be slower while the service prepares it (check the current docs). Make that first call during deployment, not on a customer's ticket.

> **Mini-challenge:** someone adds `"pattern": "^A-\\d{5}$"` to `order_number` in the strict schema. What happens?

<details><summary>Answer</summary>

The request is rejected, because strict mode does not support `pattern`. Remove it. Check the format in code after parsing. Then check the value against the ticket text.

</details>

## Part 7: The tool-calling round trip

Tools let the model **ask your code** to do something, such as find an order or check a warranty. The model never runs anything itself. It writes a request. You decide whether to do it.

**The everyday example:** doctors visiting a hospital ward. The doctor writes instructions on the patient's chart. The nurse does them and writes down the results. On the next visit, the doctor reads the chart and decides again. Nothing happens to the patient unless a nurse does it.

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

That loop has three hidden rules:

1. **Add the assistant message** with `tool_calls` to the history before the tool results. If not, the API rejects the next call.
2. **Every `tool_call_id` needs a matching `tool` message.** With `parallel_tool_calls`, there are several.
3. **The customer id comes from the signed-in session**, never from the model (`customer_id=session.customer_id`). [Chapter 4](#azure-agents) explains why.

> **Watch out!** That loop uses Chat Completions. It works on many models, but not all. As of December 2026:
>
> - `gpt-6-astra`, `gpt-6.1-sol` and the `gpt-6.2` models reject any Chat Completions request that includes `tools`;
> - other GPT-6 models accept tools there only with `reasoning_effort: "none"`, and GPT-5.6 also when you don't send it.
>
> Microsoft recommends the **Responses API** for tool calling.

Here is the same round trip on the Responses API. Tool calls arrive as `function_call` items in `output`. You answer each one with a `function_call_output` item:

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
| `"none"` | The model can see tools but cannot call them | You want a final answer now |
| `"required"` | Must call at least one tool | The answer is useless without data |
| `{"type": "function", "function": {"name": "lookup_order"}}` | Must call this tool | A fixed step in a workflow |

> **Watch out!** Tool definitions count as **input tokens** on every call. Twenty tools with long descriptions can add thousands of tokens per request without you noticing. Hide tools that are not needed.

**A worked example, with illustrative numbers:** call 1 has 600 input tokens. About 150 of them are the tool definition. The model replies with a tool call of 25 tokens.

`lookup_order` returns 60 tokens of JSON. So call 2 has 600 + 25 + 60 = **685** input tokens. Every round adds its request and its result to the next call.

> **Boundary check:** the round limit stops endless loops. It does not make the last answer useful. If round 3 still asks for a tool, `choice.message.content` is `None`. Treat this as its own result (`TOOL_LIMIT`), not as an empty reply. For stronger protection, see [Loop guards, the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers).

**Edge cases and exceptions:**

- **Bad arguments.** Without strict mode, `json.loads` can fail on the arguments. Do not let the loop crash. Answer that `tool_call_id` with an error result that the model can read.
- **One of two parallel calls fails.** Every `tool_call_id` still needs a `tool` message. Send the failure as data.

> **Mini-challenge:** someone changes `tool_choice="auto"` to `"required"` in the Chat Completions loop "so it always checks the order". What happens to Geeta's ticket?

<details><summary>Answer</summary>

Now every call must call a tool, so the model can never give a final answer. The loop uses all three rounds and prints `None`. Use `required` (or a named tool) on the first round only. Then change back to `auto`.

</details>

## Part 8: Multimodal payloads, images in the request

A request can carry images as well as text. This part shows the ways to send a picture and what to watch out for.

Customers send photos. The `content` of a message can be a **list of parts**: text and images.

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
| **Public or SAS URL** | `image_url.url = "https://..."` (a SAS URL is a temporary link to a file in Azure Storage) | Large images already in Blob Storage | The service must be able to open the URL. SAS tokens must not expire during the request. Do not let SAS links get into logs |
| **Base64 data URL** | `data:image/jpeg;base64,...` (the image written as text) | Uploads straight from your app | The request gets about a third bigger |
| **`detail: "low"`** | Small, fixed token cost | Questions like "Is there a crack?" | Small text cannot be read |
| **`detail: "high"`** | The image is cut into tiles (small squares). Cost grows with size | Reading labels and serial numbers | Many more input tokens ([Tokens and cost engineering](#azure-tokens-cost)) |
| **`detail: "auto"`** | The service chooses | Default setting | You cannot predict the cost |

In the Responses API, the parts are `{"type": "input_text", ...}` and `{"type": "input_image", "image_url": ...}`. [Chapter 5](#azure-beyond-text) explains images, speech and documents in detail.

**A worked example:** a 3 MB photo of Geeta's purifier becomes about 4 MB as base64, because this adds about a third. Instead, upload it to Blob Storage once and pass a short-lived SAS URL. The request stays small.

> **Boundary check:** `detail: "low"` is cheap because the model sees a small version of the image. It cannot read a serial number, and no prompt will change that. For exact characters, use OCR (reading text from images) ([Chapter 5](#azure-beyond-text)).

**Edge cases and exceptions:**

- **Hidden data in photos.** Phone photos can carry the GPS location in EXIF data (details stored inside the file). Remove it before you store or send the photo.
- **A URL the service cannot open.** A storage account may be locked to your private network. Then the model service may not be able to open the SAS link. Send base64, or check the current docs for your network setup.

> **Mini-challenge:** Pankaj asks the vision deployment to read the serial number from a sticker photo, sent with `detail: "low"`. He gets `AP300-2026-0047119`. The sticker says `...0047719`. What do you change?

<details><summary>Answer</summary>

Do not ask a language model for exact characters. `detail: "high"` would help it see better, but it still would not be exact. Read the sticker with OCR. Check the format with a regex (text pattern). Then look up the serial number in the product registry ([Chapter 5](#azure-beyond-text) builds it).

</details>

## Part 9: Async, concurrency, batch and realtime

Real systems handle many requests, and not all of them are urgent. This part compares the ways to run calls.

### Async and concurrency

Support tickets do not arrive one at a time. Use the **async client** (it waits for many calls at once) and a **semaphore** (a counter that limits how many run together). Then you go fast without breaking your quota.

"There are 5,000 tickets waiting," says Kavya. "Can't we send them all at once?"

"We can," you say. "Then the quota sends back 5,000 errors."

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

> **Aha!** A semaphore is like a **guard at a club door**. Only eight people can be inside at once. The others wait at the door until somebody leaves. Without the guard, `asyncio.gather` sends all 5,000 requests in the same second, and HTTP 429 errors come back.

**A worked example: choosing the limit.** We use this page's own numbers.

- A form call takes about 2.3 seconds and uses about 483 tokens.
- So one slot does about 26 calls a minute, about 12,400 tokens a minute.
- Take an illustrative quota of 100,000 tokens per minute.
- 100,000 ÷ 12,400 ≈ **8 slots**. That is why the limit is 8.

> **Boundary check:** a semaphore limits calls **in one process only**. With four replicas (copies of your app), you have 32 calls at once on the same quota. Share the limit between replicas. Use a gateway limit in API Management, or divide the limit by the number of replicas.

**Edge cases and exceptions:**

- **The output cap counts against quota.** Azure's rate limiter estimates the tokens of each request, including your output cap. So a large `max_completion_tokens` can cause 429 errors even when real use is low. Check the current quota docs.
- **Batch output order.** Results can come back in any order. Always match on `custom_id`, never on line number.

> **Mini-challenge:** the form job works well on one replica. When many tickets wait, autoscaling adds three more replicas, and 429 errors jump. The code did not change. Why?

<details><summary>Answer</summary>

Each replica has its own `Semaphore(8)`. So four replicas send up to 32 calls at once, but the quota was sized for 8. Put the limit where all replicas share it, at the gateway. Or set each replica's semaphore from the total budget.

</details>

### The four ways to run, compared

Ask one question first: who is waiting for the answer? For example, Pankaj waits for a draft, with a customer in the queue. Nobody waits for the tickets of last year. And on the phone, even two seconds of silence are long.

| Mode | How it works | Best for | Watch out |
|---|---|---|---|
| **Synchronous** | One request, wait for the answer | Simple APIs, scripts | Threads do nothing while waiting |
| **Async + concurrency** | Many calls at once, limited by a semaphore | Live queues, sudden busy periods | Set the limit to fit your TPM and RPM quota (tokens and requests per minute) |
| **Batch API** | Upload a file of requests. Results arrive within a set time window | Old waiting work, nightly reprocessing, evaluations | Not instant. Needs a **batch deployment** type |
| **Realtime API** | An open connection (WebSocket or WebRTC) that streams audio and text both ways | Live voice agents | Different models and different prices. See [Chapter 5](#azure-beyond-text) |

### Batch API, step by step

> **Real-world scenario:** AirPure's marketing team wants every ticket from last year sorted again with the new issue types. That is 600,000 tickets.
>
> "Is anybody waiting for them?" you ask.
>
> "Not today," says the marketing manager.
>
> "Then it's a batch job," you say. "It isn't instant, but it costs much less than real-time calls."

The input is a **JSONL** file (one JSON object on each line). Each line is one request with your own `custom_id`.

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

The code above keeps checking the job while it moves through these states:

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

> **Watch out!** Batch needs a deployment of the **Global Batch** or **Data Zone Batch** type. It has its own quota, measured in **enqueued tokens** (tokens waiting in the queue). The `model` in each line must be the name of that batch deployment. Always read the **error file**: a batch can "complete" while some lines failed.

## Part 10: Errors, retries and timeouts

Every network call fails sometimes. This part shows which errors to retry, how long to wait and how to avoid doing an action twice.

> [!CAUTION]
> A call that times out on your side may still finish on Azure. If your retry repeats an action, it can happen twice.

**In plain English:** there are two kinds of errors.

- "Your request is wrong" (400, 401, 403, 404). Trying again never helps.
- "Not now" (408, 429, 5xx). Trying again usually helps, if you wait long enough.

For example, a wrong deployment name is still wrong at the tenth try. But a full quota has room again a little later.

| Status | Common cause on Azure | Retry? | What to do |
|---|---|---|---|
| **400** `context_length_exceeded` | Input plus `max_completion_tokens` is bigger than the model's context window (the most text it can handle) | No | Cut old history, use fewer search results, summarise |
| **400** `content_filter` | Your **prompt** triggered the content filter (including Prompt Shields) | No | Return a safe result with a reason code. Log the category |
| **400** other | Bad schema, or a setting that is not supported (such as `temperature` on a GPT-5.x reasoning model, `tools` on Chat Completions with some GPT-6 models, or cache breakpoints on a model older than GPT-5.6) | No | Fix the request. This is a bug |
| **401** | Missing or expired token, wrong token scope, wrong key | No (refresh the token once) | Check the scope `https://ai.azure.com/.default` and the credential chain |
| **403** | The identity does not have the role, or network rules block you (firewall, private endpoint) | No | Check role assignments and networking |
| **404** `DeploymentNotFound` | Wrong deployment name, wrong resource, or still deploying | No | Use the **deployment** name. Check the endpoint |
| **408** / timeout | Writing took too long, or network trouble | Yes, with care | Set sensible timeouts. Stream long answers |
| **429** | Over your TPM or RPM quota | Yes | Obey the `retry-after` (or `retry-after-ms`) header. Wait longer each time. Spread the load |
| **500 / 502 / 503** | Problem in the service or gateway | Yes | Exponential backoff (double the wait each time) with jitter (a small random delay). Switch to another deployment |

The OpenAI SDK already retries **408, 409, 429 and 5xx** a couple of times. It waits between tries and follows `retry-after`. Set it up clearly. Do not add your own retry loop on top:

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

You may need your own behaviour, such as a backup deployment. Then turn off the SDK's retries and use **tenacity** (a Python retry library):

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

> **Watch out!** **Retries multiply.** There may be retries in the SDK, in your tenacity code, in an API Management policy and in the browser. Multiplied together, one click can become 64 calls during an outage. Choose **one** layer to do retries.

**A worked example:**

- SDK `max_retries=3` gives 4 attempts.
- tenacity `stop_after_attempt(4)` gives 4.
- An API Management policy tries twice (2).
- A browser retries once (2).
- 4 × 4 × 2 × 2 = **64** calls from one click.

In a quota outage, every one of them is a 429 that makes the queue longer. For the full method, see [Design Patterns: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter).

> **Aha!** A 429 is not really an error. It is **traffic control**. "Retry harder" is rarely the fix. The fix is one of these:
>
> - "spread the load": more deployments or regions, or an API Management load balancer (see [Chapter 6](#azure-production));
> - "send less": shorter prompts;
> - "buy your own capacity": provisioned throughput (reserved speed).

> **Boundary check:** retry only what is safe to repeat. A model call is safe, because it only produces text. An action after it may not be safe. Never retry a 400. The same request fails the same way, and uses up quota each time.

> **Mini-challenge:** Azure returns a 429 with `retry-after: 20`. The tenacity code above waits a random time from 1 to 30 seconds. What goes wrong?

<details><summary>Answer</summary>

tenacity does not read the header. It may retry after 3 seconds and get another 429. This wastes attempts while the quota is still empty. Let the SDK do the retries (it follows `retry-after`), or write a wait function that reads the header first. More in [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter).

</details>

### Timeouts: choose them on purpose

| Call type | Suggested starting timeout | Why |
|---|---|---|
| Small model sorting tickets, short output | 10 to 15 s | It should be fast. Slow means trouble |
| Form extraction | 30 to 60 s | The schema limits the output size |
| Long drafts | Stream, plus 60 to 120 s | Users see progress while it runs |
| Reasoning models | 120 s or more, or Responses background mode where available | Thinking takes time |
| Batch | Not applicable | Check the job status instead |

"Why not 120 seconds for everything?" asks Kavya. "Then nothing breaks."

"Sorting one ticket should be fast," you say. "If it's slow, something is wrong. Do you want to hear that after 15 seconds or after two minutes?"

These are starting values. Measure your own p95 latency (95 out of 100 calls are faster) and set timeouts just above it.

### Idempotency: the double-charge trap

A request may time out on **your** side but still finish on Azure's side. You pay for it. If your retry runs an **action** twice (sends an email, creates a replacement order), the customer gets two. For example, Geeta has one rattling AirPure 300, and two new ones stand at her door. Chat calls have no built-in idempotency key (an id that stops double work). So:

- Make **tools and actions idempotent** (safe to repeat) with your own key, such as `replacement:{order_id}:{ticket_id}` ([Chapter 4](#azure-agents)).
- Keep model calls **pure**: they only produce text. Actions happen in your code, after checks.
- Save a **run id** and the final result, so a retry can see "already done".

Here is the problem step by step, and how your own idempotency key solves it:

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

### Shape each request for the model that receives it

A gateway or your own code may send a request to one model now and to another on a fallback. A **fallback** is the second choice when the first fails. The two models may not accept the same options.

One model rejects `temperature`. Another doesn't know a new caching option. The fallback then fails with a 400 error, at the moment you need it most. A 400 means "your request is wrong", so sending it again doesn't help.

So build the request after you choose the model.

1. Keep your own neutral request: the messages, the tools and what you want.
2. Keep a small table for each deployment: which options it accepts.
3. Add only the accepted options just before you send.
4. Test every model in the pool with a real request, in your CI pipeline.

This Python shape shows the idea. Check the current docs for the option names.

```python
ALLOWED = {
    "main": {"reasoning_effort", "prompt_cache_key"},
    "backup": {"reasoning_effort"},
}

def shape(deployment: str, request: dict) -> dict:
    optional = {"reasoning_effort", "prompt_cache_key"}
    drop = optional - ALLOWED[deployment]
    return {k: v for k, v in request.items() if k not in drop} | {"model": deployment}
```

Options can also sit inside the messages, such as cache markers on a content part. Your shaping step must handle those too.

Dropping an option can change cost or quality. So log which model answered and which options you removed. Test the backup path on purpose. A path that only runs during an outage is often broken.

## Part 11: Logging the right fields (and never the content)

Logs help you explain problems later. This part lists what to record, without storing what people actually wrote.

**The everyday example:** a patient's chart in hospital. It has pulse, temperature and times, enough to see a problem quickly. It never has the patient's diary.

Every call should leave **one log line with no content**. This is what you log:

| Log this | Example | Why |
|---|---|---|
| Your run id and ticket id | `run-20261201-0001`, `T-9912` | Follow one request end to end |
| Deployment and returned `model` | `chat-main`, model version string | Explains behaviour changes |
| `response.id` and request id header | `chatcmpl-...`, `x-request-id` | Support cases with Microsoft |
| Token counts, including cached and reasoning | `412 / 0 / 71 / 0` | Cost and drift |
| Latency, time to first token | `2,340 ms`, `410 ms` | Performance |
| `finish_reason` / reason code | `stop`, `OUTPUT_TRUNCATED` | Quality and alerts |
| Filter categories triggered | `violence:low` | Safety monitoring |
| Retry count | `1` | Hidden cost and pressure on quota |

**Never log:** the prompt, the ticket text, the model's answer, tool arguments with personal data, or API keys. Content may only go into a trace store (a protected record of calls) that your privacy agreement allows ([Chapter 6](#azure-production)).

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

> **Boundary check:** logs with no content can tell you **that** a reply was bad, not **why**. For that you need a separate trace store with limited access and short retention (storage time). [Chapter 6](#azure-production) sets it up.

**Edge cases and exceptions:**

- **Missing detail objects.** Some responses return `prompt_tokens_details` or `completion_tokens_details` as `None`. Then the log line itself crashes. Check each nested field.
- **Error messages.** Logging `str(e)` can put request details into the log. Log the status and error code. Keep messages in the trace store.

> **Mini-challenge:** Kavya asks for the first 50 characters of each reply in the log line, "just for debugging". What do you say?

<details><summary>Answer</summary>

No. 50 characters of a reply to Geeta are content, often with her name. More people can read logs, and logs are kept longer than traces. Log the response id and trace id. A person who is allowed to see content can use the id to find it in the trace store.

</details>

## The Azure architecture at a glance

This is where every call on this page goes in production. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

Here you combine the ideas into one careful call. It is the pattern the AirPure copilot uses in production.

"And where did my half sentence get lost?" asks Pankaj.

You point at the box `finish_reason`. "Here. Nobody asked this question. Now the code asks it before you see a draft."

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

> **Real-world scenario:** a team released a tool that drafts replies. It worked perfectly in testing. In week two, longer tickets started to give replies that stopped in the middle of a sentence. Nobody checked `finish_reason`. So replies cut off by `length` were shown to customers as finished. One `if` statement and one alert on the `OUTPUT_TRUNCATED` reason code would have found it on day one. (This is an illustrative example made from several cases, but the failure is very common.)

## Mini-challenges

> **Mini-challenge 1:** Write the same AirPure summary call in three ways: curl, Chat Completions and the Responses API. Compare the JSON that comes back. Where does each one put the token usage?

> **Mini-challenge 2:** Cause every `finish_reason` you can, on purpose. Try `stop`, `length` (very small cap) and `tool_calls` (offer a tool). Also try a 400 error (a setting that a reasoning model does not support). Make your `read_slip` function return a clear reason code for each.

> **Mini-challenge 3:** Stream a reply with `include_usage` and print the token counts from the last chunk. Then send a long, fixed system prompt (over 1,024 tokens) twice in a row and watch `cached_tokens` change.

> **Mini-challenge 4:** Build a batch file of 100 made-up tickets. Run it through a Global Batch deployment. Compare the cost per ticket and total time with your async version.

### Check yourself

1. What goes in the `model` field on Azure: the model name or the deployment name?

<details><summary>Answer</summary>

The **deployment** name, such as `chat-main`. It chooses the model and the quota you are billed from.

</details>

2. Why might a reasoning model return an empty answer with `finish_reason: "length"`?

<details><summary>Answer</summary>

It used the whole output cap on hidden reasoning tokens. Raise the cap or lower `reasoning_effort`.

</details>

3. Where does Azure report the content filter's result for your **input**? And for the **output**?

<details><summary>Answer</summary>

Input: `prompt_filter_results` (or a 400 `content_filter` error if the prompt is blocked). Output: `content_filter_results` on each choice, and `finish_reason: "content_filter"` if output was removed.

</details>

4. The model asks for two tool calls. Which three things must be true for the next call to succeed?

<details><summary>Answer</summary>

First, you add the assistant message with both `tool_calls`. Then two `tool` messages follow. Each `tool_call_id` matches one of the calls.

</details>

5. Why is "retry in four layers" dangerous?

<details><summary>Answer</summary>

Retries multiply: 4 × 4 × 2 × 2 is 64 calls from one click, all hitting a quota that is already full.

</details>

6. You are building a new assistant with tools and many turns, on a GPT-6 model. Chat Completions or Responses?

<details><summary>Answer</summary>

Responses. Some GPT-6 models reject `tools` on Chat Completions, and Responses keeps reasoning between turns.

</details>

## Summary

- Every option ends as one HTTPS request that names your deployment.
- With Chat Completions you send the history; the Responses API can remember earlier turns.
- Always read `finish_reason` before you trust a reply.
- Retry only temporary errors, and wait between tries.
- Make actions safe to repeat, and keep message content out of logs.

## Next steps

- [Prompt engineering and optimization](#azure-prompt-engineering)
- [Tokens and cost engineering](#azure-tokens-cost)
- [Chapter 3 · Giving AI your data — RAG and Azure AI Search](#azure-rag-search)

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

Product names, supported settings and API shapes change often. Check Microsoft Learn for the model and SDK version you use.
