---
title: Daily jargon · words that work in meetings
track: Daily
date: 2026-12-01
summary: The words and phrases that experienced architects use in stand-ups, client meetings, design reviews and AI talks. Each has its meaning, when to use it and a real example sentence.
---

"On Wednesday, we release a canary," you tell the client. Silence on the line. Then a careful question: "And who looks after the bird?" The word was right, but only half of the call knew it. After this page, you know what such words mean, when they help, and which plain sentence works better.

## Learning objectives

After reading this page, you'll be able to:

- Explain each term you use in one plain sentence
- Choose words that fit the meeting and the listener
- Replace empty buzzwords with exact words
- Practise five new terms each week

## In short

The right word at the right time makes you sound **exact and experienced**. The wrong word, or too many, makes you sound like you only use fashionable words. This page lists terms that really help in daily work, grouped by situation:

1. Stand-ups and team meetings
2. Client meetings
3. Delivery and project management
4. Architecture
5. AI and LLMs
6. Cloud, data and engineering
7. Leadership and strategy

For each term you get **what it means**, **when to use it**, and **an example sentence** that you can say tomorrow.

> **The golden rule:** use a term only if you can explain it in one simple sentence when someone asks. With non-technical people, use the simple sentence.

Imagine a client call at 16:30. You say "the migration is on the critical path", and the finance director nods. Ten minutes later she asks, "So is it late or not?" Your word was right, but she did not understand it.

## Words you need

| Word | Simple meaning |
|---|---|
| Jargon | Special words that one group of people uses |
| Term | A word with a special meaning |
| Buzzword | A fashionable word with little real meaning |
| Stand-up | A short daily team meeting |
| Stakeholder | A person affected by the project, or with a say in it |
| Scope | The list of work that was agreed |
| Release | Giving a new version to users |
| Go-live | The day the system starts real use |
| Trade-off | You gain one thing and lose another |
| Model | The AI program that produces answers |

## Key takeaways

- Use a term only if you can explain it in **one simple sentence**.
- Use simple words with non-technical people.
- Exact terms (blast radius, trade-off, success criteria) make you sound experienced. Buzzwords (synergy, game-changer) do not.
- Use the same words that your client and leaders use.
- Learn **five terms a week**, and use each one once in real work.

## 1. Stand-ups and team meetings

| Term | What it means | Example |
|---|---|---|
| **Blocker** | Something that stops your work completely | "I have one blocker: the test environment is down." |
| **Dependency** | Your work needs someone else's work first | "The report screen has a dependency on Amit's API, due Wednesday." |
| **On track / at risk** | Short, clear status | "Integration is on track. The data migration is at risk." |
| **ETA** | Estimated time of arrival: when it will be done | "ETA for the fix is end of day tomorrow." |
| **Take it offline** | Discuss it after the meeting, with only the people involved | "Good question. Let's take it offline after stand-up." |
| **Parking lot** | A list of topics to discuss later | "I'll add caching to the parking lot for Thursday." |
| **Timebox** | A fixed time limit for a discussion or task | "Let's timebox this to ten minutes." |
| **Action item / owner** | A task from the meeting, and the person responsible | "Action item: update the diagram. Owner: me, by Friday." |
| **Heads-up** | A warning given early | "Quick heads-up: I'm on leave on the 20th." |
| **Bandwidth** | Available time or capacity | "I have bandwidth to review two PRs today." |
| **Sync up** | A short catch-up | "Anjali, can we sync up for 15 minutes after lunch?" |
| **Unblock** | Remove what is stopping someone | "I'll chase the client today to unblock the team." |
| **Spike** | A short investigation, with a time limit, to answer a question | "Let's do a two-day spike on whether Service Bus fits." |

**In plain English:** these are shared short names. With them, a team can say a lot in a few seconds. "Blocker" means "I'm stopped and need help", with no long explanation.

**An everyday comparison:** pilots and air traffic controllers use fixed phrases ("hold short", "cleared to land"). The radio is busy, so there is no time for extra talk. Everyone knows what each phrase means. But aviation phrases are fixed, while team words slowly change. So check that new people understand them the same way.

