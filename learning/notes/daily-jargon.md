---
title: Daily jargon · words that work in meetings
track: Daily
date: 2026-12-01
summary: The words and phrases experienced architects use in stand-ups, client meetings, design reviews and AI discussions, with what each means, when to use it and a real example sentence.
---

## In short

The right word at the right moment makes you sound **precise and experienced**. The wrong one, or too many, makes you sound like a buzzword generator. This page lists the terms that genuinely help in daily work, grouped by situation:

1. Stand-ups and team meetings
2. Client meetings
3. Delivery and project management
4. Architecture
5. AI and LLMs
6. Cloud, data and engineering
7. Leadership and strategy

For each term you get **what it means**, **when to use it**, and **an example sentence** you can say tomorrow.

> **The golden rule:** use a term only if you could explain it in one plain sentence if someone asks. And when talking to non-technical people, prefer the plain sentence.

Picture a client call at 16:30. You say "the migration is on the critical path", and the finance director nods. Ten minutes later she asks, "So is it late or not?" The word was right; the listener didn't share it.

## Key takeaways

- Use a term only if you can explain it in **one plain sentence**.
- Prefer plain words with non-technical audiences.
- Precise terms (blast radius, trade-off, success criteria) make you sound experienced; buzzwords (synergy, game-changer) don't.
- Mirror the language your client and leaders use.
- Learn **five terms a week**, and use each once in real work.

## 1. Stand-ups and team meetings

| Term | What it means | Example |
|---|---|---|
| **Blocker** | Something stopping your work completely | "I have one blocker: the test environment is down." |
| **Dependency** | Your work needs someone else's work first | "The report screen has a dependency on Ravi's API, due Wednesday." |
| **On track / at risk** | Short, clear status | "Integration is on track. The data migration is at risk." |
| **ETA** | Estimated time of arrival: when it'll be done | "ETA for the fix is end of day tomorrow." |
| **Take it offline** | Discuss it after the meeting, with only the people involved | "Good question. Let's take it offline after stand-up." |
| **Parking lot** | A list of topics to discuss later | "I'll add caching to the parking lot for Thursday." |
| **Timebox** | A fixed time limit for a discussion or task | "Let's timebox this to ten minutes." |
| **Action item / owner** | A task from the meeting, and the person responsible | "Action item: update the diagram. Owner: me, by Friday." |
| **Heads-up** | Early warning | "Quick heads-up: I'm on leave on the 20th." |
| **Bandwidth** | Available time or capacity | "I have bandwidth to review two PRs today." |
| **Sync up** | A short catch-up | "Divya, can we sync up for 15 minutes after lunch?" |
| **Unblock** | Remove what's stopping someone | "I'll chase the client today to unblock the team." |
| **Spike** | A short, time-limited investigation to answer a question | "Let's do a two-day spike on whether Service Bus fits." |

**In plain English:** these are shared labels that let a team say a lot in a few seconds. "Blocker" means "I'm stopped and need help", without a paragraph of explanation.

**The everyday analogy:** pilots and air traffic control use fixed phrases ("hold short", "cleared to land") because a busy radio channel has no room for chit-chat, and everyone knows exactly what each phrase commits them to. Where the analogy breaks: aviation phrases are standardised; team jargon drifts, so check new joiners share your meaning.

> **Boundary check:** shorthand only works between people who share it. A new joiner, an offshore partner or a client sitting in on stand-up may hear "bandwidth" or "spike" as noise.

**Edge cases and exceptions:**

- **Everything is a "blocker".** The word loses its force. Keep it for work that has completely stopped; call the rest a risk or a dependency.
- **"Take it offline" as a dodge.** If the topic never comes back, people stop trusting the phrase. Name an owner and a time when you park it.

> **Mini-challenge:** Divya says in stand-up, "Bit of a blocker: the API docs are a bit unclear." Is it really a blocker?

<details><summary>Answer</summary>

