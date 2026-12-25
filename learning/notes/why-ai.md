---
title: Ch 17 · Foundry, Azure OpenAI and AI Search
track: Why This Service?
date: 2026-12-25
summary: How to build an assistant that answers from your own documents, and how to defend each choice. RAG or fine-tuning, AI Search or a vector database, chunk size, cosine by hand, tokens and quota, PTU or standard, hallucination, guardrails and Amazon Bedrock.
---

"We add AI" is easy to say. In the interview, the questions start after that: "How does the model know your refund rules? Why not train it? What does it cost at 300 questions a minute?" This page gives you answers with numbers that you can calculate yourself.

## Learning objectives

After reading this page, you'll be able to:

- Say what Foundry, Azure OpenAI and AI Search each do, and where your .NET code sits
- Choose between RAG, fine-tuning, a long prompt and a normal API call
- Decide between AI Search, pgvector, Cosmos DB and Pinecone
- Calculate chunks, vector storage, cosine similarity and tokens per minute by hand
- Reduce wrong answers step by step, and show with a test that it worked
- Protect the assistant against prompt injection and data leaks between tenants

## In short

**The choice:** for questions about your own documents, use **RAG**: search first, then let the model write the answer from the results. On Azure that's **Foundry IQ (Azure AI Search)** plus a model in **Microsoft Foundry**.

**Not when:** don't use RAG for exact data such as an order status or a sales total. That's an API call or an SQL query.

The model is a good writer with a general education. It doesn't know your company, it can't open your database, and it doesn't say by itself when it's unsure. So your system must bring the facts, check the rights and test the answers. Most of the quality comes from the search, not from a bigger model.

## The story

Wednesday, 15:00, Mango Basket. Divya, the product manager, shows a demo. "Our sellers wait two days for an answer from support. Now they ask the assistant."

Divya types: *How long do I have to report damaged mangoes?*

The answer comes at once, friendly and complete: "You have 7 days."

"The contract says 24 hours," says Kavita.

Nobody speaks. Then Divya asks: "Where does it get 7 days from?"

"From nowhere," says Nikhil, who builds the AI parts. "Many shops on the internet have 7 days. The model never saw our contract. It wrote the most probable sentence."

"Then train it on our contracts," says Divya. "We have 100,000 PDFs."

Rohan already opens the training page. "How long does that take?"

"Longer than the contract is valid," says Nikhil. "Every week we change about 500 of them. And seller A must never see the contract of seller B."

"So put all PDFs into the prompt," says Rohan. "The new models read a million tokens."

Nikhil calculates on the board for a minute. "100,000 PDFs are about 500 million tokens."

"Then we search first," says Rohan slowly. "But we have a search already. In SQL, with LIKE. Why not that one? And why not one of these vector databases that everybody talks about?"

## What it is

Three names are often mixed. This table separates them.

| Name | Job | It doesn't |
|---|---|---|
| **Microsoft Foundry** (earlier Azure AI Studio, then Azure AI Foundry) | The platform: models, agents, tests, tracing and safety in one place | Decide who may see which data |
| **Azure OpenAI** | The OpenAI models, hosted by Microsoft and used through Foundry | Know your documents or your database |
| **Foundry IQ (Azure AI Search)** | Finds the right pieces of your documents | Write a nice answer |

**RAG** means Retrieval-Augmented Generation: retrieve text, then generate an answer from it. Think of an exam where you may use the book. A student with the right page open gives a better answer than a clever student who guesses.

The comparison stops fitting here: a student knows when the page doesn't answer the question. A model often writes something anyway. So you must allow it to say "I don't know", and test that it does.

The picture shows both parts: documents are prepared once, and questions are answered many times.

```mermaid
flowchart TB
  P["PDFs in Blob Storage"] --> T["Extract text<br/>Document Intelligence"]
  T --> C["Cut into chunks"]
  C --> V["Embedding model<br/>text to numbers"]
  V --> I["Search index<br/>text, numbers, seller ID"]
  Q["Seller asks"] --> N["ASP.NET Core API<br/>login and rights"]
  N -->|"search with seller filter"| I
  I -->|"best 5 chunks"| N
  N -->|"rules, chunks, question"| M["Chat model in Foundry"]
  M -->|"answer with sources"| N
```

Look at the middle. Your own API stands between everybody. The model never talks to the index or the database by itself.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A piece of a word. In English, about 4 characters |
| Context window | The most tokens that a model can read and write in one call |
| Prompt | Everything that you send: rules, data and question |
| Embedding | A list of numbers that stands for the meaning of a text |
| Dimensions | How many numbers are in this list, for example 1,536 |
| Chunk | A small part of a document that is searched as one unit |
| Top-K | How many chunks the search returns |
| Hybrid search | Search by words and by meaning, with one joined result |
| Reranker | A second, slower model that sorts the best results again |
| Grounded | Each statement of the answer has support in the given text |
| Hallucination | A fluent answer that isn't true or isn't in the sources |
| TPM and RPM | Tokens per minute and requests per minute, your limits |
| PTU | Provisioned throughput unit: rented model capacity |
| Guardrail | A check before or after the model that can stop something |

## The parts and settings