> **Limit:** short words only work between people who share them. A new team member, a partner in another country or a client at the stand-up may not understand "bandwidth" or "spike".

> You: "Neha, do you have bandwidth for a review?"
> Neha: "I think so. My internet is quite fast."
> You: "Sorry. Do you have an hour this afternoon?"

**Special cases:**

- **Everything is a "blocker".** Then the word loses its strength. Use it only for work that has fully stopped. Call the other problems a risk or a dependency.
- **"Take it offline" to avoid a topic.** If the topic never comes back, people stop trusting the phrase. When you delay a topic, name a person and a time.

> **Mini-challenge:** Anjali says in stand-up, "Bit of a blocker: the API docs are a bit unclear." Is it really a blocker?

<details><summary>Answer</summary>

Probably not. She can still work, only more slowly. Better: "Heads-up: the API docs are unclear on error codes. I'll ask Amit after stand-up." Keep "blocker" for "I can't move".

</details>

### Scenario: a crisp stand-up update

**Weak:**
> "Yesterday I was looking at the API, and there were some issues, and I talked to Amit, and I'm still working on it…"

**Strong:**
> "Yesterday: finished the order API. Today: writing tests. **Blocker:** none. **Heads-up:** the payment API has a **dependency** on the client's sandbox keys, so I've flagged it to the PM."

It has the same information, but takes 15 seconds. Everyone knows the exact situation.

## 2. Client meetings

| Term | What it means | Example |
|---|---|---|
| **Pain point** | A specific problem that hurts the client's business | "What's the biggest pain point in your month-end process?" |
| **Outcome** | The business result, not the technical product | "The outcome we're aiming for is reports ready before 7 am." |
| **Success criteria** | How we will know it worked, agreed at the start | "Can we agree the success criteria before we start the pilot?" |
| **Quick win** | A small improvement that you can deliver fast | "Automating the export is a quick win we could deliver in two weeks." |
| **Phased approach** | Delivering in stages instead of all at once | "I'd suggest a phased approach: reporting first, then integration." |
| **De-risk** | Reduce risk early | "A short proof of concept will de-risk the AI part before full investment." |
| **Alignment** | Agreement between people on goals or decisions | "Before we design, I want to make sure we have alignment on priorities." |
| **Stakeholder** | Anyone who is affected by the project or can influence it | "Who are the key stakeholders we should include in the review?" |
| **Sponsor** | The senior person who owns and pays for the project | "Could we get 15 minutes with the sponsor to confirm scope?" |
| **Sign-off** | Formal approval | "Once you sign off on the design, we'll start the build." |
| **Trade-off** | Gaining one thing by giving up another | "The trade-off is speed versus cost: option A is faster but costs more." |
| **Assumption** | Something we believe is true but have not checked | "We're working on the assumption that data volumes stay under 1 TB." |
| **Out of scope** | Not part of the agreed work | "Mobile access is out of scope for phase one, but we can plan it for phase two." |
| **ROI / TCO** | Return on investment / total cost of ownership | "Beyond the build cost, let's look at TCO: hosting, support and licences." |

### Scenario: handling a scope request politely

**Client:** "Can we also add mobile access?"

**Strong answer:**
> "That's a good idea. Right now it's **out of scope** for phase one, so we can protect the go-live date. Let me add it to the **phase two** backlog and give you an estimate, so you can decide with the full picture."

The words **out of scope** and **phase two** change a "no" into a plan.

**In plain English:** client words turn the talk to their business: what hurts, what success looks like, and what you will leave out on purpose.

**An everyday comparison:** a good doctor asks "where does it hurt?" (pain point) before talking about treatment. They also ask "what would you like to be able to do again?" (outcome). But a patient rarely bargains about the work. A client always does.

> **Limit:** some of these words matter in a contract. "Sign-off" and "out of scope" may be used in a statement of work (the written work agreement). Use them in the same way as the contract.

**Special cases:**

- **People forget a spoken assumption by Friday.** Write it in the RAID log or the meeting notes. If you do not, it is only a hope.
- **"Quick win" becomes a promise.** Clients hear a date. Say "a likely quick win, which I'll confirm after a look at the code".