Probably not: she can still work, just more slowly. Better: "Heads-up: the API docs are unclear on error codes. I'll ask Ravi after stand-up." Save "blocker" for "I can't move".

</details>

### Scenario: a crisp stand-up update

**Weak:**
> "Yesterday I was looking at the API, and there were some issues, and I talked to Ravi, and I'm still working on it…"

**Strong:**
> "Yesterday: finished the order API. Today: writing tests. **Blocker:** none. **Heads-up:** the payment API has a **dependency** on the client's sandbox keys, so I've flagged it to the PM."

Same information, but in 15 seconds, and everyone knows exactly where things stand.

## 2. Client meetings

| Term | What it means | Example |
|---|---|---|
| **Pain point** | A specific problem that hurts the client's business | "What's the biggest pain point in your month-end process?" |
| **Outcome** | The business result, not the technical output | "The outcome we're aiming for is reports ready before 7 am." |
| **Success criteria** | How we'll know it worked, agreed upfront | "Can we agree the success criteria before we start the pilot?" |
| **Quick win** | A small improvement delivered fast | "Automating the export is a quick win we could deliver in two weeks." |
| **Phased approach** | Delivering in stages instead of all at once | "I'd suggest a phased approach: reporting first, then integration." |
| **De-risk** | Reduce risk early | "A short proof of concept will de-risk the AI part before full investment." |
| **Alignment** | Agreement between people on goals or decisions | "Before we design, I want to make sure we have alignment on priorities." |
| **Stakeholder** | Anyone affected by or influencing the project | "Who are the key stakeholders we should include in the review?" |
| **Sponsor** | The senior person who owns and funds the project | "Could we get 15 minutes with the sponsor to confirm scope?" |
| **Sign-off** | Formal approval | "Once you sign off on the design, we'll start the build." |
| **Trade-off** | Gaining one thing by giving up another | "The trade-off is speed versus cost: option A is faster but costs more." |
| **Assumption** | Something we believe is true but haven't confirmed | "We're working on the assumption that data volumes stay under 1 TB." |
| **Out of scope** | Not part of the agreed work | "Mobile access is out of scope for phase one, but we can plan it for phase two." |
| **ROI / TCO** | Return on investment / total cost of ownership | "Beyond the build cost, let's look at TCO: hosting, support and licences." |

### Scenario: handling a scope request politely

**Client:** "Can we also add mobile access?"

**Strong answer:**
> "That's a good idea. Right now it's **out of scope** for phase one, so we can protect the go-live date. Let me add it to the **phase two** backlog and give you an estimate, so you can decide with the full picture."

The words **out of scope** and **phase two** turn a "no" into a plan.

**In plain English:** client words point the conversation at their business: what hurts, what success looks like, and what you'll knowingly leave out.

**The everyday analogy:** a good doctor asks "where does it hurt?" (pain point) and "what would you like to be able to do again?" (outcome) before talking about treatment. Where the analogy breaks: a patient rarely negotiates scope; a client always does.

> **Boundary check:** some of these words carry contractual weight. "Sign-off" and "out of scope" may map to clauses in a statement of work, so use them as the contract does.

**Edge cases and exceptions:**

- **An assumption said aloud is forgotten by Friday.** Write it in the RAID log or the minutes, or it isn't an assumption, just a hope.
- **"Quick win" becomes a promise.** Clients hear a date. Say "a likely quick win, which I'll confirm after a look at the code".

> **Mini-challenge:** in the first five minutes of a kick-off, the client mentions a reporting feature, and you reply, "That's out of scope." What went wrong?

<details><summary>Answer</summary>

Timing and tone. Before you understand their pain points, "out of scope" sounds defensive. Ask first ("What would that report let you do?"), then offer it as a phase-two option.

</details>

## 3. Delivery and project management