Names, tiers and limits are as of December 2026. They change nearly every month, so check them before you decide.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Foundry resource and project | The resource holds deployments, network and quota. A project groups the work of one team | One resource for each environment, one project for the assistant |
| Model deployment | A model from the catalogue works only after you deploy it. You call the deployment name | Names for the job, `assistant-default`, not for the model. Then a new model is only a setting |
| Deployment type | Where data is processed and how you pay | Data Zone Standard if data must stay in one zone, else Global Standard |
| Search tier | Size and speed of the index | S1: 35 GB of vectors for each partition, less in a few regions such as South India. Two replicas for the availability promise |
| Embedding model | Turns text into numbers | `text-embedding-3-small`, 1,536 dimensions. Test the large one before you pay for double size |
| Chunk size and overlap | How documents are cut | Start with 512 tokens and 25% overlap, then test |
| Search kind | Words, meaning or both | Hybrid with semantic ranker |
| Top-K | How many chunks go to the model | 50 candidates, best 5 to the model |
| Output limit | The most tokens in an answer | 400 for normal answers |
| Sign-in | How your API calls the model | Managed identity, key access switched off |

A **playground** is the test page in Foundry, where you try prompts without code. It's for learning, not for a quality decision.

## The screens you should know

In an interview, it helps if you can describe the model catalogue, a deployment with its quota, and the search index.
<!-- shots:start -->

**Azure OpenAI.** Deploy model panel with tokens per minute limit.

<img src="shots/openai-deploy-quota.webp" width="804" height="1004" loading="lazy" alt="Azure OpenAI: Deploy model panel with tokens per minute limit.">

- **Tokens per Minute Rate Limit (thousands)**: throughput cap of this deployment.
- **Content Filter**: blocks harmful prompts and answers.
- **Model version**: auto update can change behaviour.
- **Enable Dynamic Quota**: may use spare capacity when available.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/how-to/dynamic-quota/dynamic-quota.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Deploy model panel with provisioned throughput units.

<img src="shots/openai-deploy-provisioned.webp" width="684" height="1044" loading="lazy" alt="Azure OpenAI: Deploy model panel with provisioned throughput units.">

- **Deployment type**: Provisioned-Managed reserves capacity for steady latency.
- **Provisioned throughput units (PTU)**: reserved capacity, paid even when idle.
- **Deployment name**: the name your code calls.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/provisioned/deployment-screen.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Quotas page with tokens per minute for each model.

<img src="shots/openai-quotas.webp" width="1139" height="843" loading="lazy" alt="Azure OpenAI: Quotas page with tokens per minute for each model.">

- **Usage/Limit**: quota already given to deployments.
- **Region**: quota is counted per region.
- **Request quota**: ask for more when the limit blocks you.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/quota/quota.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Edit deployment panel choosing a content filter.

<img src="shots/openai-content-filter.webp" width="1400" height="1510" loading="lazy" alt="Azure OpenAI: Edit deployment panel choosing a content filter.">

- **Content Filter**: each deployment can have its own filter.
- **Default**: filter used when you choose nothing.
- **Model name**: the model behind this deployment.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/content-filters/select-filter.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure OpenAI.** Chat playground with your own data connected.

<img src="shots/openai-playground.webp" width="1400" height="746" loading="lazy" alt="Azure OpenAI: Chat playground with your own data connected.">

- **Add your data**: answers use documents from a search index.
- **Past messages included**: history sent each time, costs tokens.
- **Current token count**: how full the context is.
- **View code**: copy the call into your application.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/ea545e21b9785e7ba4b5b1e5fae29cdc5aee09e6/articles/ai-services/openai/media/quickstarts/chat-playground.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AI Search.** Pricing tier table of a search service.

<img src="shots/search-pricing-tier.webp" width="1243" height="563" loading="lazy" alt="AI Search: Pricing tier table of a search service.">

- **Vector quota**: room for vector indexes per tier.
- **Replicas**: more copies serve more queries and give SLA.
- **Partitions**: more partitions hold more data.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-create-service-portal/select-pricing-tier.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AI Search.** Scale page with replicas and partitions.

<img src="shots/search-scale.webp" width="1093" height="491" loading="lazy" alt="AI Search: Scale page with replicas and partitions.">

- **Replicas**: two for read SLA, three for read and write.
- **Partitions**: add more storage and faster indexing.
- **SEARCH UNITS**: replicas times partitions, this drives cost.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-create-service-portal/settings-scale.png">source</a>, 2022, made smaller, price removed. The portal changes over time.</p>

**AI Search.** Field list of a search index with field attributes.

<img src="shots/search-index-fields.webp" width="1165" height="1117" loading="lazy" alt="AI Search: Field list of a search index with field attributes.">

- **Searchable**: field is used in full text search.
- **Filterable**: field can narrow results, such as by user.
- **Retrievable**: field can be returned in results.
- **Vector profiles**: search settings used by vector fields.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-get-started-portal/index-schema-definition.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**AI Search.** Import wizard step that sets up vectorizing text.

<img src="shots/search-vectorize.webp" width="1225" height="328" loading="lazy" alt="AI Search: Import wizard step that sets up vectorizing text.">

- **Kind**: which service makes the embeddings.
- **Subscription**: where that embedding service is found.
- **Select a multi-service account**: the account that does the vector generation.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d3f6cad1dc6eb96ad90d7b407b9147605435952c/articles/search/media/search-get-started-portal-images/vectorize-your-text.png">source</a>, 2024, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## The maths on one page

These four small calculations make you sound like somebody who has built it.

### How would you process 100,000 PDF documents?

First the size. Say 10 pages each and 500 tokens on a page.

- 100,000 × 10 × 500 = **500 million tokens** of text.
- A chunk has 512 tokens, and 128 of them repeat the end of the chunk before. So each chunk brings 384 new ones.
- 500,000,000 ÷ 384 = about **1.3 million chunks**.
- To embed: 1.3 million × 512 = about 670 million tokens. With a quota of 1 million tokens per minute, that's 670 minutes, so about **11 hours**.
- To store: 1,536 numbers × 4 bytes = about 6 KB for each chunk, so **8 GB** of vectors. One S1 partition has room for 35 GB.