> **Mini-challenge:** in the first five minutes of a first project meeting, the client mentions a reporting feature. You reply, "That's out of scope." What went wrong?

<details><summary>Answer</summary>

The timing and the tone. If you do not yet understand their pain points, "out of scope" sounds like you are protecting yourself. Ask first ("What would that report let you do?"). Then offer it as an option for phase two.

</details>

## 3. Delivery and project management

| Term | What it means | Example |
|---|---|---|
| **MVP** | Minimum viable product: the smallest version that delivers real value | "For the MVP, let's support one region and two report types." |
| **Scope creep** | Requirements growing without changing time or budget | "We're seeing scope creep. Three new reports were added this sprint." |
| **Critical path** | The chain of tasks that decides the end date | "Database access is on the critical path. Any delay moves go-live." |
| **Definition of done** | The agreed checklist before a task counts as finished | "Tests and documentation are part of our definition of done." |
| **Velocity** | How much work a team completes per sprint | "Our velocity is steady at about 40 points." |
| **Burn-down** | A chart that shows the remaining work over time | "The burn-down shows we'll finish two days late unless we cut scope." |
| **RAID log** | A list of Risks, Assumptions, Issues and Dependencies | "I've added the access delay to the RAID log as an issue." |
| **UAT** | User acceptance testing: users confirm it meets their needs | "UAT starts Monday with five users from finance." |
| **Go / no-go** | The final decision meeting before release | "Go/no-go is Friday at 4 pm, based on UAT results." |
| **Cutover** | The planned switch from the old system to the new one | "Cutover is Saturday night, with rollback ready." |
| **Rollback** | Undoing a release to the last working version | "If smoke tests fail, we roll back within 15 minutes." |
| **Hypercare** | A time of extra support just after go-live | "We'll provide two weeks of hypercare after launch." |
| **RCA** | Root cause analysis: finding the real cause of a problem | "We'll share the RCA by Wednesday." |
| **Post-mortem / retrospective** | A blame-free review after an incident or sprint | "Let's hold a blameless post-mortem on Monday." |

Many of these terms name the steps of one release, in order:

```mermaid
stateDiagram-v2
  state "Go or no-go meeting" as GoNoGo
  state "Blameless post-mortem and RCA" as Review
  [*] --> Build
  Build --> UAT: meets the definition of done
  UAT --> GoNoGo: users confirm it meets their needs
  GoNoGo --> Build: no-go
  GoNoGo --> Cutover: go
  Cutover --> Hypercare: smoke tests pass
  Cutover --> Rollback: smoke tests fail
  Rollback --> Review: last working version restored
  Review --> Build: fix the root cause
  Hypercare --> [*]: extra support period ends
```

**In plain English:** delivery words say where a piece of work is on its way to users, and what happens if something goes wrong. Some of them name a thing that you'd miss without the word. For example, nobody asks for scope creep. They ask for "one small filter", and next week for "the same filter in the export".

**An everyday comparison:** think of a wedding. Booking the venue is on the **critical path** (if it moves, the date moves). The practice run is **UAT**. Checking in the morning that the food company has arrived is the **go/no-go**. Moving guests from the ceremony to the party is the **cutover**. The aunt who solves problems all evening is **hypercare**. But you can roll back a release. You cannot roll back a wedding.

**A worked example: a two-minute go/no-go.**

> "UAT: 46 of 48 cases passed (illustrative); the two failures are cosmetic and logged. Rollback tested on Wednesday in 12 minutes. Hypercare rota agreed for two weeks. My recommendation: **go**. Any objections?"

> **Limit:** velocity helps one team to plan. It is not a productivity score. If you compare two teams' points, or set velocity as a target, the points grow but no extra work gets done.

**Special cases:**

- **Rollback is not always possible.** After a one-way data migration, the old version cannot read the new data. Plan a **roll forward** (a quick release that fixes it) and say this at go/no-go.
- **Hypercare with no names** is only a hope. Agree who answers each type of problem, and until when.