| Term | What it means | Example |
|---|---|---|
| **MVP** | Minimum viable product: the smallest version that delivers real value | "For the MVP, let's support one region and two report types." |
| **Scope creep** | Requirements growing without changing time or budget | "We're seeing scope creep. Three new reports were added this sprint." |
| **Critical path** | The sequence of tasks that decides the end date | "Database access is on the critical path. Any delay moves go-live." |
| **Definition of done** | The agreed checklist before a task counts as finished | "Tests and documentation are part of our definition of done." |
| **Velocity** | How much work a team completes per sprint | "Our velocity is steady at about 40 points." |
| **Burn-down** | A chart showing remaining work over time | "The burn-down shows we'll finish two days late unless we cut scope." |
| **RAID log** | A list of Risks, Assumptions, Issues and Dependencies | "I've added the access delay to the RAID log as an issue." |
| **UAT** | User acceptance testing: users confirm it meets their needs | "UAT starts Monday with five users from finance." |
| **Go / no-go** | The final decision meeting before release | "Go/no-go is Friday at 4 pm, based on UAT results." |
| **Cutover** | The planned switch from the old system to the new one | "Cutover is Saturday night, with rollback ready." |
| **Rollback** | Undoing a release to the last working version | "If smoke tests fail, we roll back within 15 minutes." |
| **Hypercare** | A period of extra support right after go-live | "We'll provide two weeks of hypercare after launch." |
| **RCA** | Root cause analysis: finding the real cause of a problem | "We'll share the RCA by Wednesday." |
| **Post-mortem / retrospective** | A blame-free review after an incident or sprint | "Let's hold a blameless post-mortem on Monday." |

Many of these terms mark the steps of a single release, in order:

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

**In plain English:** delivery words describe where a piece of work is on its way to users, and what happens if it stumbles.

**The everyday analogy:** a wedding. The venue booking is on the **critical path** (slip it and the date moves); the rehearsal is **UAT**; the morning check that the caterer has arrived is the **go/no-go**; moving guests from the ceremony to the reception is the **cutover**; the aunt who sorts out problems all evening is **hypercare**. Where the analogy breaks: you can roll back a release, but not a wedding.

**A worked example: a two-minute go/no-go.**

> "UAT: 46 of 48 cases passed (illustrative); the two failures are cosmetic and logged. Rollback tested on Wednesday in 12 minutes. Hypercare rota agreed for two weeks. My recommendation: **go**. Any objections?"

> **Boundary check:** velocity is a planning aid for one team, not a productivity score. Compare two teams' points, or set velocity as a target, and the numbers inflate without any more work getting done.

**Edge cases and exceptions:**

- **Rollback isn't always possible.** After a one-way data migration, the old version can't read the new data. Plan a **roll forward** (a quick fix release) and say so at go/no-go.
- **Hypercare with no names** is just hope. Agree who answers which kind of issue, and until when.

> **Mini-challenge:** your team's velocity is 40 points; another team's is 60. A manager asks why your team is slower. What do you say?

<details><summary>Answer</summary>

Points are sized by each team, so they don't compare. Answer with outcomes instead: features delivered, lead time, defects found after release.

</details>

## 4. Architecture

