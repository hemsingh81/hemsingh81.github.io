---
title: Chapter 8 · Data and AI architecture governance
track: Enterprise Architecture
date: 2026-12-02
summary: Month 7 at NexaCorp, seventeen AI pilots are running on customer data with no owners, so you build data ownership, data products, contracts, classification, an AI intake with risk tiers, a model and agent register, and a paved AI road, without killing the pilots.
---

## In short

Every company wants AI. Very few know **whose data the AI is eating**.

> **Related tracks:** [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance); [LLMOps and AI Evaluation: Ch 10 · Enterprise AI governance, compliance and auditability](#llmops-governance).

In month 7, NexaCorp finds seventeen AI pilots running on customer data. Nobody approved them, and nobody can say who owns the data they use. Meanwhile the EU AI Act is coming into force in stages. This chapter shows you how to govern data and AI **without becoming the department of no**. It covers:

- **Data ownership comes first.** You can't govern AI on data that nobody owns. Every important dataset gets a named business owner, a steward and a classification.
- **Data products, not data swamps.** Domains publish data as products, each with an owner, a contract, quality promises and a catalogue entry. Data mesh principles help at scale, and they're overkill below it.
- **Contracts stop silent breakage.** A data contract is an API for data. When a producer changes a schema, the contract check fails in CI, not in a dashboard three weeks later.
- **AI gets a front door, not a wall.** One short intake form gives every use case a risk tier. Low-risk ideas get through in a day. High-risk ones get the full treatment: risk assessment, DPIA, human oversight and evaluation evidence.
- **A register is your memory.** Every model and agent in production has an entry: owner, purpose, data, tier, evaluation results and a kill switch.
- **Use standards as references, not religion.** ISO/IEC 42001 and the NIST AI RMF give you vocabulary and checklists. The EU AI Act gives you deadlines, and the Digital Omnibus (Regulation (EU) 2026/1744) has moved the high-risk ones to December 2027 and August 2028. Check EUR-Lex for later amendments.
- **The paved road beats policy.** The fastest way to stop shadow AI is a governed AI platform that's easier to use than a personal credit card.

> 🔗 **Deep dive:** This chapter stays at the enterprise level. The build-level detail lives in the [Azure AI Playbook · Production-ready and bulletproof](#azure-production) and the [Agentic SDLC · Ch 9 · The enterprise playbook](#agentic-enterprise).

## The organisational crisis

### Monday, month 7: the spreadsheet nobody wanted

It starts with a support ticket.

A customer, a sole-trader plumber in Leeds, emails NexaCorp's data protection officer. She has a simple question: *"Your renewal letter said my claim history was 'reviewed with the help of AI'. Which AI? What did it see? Who decided my premium?"*

The DPO forwards it to Jagdish Naidu, the CISO. Jagdish forwards it to Tanuja Rege, the Head of Data. Tanuja spends two days finding out. On Wednesday she walks into your office with a spreadsheet and closes the door.

"I asked every team lead one question," she says. "Are you using AI on customer data? I expected three answers. I got seventeen."

You read the list. It's worse than seventeen rows.

| # | Pilot | Team | Data used | Where it runs | Approved by |
|---|---|---|---|---|---|
| 1 | Claims summariser | Claims operations | Full claim files, including injury notes | A public chatbot, via copy and paste | Nobody |
| 2 | Renewal "risk nudge" | Pricing | Claim history and payment behaviour | A notebook in a personal Azure subscription | A team lead, verbally |
| 3 | Support copilot | Mohit's team | Ticket history with card fragments | Azure OpenAI in a sandbox subscription | Mohit |
| 4 | AI copywriter | Marketing | 40,000 customer emails and names | A SaaS tool bought on a credit card | Marketing manager |
| 5 | Fraud signals agent | Payments | Transaction data | Microsoft Foundry, prototype | Nitin, in a Teams chat |
| 6 | Underwriting assistant | Commercial lines | Business financials and owner details | Spreadsheet plus a plugin | Nobody |
| 7–17 | Meeting bots, code assistants, a CV screener, a churn model… | Various | Various | Various | Mostly nobody |

Two rows make your stomach drop:

- **Row 6** helps decide whether NexaCorp offers **premium finance** to small businesses. Many of those businesses are sole traders, so they are natural people. An AI system that assesses the creditworthiness of natural persons is on the EU AI Act's high-risk list.
- **Row 17** is a **CV screener** that the people team trialled for engineering hiring. AI used for recruitment is high-risk too.

Neither team knew. Why would they? Nobody told them.

> **War story:** The claims summariser in row 1 was the most popular tool in the company. Claims handlers loved it because it cut their reading time in half. It was also the most dangerous. Every pasted claim file left NexaCorp's control, including injury details, which are health data and so special-category data under GDPR. The handlers weren't careless. The paved road didn't exist, so they made their own.

### How deep does it go?

You spend the rest of the week pulling on threads. Each one leads to the same root cause: **nobody owns the data**.

| Symptom | What you found | Root cause |
|---|---|---|
| "Customer" means six things | Six databases each have a `customer` table, with different keys, fields and definitions of "active" | No master data, no owner of the customer concept |
| Nobody can answer the plumber | No system records which AI touched which record | No lineage and no AI register |
| Copies everywhere | Claims data exists in 9 places, including 3 storage accounts nobody can explain | No data products, so teams copy instead of consuming |
| Dashboards silently wrong | A payments team renamed a column and broke the finance revenue report for 3 weeks | No data contracts |
| Labels mean nothing | 4% of files carry a sensitivity label, mostly "General" by default | No classification scheme anyone enforces |
| AI costs invisible | £38K (illustrative) of Azure OpenAI spend last month, spread across 6 subscriptions | No AI platform and no chargeback |
| No lawful basis on file | The marketing copywriter used customer emails for a purpose nobody told customers about | No privacy review in the path of AI work |

Kamini Sarin, the CFO, notices the AI spend line before anyone else does. She has been watching the cloud bill since [Chapter 6](#ea-finops). "We've just got the £400K under control," she says. "I'm not having a second one grow in the dark."

### The meeting with Anirudh

On Friday, Sushant Grover, the CTO, takes you and Tanuja to see Anirudh Bhalla, the CEO.

Anirudh has read one page about the plumber's email. That's all he reads.

"Let me be clear about two things," he says. "One: I want AI in this business. Our competitors are shipping it, and our claims team is faster because of it. Two: I do not want to read about NexaCorp in the press because a chatbot leaked an injury report. I don't want a lecture on regulation either. I want a plan by the end of the month that keeps the good pilots alive and makes the bad ones safe."

Then he looks at you. "And I don't want a committee that takes nine weeks to say yes. I've heard about the last architecture team."

On the way out, Jagdish catches your arm. "The EU AI Act," he says quietly. "The prohibited practices already apply. General-purpose AI rules already apply. The high-risk obligations were due in August 2026, and the Digital Omnibus moved them to December 2027. Our lawyers say whether our pilots are high-risk 'depends'. I need an inventory either way, because I can't classify what I can't see."

You now have three jobs that pull in different directions:

1. **Keep the value.** The claims summariser alone saves real hours every week.
2. **Close the risk.** Customer data is leaving the building, and two pilots may be high-risk systems.
3. **Don't become the bottleneck.** Gayatri Khanna, the VP Product, has already told Sushant she'll "route around anything that looks like a committee".

> **Aha!** This isn't an AI problem. It's a **data ownership** problem that AI made visible. AI simply moves data faster and further than any report ever did. Fix ownership, classification and lineage first, and AI governance becomes a thin, fast layer on top. Skip them, and every AI review turns into an archaeology dig.

## The framework in plain English

### Data and AI governance in one picture

Think of NexaCorp's data as a restaurant kitchen.

- **Ingredients** are the data: claims, policies, payments, customers.
- **Suppliers** are the domains that produce it: the claims team, payments, underwriting.
- **Labels on the containers** are the classification: "contains nuts" or "raw chicken".
- **The recipe card** is the data contract: what's in this dish, and what it promises.
- **The head chef** is the data owner, who decides who may cook with what.
- **The food-safety inspector** is governance, who checks the kitchen without cooking every meal.
- **New dishes** are AI use cases. Each one is tasted before it goes on the menu, and the riskier the dish, the harder the tasting.

A good kitchen doesn't make the inspector taste every plate. It makes **safe cooking the normal way to cook**. That's the whole idea of this chapter.

```mermaid
flowchart LR
  subgraph own["1 · Own and describe"]
    A["Name an owner<br/>for each domain"] --> B["Classify and label<br/>the data"]
    B --> C["Publish data products<br/>with contracts"]
  end
  subgraph use["2 · Use safely"]
    D["AI use-case intake<br/>one short form"] --> E["Risk tier<br/>0 to 3"]
    E --> F["Controls scaled<br/>to the tier"]
  end
  subgraph run["3 · Run and prove"]
    G["Register the model<br/>or agent"] --> H["Evaluate and<br/>monitor"]
    H --> I["Review, retrain<br/>or retire"]
  end
  C --> D
  F --> G
  I -->|"lessons feed back"| A
```

Three loops, in order. **Own and describe** the data. **Use it safely** with a fast front door for AI. **Run and prove** that each model or agent still behaves. Nothing here is new; what's new is doing it at the speed product teams expect.

### Data ownership: every dataset needs a name on it

The most important sentence in data governance is short: **"That's mine."**

When nobody owns a dataset, three things happen. Nobody fixes its quality, because it isn't their job. Nobody says no to risky uses, because nobody has the authority. And every new team makes its own copy, because asking permission has no address.

You need four roles, and the names matter less than the split:

| Role | Who at NexaCorp | What they decide | What they don't do |
|---|---|---|---|
| **Data owner** | A business leader, for example the Head of Claims for claims data | Who may use the data, for what purpose, at what risk | Write pipelines |
| **Data steward** | A senior analyst or product manager in the domain | Definitions, quality rules, the catalogue entry, answering questions | Approve high-risk uses alone |
| **Data custodian** | The engineering team that runs the store | Security, backups, access mechanics, the pipeline | Decide purpose |
| **Data governance lead** | Tanuja, with a small federated council | The shared rules: classification, contracts, retention, the catalogue | Own every dataset centrally |

> **Watch out!** The owner must be a **business** person, not the database team. Engineers can tell you where the claims data lives. Only the Head of Claims can say whether it's acceptable to use injury notes to train a summariser. If you make IT the owner of everything, you get perfect backups and nobody who can make a purpose decision.

How do you get owners in practice? You don't send an email asking for volunteers. You use the [capability map from Chapter 2](#ea-capabilities). Each business capability already has an accountable leader. The data that capability creates belongs to that leader. In one afternoon, Tanuja and you map NexaCorp's 30 databases to 11 capabilities and get a draft owner for 26 of them. The other four turn out to be abandoned, and two are deleted within the month.

### Domains and data products

Once data has owners, the next question is how other teams **use** it without copying it nine times.

The answer is to treat important data as a **product**. A data product is not just a table. It's a table, or a set of tables, files or events, plus everything a consumer needs to trust it:

- a named **owner** and a support channel;
- a **contract**: schema, meaning, quality promises and how changes are announced;
- a **classification** and access rules;
- **freshness and availability** promises (for example "updated hourly, 99.5% of the time");
- a **catalogue entry** so people can find it;
- **lineage**, so you can see where it came from and who depends on it.

Zhamak Dehghani's data mesh work lists qualities a data product should have. Paraphrased, it should be discoverable, addressable, understandable, trustworthy, natively accessible, interoperable, valuable on its own and secure. If a consumer has to message the producer on Teams to understand a column, it isn't a product yet.

Here's the model NexaCorp ends up with. It's the EA metamodel from [Chapter 1](#ea-what-is), extended with data and AI:

```mermaid
erDiagram
  BUSINESS_CAPABILITY ||--o{ DATA_DOMAIN : "creates data in"
  DATA_DOMAIN ||--|{ DATA_PRODUCT : "publishes"
  DATA_DOMAIN ||--|| DATA_OWNER : "is accountable to"
  DATA_PRODUCT ||--|| DATA_CONTRACT : "is described by"
  DATA_PRODUCT }o--|| CLASSIFICATION : "is labelled"
  DATA_PRODUCT ||--o{ AI_USE_CASE : "feeds"
  AI_USE_CASE ||--|| RISK_TIER : "is assigned"
  AI_USE_CASE ||--o{ MODEL_OR_AGENT : "is delivered by"
  MODEL_OR_AGENT ||--o{ EVALUATION_RUN : "is proven by"
  TEAM ||--o{ DATA_PRODUCT : "builds and runs"
  TEAM ||--o{ MODEL_OR_AGENT : "builds and runs"
```

Read it out loud: a capability creates data in a domain; the domain publishes data products; each product has a contract and a label; AI use cases consume data products; each use case has a risk tier and is delivered by registered models or agents, which are proven by evaluation runs. If you can answer every line of that diagram for a given AI feature, you can answer the plumber's email.

> 🔗 **Deep dive:** "Who owns the data?" at the service level, including database-per-service and why the API is the only door, is covered in [Services · Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door). Domain boundaries come from DDD: see [Design Patterns · Ch 2 · Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping).

### Data mesh: the four principles, and when not to

Data mesh is a set of ideas, not a product you can buy. Dehghani describes four principles:

1. **Domain-oriented ownership.** The teams closest to the data own it and publish it, instead of handing everything to a central data team.
2. **Data as a product.** As above: owners, contracts, quality and discoverability.
3. **Self-serve data platform.** A platform team gives domains the tools to publish products easily: storage, pipelines, catalogue registration, access control.
4. **Federated computational governance.** A small council sets global rules (classification, interoperability, privacy), and the platform **enforces them in code**, rather than a central team reviewing everything by hand.

That fourth principle is the one EAs love, because it's [governance as code from Chapter 7](#ea-governance) applied to data.

Now the honest part. Data mesh assumes you have many domains, each with enough engineering muscle to own a data product properly, and a platform team that can build self-serve tooling. Many companies adopt the vocabulary without those conditions and end up with **distributed data swamps**: twenty half-owned datasets instead of one central one.

```mermaid
flowchart TB
  Q1{"More than about 8 domains<br/>producing analytical data?"}
  Q1 -->|"no"| C1["Central data team<br/>with named business owners"]
  Q1 -->|"yes"| Q2{"Do domains have engineers<br/>who can own a pipeline?"}
  Q2 -->|"no"| C2["Hub and spoke<br/>central build, domain ownership"]
  Q2 -->|"yes"| Q3{"Is there a platform team<br/>for self-serve tooling?"}
  Q3 -->|"no"| C3["Build the platform first<br/>keep the hub meanwhile"]
  Q3 -->|"yes"| C4["Data mesh principles<br/>federated governance in code"]
```

NexaCorp has 22 engineering teams but only about 9 genuine data-producing domains, and most domain teams have no data engineers. So Tanuja and you choose **hub and spoke**:

- **Domains own** their data products: the owner, the definitions and the contract.
- **Tanuja's central team builds** most pipelines for now, on one shared platform.
- **Two mature domains**, payments and claims, publish their own products from day one, as the pilot for a future mesh.

You write it as an ADR, of course. The key line in the consequences section says: *"We will revisit full domain ownership of pipelines when at least five domains have a data engineer. We are not adopting data mesh as a brand; we are adopting its ownership and contract principles."*

> **Ivory tower alert:** The fastest way to make data teams hate you is to announce "We're doing data mesh" in an all-hands and then publish a 30-page "data product standard" before a single product exists. Start with **one** real data product that a real consumer uses, and write the standard from what you learned.

### Master and reference data: the "customer" with six definitions

Some data is shared by almost everyone. If every team defines it differently, nothing joins up and AI models learn contradictions.

There are two kinds:

- **Master data** describes the core things the business deals with: customers, policies, products, merchants, brokers. It changes slowly and is referenced everywhere.
- **Reference data** is the small, controlled lists everything else uses: country codes, currency codes, policy statuses, claim types, industry codes.

At NexaCorp, "customer" lives in six systems. Payments thinks a customer is a merchant account. Insurance thinks it's a policyholder. Marketing thinks it's an email address. Support thinks it's whoever raised a ticket. None of them are wrong; they're just different views of the same real-world business.

The fix isn't to force one giant customer table. It's to agree a **golden identifier** and a **master record** for the few attributes everyone needs, and let each domain keep its own view.

There are four classic styles of master data management (MDM). Here they are in plain words:

| Style | How it works | Effort | When it fits |
|---|---|---|---|
| **Registry** | A central index maps each system's IDs to one golden ID; data stays where it is | Low | You mostly need to *match* records across systems |
| **Consolidation** | Copies flow into a central hub that builds a golden record for reporting and analytics | Medium | Reporting and AI need one clean view; operations can stay messy for now |
| **Coexistence** | The golden record is synced back to source systems | Medium-high | Several systems must show the same core attributes |
| **Centralised** | One system is the only place to create and change master data | High | The business is ready to change processes, often after a merger |

```mermaid
flowchart LR
  subgraph src["Source systems"]
    P["Payments<br/>merchant account"]
    I["Insurance<br/>policyholder"]
    M["Marketing<br/>contact"]
    S["Support<br/>requester"]
  end
  P --> R["Customer registry<br/>golden ID plus match rules"]
  I --> R
  M --> R
  S --> R
  R --> G["Customer 360<br/>data product"]
  G --> AI["AI use cases"]
  G --> BI["Finance and<br/>regulatory reporting"]
```

NexaCorp starts with **registry plus consolidation**: a golden `nexa_customer_id`, match rules owned by a named steward, and a "Customer 360" data product for analytics and AI. Operational systems keep their own records for now. Reference data, such as claim types and policy statuses, moves into one small, owned service that everyone reads from.

> 🔗 **Deep dive:** How services share reference data without coupling, and how to delete a customer across services for privacy requests, are in [Services · Ch 3 · Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs) and [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests).

### Classification and lineage: labels and the family tree

**Classification** answers "how careful must we be with this?" **Lineage** answers "where did this come from, and where did it go?" AI governance needs both. You can't decide whether a pilot may use a dataset until you know how sensitive it is, and you can't answer the plumber until you know which systems her data flowed through.

NexaCorp adopts four levels. More than four and people stop using them correctly:

| Level | Examples at NexaCorp | Default rules | May it go to an AI model? |
|---|---|---|---|
| **Public** | Published product pages, press releases | None | Yes, any approved tool |
| **Internal** | Architecture docs, org charts, non-customer metrics | Staff only | Yes, through the approved AI platform |
| **Confidential** | Customer names, emails, policy details, merchant transactions | Need-to-know, encrypted, logged | Only through the approved AI platform, with a registered use case |
| **Highly confidential** | Card data in PCI scope, health and injury details, criminal-offence data, credentials | Strict access, DLP blocks, special review | Only Tier 2 or 3 use cases with a DPIA, and card data never |

Two GDPR ideas sit on top of the table:

- **Special-category data** (Article 9), such as health, ethnicity or biometrics, needs both a lawful basis *and* an Article 9 condition. Injury notes in claims files are health data.
- **Criminal-offence data** (Article 10) has its own rules. Fraud investigation notes may contain it.

Lineage is the family tree. Here's what Tanuja's team reconstructed for the claims summariser, by hand, in three days:

```mermaid
flowchart LR
  C["Claims system<br/>LedgerOne extract"] --> L["Claims lake folder<br/>nightly copy"]
  L --> N["Analyst notebook<br/>unregistered"]
  N --> X["Copied text<br/>to a public chatbot"]
  L --> D["Claims data product<br/>after the fix"]
  D --> F["Microsoft Foundry<br/>private endpoint"]
  F --> S["Claims summariser<br/>registered agent"]
  S --> H["Claims handler<br/>reviews and signs"]
```

The top path is what was happening. The bottom path is what's happening after the fix. Notice that lineage isn't just a diagram for auditors; it **is** the answer to "which AI saw my data?"

> **Try this Monday:** Pick your single most sensitive dataset. Ask three questions: Who is its business owner? What classification does it carry today, in the tool, not in a document? Name every system it flows into. If you can't answer all three in an hour, that's your first governance backlog item.

### Data contracts: an API for data

In month 5, a payments engineer renamed `amount` to `amount_minor_units` (pence instead of pounds) in an internal table. It was a good change. It also made finance's revenue dashboard show revenue a hundred times too high for three weeks, until somebody asked why the company was suddenly bigger than its parent bank.

That's the problem data contracts solve. A **data contract** is an agreement between a data producer and its consumers, written down and checked automatically. It says:

- **Schema:** the fields, types and units.
- **Semantics:** what each field means ("amount in minor units, GBP or EUR, never negative except refunds").
- **Quality:** the rules that must hold ("no more than 0.1% nulls in `merchant_id`").
- **Service levels:** freshness, availability, retention.
- **Ownership and support:** who to call.
- **Change policy:** how breaking changes are announced, versioned and deprecated.

The trick is enforcement. A contract in a wiki is a wish. A contract checked in the producer's CI pipeline is a promise.

```mermaid
sequenceDiagram
  participant Eng as Payments engineer
  participant CI as Producer CI pipeline
  participant Reg as Contract registry
  participant Fin as Finance consumer
  Eng->>CI: Push schema change, rename amount
  CI->>Reg: Fetch contract v2 for payments.transactions
  Reg-->>CI: Field amount is required, unit GBP major
  CI-->>Eng: Fail, breaking change to a published contract
  Eng->>Reg: Propose contract v3 with new field and deprecation date
  Reg->>Fin: Notify consumers, 60 days to migrate
  Fin-->>Reg: Acknowledge and plan migration
  Eng->>CI: Push again, publishing v2 and v3 side by side
  CI-->>Eng: Pass
```

The same contract helps AI. When the fraud agent consumes `payments.transactions`, it relies on the contract's semantics. If units silently change, a model doesn't throw an error; it just gets quietly, confidently wrong. Contracts turn silent drift into a loud CI failure.

> 🔗 **Deep dive:** The same idea for event schemas, including compatibility modes and schema registries, is in [Messaging · Ch 10 · Schemas, testing and migration](#messaging-schemas).

> **Mini-challenge:** The marketing team wants to read `payments.transactions` to build a "high-value merchant" segment for an AI-written email campaign. The data product is Confidential. What three things must be true before they get access?

<details><summary>Answer</summary>

1. **A registered purpose that's compatible with the original one**, approved by the data owner (the payments domain owner). Marketing to existing customers about related products may rely on legitimate interests, but that needs a documented legitimate interests assessment and an easy opt-out, and electronic marketing has its own consent rules. The DPO should confirm the basis.
2. **Minimised access:** a view or derived product with only the fields needed (merchant ID, a value band, a segment flag), not raw transactions.
3. **An AI use-case intake** for the email-writing part, because customer data will go into prompts. It's likely Tier 1 (internal content generation with human review), so it should be approved within days, not weeks.

</details>

### AI governance: a front door, not a wall

With ownership, classification and contracts in place, AI governance becomes surprisingly simple. It has five parts:

1. **Intake:** every AI use case enters through one short form.
2. **Risk tiering:** the form's answers put it in a tier.
3. **Controls by tier:** low tiers get a light path, high tiers get the full one.
4. **Registration:** everything that ships is in the model and agent register.
5. **Evidence over time:** evaluations, monitoring and periodic review.

The intake must be **fast**. The rule Sushant and you agree with Gayatri is: *a Tier 0 or Tier 1 decision within two working days, with no meeting*. If intake is slower than buying a SaaS tool on a credit card, teams will buy the SaaS tool.

```mermaid
flowchart TB
  A["Team has an AI idea"] --> B["Intake form<br/>about 15 minutes"]
  B --> C{"Prohibited practice<br/>or red line?"}
  C -->|"yes"| X["Stop<br/>explain why"]
  C -->|"no"| D{"Customer data or<br/>decisions about people?"}
  D -->|"no"| T0["Tier 0<br/>auto-approve on the platform"]
  D -->|"yes"| E{"Affects access to services,<br/>jobs, credit or prices?"}
  E -->|"no"| T1["Tier 1<br/>steward review in 2 days"]
  E -->|"yes"| F{"Automated decision<br/>without a human?"}
  F -->|"no"| T2["Tier 2<br/>risk assessment and DPIA"]
  F -->|"yes"| T3["Tier 3<br/>AI risk council and legal"]
```

### Risk tiering: four tiers, mapped to the law

NexaCorp's internal tiers are deliberately simple. They're **inspired by** the EU AI Act's risk categories but aren't the same thing, because your internal tiers also cover risks the law doesn't, such as cost, reputation and data leakage.

| Tier | Typical NexaCorp example | Required controls | Who approves | Target time |
|---|---|---|---|---|
| **Tier 0 · Minimal** | Code assistant on the paved road; summarising public documents | Use the approved platform; no Confidential data | Automatic | Same day |
| **Tier 1 · Limited** | Internal support copilot drafting replies a human sends; marketing copy from segment data | Intake, data owner sign-off, basic evaluation, transparency notice if customers see AI output | Data steward plus platform team | 2 working days |
| **Tier 2 · Elevated** | Claims summariser with health data; fraud signals that route cases to humans | AI risk assessment, DPIA, evaluation evidence, human oversight design, monitoring plan | Data owner, DPO, security, EA | 2–3 weeks |
| **Tier 3 · High** | Premium-finance creditworthiness for sole traders; CV screening; any automated decision with legal or similar effect | Everything in Tier 2, plus legal classification under the EU AI Act, conformity planning, and a fundamental rights impact assessment where required | AI risk council, chaired by the CISO, with legal | 4–8 weeks |

Where do the EU AI Act categories fit? In plain words:

- **Prohibited practices** are banned outright, for example social scoring, manipulative techniques that cause harm, and emotion recognition in workplaces (with narrow exceptions). Those map to the red-line "Stop" box.
- **High-risk systems** include those listed in the Act's Annex III, such as creditworthiness assessment of natural persons, risk assessment and pricing for life and health insurance, and recruitment. They carry heavy obligations on risk management, data quality, logging, human oversight, accuracy and documentation. These map to Tier 3.
- **Transparency obligations** apply, for example, when people interact with a chatbot or see AI-generated content. NexaCorp's Tier 1 includes the transparency notice.
- **Minimal-risk** systems have no specific obligations under the Act.

Also, NexaCorp is mostly a **deployer** of AI systems, not a provider. Deployers have lighter but real duties. If you substantially modify a high-risk system or put your own name on it, you can become a provider, with much heavier duties.

> **Watch out!** Don't let engineers classify their own systems against the EU AI Act and call it done. Classification is a **legal** judgement. Your intake form flags *candidates* for high-risk; legal counsel confirms. The architecture job is to make sure every candidate gets flagged.

Here's how the tiers relate to impact and autonomy:

```mermaid
quadrantChart
  title AI use cases by impact on people and autonomy
  x-axis Human decides --> AI decides
  y-axis Low impact on people --> High impact on people
  quadrant-1 Tier 3, high risk
  quadrant-2 Tier 2, oversight heavy
  quadrant-3 Tier 0 or 1, light path
  quadrant-4 Tier 1 or 2, watch autonomy
  Code assistant: [0.25, 0.1]
  Marketing copy: [0.3, 0.25]
  Support copilot: [0.35, 0.4]
  Claims summariser: [0.3, 0.65]
  Fraud signals agent: [0.6, 0.6]
  Premium finance scoring: [0.75, 0.88]
  CV screener: [0.65, 0.85]
  Invoice auto-coding: [0.8, 0.2]
```

### The model and agent register: your memory

The register is a simple idea that most companies skip. It's one place that lists every AI model and agent in production, and for each one:

- the **use case** it serves and its **risk tier**;
- the **owner** (a person, not a team alias);
- the **model** and version, and the **provider** (for example a model deployed in Microsoft Foundry);
- the **data products** it reads, and whether it can **act** (write, send, pay);
- the **evaluation evidence**: latest results, thresholds, date;
- **human oversight** design: who reviews what;
- **monitoring** and the **kill switch**: how to turn it off in minutes;
- **review date**: when someone must look again.

Agents need extra fields because they **act**. An agent's entry also lists its tools, its identity and permissions, its spending limits and what it's never allowed to do.

The register is also how you answer the plumber. Her renewal was processed by "renewal risk nudge v2". The register shows it reads the claims and payments data products, produces a *suggestion* that an underwriter accepts or rejects, and was last evaluated in month 6. That's a real answer, sent within the statutory one-month deadline for a subject access request.

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Approved: intake and tier controls met
  Proposed --> Rejected: red line or no lawful basis
  Approved --> Pilot: limited users, full logging
  Pilot --> Production: evaluation thresholds met
  Pilot --> Retired: value not proven
  Production --> UnderReview: drift, incident or review date
  UnderReview --> Production: evidence refreshed
  UnderReview --> Suspended: kill switch used
  Suspended --> Production: fix verified
  Suspended --> Retired: not worth fixing
  Production --> Retired: replaced or no longer needed
  Retired --> [*]
  Rejected --> [*]
```

> 🔗 **Deep dive:** An evaluation evidence pack that a model-risk function will actually accept is in [Agentic SDLC · Ch 12 · ApexBank: the model-risk evidence pack](#agentic-evals/h-apexbank-the-model-risk-evidence-pack).

### Human oversight: in, on or out of the loop

"Keep a human in the loop" is the most repeated and least specified phrase in AI governance. A human who clicks "approve" on 400 suggestions an hour isn't oversight; it's a rubber stamp with a salary.

There are three patterns:

| Pattern | What the human does | Good for | Failure mode |
|---|---|---|---|
| **Human in the loop** | Approves each output before it takes effect | Claims summaries, credit decisions, customer letters | Automation bias: the human stops reading |
| **Human on the loop** | Watches a stream of automatic actions and can intervene or stop | Fraud flags, invoice coding | Alert fatigue; nobody watching at 3 a.m. |
| **Human out of the loop** | Reviews samples and metrics afterwards | Low-risk classification, internal search | Drift goes unnoticed for weeks |

Real oversight is **designed**, and has four features:

1. **The human can understand the output:** the claims summary shows the quotes from the file it's based on.
2. **The human has time:** the workload is sized so they can actually read.
3. **The human has authority:** overriding the AI is easy and never punished.
4. **Overrides are measured:** if handlers accept 99.8% of suggestions, either the AI is excellent or nobody's reading. You sample to find out which.

> 🔗 **Deep dive:** The approval pause in an agent, and where the human boundaries sit for agents that act, are in [Azure AI Playbook · Ch 4 · Step 4: Run it, with the approval pause](#azure-agents/h-step-4-run-it-with-the-approval-pause) and [Agentic SDLC · Ch 11 · Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit).

### Evaluation evidence: prove it, don't feel it

The claims team swears the summariser is "really accurate". Jagdish asks how they know. They say, "We'd notice if it wasn't."

That's not evidence. Evaluation evidence means:

- a **test set** written before you look at results: real, anonymised claim files with summaries checked by senior handlers;
- **measures that match the risk**: for a claims summary, did it miss any injury? did it invent a fact? is every statement grounded in the file?
- **thresholds agreed in advance**: "zero invented facts in 200 test files; at least 97% of material facts present";
- **re-running on every change**: a new model version, prompt or retrieval setting triggers the suite in CI;
- **online signals in production**: override rate, complaints, sampled human review.

At the EA level, your job isn't to design the evaluation. It's to make sure **no Tier 2 or 3 use case reaches production without it**, and that the evidence lives in the register, not in someone's notebook.

> 🔗 **Deep dive:** How to build evaluation suites, precision and recall, CI gates and Foundry evaluations is in [Azure AI Playbook · Ch 6 · Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it) and [Agentic SDLC · Ch 12 · Evaluating agents](#agentic-evals).

### Standards as references, not religion

Three external references will come up in every AI governance conversation. Use them as **vocabulary and checklists**, not as a project to "implement" for a year.

| Reference | What it is | How NexaCorp uses it |
|---|---|---|
| **ISO/IEC 42001:2023** | An international, certifiable standard for an **AI management system**: policies, roles, risk and impact assessment, controls across the AI life cycle. It's structured like ISO/IEC 27001. | Jagdish already runs an ISO 27001 programme, so the AI management system reuses its machinery: risk register, internal audit, management review. Certification is a year-2 decision, driven by customer demand. |
| **NIST AI Risk Management Framework (AI RMF 1.0)** | A voluntary US framework with four functions: **Govern, Map, Measure, Manage**. NIST also published a Generative AI Profile in 2024. | The four functions shape the risk assessment template: map the context, measure the risks, manage them with controls, govern the whole thing. |
| **EU AI Act** | EU regulation with risk-based obligations for providers and deployers of AI systems, and separate rules for general-purpose AI models. | The legal floor for EU customers. The intake form flags candidate high-risk systems for legal review. |

```mermaid
mindmap
  root((AI governance references))
    ISO IEC 42001
      AI management system
      Policies and roles
      Impact assessment
      Certifiable
    NIST AI RMF
      Govern
      Map
      Measure
      Manage
    EU AI Act
      Prohibited practices
      High-risk obligations
      Transparency duties
      General-purpose AI rules
    Internal policy
      Intake and tiers
      Register
      Evaluation evidence
```

NexaCorp also operates in the UK, which has no single AI law. UK regulators, such as the ICO for data protection and the FCA for financial services, apply their existing rules to AI. In practice, the UK GDPR, the ICO's AI and data protection guidance, and the FCA's expectations on fair treatment of customers cover most of what NexaCorp's UK products need. Check the current position, because UK policy is still evolving.

### The EU AI Act timeline, with the hedge

Here are the dates that matter, as of December 2026:

```mermaid
timeline
  title EU AI Act, key dates
  section In force
    1 Aug 2024 : Act enters into force
    2 Feb 2025 : Prohibited practices apply
               : AI literacy duty applies
    2 Aug 2025 : General-purpose AI model rules apply
  section High-risk, as originally scheduled
    2 Aug 2026 : Original date for Annex III high-risk obligations
  section Digital Omnibus, Regulation 2026/1744
    27 Jul 2026 : Omnibus enters into force
    2 Dec 2027 : Annex III stand-alone high-risk obligations apply
    2 Aug 2028 : Annex I product-embedded high-risk obligations apply
```

> **Watch out!** The "Digital Omnibus", Regulation (EU) 2026/1744, has been in force since 27 July 2026. It moves the Annex III (stand-alone) high-risk obligations to 2 December 2027 and the Annex I (product-embedded) ones to 2 August 2028. **Check EUR-Lex for later amendments before you plan around either date.** Your governance shouldn't depend on the date anyway: the inventory, the tiering and the evidence are worth having regardless, and the extra time is a chance to do them properly, not a reason to stop.

How do you explain this to Anirudh, who reads one page? Like this:

> *"Some AI uses are banned already; we checked, and we don't do any of them. Two of our pilots, premium-finance scoring and the CV screener, may count as 'high-risk' under EU law. The rules for those were due this August, and EU law has now moved them to December 2027. Either way, we're pausing both until legal confirms, and building the evidence they'll need. Everything else carries on through a two-day approval."*

That's the whole board update. One paragraph, no article numbers.

### Privacy by design: lawful basis, DPIAs and the right questions

AI governance and privacy are not the same thing, but they share a lot of plumbing. GDPR (and the UK GDPR) asks a few questions that every AI use case must answer.

**1. What's the lawful basis?** GDPR Article 6 gives six: consent, contract, legal obligation, vital interests, public task and legitimate interests. For NexaCorp's AI pilots:

| Pilot | Likely basis | The catch |
|---|---|---|
| Claims summariser | Contract (handling the customer's claim) | Injury notes are health data, so you also need an Article 9 condition. Insurance-specific conditions exist in UK law; confirm with the DPO. |
| Fraud signals | Legitimate interests, or legal obligation for some anti-fraud duties | Needs a documented legitimate interests assessment |
| Marketing copywriter | Legitimate interests for some existing-customer marketing; consent for some electronic marketing | Customers must be told; the 40,000 emails pasted into a SaaS tool had no processor contract |
| CV screener | Legitimate interests at best | Candidates must be told; automated rejection without a human is a serious problem |

**2. Is the new purpose compatible?** Data collected to handle a claim can't automatically be reused to train a marketing model. GDPR's **purpose limitation** principle asks whether the new use is compatible with the original one.

**3. Is there automated decision-making?** Article 22 gives people rights around decisions based **solely** on automated processing that have legal or similarly significant effects, such as refusing credit. If a human genuinely reviews, it isn't solely automated. A rubber stamp doesn't count.

**4. Is a DPIA required?** Article 35 requires a **data protection impact assessment** when processing is likely to result in a high risk to people's rights, for example large-scale special-category data, systematic evaluation of people, or innovative technology. The ICO treats many AI uses on personal data as likely to need one. At NexaCorp, every Tier 2 and Tier 3 use case gets a DPIA, and Tier 1 gets a short screening.

**5. Who is the processor?** When a model provider processes data on your behalf, you need a data processing agreement and an understanding of where the data goes. That was the marketing team's real problem: a SaaS tool, no contract, customer data on someone else's servers.

> 🔗 **Deep dive:** Where data actually goes when you call a model through Microsoft Foundry, and how PII is checked before a prompt leaves, are covered in [Agentic SDLC · Ch 9 · Where the data actually goes](#agentic-enterprise/h-where-the-data-actually-goes) and [Azure AI Playbook · Guard 3: redact private data with Azure AI Language](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language).

> **Aha!** The DPIA and the AI risk assessment overlap by about 60%. Don't make teams fill in both from scratch. NexaCorp's AI risk assessment template has a privacy section that, once completed, **is** the DPIA draft. The DPO reviews one document, not two.

### The AI platform as a paved road

Here's the most important idea in the chapter, and it isn't governance at all. **The best control against shadow AI is a better road.**

Why did the claims team paste files into a public chatbot? Because getting an approved model would have taken months, and the public one took 30 seconds. You won't win that fight with a policy. You win it by making the governed path **faster** than the ungoverned one.

Ankita Bhosale, Head of Platform Engineering, already owns the paved road for apps and landing zones. Together you add an **AI lane** to it:

```mermaid
flowchart LR
  subgraph teams["Product teams"]
    T1["Claims team"]
    T2["Payments team"]
    T3["Support team"]
  end
  subgraph road["AI paved road, owned by Platform"]
    GW["AI gateway<br/>identity, quotas, metering"]
    F["Microsoft Foundry<br/>approved models"]
    CS["Content Safety<br/>and Prompt Shields"]
    EV["Evaluation<br/>templates"]
    REG["Model and agent<br/>register"]
  end
  subgraph data["Governed data"]
    DP["Data products<br/>via Microsoft Purview"]
  end
  T1 --> GW
  T2 --> GW
  T3 --> GW
  GW --> CS
  CS --> F
  DP --> F
  F --> EV
  EV --> REG
```

What a team gets on day one, in one request:

- a Foundry project in their landing zone, with private networking and managed identity;
- access to **approved models** through the AI gateway, with a quota and a cost tag already on it;
- content safety and prompt-injection protection on by default;
- an evaluation template for their project type;
- a register entry, pre-filled from the intake form.

What they **don't** get: public endpoints, API keys pasted into code, or Confidential data without a registered use case.

> 🔗 **Deep dive:** The platform itself, including the gateway, the reference architecture and the paved road for agents, is built step by step in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road), [The reference architecture](#agentic-enterprise/h-the-reference-architecture) and [Azure AI Playbook · API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway). Picking the right project shape before you build is in [AI project types · The use-case canvas](#azure-project-types/h-the-use-case-canvas).

### The cost of AI: unit economics, not surprise invoices

Kamini's question from earlier deserves a proper answer. AI cost behaves differently from ordinary cloud cost:

- It scales with **usage and prompt size**, not with servers. A longer prompt costs more on every single call.
- **Reasoning models and agents** can use many times more tokens than a simple call, and the number varies per request.
- Costs hide in **embedding**, **search indexes**, **evaluation runs** and **logging**, not only in the model.

So you treat each AI use case like a product with **unit economics**: cost per claim summarised, cost per support ticket drafted, cost per fraud case scored. The intake form asks for an estimate. The gateway measures the reality. Vandana Shetty, the FinOps lead from [Chapter 6](#ea-finops), adds an "AI" view to the showback report, per use case and per team.

| Use case | Volume per month (illustrative) | Estimated cost per unit (illustrative) | Value per unit (illustrative) | Verdict |
|---|---|---|---|---|
| Claims summariser | 12,000 claims | £0.04 | 9 minutes of handler time | Strong yes |
| Support copilot | 30,000 tickets | £0.02 | 2 minutes per ticket | Yes |
| Fraud signals agent | 2 million transactions | £0.003 | Depends on fraud caught | Needs evidence |
| Marketing copywriter | 50 campaigns | £1.50 | Unclear | Cheap; measure lift |

> 🔗 **Deep dive:** The token maths, provisioned vs pay-as-you-go break-even and chargeback per team are in [Azure AI Playbook · Tokens and cost engineering](#azure-tokens-cost), especially [Part 4: The universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula) and [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team).

> **Mini-challenge:** The fraud agent's cost jumped from £6K to £21K (illustrative) in one month, with the same transaction volume. Name three likely causes and the one data source that would tell you which.

<details><summary>Answer</summary>

Likely causes: a switch to a reasoning model or a larger model; a prompt change that added much more context per call, such as full transaction history instead of a summary; or an agent loop that now calls tools several times per transaction. Retries after throttling can also double calls.

The data source is the **AI gateway's per-call metering**: tokens in and out per request, by model and by use case, before and after the change date. That's why the gateway is on the paved road: without it, you only see one big number on the invoice.

</details>

### Putting it together: NexaCorp's operating model

Who does what, week to week? Here's the operating model you agree with Sushant, Tanuja and Jagdish. It's deliberately small.

```mermaid
flowchart TB
  subgraph council["Data and AI council, monthly, 60 minutes"]
    C1["Tanuja, chair for data"]
    C2["Jagdish, chair for AI risk"]
    C3["DPO, legal, EA, Platform"]
  end
  subgraph fed["Federated owners"]
    O1["Domain data owners<br/>and stewards"]
    O2["AI use-case owners"]
  end
  subgraph plat["Platform, enforced in code"]
    P1["Purview labels and DLP"]
    P2["Azure Policy on AI resources"]
    P3["AI gateway and register"]
  end
  council -->|"sets rules and tiers"| plat
  council -->|"handles Tier 3<br/>and exceptions"| fed
  fed -->|"publish products<br/>submit intake"| plat
  plat -->|"metrics and<br/>exceptions"| council
```

The council doesn't review every use case. It sets the rules, handles Tier 3 cases and exceptions, and looks at the numbers: how many use cases per tier, how long intake takes, how many exceptions, and how many incidents. Everything else happens in the federated owners' teams, with the platform enforcing the rules.

## Boundaries, trade-offs and anti-patterns

### When to use it

Not every company needs every part of this chapter on day one. Use the size and stage triggers:

| Practice | Start it when… | NexaCorp in month 7 |
|---|---|---|
| Named data owners | You have more than one team producing data others use. Practically, from about 50 engineers. | Overdue |
| Classification scheme (4 levels) | You hold any personal data, so almost always | Exists on paper, not enforced |
| Data catalogue | More than about 20 important datasets, or analysts keep asking "where is…?" | Needed |
| Data contracts | A producer change has broken a consumer at least twice | Yes: the revenue dashboard |
| MDM registry | The same real-world entity lives in 3 or more systems with different IDs | Yes: "customer" ×6 |
| Data mesh principles in full | More than about 8 data-producing domains, each with data engineering capacity, plus a platform team | Not yet: hub and spoke |
| AI intake and tiers | Any AI use on personal or confidential data, or any AI that affects customers | Urgent |
| Model and agent register | More than about 3 AI systems in production, or any Tier 2 or 3 system | Urgent |
| ISO/IEC 42001 certification | Customers or regulators ask for it, or AI is a core part of your product | Year 2 decision |

### When NOT to use it

Governance has a cost, and it's paid by product teams in time. Here's where it goes too far:

| Situation | Heavy governance looks like | Why it hurts | Lighter alternative |
|---|---|---|---|
| A 15-person startup | A data council, MDM and a catalogue programme | Nobody's left to build the product | One owner per database, a README, a classification column |
| Internal Tier 0 tools | A risk assessment for a code assistant or a document search over public docs | Teams learn that governance is theatre | Auto-approve on the paved road |
| Exploratory notebooks on synthetic or public data | Intake forms and DPIAs | Kills experimentation | A sandbox with no Confidential data, by policy |
| Every schema change | Council approval | Turns contracts into a queue | Contracts checked automatically in CI; humans only for breaking changes |
| Every model version bump | A full re-review | Teams pin old models forever | Re-run the evaluation suite; review only if thresholds fail |

> **Ivory tower alert:** If your AI council meets weekly and reviews every use case, you have rebuilt the nine-week architecture queue from [Chapter 1](#ea-what-is) with a new name. The council should see **only** Tier 3 cases and exceptions. If it's reviewing Tier 1 ideas, the tiering is wrong or the platform is missing a control.

A team's experience tells you whether you've got this right. Here's the claims team's journey before and after the paved road:

```mermaid
journey
  title Claims team getting an AI summariser approved
  section Before, month 6
    Find a public chatbot: 5: Claims handler
    Paste claim files in: 4: Claims handler
    Get told to stop by security: 1: Claims team
    Ask how to do it properly: 2: Claims team
    Wait with no answer: 1: Claims team
  section After, month 8
    Fill in intake form: 4: Claims team
    Get Tier 2 and a checklist: 3: Claims team
    Use the claims data product: 4: Claims team
    Run the evaluation template: 3: Claims team
    Go live on the platform: 5: Claims team
```

### Hard boundaries and failure modes

Every practice here has a way of going wrong when pushed too far:

| Practice | Failure when taken too far | Warning sign | Correction |
|---|---|---|---|
| Ownership | Owners become gatekeepers who refuse all access | Access requests take weeks | Default-allow for Internal data; owner review only for Confidential and above |
| Data products | Everything becomes a "product" with an SLA | 200 products, 20 used | Productise only data with two or more consumers |
| Classification | Everything labelled Highly Confidential "to be safe" | DLP blocks normal work; people learn to bypass | Default to Internal; audit over-labelling too |
| Contracts | Contracts so strict nothing can evolve | Producers fork tables to avoid them | Versioning and deprecation windows |
| Data mesh | Domains own data they can't run | Broken pipelines, nobody on call | Hub and spoke until capacity exists |
| AI intake | The form grows to 12 pages | Shadow AI returns | Keep it at 15 minutes; ask only what changes the tier |
| Risk tiers | Every use case lands in Tier 2 "to be safe" | Median approval time creeps above a week | Calibrate with real examples; audit the tier mix monthly |
| Register | A spreadsheet nobody updates | Entries older than six months | Generate entries from the platform; block deploys without one |
| Evaluation | Gold-plated suites for Tier 0 tools | Teams avoid the platform | Scale evidence to tier |
| Human oversight | Humans approve thousands of items an hour | Override rate near zero | Sample, size the workload, measure overrides |

### Choosing the data operating model

| | Centralised data team | Hub and spoke | Data mesh |
|---|---|---|---|
| **Ownership** | Central team owns most data | Domains own meaning; centre builds | Domains own meaning and build |
| **Best size** | Up to about 100 engineers or 5 domains | About 100–500 engineers, mixed maturity | Large, many mature domains |
| **Speed for consumers** | Slow when the centre is busy | Medium | Fast, if the platform is good |
| **Consistency** | High | High | Depends on federated governance in code |
| **Main risk** | The central team becomes a bottleneck | Unclear split of duties | Distributed swamp |
| **NexaCorp** | Too slow for 22 teams | **Chosen for now** | Year 2 target for mature domains |

### How to choose

> **The rule:** Govern data and AI in proportion to **who could be hurt and how badly**, and enforce it in the platform, not in meetings. If a use case can't harm a person, leak Confidential data or spend serious money, it should go through in a day. If it can, it gets an owner, evidence and a human who has the time and authority to say no.

## Templates and artefacts

Copy these, change the names and use them on Monday. Each one is filled in with real NexaCorp content so you can see what "good" looks like. The full library is on the [template library page](#ea-templates).

### Template 1 · Data product canvas

```markdown
# Data product canvas: claims.claim-events

| Field | Value |
|---|---|
| Product name | claims.claim-events |
| Domain | Claims (capability: Claims handling) |
| Data owner | Head of Claims |
| Data steward | Senior claims analyst, Claims domain |
| Engineering team | Claims platform team (custodian) |
| Support channel | #claims-data in Teams; on-call via the claims platform rota |
| Purpose | One trusted stream of claim life-cycle events for reporting, fraud and AI use cases |
| Consumers today | Finance reporting, Fraud signals agent, Claims summariser |
| Output ports | Delta tables in OneLake (daily and hourly); events on Service Bus topic claims.events |
| Classification | Highly confidential (contains injury notes); a Confidential view without free text is published as claims.claim-events-redacted |
| Freshness promise | Hourly table updated by :15 past the hour, 99.5% of hours per month |
| Quality promises | claim_id unique; status from the claim-status reference list; less than 0.1% null policy_id |
| Retention | 7 years from claim closure, then deleted; free-text notes 3 years |
| Lineage | LedgerOne claims module, then CDC, then claims lake, then this product |
| Contract | claims.claim-events contract v2 (see registry) |
| Catalogue entry | Microsoft Purview Unified Catalog, governance domain Claims |
| Allowed AI uses | Registered Tier 1–2 use cases on the redacted view; Tier 2+ with DPIA for full view |
| Not allowed | Marketing use; training third-party models; export outside the EU/UK regions |
| Cost owner | Claims cost centre CC-4102 |
| Review date | Quarter 1, year 2 |
```

### Template 2 · Data contract

The human-readable part goes in the catalogue. The machine-readable part lives next to the producer's code and is checked in CI. The structure below is loosely modelled on the Open Data Contract Standard; check its current version for the exact fields.

```markdown
# Data contract: payments.transactions v3

## Summary
- Producer: Payments domain, payments-ledger team
- Owner: VP Engineering, Commerce (Nitin Ahluwalia), delegated to the payments data steward
- Consumers: Finance revenue reporting, Fraud signals agent, Customer 360
- Status: Active. v2 deprecated, removal in 60 days.
- Classification: Confidential. Card numbers are never present (PCI scope stays in the vault).

## Schema
| Field | Type | Required | Meaning |
|---|---|---|---|
| transaction_id | string (UUID) | yes | Unique per transaction; never reused |
| nexa_customer_id | string | yes | Golden customer ID from the registry |
| merchant_id | string | yes | Merchant account in the payments system |
| amount_minor_units | integer | yes | Amount in pence or cents. Never negative except type = refund |
| currency | string (ISO 4217) | yes | GBP or EUR |
| type | enum | yes | payment, refund, chargeback |
| created_at | timestamp (UTC) | yes | When the payment was authorised |

## Quality rules
- transaction_id is unique across the table.
- Nulls in merchant_id are below 0.1% per day.
- currency is in the currency reference list.
- Daily row count is within 30% of the 28-day average, or an alert fires.

## Service levels
- Freshness: available within 15 minutes of authorisation, 99.5% of the time.
- Retention: 7 years (financial records).

## Change policy
- Additive changes (new optional field): allowed, announce in the changelog.
- Breaking changes (rename, type or unit change, removal): new major version,
  both versions published side by side for at least 60 days, consumers notified.
- Contract checks run in the producer's pipeline; a breaking change to an active
  version fails the build.

## Allowed uses
- Reporting, fraud detection, Customer 360.
- AI use cases: registered Tier 1+ only, through the AI platform.
```

### Template 3 · AI use-case intake form, with risk tier

Keep it to one screen. Every question should change the tier or a control; if it doesn't, delete it.

```markdown
# AI use-case intake: Claims summariser

## About the idea (5 minutes)
- Use case name: Claims summariser
- Owner (a person): Claims operations lead
- Business capability: Claims handling
- Problem: Handlers spend about 18 minutes reading a complex claim file
- Expected value: Cut reading time to about 9 minutes per complex claim
- Users: About 60 claims handlers. Customers do not see the output.
- Project type: Summarisation (single document)

## Data (5 minutes)
- Data products used: claims.claim-events (full view), claim documents store
- Highest classification: Highly confidential (health data in injury notes)
- Personal data? Yes. Special category? Yes (health).
- Does data leave the approved AI platform? No
- Any card data or credentials? No

## Decisions and autonomy (3 minutes)
- Does it make or recommend decisions about people? Recommends nothing; summarises
- Can it act (send, pay, change records)? No
- Is a human in the loop? Yes: the handler reads the summary and the cited source
- Could it affect access to a service, a job, credit or a price? Indirectly: summaries inform claim decisions

## Red-line check (1 minute)
- Any prohibited practice (manipulation, social scoring, emotion recognition at work, etc.)? No

## Cost (1 minute)
- Volume: about 12,000 claims a month
- Estimated cost per claim: £0.04 (illustrative)

## Tier result (filled in by the form)
- Tier: 2 (Elevated): special-category data; informs decisions about people; human in the loop
- Required: AI risk assessment, DPIA, evaluation evidence, oversight design, register entry
- Approvers: Head of Claims (data owner), DPO, security, EA
- Target decision: 15 working days
```

### Template 4 · AI risk assessment

This one is only for Tier 2 and Tier 3. Its sections follow the NIST AI RMF functions so that Jagdish's auditors recognise the shape, and its privacy section doubles as the DPIA draft.

```markdown
# AI risk assessment: Claims summariser (Tier 2)

## 1. Map: context
- Intended purpose: Summarise claim files for handlers. Not for deciding claims.
- Out of scope: Customer-facing use; automated claim decisions; fraud scoring
- Affected people: Claimants (about 12,000 a month), claims handlers
- EU AI Act view (legal to confirm): Not on the high-risk list as designed.
  Becomes a candidate if used to decide or price claims for natural persons
  in life or health insurance.
- NexaCorp role: Deployer of a general-purpose model via Microsoft Foundry

## 2. Measure: risks and evidence
| Risk | Likelihood | Impact | Evidence and measure |
|---|---|---|---|
| Summary omits an injury or a material fact | Medium | High | Test set of 200 anonymised files; material-fact recall at least 97% |
| Summary invents a fact | Low | High | Groundedness check; zero ungrounded statements in test set |
| Health data leaks outside the platform | Low | High | Private endpoints, no public network, DLP, Azure Policy deny |
| Prompt injection via a document in the file | Medium | Medium | Prompt Shields on documents; summariser has no tools |
| Automation bias: handlers stop reading | Medium | High | Override and edit rate tracked; monthly sample review |
| Cost overrun | Low | Low | Gateway quota; per-claim cost alert at £0.08 (illustrative) |

## 3. Manage: controls
- Only the approved model deployment in the Claims Foundry project
- Each sentence in the summary links to the source paragraph
- Handler must open the source for injury sections before closing a claim
- Kill switch: feature flag claims-summariser-enabled, owner can disable in minutes
- Re-run evaluation suite on any model, prompt or retrieval change

## 4. Privacy (DPIA draft)
- Lawful basis: Contract (Art. 6(1)(b)); special category condition to be confirmed by DPO
- Purpose compatibility: Same purpose as collection (handling the claim)
- Minimisation: Only the claim file being handled; no cross-claim retrieval
- Retention: Summaries stored with the claim, same retention; prompts not logged with content
- Processor: Model hosted in Microsoft Foundry under NexaCorp's Microsoft agreement; EU or UK region
- Data subject rights: Summaries included in subject access responses; register lists this use

## 5. Govern: ownership and review
- Use-case owner: Claims operations lead
- Data owner sign-off: Head of Claims
- DPO sign-off: Pending
- Security sign-off: Jagdish Naidu, CISO
- Next review: 6 months, or on any incident or model change
```

### Template 5 · Model and agent register entry

```markdown
# Register entry: AGT-007 Fraud signals agent

| Field | Value |
|---|---|
| ID | AGT-007 |
| Type | Agent (reads data, calls tools, recommends actions) |
| Use case | Flag suspicious payment patterns for the fraud team |
| Risk tier | 2 (Elevated) |
| Owner | Payments fraud lead |
| Accountable executive | Nitin Ahluwalia, VP Engineering, Commerce |
| Model | Approved chat model deployment in Foundry project payments-fraud, version pinned |
| Data products read | payments.transactions v3, customer.customer-360 (Confidential view) |
| Tools | read_transaction_history, open_fraud_case (draft only) |
| Can it act? | Drafts a fraud case only. Cannot block payments, refund or contact customers. |
| Identity | Managed identity; read-only on data products; write on fraud-case drafts only |
| Human oversight | On the loop: fraud analysts review every drafted case before it opens |
| Evaluation evidence | Month 7 run: precision 0.71, recall 0.83 on 1,500 labelled cases; threshold precision at least 0.65 |
| Online signals | Analyst acceptance rate, false-positive complaints, cost per 1,000 transactions |
| Monthly cost (illustrative) | £6K; quota £10K at the AI gateway |
| Kill switch | Feature flag fraud-agent-enabled; gateway route can be disabled by Platform on-call |
| Logs | Tool calls and decisions to Log Analytics, 1-year retention, no prompt content |
| Last reviewed | Month 7 |
| Next review | Month 10, or on model change or incident |
| Status | Production |
```

> **Try this Monday:** Open a spreadsheet with the fields from Template 5 as columns. Ask every engineering manager to add one row for each AI system they run. Don't judge anything in week 1; just count. The first honest count is the most valuable governance artefact you'll ever produce.

## The Microsoft and Azure ecosystem

You don't need every Microsoft product to do this. But if NexaCorp is on Azure and Microsoft 365, the tools map neatly onto the concepts. Product names in this space change often, so check the current docs for exact names and features.

| Concept | Microsoft tooling | What it gives you | Hedge |
|---|---|---|---|
| Data map and lineage | **Microsoft Purview** Data Map | Scans Azure and other sources, classifies data, captures lineage from supported pipelines | Lineage coverage depends on the source and tool |
| Catalogue, domains, data products | **Purview Unified Catalog** | Governance domains, data products, glossary terms, data quality and health views | Feature set evolving; check current docs |
| Sensitivity labels | **Purview Information Protection** | Labels on files, emails, meetings and, increasingly, data assets; labels can drive encryption | Label support for each data source varies |
| Data loss prevention | **Purview DLP** | Blocks or warns when labelled or sensitive data goes where it shouldn't, including some AI apps | Coverage for third-party AI apps varies |
| AI data security view | Purview data security posture management for AI | Shows which AI apps users use and what sensitive data flows to them | Naming and scope have changed; check docs |
| Analytics platform and domains | **Microsoft Fabric** and **OneLake** | One logical lake, Fabric domains to group workspaces by business domain, shortcuts instead of copies | Fabric features move fast; check current docs |
| AI platform | **Microsoft Foundry** | Model catalogue and deployments, projects, agents, tracing, evaluations | Formerly Azure AI Foundry |
| AI safety | **Azure AI Content Safety**, Prompt Shields, groundedness detection | Filters harmful content, detects prompt injection, checks answers against sources | |
| Evaluations | Foundry evaluations | Quality and safety evaluators, run in CI or on demand | |
| Guardrails as code | **Azure Policy** | Deny public network access on AI resources, require disabled key-based auth, restrict regions and SKUs, enforce diagnostic settings | Built-in policy names vary; some customers write custom ones for approved models |
| AI security posture | **Defender for Cloud** | AI security posture management in Defender CSPM and threat protection for AI services | Plans and naming change; check docs |
| Identity for apps and agents | **Microsoft Entra** | Managed identities, Conditional Access; agent identities are emerging | Check the status of Entra agent identity features |
| AI gateway | **Azure API Management** | Token limits, metering per team, failover between deployments | |
| Cost | **Cost Management**, FinOps toolkit | Budgets, tags, showback for AI resources | Token-level detail comes from the gateway |
| Compliance mapping | Purview Compliance Manager | Assessment templates for regulations | Check which AI regulations have templates |
| EA repository | SAP LeanIX, Ardoq and similar | Link AI use cases to capabilities, applications and data; some offer AI inventory features | Features vary by vendor and edition |

Here's how the pieces fit for the claims summariser, after the fix:

```mermaid
flowchart LR
  subgraph gov["Governance plane"]
    PV["Microsoft Purview"]
    POL["Azure Policy"]
    DEF["Defender for Cloud"]
  end
  subgraph lz["Claims application landing zone"]
    APIM["API Management"]
    FDY["Microsoft Foundry"]
    CS["Content Safety"]
    KV["Key Vault"]
  end
  subgraph dataz["Data platform"]
    OL["OneLake"]
  end
  ENT["Microsoft Entra ID"] --> APIM
  APIM --> CS
  CS --> FDY
  OL --> FDY
  PV -->|"labels and lineage"| OL
  POL -->|"deny public access"| FDY
  DEF -->|"posture and alerts"| FDY
  FDY --> MON["Azure Monitor"]
```

A few practical notes from NexaCorp's rollout:

- **Start Purview with scanning, not labelling everything.** Scan the 30 databases and the lake, review what the classifiers find, and fix the top ten surprises. Tanuja's first scan found sort codes in a marketing table.
- **Use Azure Policy to make the paved road the only road.** Ankita assigns an initiative at the landing zone management group that denies AI resources with public network access or key-based authentication. That alone stopped three new "sandbox" deployments in the first week.
- **Make the register a by-product.** The Foundry project, the gateway route and the register entry are created by the same platform template, so the register can't fall out of date.
- **Turn on Defender for Cloud's AI posture features** in the subscriptions that run AI, so Jagdish sees misconfigurations and suspicious prompts in the same place as the rest of his alerts.

> 🔗 **Deep dive:** Azure Policy ideas for AI resources, the APIM policy for metering and the Bicep shape for private Foundry are in [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas) and [Bicep: private Foundry, the gateway and the wiring](#agentic-enterprise/h-1-bicep-private-foundry-the-gateway-and-the-wiring-shape-only). Built-in Foundry guardrails are in [Azure AI Playbook · Built-in guardrails in Microsoft Foundry](#azure-production/h-built-in-guardrails-in-microsoft-foundry). Governance as code in general is in [Chapter 7](#ea-governance).

Here's the 90-day plan you give Anirudh, on one page:

```mermaid
gantt
  title Data and AI governance, first 90 days
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Stop the bleeding
    Pause public chatbot use for Confidential data :a1, 2026-01-05, 7d
    Pause premium finance scoring and CV screener :a2, 2026-01-05, 7d
    AI inventory of every pilot :a3, 2026-01-05, 14d
  section Ownership and data
    Owners for top 30 datasets :b1, 2026-01-12, 21d
    Purview scan and classification :b2, 2026-01-12, 35d
    First two data products with contracts :b3, 2026-01-26, 42d
  section AI front door
    Intake form and tiers live :c1, 2026-01-19, 14d
    AI paved road v1 on Foundry :c2, 2026-01-19, 42d
    Register generated by the platform :c3, 2026-02-09, 28d
  section Prove it
    Claims summariser Tier 2 evidence :d1, 2026-02-02, 35d
    Legal classification of Tier 3 candidates :d2, 2026-01-19, 49d
```

The dates are only there to make the chart draw; read them as weeks 1–13 from the start of month 7.

## War stories

> **War story: the label that blocked payroll.** A company rolled out sensitivity labels and set its DLP policy to block any file labelled "Highly confidential" from leaving the tenant. Two weeks later, payroll failed: the payroll export to the external provider was labelled automatically because it contained bank details. Nobody had mapped the legitimate flows first. **Lesson:** run DLP in audit mode for a month, review what it *would* have blocked, write explicit exceptions for real business flows, then enforce.

> **War story: the data mesh with no mesh.** A large retailer announced a data mesh and made each of 30 domains "own" its data. Most domains had no data engineers. Within a year there were 30 half-built pipelines, no shared standards and a central team quietly rebuilding the important ones. The principles were sound; the conditions weren't there. **Lesson:** adopt the ownership and contract principles first, and decentralise the build only where a domain has the capacity to run it.

> **War story: the model that learned the wrong lesson.** An insurer trained a model to predict claim fraud on historical investigations. It scored claims from certain postcodes as high risk, because historically investigators had looked there more often, so that's where they found fraud. Nobody had checked the training data for that bias, and nobody owned the question. **Lesson:** an AI risk assessment must ask where the training labels came from, and evaluation must include fairness checks across groups that matter. At NexaCorp, this story is why the fraud agent drafts cases for analysts rather than blocking payments.

## Interview corner

**Q: Teams are running AI pilots on customer data without approval. What do you do in your first two weeks?**

Don't ban everything, because that drives it underground. First, **count**: a no-blame inventory of every AI use. Second, **triage**: pause only what's dangerous today, meaning Confidential data in unapproved tools and anything that may be high-risk under the EU AI Act. Third, **open a front door**: a 15-minute intake with tiers and a two-day answer for low-risk cases. Fourth, start the paved road so the safe path is the fast path. The deeper version is in [Tier 3 · Q44](#ea-interview-tier3/h-q44-anirudh-the-ceo-comes-back-from-a-conference-and-says-i-want-ai-everywhere-in-this-company-by-next-quarter-how-do-you-respond) and [Q58](#ea-interview-tier3/h-q58-nexacorp-sells-to-eu-customers-and-uses-ai-in-claims-fraud-and-premium-finance-as-cto-design-the-ai-governance-programme-in-light-of-the-eu-ai-act).

**Q: Should we adopt data mesh?**

Ask whether you have the conditions: many data-producing domains, data engineering capacity inside them, and a platform team for self-serve tooling. Without those, adopt the principles you can use now (domain ownership of meaning, data as a product, contracts, governance in code), keep a central or hub-and-spoke build model, and set a measurable trigger for decentralising further.

**Q: How do you explain the EU AI Act to a CEO?**

In one paragraph and three buckets: banned uses (we checked and don't do them), high-risk uses (we have two candidates, paused pending legal review, building the evidence now), and everything else (light transparency duties, carry on). Give the dates: the Digital Omnibus (Regulation (EU) 2026/1744) moved stand-alone high-risk obligations to 2 December 2027 and product-embedded ones to 2 August 2028, so check EUR-Lex for later amendments. Make clear the plan doesn't depend on the date.

**Q: What's in a model or agent register, and why does it matter?**

Owner, purpose, tier, model and version, data products used, tools and permissions, oversight design, evaluation evidence, cost, kill switch and review date. It matters because it's the only way to answer "which AI touched my data?", to find everything affected when a model version is retired, and to give auditors evidence instead of anecdotes.

**Q: Your AI council is being called a bottleneck. What do you change?**

Look at the tier mix and the queue. If the council sees Tier 1 cases, the tiering or the platform controls are wrong. Push decisions down to data owners and the platform, automate what can be checked, and keep the council for Tier 3 and exceptions. The full Monday-morning redesign is in [Tier 3 · Q45](#ea-interview-tier3/h-q45-gayatri-the-vp-product-tells-the-exec-team-that-architecture-has-become-the-bottleneck-she-has-data-releases-needing-architecture-sign-off-take-11-days-longer-how-do-you-respond).

## Key takeaways

- **Data ownership comes before AI governance.** Name a business owner for every important dataset, using the capability map to find them.
- **Treat important data as products** with owners, contracts, classifications and catalogue entries. Adopt data mesh principles, but only decentralise the build where domains can run it.
- **Master and reference data** need a golden identifier and an owner; start with a registry, not a big-bang MDM programme.
- **Classify in four levels and trace lineage.** Lineage is how you answer "which AI saw my data?"
- **Data contracts, checked in CI,** turn silent breakage into a loud build failure, for dashboards and for models.
- **AI intake is a front door, not a wall.** One short form, four tiers, and a two-day answer for low-risk cases.
- **Register every model and agent,** with evaluation evidence, oversight design and a kill switch.
- **Use ISO/IEC 42001 and the NIST AI RMF as references.** The EU AI Act's high-risk dates are now 2 December 2027 (Annex III) and 2 August 2028 (Annex I) under Regulation (EU) 2026/1744; check EUR-Lex for later amendments.
- **Privacy is part of the path:** lawful basis, purpose compatibility, Article 22 and DPIAs are built into the risk assessment, not bolted on afterwards.
- **The paved road is the strongest control.** Make the governed path faster than the ungoverned one, and measure AI cost per unit of value.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): the Data Architecture domain and architecture principles.
- Zhamak Dehghani, *Data Mesh: Delivering Data-Driven Value at Scale* (O'Reilly, 2022).
- DAMA International, *DAMA-DMBOK: Data Management Body of Knowledge*, 2nd edition.
- Andrew Jones, *Driving Data Quality with Data Contracts* (Packt, 2023); Bitol project, Open Data Contract Standard (check the current version).
- Regulation (EU) 2024/1689, the EU Artificial Intelligence Act; Regulation (EU) 2026/1744 (the Digital Omnibus), in force since 27 July 2026, which moves the high-risk dates; check EUR-Lex for later amendments.
- ISO/IEC 42001:2023, *Information technology: Artificial intelligence: Management system*.
- NIST, *AI Risk Management Framework (AI RMF 1.0)*, January 2023, and the Generative AI Profile (NIST AI 600-1), 2024.
- Regulation (EU) 2016/679 (GDPR), Articles 5, 6, 9, 22, 28 and 35; the UK GDPR and Data Protection Act 2018.
- UK Information Commissioner's Office, guidance on AI and data protection and on DPIAs.
- Microsoft Learn: Microsoft Purview (Data Map, Unified Catalog, Information Protection, DLP, data security posture management for AI), Microsoft Fabric and OneLake, Microsoft Foundry (evaluations, Content Safety), Azure Policy, Defender for Cloud, Cloud Adoption Framework (AI scenario) and the Well-Architected Framework AI workload guidance.
- Team Topologies, Matthew Skelton and Manuel Pais (IT Revolution, 2019): platform teams and the X-as-a-Service interaction mode.
- Thoughtworks Technology Radar: entries on data products, data contracts and AI governance (check the current edition).