> **Mini-challenge:** your team's velocity is 40 points; another team's is 60. A manager asks why your team is slower. What do you say?

<details><summary>Answer</summary>

Each team decides its own point size, so you cannot compare points. Answer with results: features delivered, lead time (time from request to delivery) and defects found after release.

</details>

## 4. Architecture

| Term | What it means | Example |
|---|---|---|
| **NFRs (non-functional requirements)** | How well the system must work: speed, security, availability | "Before choosing the database, let's pin down the NFRs: volume, latency and uptime." |
| **ADR** | Architecture Decision Record: a short note on a decision and why | "I'll capture this in an ADR so we don't re-debate it." |
| **Coupling / cohesion** | How much parts depend on each other / how focused each part is | "These two services are tightly coupled. A change in one breaks the other." |
| **Separation of concerns** | Each part does one job | "Keeping validation separate from the API is a cleaner separation of concerns." |
| **Single point of failure** | One part that, if it fails, stops everything | "The single file server is a single point of failure." |
| **Blast radius** | How much breaks if something goes wrong | "Splitting the jobs reduces the blast radius of a failure." |
| **Idempotent** | Running it twice gives the same result as once | "The load is idempotent, so retries can't create duplicates." |
| **Eventual consistency** | Data becomes consistent after a short delay, not instantly | "The dashboard is eventually consistent, up to a minute behind." |
| **Event-driven** | Parts react to events. They do not call each other directly | "An event-driven design lets new consumers subscribe without changing the source." |
| **Strangler fig pattern** | Replacing an old system slowly, one piece at a time | "We'll use a strangler fig approach: move one module at a time." |
| **Horizontal / vertical scaling** | Adding more machines / making one machine bigger | "Functions scale horizontally, so peak load isn't a concern." |
| **SLA / SLO / SLI** | Promise to the customer / internal target / the actual measurement | "Our SLO is 99.9% availability; the SLA in the contract is 99.5%." |
| **RTO / RPO** | How fast we must recover / how much data we can afford to lose | "The business accepts an RTO of four hours and an RPO of 15 minutes." |
| **Observability** | Knowing what the system is doing from logs, metrics and traces | "We need better observability. Right now we find failures from users." |
| **Technical debt** | Shortcuts that make later changes slower and riskier | "This quick fix adds technical debt. Let's schedule the proper fix next sprint." |
| **Reference architecture** | A standard design that others can reuse | "This could become our reference architecture for AI integration." |
| **Well-Architected Framework** | Cloud design advice from Microsoft and AWS: reliability, security, cost, operations, performance (AWS adds a sixth pillar, sustainability) | "Let's review the design against the Azure Well-Architected pillars." |
| **Zero trust** | Never trust by default; always verify every access | "Following zero trust, every service authenticates, even inside the network." |

These are the two groups that people confuse most, drawn with the example numbers from the table:

```mermaid
flowchart LR
  subgraph rec["RPO and RTO"]
    copy["Last safe copy<br/>of the data"]
    fail["Failure"]
    back["Service<br/>running again"]
    copy -->|"RPO · at most 15 minutes of data lost"| fail
    fail -->|"RTO · at most four hours to recover"| back
  end
  subgraph rel["SLI, SLO and SLA"]
    sli["SLI<br/>the actual measurement"]
    slo["SLO<br/>internal target 99.9%"]
    sla["SLA<br/>contract promise 99.5%"]
    sli -->|"checked against"| slo
    slo -->|"kept stricter than"| sla
  end
```

### Scenario: a design review with the client's architect

**Client architect:** "Why not just put everything in one database?"

**Strong answer using precise terms:**
> "We could, and it's simpler to start. The **trade-off** is the **blast radius**: one heavy report could slow down live transactions. Separating reporting from transactions keeps them independent. Given your **NFR** of sub-second response at peak, I'd recommend separating them. I'll write up the reasoning in an **ADR** so the decision is on record."

Four exact terms, and each one does real work. There are no empty words.