| Term | What it means | Example |
|---|---|---|
| **NFRs (non-functional requirements)** | How well the system must work: speed, security, availability | "Before choosing the database, let's pin down the NFRs: volume, latency and uptime." |
| **ADR** | Architecture Decision Record: a short note on a decision and why | "I'll capture this in an ADR so we don't re-debate it." |
| **Coupling / cohesion** | How dependent parts are on each other / how focused each part is | "These two services are tightly coupled. A change in one breaks the other." |
| **Separation of concerns** | Each part does one job | "Keeping validation separate from the API is a cleaner separation of concerns." |
| **Single point of failure** | One part that, if it fails, stops everything | "The single file server is a single point of failure." |
| **Blast radius** | How much breaks if something goes wrong | "Splitting the jobs reduces the blast radius of a failure." |
| **Idempotent** | Running it twice gives the same result as once | "The load is idempotent, so retries can't create duplicates." |
| **Eventual consistency** | Data becomes consistent after a short delay, not instantly | "The dashboard is eventually consistent, up to a minute behind." |
| **Event-driven** | Parts react to events instead of calling each other directly | "An event-driven design lets new consumers subscribe without changing the source." |
| **Strangler fig pattern** | Gradually replacing an old system piece by piece | "We'll use a strangler fig approach: move one module at a time." |
| **Horizontal / vertical scaling** | Adding more machines / making one machine bigger | "Functions scale horizontally, so peak load isn't a concern." |
| **SLA / SLO / SLI** | Promise to the customer / internal target / the actual measurement | "Our SLO is 99.9% availability; the SLA in the contract is 99.5%." |
| **RTO / RPO** | How fast we must recover / how much data we can afford to lose | "The business accepts an RTO of four hours and an RPO of 15 minutes." |
| **Observability** | Being able to understand what the system is doing from logs, metrics and traces | "We need better observability. Right now we find failures from users." |
| **Technical debt** | Shortcuts that make future change slower and riskier | "This quick fix adds technical debt. Let's schedule the proper fix next sprint." |
| **Reference architecture** | A reusable, standard design others follow | "This could become our reference architecture for AI integration." |
| **Well-Architected Framework** | Cloud design guidance from Microsoft and AWS: reliability, security, cost, operations, performance (AWS adds a sixth pillar, sustainability) | "Let's review the design against the Azure Well-Architected pillars." |
| **Zero trust** | Never trust by default; always verify every access | "Following zero trust, every service authenticates, even inside the network." |

The two pairs people mix up most, drawn with the example numbers from the table:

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

Four precise terms, each one doing real work. No filler.

**In plain English:** architecture words name qualities (how fast, how safe, how recoverable) and decisions (what we chose and why), so a design discussion can be about facts rather than taste.

**The everyday analogy:** building a house. The NFRs are "must sleep six and survive a monsoon"; blast radius is why you fit fire doors; a single point of failure is the one staircase. Where the analogy breaks: houses rarely double their occupants overnight; systems do.

> **Boundary check:** these terms impress engineers and lose executives. To a CFO, "idempotent" is "a retry can't charge the customer twice". And SLA is a contract term with money attached: never quote an SLA number unless it's in the contract. For the full story, see [SLA vs SLO](#sre-slos/h-sla-vs-slo-and-the-99-99-promise) and [RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything).

**Edge cases and exceptions:**

- **"Eventually consistent" with no number** worries people. Give the window: "up to a minute behind".
- **An SLO looser than the SLA** means you'd breach the contract before your own alarms go off. Keep the SLO stricter.

> **Mini-challenge:** the business agrees an RPO of 15 minutes. Backups run every hour. Does the design meet it?

<details><summary>Answer</summary>

No. A failure just before the next backup could lose up to an hour of data. You need something like continuous log shipping or replication with a lag under 15 minutes, or an honest conversation about changing the RPO.

</details>

## 5. AI and LLMs