Then the way. One PDF is one message in a queue ([Service Bus](#why-messaging)). Workers take a message, extract the text, cut, embed and upload.

Each step may run twice without harm, because the chunk ID is made from document ID, version and number. A broken PDF goes to the dead-letter queue and doesn't stop the others. A control table compares: files in, files done, files failed.

"Why a queue?" asks Rohan. "A loop is ten lines."

"Because the loop stops at PDF 61,204," says Nikhil. "At night. And nobody knows which ones are done."

### Cosine similarity by hand

An embedding model reads a text and returns a list of numbers. Texts with a similar meaning get lists that point in a similar direction. That's how text becomes a numerical vector: the model learned it from very many sentences. A single number has no meaning that a person could read.

**Cosine similarity** measures the angle between two lists. Take only two dimensions, so that you can calculate it:

- A = (3, 4), a chunk about spoiled fruit
- B = (4, 3), the question about damaged mangoes
- C = (4, −3), a chunk about parking places

Multiply pair by pair and add. Then divide by both lengths. Each length here is √(9 + 16) = 5.

- A and B: (3×4 + 4×3) ÷ (5×5) = 24 ÷ 25 = **0.96**, very similar
- C and A: (4×3 − 3×4) ÷ 25 = **0**, nothing in common

In a real index it's the same with 1,536 numbers. A high number means "similar meaning", not "correct answer". "You may return mangoes" and "You may not return mangoes" are very close to each other.

### Hybrid search: how two lists become one

Keyword search and vector search give scores that you can't compare. So the search service uses only the *places*. The method is called **RRF**, Reciprocal Rank Fusion: each list gives 1 ÷ (60 + place).

- Chunk X is first by words and third by meaning: 1/61 + 1/63 = **0.0323**
- Chunk Y is first by meaning, but missing in the other list: 1/61 = **0.0164**

X wins, because both searches liked it. After that, the semantic ranker reads the best 50 again and gives each one 0 to 4 points.

### How much token throughput do we need?

One question to the assistant contains 500 tokens of rules, 5 chunks with 512 tokens and a question with 40 tokens. The answer has 300 tokens. Together that's about 3,400 tokens.

At 300 questions a minute: 300 × 3,400 = **1.02 million TPM**. Send 20 chunks and not 5, and you need 3.3 million TPM. So the number of chunks is a cost setting, not only a quality setting.

> **Mini-challenge:** Divya wants 3,072 dimensions "because more is better". You have 1.3 million chunks. What changes, and what do you ask?

<details><summary>Answer</summary>

The storage doubles: 3,072 × 4 bytes = 12 KB, so about 16 GB. It still fits into one S1 partition, but searching costs more memory and time. The number of tokens to embed stays the same.
Ask for proof: do our 100 test questions find the right chunk more often? If not, stay with 1,536.

</details>

## Prompts, step by step

Our application has found five chunks. Now, how do we instruct the model to answer correctly? We build the prompt in fixed parts. This is called prompt construction.

| Part | Example for Mango Basket |
|---|---|
| Role and rules (system prompt) | Answer only from the sources. If they don't answer it, say so. |
| Output shape | Two sentences, then the source number |
| Sources | The five chunks, each with number, title and date, inside clear marks |
| User question | The words of the seller, never mixed into the rules |

The **system prompt** comes from you and has your rules. The **user prompt** comes from outside. Never trust it, and never paste it into the rules.

Why is prompt construction important? The same model with the same chunks can be right or wrong. If the rules say "say so when the answer is missing", you get fewer inventions. If the date of each source is there, the model can prefer the new contract.

Save the prompt as a **template** with a version in Git, and test each change like code. **Zero-shot** means that you give only the task. **Few-shot** means that you add two or three examples. Examples help with format, but they cost tokens each time.

**Temperature** says how bold the model is when it picks the next word. Low means nearly the same answer each time, high means more variety. For a financial chatbot or for contract questions, choose 0 or a value near it. But temperature isn't a truth switch: at 0, a wrong answer is wrong every time. Older reasoning models, such as the GPT-5 family, don't support this setting. The GPT-6 models in Foundry accept it, as of December 2026. So read the model page first.

## Why this one, and not that one

First, which tool answers which question? Many weak designs send everything to RAG.

| Somebody asks | Tool | Why |
|---|---|---|
| "How long can I report damaged fruit?" | RAG | The answer is a sentence in a document |
| "Where is my order?" | API call as a tool of the model | It's exact, it's live, and the login decides the rights |
| "What did we sell in Pune last month?" | SQL | A sum over rows. A model that reads chunks can't add up 90 million rows |
| "What does the head of finance earn?" | Refuse | The user has no right to it, so the search must return nothing |
| "Write this more politely" | Model alone | No company fact is needed |

Now the rivals for the search part, side by side:

| Data point | AI Search | PostgreSQL with pgvector | Cosmos DB for NoSQL | Pinecone | FAISS |
|---|---|---|---|---|---|
| What it is | Managed search service | Extension of a relational database | Document database with vectors | Managed vector database | A library in your process |
| Words and meaning together | Yes, built in | You write the SQL | Yes, with full-text index | Yes | No, only vectors |
| Reranker | Yes, best 50 results | No | A separate call, in few regions | Yes, a hosted model as an option of the query | No |
| Most dimensions | 4,096 | 2,000 for `vector` with index, 4,000 for `halfvec` | 4,096, but 505 for the exact `flat` index | 1,536 is fine. Look up the maximum | You decide |
| Rights for each document | Built in, or a filter | Row-level security | A filter and the partition key | Namespaces and filters | Build it yourself |
| Same transaction as your data | No, a copy | Yes | Yes, in one document | No, a copy | No |
| Who patches and scales | Microsoft | Microsoft, you size the server | Microsoft | Pinecone | You |
| What you pay for | Units per hour, or serverless use | The server | Request units and storage | Use of the service | Your own servers |

### RAG or fine-tuning?

**Choice for the contracts:** RAG.

Fine-tuning means that you train an existing model further with your examples. It teaches *behaviour*: a tone, a format, a way to sort tickets. RAG brings *facts*. Three points decide:

- **Fresh:** 500 contracts change each week. With RAG, a new version can be found minutes after upload. A trained model needs new training, tests and a new deployment.
- **Rights:** a search can filter by seller. Inside a trained model, all facts are mixed, and no filter can remove the contract of seller B.
- **Proof:** RAG can name the source. A trained model can't.

**What you pay:** RAG makes each prompt longer and adds a search service. Fine-tuning costs training, hosting and a new round for each base model that retires.

**I'd change my mind when** the facts are fine but the *form* is always wrong, or when a small trained model can do one narrow task a million times a day. You can also use both.

### RAG or one very long prompt?

**Choice:** RAG for 100,000 documents, a long prompt for one document.

Why can't we directly send all documents to the model? The newest models read about 1 million tokens. Our PDFs have 500 million. And even if a set fits, you pay for all tokens at each question, and the answer comes later.

**I'd change my mind when** the whole knowledge is small and stable, for example one handbook of 60 pages. Then put it at the start of the prompt. The service can reuse the first part of a prompt if at least 1,024 tokens are identical, and it charges less for that. On the newest models, saving to this cache can cost extra. No index, no chunks, less to break.

### AI Search or a vector database?

**Choice for the assistant:** AI Search.

- Sellers type contract numbers such as MB-20417. Vector search is weak with codes, keyword search is strong. AI Search does both in one call.
- The semantic ranker comes with it. We don't need another service.
- Access rules for each document are generally available since the REST version 2026-10-01.

**What you pay:** a second copy of the data, and a pipeline that keeps it fresh. On dedicated tiers you also pay when nobody asks. The serverless model allows only 3 GB of vectors for each index, so our 8 GB don't fit into one.

**I'd change my mind when**

- the data already lives in PostgreSQL and there are only a few hundred thousand chunks. Then pgvector saves one system and one sync job.
- the vectors belong to one user or one order, for example a chat memory. Then Cosmos DB keeps them next to the document.
- the company runs on several clouds and wants the same vector service everywhere. Then Pinecone is a fair candidate.

**Can FAISS be used in production?** Yes, but it's only a library. Saving, copies, filters, updates and rights are your work. It's good for research or a fixed set in memory. **Chroma** is popular for prototypes, because it starts quickly on a laptop.

### Keyword, vector or hybrid?

**Choice:** hybrid, then rerank.

| Question | Words | Meaning |
|---|---|---|
| "MB-20417" | Finds it | Often misses it |
| "My fruit arrived in bad condition" | Misses "damaged goods" | Finds it |
| "Clause 12.3 about late delivery" | Good | Good |

**What you pay:** a bit more time, and the ranker costs per query above its free part.

**I'd change my mind when** people only search codes and names. Then keyword search alone is cheaper and easier to explain. The SQL `LIKE` of Rohan has no ranking, and with a `%` at the start it reads the whole table. More in [hybrid search and reranking](#rag-hybrid-rerank).

### Azure OpenAI or the API of a model company?

**Choice:** Azure OpenAI through Foundry.

The models are similar. The difference is around them: Entra sign-in with managed identity, private endpoints, a choice of data zone, Azure Monitor, and one contract. Microsoft states that prompts and answers aren't used to train the base models.

**Azure OpenAI or ChatGPT?** ChatGPT is a finished product for people. Azure OpenAI is an API for your own product.

**What you pay:** per token, as with the others. A new model or function can appear on the model company's own API first.

**I'd change my mind when** you need a model that Foundry doesn't have, or the whole system runs on another cloud. So keep the model behind one small interface in your code.

### Standard or provisioned throughput (PTU)?

**Choice:** Standard at the start.

- **Standard** is like a taxi: you pay per token. The limit is your quota, and speed can change with the load of others.
- **PTU** is like a rented car: you pay per hour, also at night. You get reserved capacity and a target for the response time.
- **Batch** is for work that can wait: a target of 24 hours, at 50% less cost than Global Standard.

Mango Basket has a peak on Sunday evening and nearly nothing at 04:00. PTU for the peak would be empty most of the week. And above the rented capacity, PTU also answers 429.

**I'd change my mind when** the load is steady and high for most hours, or when a slow answer costs orders. Then rent the base load, and let **spillover** send the rest to a standard deployment. Calculate it with [the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even).

### One strong model for everything?

**Choice:** no. A small model sorts the question, a mid-size model writes the answer, a strong one only for hard cases.

Would you use the most powerful model to decide if a message is about "delivery" or "payment"? A small one does it faster and for less. **I'd change my mind when** the volume is so low that two paths cost more work than tokens.

> **Mini-challenge:** the assistant finds the right contract in 95 of 100 test questions, but only 70 answers are right. Somebody wants a better embedding model. Do you agree?

<details><summary>Answer</summary>

No. The search is good, so 25 answers go wrong *after* it. Look at the prompt, the order and number of chunks, the date of the sources and the model. A better embedding model only helps if the search misses the right text.
Always measure both steps alone: did we find it, and did we use it?

</details>

## The .NET side

The controller gets the user from the token, searches with a filter, builds the prompt and calls the model. This is the core, without error handling.

```csharp
var credential = new DefaultAzureCredential();
var search = new SearchClient(searchEndpoint, "contracts", credential);

var options = new SearchOptions
{
    Size = 5,
    Filter = SearchFilter.Create($"sellerId eq {sellerId}"),   // from the token; Create adds safe quotes
    QueryType = SearchQueryType.Semantic,
    SemanticSearch = new() { SemanticConfigurationName = "default" },
    VectorSearch = new()
    {
        Queries = { new VectorizableTextQuery(question)
            { KNearestNeighborsCount = 50, Fields = { "vector" } } }
    }
};
var hits = await search.SearchAsync<ContractChunk>(question, options);

var sources = new StringBuilder();
await foreach (var h in hits.Value.GetResultsAsync())
    sources.AppendLine($"[{h.Document.Id}] {h.Document.Title}: {h.Document.Text}");

ChatCompletion answer = await chat.CompleteChatAsync(
    new SystemChatMessage(rules),
    new UserChatMessage($"<sources>{sources}</sources>\nQuestion: {question}"));
```

`VectorizableTextQuery` lets the search service create the embedding of the question. For new projects with tools, Microsoft recommends the Responses API. The design stays the same.

**Can GPT access our database?** No. A model only gets text and returns text. With **function calling** (also called tool calling), the model answers "please call GetOrderStatus with 4711". Your code decides if it runs, checks the rights and sends the result back. So never give the model a tool that runs any SQL.

The picture shows who does what when a seller asks for an order status.

```mermaid
sequenceDiagram
  participant S as Seller
  participant A as Our API
  participant M as Model
  participant D as Order database
  S->>A: Where is order 4711?
  A->>M: Question and list of allowed tools
  M->>A: Please call GetOrderStatus with 4711
  A->>A: Does this order belong to this seller?
  A->>D: Fixed query with parameter
  D->>A: Picked, leaves at 17.40
  A->>M: Result as data
  M->>A: Sentence for the seller
  A->>S: Your order is packed and leaves at 17.40
```

An **agent** is a model with instructions and tools that may take several steps. Foundry Agent Service hosts such agents. For one question and one answer, you don't need an agent.

## The same job on AWS

AWS has the same parts, collected in Amazon Bedrock.

| Azure | AWS | Same | Different |
|---|---|---|---|
| Foundry models | Amazon Bedrock | Many models behind one service | Both now offer OpenAI models. The catalogues differ by region |
| Foundry IQ (AI Search) | Bedrock Knowledge Bases | RAG with sources | Bedrock manages the store, or you bring your own, such as OpenSearch Serverless or Aurora |
| Own index in AI Search | OpenSearch, or S3 Vectors | Search by words and meaning | S3 Vectors keeps vectors in object storage: cheap, but an answer takes from 0.1 to 1 second |
| Content filters and guardrails | Bedrock Guardrails | Stops harmful text and attacks | Bedrock also offers a check whether the answer is grounded |
| PTU | Provisioned Throughput | You pay by the hour for reserved capacity, and less if you commit for longer | Bedrock counts model units, with a commitment of none, 1 or 6 months |
| Document Intelligence | Textract | Text, forms and tables from scans | Textract has ready types for invoices, receipts, identity papers and mortgage files. Compare the list with your own papers |

The surprise: on Bedrock, you choose who looks after the vector store. A managed knowledge base hides it. With your own knowledge base, you pick the store below it. On Azure, the search service *is* the store. So expect the question "which vector database?" in an AWS interview. More in [AWS for people who know Azure](#why-aws).

## When it breaks

**What if the search returns irrelevant chunks, but the model still answers?**
- First look: the trace of this question. Which chunks came back, with which score?
- First action: set a lowest score, and answer "I didn't find it" below it.
- Lasting repair: better chunks, hybrid search, a filter for the document kind. Add the question to the test set.

**What if we exceed the rate limits and get HTTP 429?**
- The request was throttled: your quota for tokens or requests is used up. Don't send the same request again at once. That makes it worse.
- First action: wait as long as the answer tells you, then try again with growing, slightly random pauses. Stop after a few tries.
- Lasting repair: fewer tokens, a queue for work that can wait, a second deployment, or more quota. Know two details. Failed requests also count against the limit. And the service looks at short windows of 1 or 10 seconds, so a burst can fail although the minute is fine.

**What if answers are old after a contract change?**
- First look: does the index still have chunks of the old version?
- First action: delete all chunks of this document and index it again.
- Lasting repair: an event for each change, chunk IDs with a version, and a nightly job that compares storage and index.

**What if the embedding model retires?**
- Vectors of two models can't be compared, even with the same number of dimensions.
- Repair: create a second index, embed everything again, test, then switch the alias. Our 1.3 million chunks need about 11 hours at 1 million TPM. Keep the plain text, so you don't extract PDFs again.

**What if the cost doubles but the number of users doesn't?**
- First look: tokens for each question, split into input, cached, output and reasoning.
- Typical causes: a longer chat history, more chunks, a retry loop, or a new model that thinks longer.
- Lasting repair: a token budget for each function and each team, for example at [API Management](#why-apim).

**What if seller A sees text of seller B?**
- First action: switch the assistant off. This is a data leak, not a bug for next week. Inform security.
- First look: did the filter come from the token? Is there a cache without the seller in its key?
- Lasting repair: a test in the pipeline that logs in as A and asks for a marked text of B. It must find nothing.

## Questions they really ask

### The basics, asked in a hard way

**Can our .NET application answer such questions by itself?**
<details><summary>Answer</summary>

For fixed questions, yes, and then it should. An order status needs a query and a text template, no model. The model is useful when people ask freely in their own words, or when the answer is a sentence inside long documents. Then .NET still does the login, the rights, the search and the logging. The model only does the language part.

</details>

**Why not use Azure OpenAI alone?**
<details><summary>Answer</summary>

Because it doesn't know our contracts, and it doesn't tell you that. It learned from public text up to some date. Without our text in the prompt, it writes what sounds probable, like the 7 days in the demo. The search brings the right sentences, the user's rights and the source. The model makes a clear answer from them.

</details>

**What happens when a user asks a question?**
<details><summary>Answer</summary>

Seven steps. The API checks the login. It reads the seller number from the token. It searches with this filter, by words and meaning. The ranker sorts, and the best five chunks stay. The API builds the prompt. The model writes an answer with source numbers. The API checks the answer, logs tokens and time, and returns it.

</details>

**Do we need to send all 100 found chunks to the model?**
<details><summary>Answer</summary>

No. More chunks cost more tokens and time, and weak ones distract the model. Let the search find 50, let the ranker sort them, and send about 5.

Then test 3, 5 and 10 with your own questions. Take the smallest number where the quality stays the same. For "compare all contracts", top-K is the wrong tool. That needs a job over all documents.

</details>

**What is the difference between a token and a word?**
<details><summary>Answer</summary>

A token is a piece of text that the model knows, often a part of a word. In English it's about 4 characters. Hindi and other languages often need more tokens for the same meaning.

Tokens matter three times: you pay for them, the limits count them, and the context window ends with them. Input and output have different prices, and output normally costs more.

</details>

**What should we consider as architects before we add AI?**
<details><summary>Answer</summary>

Seven points. Is a model needed at all? Which data may leave which region? Who may see which document? What happens with a wrong answer: a small problem or a lawsuit? How do we measure quality?

How many tokens at the peak? And what does the user see when the model is down? If nobody can answer the fourth question, I start with an assistant for our own staff.

*Also asked as: "What should we consider?"*

</details>

### Chunks, vectors and search

**How would you decide chunk size and overlap?**
<details><summary>Answer</summary>

Start with 512 tokens and 25% overlap, as Microsoft suggests. Then look at the documents. Contracts have clauses, so cut at clauses and keep the heading with each chunk.

Small chunks are found exactly, but lose context. Large ones keep context, but mix topics. Test two or three sizes with real questions and compare how often the right chunk is in the top 5.

</details>

**Why is overlap useful?**
<details><summary>Answer</summary>

A rule and its exception can stand on both sides of a cut. "You must report within 24 hours" is in one chunk, "except on public holidays" is in the next.

With overlap, the end of one chunk repeats at the start of the next, so one of them has both sentences. The price is more storage and double results. If you cut at real headings, you need less overlap.

</details>

**How would you handle poor retrieval results?**
<details><summary>Answer</summary>

First find the kind of failure. The text isn't in the index: repair the import. It's there but not found: use hybrid search, better chunks, synonyms, or let a small model rewrite the question. It's found but on place 30: add the reranker. It's a wrong version: filter by date. I change one thing, run the same 100 questions and compare.

</details>

**How would you optimize vector search for millions of documents?**
<details><summary>Answer</summary>

Make the search area smaller, then the vectors. Filter first by seller, language or year. Use an approximate index such as HNSW, not a comparison with each vector.

Compress the vectors and check the best ones again with the full values. Use fewer dimensions if the test allows it. Add partitions for size and replicas for more questions. And don't index what nobody asks for.

</details>

**How would you implement document updates and re-indexing?**
<details><summary>Answer</summary>

A changed file creates an event, and the event goes to a queue. The worker compares a hash of the content. If it's equal, it stops. If not, it creates the new chunks, uploads them, then deletes the old version.

A deleted file must also delete its chunks. For a new chunk size or a new model, build a second index next to the first one and switch the alias after the test.

</details>

### Trust: wrong answers and attacks

**Why does hallucination happen?**
<details><summary>Answer</summary>

A model predicts the next likely token. It doesn't look up facts. So it invents when the prompt has no answer, when the chunks are wrong or old, when the question is unclear, or when the rules never allow "I don't know". In our demo, the contract was missing, and 7 days is what many shops have.

</details>

**How would you reduce hallucinations?**
<details><summary>Answer</summary>

In this order. Find the right text. Tell the model to use only this text and to say when it's missing. Ask for a source for each statement. Check in code that the source exists.

Keep temperature low where the model allows it. Then measure groundedness on a fixed test set. You can't reach zero, so for money or health, a person confirms the answer.

</details>

**What is prompt injection, and how do we protect the application?**
<details><summary>Answer</summary>

Somebody writes text that the model takes as an order. It comes directly from the user, or hidden in a document that the search finds. No filter stops all of it, so I limit the damage.

Text from documents is marked as data. Filters such as Prompt Shields check input and documents. The model has few tools, and each tool checks the user's rights in code. Refunds need a click by a person. Details in [guardrails](#llmops-guardrails).

</details>

**How would you ensure that GPT doesn't disclose confidential information?**
<details><summary>Answer</summary>

What the model never gets, it can't tell. So the rights are checked before the prompt is built, with the login of the user. "Please don't talk about salaries" in the system prompt isn't protection. In addition: no secrets in prompts, a check for personal data in the answer, short storage of logs, and no shared cache between tenants.

</details>

**How would you secure documents in a multi-tenant RAG application?**
<details><summary>Answer</summary>

Each chunk has a tenant ID. The API takes the tenant from the token and adds the filter itself. It must fail closed: no tenant, no search. For a few large tenants, use one index each.

For many small sellers, use one index with a filter, because the number of indexes is limited, for example 50 on S1. Inside a tenant, use group rights for each document. A test tries to break this at each release. More in [memory and security](#rag-memory-security).

</details>

**How would you validate GPT-generated JSON?**
<details><summary>Answer</summary>

In three steps. **Shape:** use structured outputs, so the model must follow your JSON schema. The older JSON mode only promises valid JSON, not your fields. **Values:** check in C# that the status is allowed, the date is possible and the amount is positive.

**Truth:** compare the amount with the real transaction, and check that this user may see it. A valid JSON can still contain a wrong number. If a check fails, try once more, then give the case to a person.

</details>

### Running it

**How would you optimize RAG performance and cost?**
<details><summary>Answer</summary>

Look at the trace first: search takes maybe 200 milliseconds, the model some seconds. So the output length and the model matter most. Stream the answer, so users see the first words early. Send fewer chunks.

Keep the fixed rules at the start of the prompt for prompt caching. Answer very common questions from a cache, with the tenant in the key. Use a small model for easy cases, and Batch for work at night.

</details>

**How would you evaluate the quality of answers?**
<details><summary>Answer</summary>

With a golden set: about 100 real questions with the right answer and the right source, written by people who know the topic. Measure the search and the answer apart.

For the answer: is it supported by the sources (groundedness), does it answer the question (relevance), is it correct, is it safe? Foundry has evaluators for this. A person checks a sample, because the judging model also makes mistakes. Then each change must pass these questions before a release.

</details>

**How would you monitor Azure OpenAI in production?**
<details><summary>Answer</summary>

Four groups. Speed: time to the first token and the total time. Errors: 429, timeouts, filter blocks. Cost: input, cached and output tokens for each function and tenant.

Quality: thumbs down, "not found" answers, and a daily sample with groundedness. Trace one question through search and model with the same ID in Application Insights. Don't log full prompts without a decision about personal data.

</details>

**Why do we need private endpoints and private DNS here?**
<details><summary>Answer</summary>

The assistant touches contracts, so search, storage and models shouldn't be reachable from the internet. A private endpoint gives each service an address inside our network. Private DNS makes sure that the normal service name leads to this address.

Without it, the name still points to the public address and the call fails or leaves the network. The network doesn't replace rights. See [the way in](#why-network).

</details>

**When do you need Document Intelligence?**
<details><summary>Answer</summary>

When a PDF is a scan, has tables or has two columns. A simple library reads the letters, but a price can land next to the wrong product. Document Intelligence returns text, tables and structure. For clean, digital text, a simple extractor is enough and costs less. I test ten difficult files before I decide for 100,000. More in [RAG ingestion](#rag-ingestion).

</details>

**What is temperature, and how would you set it for a financial chatbot?**
<details><summary>Answer</summary>

Temperature says how freely the model picks the next word. A low value gives nearly the same answer each time. A high value gives more variety.

For a financial chatbot I choose 0 or a value near it, if the model has this setting. Some reasoning models don't. But a low value doesn't make an answer true. It can repeat the same mistake each time. The truth comes from the documents that we send, the rule "say that you don't know", the source next to each answer, and tests. Numbers such as a balance come from the database, never from the model.

</details>

**A user asks the company chatbot for the salary of the finance chief. How do you prevent the answer?**
<details><summary>Answer</summary>

The model must never see that text for this user. A line in the prompt such as "don't talk about salaries" isn't enough, because clever words can get around it.

So the rights are checked in the search. Each chunk carries the groups that may read it. The app takes the groups of the user from the token, not from the question, and the search returns only allowed chunks. If nothing is allowed, the bot says that it found nothing for this user. I test this with two users who have different rights, after each release.

*Also asked as: "What is the salary of our Chief Financial Officer?" · "What does the CFO earn?"*

</details>

**How do you check the output of a model before your program uses it?**
<details><summary>Answer</summary>

I treat it like input from a stranger. First the form: the model must answer in a fixed JSON schema, and my code checks it. Then the values: is this status one of the allowed ones, is the amount a number in a sensible range?

Then the facts: does the amount match the real record in the database? And the rights: may this user do that? If one check fails, I ask the model once more, and after that a person decides. The model may suggest an action. My code does it.

</details>

## Say it in an interview

**"Why RAG, and not fine-tuning?"**

"Our sellers ask about their contracts. About 500 contracts change each week, and one seller must never see the contract of another. That decides it. With RAG, I search first, with a filter from the login, and the model answers only from the found text with a source. A new contract is searchable minutes later.

Fine-tuning teaches style and format. It can't filter by user and can't show where a fact comes from. I pay for a search service, longer prompts and a pipeline that keeps the index fresh. I'd add fine-tuning if the answers were right but the format was always wrong. And for an order status, I'd use neither. That's an API call."

**"Why AI Search, and not a vector database such as Pinecone?"**

"Because our questions contain both codes and free words. Sellers type a contract number or describe a problem. AI Search finds both in one hybrid query and has a reranker for the best 50 results. It also supports rights for each document and runs in our Azure network. We have about 1.3 million chunks, so roughly 8 gigabytes of vectors, and one S1 partition holds 35.

I'd choose pgvector if the data were already in PostgreSQL and we had a small set, because then I save a sync job. I'd look at Pinecone if we had to run the same thing on several clouds. In each case I'd test with our own 100 questions first."

**"Your assistant gave a wrong answer to a customer. What now?"**

"First I look at the trace of this one question. Was the right text found? If not, it's a search problem: chunks, filter, or an old version in the index. If yes, it's a prompt or model problem. Then I correct the answer for the customer, because that's more urgent than the root cause.

I add the question to our test set, so this failure can't come back unseen. After that I check how often it happened, with the logs of the last week. If the topic is money, I'd let the assistant show the source and send the case to a person, until the test numbers are good again."

## Check your understanding

**1. HR wants an assistant for one handbook of 60 pages. It changes twice a year. RAG with AI Search, or something else?**
<details><summary>Answer</summary>

Put the whole handbook at the start of the prompt. 60 pages are about 30,000 tokens, which fits easily, and prompt caching makes repeated use cheaper. No index and no sync. Change to RAG when there are many documents, different rights or a very high number of questions.

</details>

**2. Finance asks the assistant: "Total refunds in Jaipur in November?" The RAG answer is wrong each time. What do you build?**
<details><summary>Answer</summary>

A tool that calls a fixed SQL query or an API with city and month. RAG finds similar text, but it can't add up rows. The model chooses the tool and explains the result. The number comes from the database.

</details>

**3. At 20:00 the assistant returns many 429 errors. Night traffic is close to zero. More PTU, more quota, or fewer tokens?**
<details><summary>Answer</summary>

Fewer tokens first: fewer chunks, a shorter history, a lower output limit. Then more standard quota. PTU for a short peak would be paid all night. Move work that can wait, such as summaries, to Batch, so it doesn't compete in the evening.

</details>

**4. A colleague changes the embedding model and embeds only new documents with it. "The dimensions are the same." Do you accept this?**
<details><summary>Answer</summary>

No. Each model has its own space of meaning. A distance between vectors of two models says nothing, and old documents would silently disappear from the results. Embed everything again into a second index, test it, then switch.

</details>

**5. The team already runs PostgreSQL and has 80,000 product descriptions for a "similar products" function. AI Search or pgvector?**
<details><summary>Answer</summary>

pgvector. The set is small, the products are already there, and a filter on price and stock is normal SQL in the same query. 80,000 vectors with 1,536 dimensions are about 0.5 GB. Choose AI Search later, if you need free text search with ranking for the whole shop.

</details>

## Key takeaways

- **RAG brings facts, fine-tuning teaches behaviour**, an API or SQL gives exact numbers.
- Hybrid search plus reranking beats vectors alone, because people also type **codes and names**.
- 1.3 million chunks with 1,536 dimensions are about **8 GB**. Calculate before you buy.
- Measure **search and answer separately**. A better model can't use a text that it never got.
- Rights are checked **before** the prompt is built. A sentence in the prompt is no protection.
- Start with **Standard**. PTU is for a steady load, Batch is for work that can wait.

## What next?

- Token limits for each team at the gateway: [API Management](#why-apim)
- Where the PDFs live: [Storage](#why-storage), and how the work is queued: [Service Bus and queues](#why-messaging)
- RAG from the start: [RAG fundamentals](#rag-fundamentals) and [embeddings and indexes](#rag-embeddings-indexes)
- The status of all AI services: [AI and data services](#azs-ai-data)
- The bigger picture: [Design questions](#why-architecture)

## Sources

- Microsoft Learn, [What is Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry): names, projects, platform functions
- Microsoft Learn, [What is Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-what-is-azure-search): current name and role
- Microsoft Learn, [Limits of AI Search](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity): 35 GB of vectors for each S1 partition, 4,096 dimensions, number of indexes, replicas
- Microsoft Learn, [Chunk documents](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-chunk-documents): 512 tokens, 25% overlap, 4 characters for a token
- Microsoft Learn, [Hybrid search ranking](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking) and [semantic ranking](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview): RRF, best 50, points from 0 to 4
- Microsoft Learn, [Document-level access control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview): generally available with REST 2026-10-01
- Microsoft Learn, [Deployment types](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types) and [Batch](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/batch): where data is processed, 24 hours, 50% less
- Microsoft Learn, [Provisioned throughput](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput) and [spillover](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management): PTU, billing per hour, 429 when it's full
- Microsoft Learn, [Manage quota](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/quota): TPM and RPM
- Microsoft Learn, [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching) and [structured outputs](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs): 1,024 tokens, JSON schema
- Microsoft Learn, [Reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning): which models accept temperature
- Microsoft Learn, [Data, privacy and security](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy): prompts aren't used to train base models
- Microsoft Learn, [Observability and evaluation](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability): groundedness, relevance, evaluators
- Microsoft Learn, [Vector search in Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/nosql/vector-search) and [semantic reranker](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/semantic-reranker): 505 and 4,096 dimensions, separate rerank call
- pgvector, [README](https://github.com/pgvector/pgvector): 2,000 and 4,000 dimensions
- Meta, [FAISS](https://github.com/facebookresearch/faiss): a library for similarity search
- Pinecone, [Create an index](https://docs.pinecone.io/guides/index-data/create-an-index) and [Rerank results](https://docs.pinecone.io/guides/search/rerank-results): dense vectors, full-text search, hosted reranker
- AWS, [Bedrock Knowledge Bases](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base.html), [Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html) and [Provisioned Throughput](https://docs.aws.amazon.com/bedrock/latest/userguide/prov-throughput.html): the AWS twins
- AWS, [S3 Vectors](https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors.html): vectors in object storage, hybrid search, speed
- AWS, [What is Amazon Textract](https://docs.aws.amazon.com/textract/latest/dg/what-is.html): text, forms, tables, ready document types