**In plain English:** architecture words name qualities (how fast, how safe, how easy to recover). They also name decisions (what we chose and why). So a design talk can be about facts, not personal taste. For example, somebody asks a year later: "Why did we take two databases?" With an ADR, the answer takes two minutes. Without one, it takes a meeting.

**An everyday comparison:** think of building a house. The NFRs are "must sleep six and survive a monsoon (heavy rain season)". Blast radius is why you add fire doors. A single point of failure is the only staircase. But a house rarely gets twice as many people in one night. A system can.

> **Limit:** engineers like these terms, but senior managers stop listening. To a CFO, say "a retry can't charge the customer twice", not "idempotent". Also, SLA is a contract term with money attached. Never say an SLA number unless it is in the contract. To learn more, see [SLA vs SLO](#sre-slos/h-sla-vs-slo-and-the-99-99-promise) and [RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything).

**Special cases:**

- **"Eventually consistent" with no number** worries people. Give the time: "up to a minute behind".
- **An SLO weaker than the SLA** means you break the contract before your own alarms start. Keep the SLO stricter.

> **Mini-challenge:** the business agrees an RPO of 15 minutes. Backups run every hour. Does the design meet it?

<details><summary>Answer</summary>

No. If it fails just before the next backup, you could lose up to one hour of data. You need continuous log shipping or replication (copying changes all the time) with a delay under 15 minutes. Or you must honestly discuss changing the RPO.

</details>

## 5. AI and LLMs

| Term | What it means | Example |
|---|---|---|
| **LLM** | Large language model: AI that understands and generates text | "We'll use an LLM to draft the summaries, with a human reviewing them." |
| **Prompt / system prompt** | Instructions given to the model / the standing instructions for its role | "The system prompt tells the model to answer only from the provided documents." |
| **Tokens** | The small pieces of text that models read and charge for | "Longer documents mean more tokens, so higher cost and latency." |
| **Context window** | How much text the model can read at one time | "The full contract won't fit in the context window, so we'll retrieve the relevant sections." |
| **Hallucination** | The model says something false, and sounds sure | "Grounding reduces hallucinations because the model answers from real sources." |
| **RAG** | Retrieval-augmented generation: search your documents first, then answer from them | "RAG lets us use the firm's own runbooks without retraining any model." |
| **Grounding** | Making the model answer only from facts that you give it | "Every answer is grounded in retrieved documents and shows its sources." |
| **Embeddings** | Numbers that capture the meaning of text, for meaning-based search | "We create embeddings for each chunk so we can search by meaning." |
| **Vector database** | A database that stores embeddings and searches by similarity | "Chroma DB is our vector database for the pilot." |
| **Chunking** | Splitting documents into small pieces before embedding | "Chunking by section heading gave better answers than fixed sizes." |
| **Hybrid search / reranking** | Using keyword and meaning search together / putting the best results first | "Hybrid search with reranking fixed the issue with product codes." |
| **Fine-tuning** | Further training a model on your own examples | "We don't need fine-tuning yet. RAG covers this use case more cheaply." |
| **Temperature** | How random or creative the model's output is | "We set temperature to zero for extraction so results are consistent." |
| **Structured output** | Forcing the model to reply in a fixed format, like JSON | "Structured output guarantees every response matches the template." |
| **Tool / function calling** | The model asks your code to run a specific function | "For BMI and dates, the model uses tool calling instead of doing the maths itself." |
| **Agent / agentic** | AI that plans and does several steps, using tools | "An agentic workflow can look up the code, validate it and fill the form." |
| **Guardrails** | Checks that keep AI behaviour safe and within rules | "Guardrails block prompt injection and mask patient data." |
| **Prompt injection** | Hidden text that tries to trick the AI into ignoring its rules | "We scan every note for prompt injection before it reaches the model." |
| **Human in the loop** | A person reviews or approves AI output | "For clinical data, we keep a human in the loop for final approval." |
| **Evals (evaluations)** | Regular tests of AI quality against known good answers | "No prompt change ships without passing the evals." |
| **LLMOps** | Running AI in production: monitoring, versioning, evaluation, cost | "We need basic LLMOps: prompt versions, cost tracking and quality dashboards." |
| **MCP (Model Context Protocol)** | An open standard for connecting AI assistants to tools and data | "Exposing our systems through MCP would let different AI assistants use them in the same way." |
| **Responsible AI** | Designing AI to be fair, safe, transparent and accountable | "Our responsible AI checklist covers bias, privacy and explainability." |

Follow one question from top to bottom. Look at the end, where the assistant may also say that it found nothing:

```mermaid
sequenceDiagram
  participant U as User
  participant A as Assistant app
  participant V as Vector database
  participant L as LLM
  U->>A: Asks a question
  A->>A: Guardrails scan for prompt injection
  A->>V: Hybrid search using the question's embedding
  V-->>A: Matching chunks, reranked by relevance
  A->>L: System prompt plus the retrieved chunks
  L-->>A: Draft answer grounded in those chunks
  alt The sources support the answer
    A-->>U: Answer with links to its sources
  else No support found
    A-->>U: Says so instead of guessing
  end
  Note over A,L: Evals test this whole path before every release
```

### Scenario: explaining AI risk to a client executive

**Executive:** "Can't the AI just make things up?"

**Strong answer:**
> "It can. That's called **hallucination**, and it's the main risk. We handle it in three ways. First, **grounding**: the AI answers only from your own documents and shows its sources. Second, **guardrails**: if it can't find support for an answer, it says so instead of guessing. Third, **evals**: we test it against hundreds of known questions before every release. And for anything high-stakes, a person stays **in the loop**."

The executive hears that you know the name of the risk, and that you have a clear plan for it.

**In plain English:** AI words describe three things: how you tell a model what to do, what it may look at, and how you check that it did not invent things.

**An everyday comparison:** RAG and grounding are like an **open-book exam**. The student may only answer from the pages in front of them, and must name the page. Hallucination is the confident quiz player who guesses and never says "I don't know". But a student can see when the book does not answer the question. A model needs guardrails to notice that.

> **Limit:** grounding **reduces** hallucination, but does not remove it. The model can still read a correct source wrongly. So keep evals and a human in the loop in the plan. To learn why it happens, see [Hallucinations: why confident nonsense happens](#azure-how-ai-thinks/h-9-hallucinations-why-confident-nonsense-happens).

**Special cases:**

- **"Temperature zero means identical answers."** Not exactly. Answers can still change a little between runs. Say "much more consistent", and check with evals. Do not just assume.
- **A bigger context window is not better search.** Models can miss facts hidden in very long inputs. Often it works better to find only the right few chunks.

> **Mini-challenge:** a client executive (senior manager) says, "So you'll fine-tune the model on our policy documents?" The goal is to answer staff questions about policies that change every month. Which better term should you suggest?

<details><summary>Answer</summary>

**RAG**. The policies change every month. With RAG you update the documents, not the model, and every answer can name its source. Fine-tuning is good for changing the model's style or format, not for keeping facts up to date.

</details>

## 6. Cloud, data and engineering

| Term | What it means | Example |
|---|---|---|
| **CI/CD** | Building, testing and releasing code automatically | "With CI/CD, every merge is tested and deployable within minutes." |
| **Infrastructure as code (IaC)** | Describing cloud resources in code (Bicep, Terraform) | "Environments are created by IaC, so test matches production." |
| **Shift left** | Finding problems earlier: testing and security from the start | "Let's shift security left and scan dependencies on every PR." |
| **Feature flag** | A switch that turns a feature on or off without a new release | "We'll release behind a feature flag and enable it for one region first." |
| **Blue-green / canary release** | Switch between two environments / release to a small group first | "A canary release to 5% of users lowers the risk." |
| **Landing zone** | A ready, secure base for running systems in the cloud | "The client's Azure landing zone defines networking and policies we must follow." |
| **FinOps** | Managing and reducing cloud costs | "A quick FinOps review found idle resources costing about 15% of the bill." |
| **ETL / ELT** | Extract-transform-load / extract-load, then transform inside the warehouse | "With Snowflake, ELT is simpler: load raw data first, transform in SQL." |
| **Data lineage** | Tracking where data came from and how it changed | "Data lineage lets auditors trace every number back to its source." |
| **Data contract** | An agreed data format and quality promise between the team that sends data and the team that uses it | "A data contract with the upstream team would stop these surprise schema changes." |
| **Reconciliation** | Checking loaded data matches the source | "Nightly reconciliation compares row counts and totals with Aladdin." |
| **Single source of truth** | One trusted place for a piece of data | "The warehouse becomes the single source of truth for positions." |
| **Latency / throughput** | How long one request takes / how many requests per second | "Latency is fine. Throughput at month-end is the concern." |

**In plain English:** these words describe how software is built, released, paid for and given data, in a safe and repeatable way. Two of them are often mixed up, latency and throughput. For example, a lift needs 30 seconds to the tenth floor: that's latency. At nine o'clock, 200 people wait in front of it. The lift is as fast as before, but its throughput is too low.

**An everyday comparison:** a restaurant's **soft opening** is like a canary release. First a few tables of friends, then everyone when the kitchen is ready. A **feature flag** is a dish that is cooked but not yet on the menu. But diners notice a bad dish. With a 5% canary, you need dashboards to notice problems.

**A worked example: explaining a safe release to a project manager.**

> "The new pricing screen ships on Tuesday behind a **feature flag**, switched off. Wednesday we turn it on for 5% of users, a **canary**. If errors stay at the normal rate for a day, we go to 100%. If not, we flip the flag off in seconds, with no redeploy."

> **Limit:** feature flags are easy to add but costly to forget. Each one doubles the number of cases to test. Remove a flag when its feature is fully live. Also, a canary only protects you if someone watches the right metric (measure).

**Special cases:**

- **ELT and personal data.** "Load raw first" also loads raw personal data into the warehouse. Hide or remove it on the way in.
- **"Single source of truth" can cause arguments.** Two departments may each think they own "the" customer list. Agree who owns each piece of data before you name a source of truth.

> **Mini-challenge:** "We'll do a canary release, so it's safe." What's missing?

<details><summary>Answer</summary>

What you will watch and when you will stop: the metric, the limit and who rolls back. Without these, a canary is only a slower full release.

</details>

## 7. Leadership and strategy

| Term | What it means | Example |
|---|---|---|
| **North star** | The main long-term goal that guides decisions | "Our north star is reports nobody has to fix by hand." |
| **Guiding principles** | A few rules that guide all decisions | "One guiding principle: no patient data in logs, ever." |
| **Disagree and commit** | Say that you disagree, then fully support the decision | "I'd have chosen differently, but I'll disagree and commit. Let's make it work." |
| **Psychological safety** | People feel safe to speak up and make mistakes | "Blameless post-mortems build psychological safety." |
| **Ownership** | Taking responsibility from start to finish | "I'll take ownership of the cutover plan." |
| **Force multiplier** | Something that makes the whole team more effective | "Good templates are a force multiplier. Every new report gets faster." |
| **Build vs buy** | Deciding whether to build software or use an existing product | "Before we build this, let's do a quick build-vs-buy comparison." |
| **Capability** | Something the organisation can now do again and again | "The goal is not one chatbot but a reusable AI capability." |
| **Roadmap** | A time-based plan of what comes next | "I'll share a three-phase roadmap next week." |

**In plain English:** leadership words describe how a team decides, disagrees and takes responsibility.

**An everyday comparison:** a cricket captain listens to the bowler's idea about where players should stand. Then the captain decides, and the bowler bowls with full effort. That is **disagree and commit**. But a captain's decision lasts one over (six balls). An architecture decision can last years, so write it down.

**A worked example: disagree and commit, said well.**

> "I'd still choose Event Hubs for the reasons in my note. But we've heard every view, and the team chose Service Bus. I'm committed: I'll write the ADR and own the load test."

> **Limit:** disagree and commit does not cover safety, legal or ethical (right and wrong) problems. If you "commit" to a design that leaks patient data, you share the blame. Raise it with someone senior instead.

> **Mini-challenge:** a teammate says "disagree and commit" and then secretly builds the option that they prefer. What went wrong?

<details><summary>Answer</summary>

They disagreed but didn't commit. The phrase only works if support after the decision is real.

</details>

## Words to use carefully (buzzword traps)

Some words are used so often that they sound empty. Use them only with something exact next to them.

| Overused | Better |
|---|---|
| "Leverage" | "use" |
| "Synergy" | say the actual benefit: "Both teams can share one data pipeline." |
| "Game-changer" / "revolutionary" | give the number: "cuts processing from 3 hours to 10 minutes" |
| "Circle back" (said often) | "I'll come back to you by Thursday." |
| "Low-hanging fruit" | "quick win", or name it: "the export button" |
| "AI-powered" (alone) | say what the AI actually does: "drafts the summary for review" |
| "Robust / scalable / seamless" (without proof) | add a number or fact: "handles 10× today's volume in tests" |

> **Limit:** if the client's own strategy slides say "leverage" or "AI-powered", do not correct them. Use their main word, then add the exact fact.

> **Mini-challenge:** rewrite "Our seamless, AI-powered solution leverages synergies across your data estate."

<details><summary>Answer</summary>

One way: "The assistant drafts the monthly summary from your three finance systems; a person reviews it before it's sent." It says what, from where, and who checks.

</details>

## Scenario: the same update, three ways

**Too vague (no jargon):**
> "Things are mostly okay but there might be a problem with the release."

**Too much jargon:**
> "We're leveraging synergies across the CI/CD pipeline to de-risk the go-live via a shift-left paradigm."

**Just right:**
> "We're **on track** for Friday's release. One **risk**: the database change needs a **rollback** plan, which I'll finish today. **Go/no-go** is Thursday at 4 pm."

The words are exact, each has a clear meaning, and the sentences are simple.

## How to learn these terms

1. **Pick five terms a week**, from the section closest to your current work.
2. **Use each one once** in a real meeting or message.
3. **Explain each one in one plain sentence** out loud. If you can't, don't use it yet.
4. **Notice** which terms your client and senior leaders use, and use the same words.

Step 3 is easy to try with a colleague:

> Amit: "We need better observability."
> Anjali: "In one plain sentence, please?"
> Amit: "I want to see that something is wrong before the users call us."
> Anjali: "Nice. Say that one to the client."

## Check your understanding

1. What's the difference between an SLO and an SLA?

<details><summary>Answer</summary>

The SLO is your internal target; the SLA is the promise in the contract, usually with penalties. Keep the SLO stricter.

</details>

2. A deploy has a one-way database migration. What should you say at go/no-go about rollback?

<details><summary>Answer</summary>

That rollback isn't possible after the migration, and what the roll-forward plan is.

</details>

3. Your policies change monthly. RAG or fine-tuning?

<details><summary>Answer</summary>

RAG: update the documents, not the model, and cite sources.

</details>

4. A colleague says "disagree and commit" about a design that breaks data-protection law. Does it apply?

<details><summary>Answer</summary>

No. You must report legal, safety and ethical problems to someone senior. You do not commit to them.

</details>

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 1: ADRs and agreed criteria solved a design disagreement.
- [Real-world case studies](#daily-case-studies-real-world), case 4 (Knight Capital): why terms like rollback, cutover and go/no-go matter in real life.

## Self-check

- Which five terms from this page will I use this week?
- Can I explain SLO vs SLA, and RTO vs RPO, without looking?
- Did I use any buzzword this week that I could replace with a number or a fact?

## Sources

- Scrum Guide (Schwaber and Sutherland): sprints, Daily Scrum, definition of done.
- Microsoft Azure Well-Architected Framework, and Google's *Site Reliability Engineering* book (SLIs, SLOs, SLAs, blameless post-mortems).
- Martin Fowler's writing on the strangler fig application and on technical debt.
- Michael Nygard's original article on Architecture Decision Records (ADRs).
- Anthropic's Model Context Protocol documentation; Microsoft and OpenAI documentation on RAG, embeddings and structured outputs.
- Amy Edmondson's research on psychological safety.