| Term | What it means | Example |
|---|---|---|
| **LLM** | Large language model: AI that understands and generates text | "We'll use an LLM to draft the summaries, with a human reviewing them." |
| **Prompt / system prompt** | Instructions given to the model / the standing instructions for its role | "The system prompt tells the model to answer only from the provided documents." |
| **Tokens** | The small pieces of text that models read and charge for | "Longer documents mean more tokens, so higher cost and latency." |
| **Context window** | How much text the model can consider at once | "The full contract won't fit in the context window, so we'll retrieve the relevant sections." |
| **Hallucination** | The model confidently states something false | "Grounding reduces hallucinations because the model answers from real sources." |
| **RAG** | Retrieval-augmented generation: search your documents first, then answer from them | "RAG lets us use the firm's own runbooks without retraining any model." |
| **Grounding** | Making the model base its answer on supplied facts | "Every answer is grounded in retrieved documents and shows its sources." |
| **Embeddings** | Numbers that capture the meaning of text, for meaning-based search | "We create embeddings for each chunk so we can search by meaning." |
| **Vector database** | A database that stores embeddings and searches by similarity | "Chroma DB is our vector database for the pilot." |
| **Chunking** | Splitting documents into small pieces before embedding | "Chunking by section heading gave better answers than fixed sizes." |
| **Hybrid search / reranking** | Combining keyword and meaning search / re-ordering results by relevance | "Hybrid search with reranking fixed the issue with product codes." |
| **Fine-tuning** | Further training a model on your own examples | "We don't need fine-tuning yet. RAG covers this use case more cheaply." |
| **Temperature** | How random or creative the model's output is | "We set temperature to zero for extraction so results are consistent." |
| **Structured output** | Forcing the model to reply in a fixed format, like JSON | "Structured output guarantees every response matches the template." |
| **Tool / function calling** | The model asks your code to run a specific function | "For BMI and dates, the model uses tool calling instead of doing the maths itself." |
| **Agent / agentic** | AI that plans and takes several steps, using tools | "An agentic workflow can look up the code, validate it and fill the form." |
| **Guardrails** | Checks that keep AI behaviour safe and within rules | "Guardrails block prompt injection and mask patient data." |
| **Prompt injection** | Hidden text that tries to trick the AI into ignoring its rules | "We scan every note for prompt injection before it reaches the model." |
| **Human in the loop** | A person reviews or approves AI output | "For clinical data, we keep a human in the loop for final approval." |
| **Evals (evaluations)** | Systematic tests of AI quality against known good answers | "No prompt change ships without passing the evals." |
| **LLMOps** | Running AI in production: monitoring, versioning, evaluation, cost | "We need basic LLMOps: prompt versions, cost tracking and quality dashboards." |
| **MCP (Model Context Protocol)** | An open standard for connecting AI assistants to tools and data | "Exposing our systems through MCP would let different AI assistants use them in the same way." |
| **Responsible AI** | Designing AI to be fair, safe, transparent and accountable | "Our responsible AI checklist covers bias, privacy and explainability." |

Here's where the main terms sit in one RAG request, from question to answer:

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

The executive hears that you know the risk by name, and that you have a concrete plan for it.

**In plain English:** AI words describe how a model is told what to do, what it's allowed to look at, and how you check it didn't make things up.

**The everyday analogy:** RAG and grounding are an **open-book exam**: the student may only answer from the pages in front of them, and must cite the page. Hallucination is the confident quiz guest who'd rather guess than say "I don't know". Where the analogy breaks: a student can tell when the book doesn't cover the question; a model needs guardrails to notice.

> **Boundary check:** grounding **reduces** hallucination; it doesn't remove it. The model can still misread a correct source. That's why evals and a human in the loop stay in the plan. More on causes in [Hallucinations: why confident nonsense happens](#azure-how-ai-thinks/h-9-hallucinations-why-confident-nonsense-happens).

**Edge cases and exceptions:**

- **"Temperature zero means identical answers."** Not quite: outputs can still vary slightly between runs. Say "much more consistent", and test with evals rather than assuming.
- **A bigger context window isn't better retrieval.** Models can miss facts buried in very long inputs; retrieving the right few chunks often works better.

> **Mini-challenge:** a client executive says, "So you'll fine-tune the model on our policy documents?" The use case is answering staff questions about policies that change monthly. What's the better term to steer towards?

<details><summary>Answer</summary>

**RAG**. Policies change monthly; with retrieval you update the documents, not the model, and every answer can cite its source. Fine-tuning suits changing the model's style or format, not keeping facts fresh.

</details>

## 6. Cloud, data and engineering

| Term | What it means | Example |
|---|---|---|
| **CI/CD** | Automatically building, testing and releasing code | "With CI/CD, every merge is tested and deployable within minutes." |
| **Infrastructure as code (IaC)** | Defining cloud resources in code (Bicep, Terraform) | "Environments are created by IaC, so test matches production." |
| **Shift left** | Finding problems earlier: testing and security from the start | "Let's shift security left and scan dependencies on every PR." |
| **Feature flag** | A switch to turn a feature on or off without redeploying | "We'll release behind a feature flag and enable it for one region first." |
| **Blue-green / canary release** | Switch between two environments / release to a small group first | "A canary release to 5% of users lowers the risk." |
| **Landing zone** | A pre-configured, secure foundation for cloud workloads | "The client's Azure landing zone defines networking and policies we must follow." |
| **FinOps** | Managing and optimising cloud spending | "A quick FinOps review found idle resources costing about 15% of the bill." |
| **ETL / ELT** | Extract-transform-load / extract-load, then transform inside the warehouse | "With Snowflake, ELT is simpler: load raw data first, transform in SQL." |
| **Data lineage** | Tracking where data came from and how it changed | "Data lineage lets auditors trace every number back to its source." |
| **Data contract** | An agreed format and quality promise between data producers and consumers | "A data contract with the upstream team would stop these surprise schema changes." |
| **Reconciliation** | Checking loaded data matches the source | "Nightly reconciliation compares row counts and totals with Aladdin." |
| **Single source of truth** | One trusted place for a piece of data | "The warehouse becomes the single source of truth for positions." |
| **Latency / throughput** | How long one request takes / how many requests per second | "Latency is fine. Throughput at month-end is the concern." |

**In plain English:** these words describe how software gets built, released, paid for and fed with data, safely and repeatably.

**The everyday analogy:** a restaurant's **soft opening** is a canary release: a few tables of friends first, the full room once the kitchen copes. A **feature flag** is the dish that's cooked but not yet on the menu. Where the analogy breaks: diners notice a bad dish; a 5% canary needs dashboards to notice anything.

**A worked example: explaining a safe release to a project manager.**

> "The new pricing screen ships on Tuesday behind a **feature flag**, switched off. Wednesday we turn it on for 5% of users, a **canary**. If errors stay at the normal rate for a day, we go to 100%. If not, we flip the flag off in seconds, with no redeploy."

> **Boundary check:** feature flags are cheap to add and costly to forget. Each one doubles the paths to test; remove a flag once its feature is fully live. And a canary only protects you if someone is watching the right metric.

**Edge cases and exceptions:**

- **ELT and personal data.** "Load raw first" also loads raw personal data into the warehouse. Mask or exclude it on the way in.
- **"Single source of truth" is political.** Two departments may each own "the" customer list. Agree who owns each data item before you name a source of truth.

> **Mini-challenge:** "We'll do a canary release, so it's safe." What's missing?

<details><summary>Answer</summary>

What you'll watch and when you'll stop: the metric, the threshold and who rolls back. Without those, a canary is just a slower full release.

</details>

## 7. Leadership and strategy

| Term | What it means | Example |
|---|---|---|
| **North star** | The main long-term goal that guides decisions | "Our north star is reports nobody has to fix by hand." |
| **Guiding principles** | A few rules that shape all decisions | "One guiding principle: no patient data in logs, ever." |
| **Disagree and commit** | Voice disagreement, then fully support the decision | "I'd have chosen differently, but I'll disagree and commit. Let's make it work." |
| **Psychological safety** | People feel safe to speak up and make mistakes | "Blameless post-mortems build psychological safety." |
| **Ownership** | Taking responsibility from start to finish | "I'll take ownership of the cutover plan." |
| **Force multiplier** | Something that makes the whole team more effective | "Good templates are a force multiplier. Every new report gets faster." |
| **Build vs buy** | Deciding whether to build software or use an existing product | "Before we build this, let's do a quick build-vs-buy comparison." |
| **Capability** | Something the organisation can now do repeatedly | "The goal is not one chatbot but a reusable AI capability." |
| **Roadmap** | A time-based plan of what comes next | "I'll share a three-phase roadmap next week." |

**In plain English:** leadership words describe how a team decides, disagrees and takes responsibility.

**The everyday analogy:** a cricket captain hears the bowler's view on field placement, makes the call, and the bowler then bowls to that field with full effort. That's **disagree and commit**. Where the analogy breaks: a captain's call lasts one over; an architecture decision can last years, so record it.

**A worked example: disagree and commit, said well.**

> "I'd still choose Event Hubs for the reasons in my note. But we've heard every view, and the team chose Service Bus. I'm committed: I'll write the ADR and own the load test."

> **Boundary check:** disagree and commit doesn't cover safety, legal or ethical problems. "Commit" to a design that leaks patient data and you're complicit; escalate instead.

> **Mini-challenge:** a teammate says "disagree and commit" and then quietly builds their preferred option. What's gone wrong?

<details><summary>Answer</summary>

They disagreed but didn't commit. The phrase only works if support after the decision is real.

</details>

## Words to use carefully (buzzword traps)

Some words are so overused that they can sound empty. Use them only with something specific next to them.

| Overused | Better |
|---|---|
| "Leverage" | "use" |
| "Synergy" | say the actual benefit: "Both teams can share one data pipeline." |
| "Game-changer" / "revolutionary" | give the number: "cuts processing from 3 hours to 10 minutes" |
| "Circle back" (said often) | "I'll come back to you by Thursday." |
| "Low-hanging fruit" | "quick win", or name it: "the export button" |
| "AI-powered" (alone) | say what the AI actually does: "drafts the summary for review" |
| "Robust / scalable / seamless" (without proof) | add a number or fact: "handles 10× today's volume in tests" |

> **Boundary check:** if the client's own strategy deck says "leverage" or "AI-powered", don't correct them. Mirror their headline word, then add the specific fact underneath it.

> **Mini-challenge:** rewrite "Our seamless, AI-powered solution leverages synergies across your data estate."

<details><summary>Answer</summary>

One way: "The assistant drafts the monthly summary from your three finance systems; a person reviews it before it's sent." What, from where, and who checks.

</details>

## Scenario: the same update, three ways

**Too vague (no jargon):**
> "Things are mostly okay but there might be a problem with the release."

**Too much jargon:**
> "We're leveraging synergies across the CI/CD pipeline to de-risk the go-live via a shift-left paradigm."

**Just right:**
> "We're **on track** for Friday's release. One **risk**: the database change needs a **rollback** plan, which I'll finish today. **Go/no-go** is Thursday at 4 pm."

Precise words, each with a clear meaning, in plain sentences.

## How to learn these terms

1. **Pick five terms a week**, from the section closest to your current work.
2. **Use each one once** in a real meeting or message.
3. **Explain each one in one plain sentence** out loud. If you can't, don't use it yet.
4. **Notice** which terms your client and senior leaders use, and mirror their language.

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

No. Legal, safety and ethical problems are escalated, not committed to.

</details>

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 1: ADRs and agreed criteria settled a design conflict.
- [Real-world case studies](#daily-case-studies-real-world), case 4 (Knight Capital): why terms like rollback, cutover and go/no-go matter in practice.

## Self-check

- Which five terms from this page will I use this week?
- Can I explain SLO vs SLA, and RTO vs RPO, without looking?
- Did I use any buzzword this week that I could replace with a number or fact?

## Sources

- Scrum Guide (Schwaber and Sutherland): sprints, Daily Scrum, definition of done.
- Microsoft Azure Well-Architected Framework, and Google's *Site Reliability Engineering* book (SLIs, SLOs, SLAs, blameless post-mortems).
- Martin Fowler's writing on the strangler fig application and on technical debt.
- Michael Nygard's original article on Architecture Decision Records (ADRs).
- Anthropic's Model Context Protocol documentation; Microsoft and OpenAI documentation on RAG, embeddings and structured outputs.
- Amy Edmondson's research on psychological safety.
