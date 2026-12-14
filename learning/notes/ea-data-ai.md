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

It starts at 09:05 on a wet Monday, with a support ticket.

A customer, a sole-trader plumber in Leeds, emails NexaCorp's data protection officer. She has a simple question: *"Your renewal letter said my claim history was 'reviewed with the help of AI'. Which AI? What did it see? Who decided my premium?"*

The ticket is a subject access request in all but name, so the clock is already running: under GDPR, NexaCorp has one month to answer her. The DPO forwards it to Jagdish Naidu, the CISO. Jagdish forwards it to Tanuja Rege, the Head of Data. Tanuja spends two days finding out. On Wednesday she walks into your office with a spreadsheet and closes the door.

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

**In plain English:** data and AI governance is the small set of habits that let a company answer three questions at any moment. Whose data is this? Who is using it, for what? Is that use still safe? Everything else in this chapter is a way of answering those questions quickly, without a meeting.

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

**In plain English:** data ownership means one named business person can say yes or no to how a dataset is used, and is on the hook when its quality slips.

The most important sentence in data governance is short: **"That's mine."**

When nobody owns a dataset, three things happen. Nobody fixes its quality, because it isn't their job. Nobody says no to risky uses, because nobody has the authority. And every new team makes its own copy, because asking permission has no address.

**The everyday analogy:** think of the office fridge. Milk with a name on it gets finished, replaced and occasionally defended. Milk with no name sits there until someone opens it in week three and regrets it, and nobody throws it away, because it might be someone's. Where the analogy breaks: unowned milk only hurts the office. An unowned customer dataset hurts the customer, and the regulator will ask whose milk it was.

You need four roles, and the names matter less than the split:

| Role | Who at NexaCorp | What they decide | What they don't do |
|---|---|---|---|
| **Data owner** | A business leader, for example the Head of Claims for claims data | Who may use the data, for what purpose, at what risk | Write pipelines |
| **Data steward** | A senior analyst or product manager in the domain | Definitions, quality rules, the catalogue entry, answering questions | Approve high-risk uses alone |
| **Data custodian** | The engineering team that runs the store | Security, backups, access mechanics, the pipeline | Decide purpose |
| **Data governance lead** | Tanuja, with a small federated council | The shared rules: classification, contracts, retention, the catalogue | Own every dataset centrally |

> **Watch out!** The owner must be a **business** person, not the database team. Engineers can tell you where the claims data lives. Only the Head of Claims can say whether it's acceptable to use injury notes to train a summariser. If you make IT the owner of everything, you get perfect backups and nobody who can make a purpose decision.

How do you get owners in practice? You don't send an email asking for volunteers. You use the [capability map from Chapter 2](#ea-capabilities). Each business capability already has an accountable leader. The data that capability creates belongs to that leader. In one afternoon, Tanuja and you map NexaCorp's 30 databases to 11 capabilities and get a draft owner for 26 of them. The other four turn out to be abandoned, and two are deleted within the month.

#### Worked example: the afternoon that found 26 owners

The trick was one question per database: **which capability writes most of the rows here?** Reading is cheap and everybody does it; writing tells you who creates the data. The custodian teams checked the writers for all 30 databases. Twenty-six matched one of the 11 capabilities, so each got that capability's leader as draft owner, told by a one-line note before Friday. The four with no writer and no named consumer were the abandoned ones.

> **Boundary check:** ownership gives you a decision-maker, not a decision. An owner who never answers is worse than none, because the request now has an address that leads nowhere. Give owners a response time for access requests and an escalation route to the governance lead, and count the requests that wait too long.

### Domains and data products

**In plain English:** a data product is a dataset packaged for strangers. It comes with an owner, a label, a written promise and a catalogue entry, so a new consumer can use it without messaging the person who made it.

Once data has owners, the next question is how other teams **use** it without copying it nine times.

The answer is to treat important data as a **product**. A data product is not just a table. It's a table, or a set of tables, files or events, plus everything a consumer needs to trust it:

- a named **owner** and a support channel;
- a **contract**: schema, meaning, quality promises and how changes are announced;
- a **classification** and access rules;
- **freshness and availability** promises (for example "updated hourly, 99.5% of the time");
- a **catalogue entry** so people can find it;
- **lineage**, so you can see where it came from and who depends on it.

Zhamak Dehghani's data mesh work lists qualities a data product should have. Paraphrased, it should be discoverable, addressable, understandable, trustworthy, natively accessible, interoperable, valuable on its own and secure. If a consumer has to message the producer on Teams to understand a column, it isn't a product yet.

**The everyday analogy:** the same soup can sit in a plastic tub in the staff fridge or in a jar on a shop shelf. The jar has an ingredients list, a best-before date, the maker's address and a barcode the till recognises. You'd serve the jar to a guest; the tub you'd sniff first.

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

#### Worked example: two teams, one definition of "open"

Before the fix, the finance reporting team and the fraud team each read their own copy of the nightly claims extract: two of the nine copies in the crisis table. In month 6 they reported different numbers of open claims to the same meeting. One copy dropped withdrawn claims; the other didn't. Nobody was wrong, and nobody could say which number to believe.

After the fix, both read `claims.claim-events` (Template 1 below), whose contract defines "open" once. The meeting now argues about what the number means, not which number is real.

> **Boundary check:** productising has a running cost: an owner, an on-call rota, a contract and a catalogue entry. Only data with two or more real consumers earns it, which is the rule in the hard-boundaries table later in this chapter. A table that feeds one team's report is just a table, and that's fine.

> 🔗 **Deep dive:** "Who owns the data?" at the service level, including database-per-service and why the API is the only door, is covered in [Services · Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door). Domain boundaries come from DDD: see [Design Patterns · Ch 2 · Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping).

### Data mesh: the four principles, and when not to

**In plain English:** data mesh says the teams that create data should also publish it and look after it, using shared self-service tools and rules that machines check, instead of sending everything to one central data team.

Data mesh is a set of ideas, not a product you can buy. Dehghani describes four principles:

1. **Domain-oriented ownership.** The teams closest to the data own it and publish it, instead of handing everything to a central data team.
2. **Data as a product.** As above: owners, contracts, quality and discoverability.
3. **Self-serve data platform.** A platform team gives domains the tools to publish products easily: storage, pipelines, catalogue registration, access control.
4. **Federated computational governance.** A small council sets global rules (classification, interoperability, privacy), and the platform **enforces them in code**, rather than a central team reviewing everything by hand.

That fourth principle is the one EAs love, because it's [governance as code from Chapter 7](#ea-governance) applied to data.

Now the honest part. Data mesh assumes you have many domains, each with enough engineering muscle to own a data product properly, and a platform team that can build self-serve tooling. Many companies adopt the vocabulary without those conditions and end up with **distributed data swamps**: twenty half-owned datasets instead of one central one.

**The everyday analogy:** compare a single works canteen with a food market. The canteen cooks everything, and the lunchtime queue grows with the company. A market lets each stall cook its own speciality, but only because the market provides power, water, hygiene inspections and one card machine. A stall with no cook ends up selling cold, unlabelled sandwiches.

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

Here's the tree run for NexaCorp, one question at a time:

| Question | NexaCorp's answer | Where it leads |
|---|---|---|
| More than about 8 domains producing analytical data? | About 9, so only just | On to the next question |
| Do domains have engineers who can own a pipeline? | Payments and claims do; the other 7 don't | Hub and spoke for most domains |
| Is there a platform team for self-serve tooling? | Tanuja's team runs one shared platform, not yet self-serve for domains | The mesh stays a year-2 target |

NexaCorp has 22 engineering teams but only about 9 genuine data-producing domains, and most domain teams have no data engineers. So Tanuja and you choose **hub and spoke**:

- **Domains own** their data products: the owner, the definitions and the contract.
- **Tanuja's central team builds** most pipelines for now, on one shared platform.
- **Two mature domains**, payments and claims, publish their own products from day one, as the pilot for a future mesh.

You write it as an ADR, of course. The key line in the consequences section says: *"We will revisit full domain ownership of pipelines when at least five domains have a data engineer. We are not adopting data mesh as a brand; we are adopting its ownership and contract principles."*

> **Boundary check:** mesh decentralises **ownership**; it doesn't remove the need for a strong centre. Federated governance only works if a platform enforces the shared rules in code, and building that is a multi-year organisational change, not a tooling purchase. Without it you get the 30-pipeline story in the war stories below.

> **Ivory tower alert:** The fastest way to make data teams hate you is to announce "We're doing data mesh" in an all-hands and then publish a 30-page "data product standard" before a single product exists. Start with **one** real data product that a real consumer uses, and write the standard from what you learned.

### Master and reference data: the "customer" with six definitions

**In plain English:** master data is the short list of things the whole business talks about, such as customers and policies. Reference data is the controlled vocabulary they use, such as country codes and claim types. Both need one agreed version, or nothing joins up.

Some data is shared by almost everyone. If every team defines it differently, nothing joins up and AI models learn contradictions.

There are two kinds:

- **Master data** describes the core things the business deals with: customers, policies, products, merchants, brokers. It changes slowly and is referenced everywhere.
- **Reference data** is the small, controlled lists everything else uses: country codes, currency codes, policy statuses, claim types, industry codes.

At NexaCorp, "customer" lives in six systems. Payments thinks a customer is a merchant account. Insurance thinks it's a policyholder. Marketing thinks it's an email address. Support thinks it's whoever raised a ticket. None of them are wrong; they're just different views of the same real-world business.

**The everyday analogy:** think of a big wedding. The bride's family writes "Auntie from Pune" on its list, the groom's side writes her full name, and the caterer writes "table 7, vegetarian". Same guest, three records, all correct for their owner. The seating plan is the registry: it says these three entries are one person, without making anyone rewrite their own list. Where the analogy breaks: guests don't change their names halfway through dinner. Businesses merge, rename and change company numbers, so every match must be re-checkable and reversible.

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

#### Worked example: matching one plumbing firm

One small plumbing business in Leeds appears in all four source systems. The records below are invented for illustration:

| System | Local ID | Name as stored | What can be matched |
|---|---|---|---|
| Payments | MER-48213 | Leeds Plumbing Services Ltd | Company registration number |
| Insurance | POL-H-99120 | Leeds Plumbing Services | Company registration number, postcode |
| Marketing | 77104 | (none, just an email) | Email domain |
| Support | 5531 | LPS | Email address |

The steward's match rules run in order of confidence:

1. **Exact company number** links payments and insurance automatically.
2. **Email domain only** puts marketing and support into a review queue. A steward confirms both in a minute.

The result is one `nexa_customer_id` with four cross-references. The registry hasn't changed a single source record.

> **Boundary check:** a registry tells you that records **match**; it doesn't make them **agree**. If payments holds the old address and insurance the new one, Customer 360 needs survivorship rules: which source wins for which attribute. The operational systems keep disagreeing until you move to coexistence or centralised MDM.

**Edge cases and exceptions:**

- **A false merge.** Two different firms with similar names at the same business park get one ID, and a renewal letter goes to the wrong company. Keep automatic rules strict, log every merge, and make "unmerge" a first-class operation.

> 🔗 **Deep dive:** How services share reference data without coupling, and how to delete a customer across services for privacy requests, are in [Services · Ch 3 · Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs) and [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests).

### Classification and lineage: labels and the family tree

**In plain English:** classification is a sticker on data that says how careful to be. Lineage is the record of where the data came from and where it went. Together they tell you which AI may see which data, and prove what it did see.

**Classification** answers "how careful must we be with this?" **Lineage** answers "where did this come from, and where did it go?" AI governance needs both. You can't decide whether a pilot may use a dataset until you know how sensitive it is, and you can't answer the plumber until you know which systems her data flowed through.

**The everyday analogy:** a hospital blood bank. Every bag carries a label (blood group, donor ID, expiry) and a chain-of-custody record from donor to patient. If a donor later tests positive for an infection, the hospital can trace every patient who received that blood within hours, instead of testing everyone. Where the analogy breaks: a blood bag is used once. One dataset feeds dozens of systems at the same time, so lineage is a web, not a chain, and it grows every time someone makes a copy.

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

Here's the plumber's question answered with lineage in place. Start from her `nexa_customer_id`. Find every data product holding her records: claims and payments. List the registered consumers of those products during her renewal window: the renewal risk nudge and the claims summariser. Pull their logs for her records. Without lineage, Tanuja's team took three days to rebuild one path by hand. With lineage captured automatically, it's a catalogue query and a log search.

> **Boundary check:** labels and lineage are only as good as their coverage. Automated lineage sees supported pipelines. A notebook copy, or a paste into a chatbot, leaves no trail, which is exactly the top path in the diagram. So label the data, and also shut the untracked exits with DLP and the paved road.

**Edge cases and exceptions:**

- **Embeddings are not anonymous.** A vector index built from injury notes can leak the text it came from. Give it the same label and access rules as the documents.

> **Try this Monday:** Pick your single most sensitive dataset. Ask three questions: Who is its business owner? What classification does it carry today, in the tool, not in a document? Name every system it flows into. If you can't answer all three in an hour, that's your first governance backlog item.

### Data contracts: an API for data

**In plain English:** a data contract is a written, machine-checked promise from the team that produces a dataset to the teams that use it: what the fields are, what they mean, how good they'll be, and how much warning you'll get before they change.

In month 5, a payments engineer renamed `amount` to `amount_minor_units` (pence instead of pounds) in an internal table. It was a good change. It also made finance's revenue dashboard show revenue a hundred times too high for three weeks, until somebody asked why the company was suddenly bigger than its parent bank.

That's the problem data contracts solve. A **data contract** is an agreement between a data producer and its consumers, written down and checked automatically. It says:

- **Schema:** the fields, types and units.
- **Semantics:** what each field means ("amount in minor units, GBP or EUR, never negative except refunds").
- **Quality:** the rules that must hold ("no more than 0.1% nulls in `merchant_id`").
- **Service levels:** freshness, availability, retention.
- **Ownership and support:** who to call.
- **Change policy:** how breaking changes are announced, versioned and deprecated.

The trick is enforcement. A contract in a wiki is a wish. A contract checked in the producer's CI pipeline is a promise.

**The everyday analogy:** a railway timetable. Thousands of people plan their mornings around it. The railway may change it, but it publishes the new one weeks ahead and runs a changeover period. Where the analogy breaks: a late train is visible to every passenger on the platform. A changed unit is invisible, because the data still arrives on time, just wrong. That's why the check must run in the producer's pipeline, before the data leaves.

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

#### Worked example: the hundredfold revenue, step by step

| Step | Before the change | After the rename |
|---|---|---|
| A premium of 1,250 pounds is stored as | `amount = 1250.00` | `amount_minor_units = 125000` |
| The finance report reads the figure as pounds | 1,250 | 125,000 |
| The day's revenue tile | Correct | 100 times too high |
| Who notices | Nobody needs to | A finance analyst, three weeks later |

With the contract in place, the producer's CI compares the new schema with contract v2. Field `amount` has gone, which is a breaking change, and `amount_minor_units` is new, which on its own would be fine. The build fails on the first finding, before any data moves.

> **Boundary check:** a schema check catches renames, removals and type changes. It can't catch a change of **meaning** that keeps the same name and type. If the engineer had kept the field called `amount` and simply started writing pence, the schema check would pass. That's why the contract also carries semantics and quality rules, such as the daily row-count rule in Template 2 and a range check on typical amounts.

The three kinds of schema drift, and the right response to each, are covered in [Data Engineering · Ch 8 · Schema drift: three kinds, three responses](#de-quality-governance/h-schema-drift-three-kinds-three-responses).

> 🔗 **Deep dive:** The same idea for event schemas, including compatibility modes and schema registries, is in [Messaging · Ch 10 · Schemas, testing and migration](#messaging-schemas).

> **Mini-challenge:** The marketing team wants to read `payments.transactions` to build a "high-value merchant" segment for an AI-written email campaign. The data product is Confidential. What three things must be true before they get access?

<details><summary>Answer</summary>

1. **A registered purpose that's compatible with the original one**, approved by the data owner (the payments domain owner). Marketing to existing customers about related products may rely on legitimate interests, but that needs a documented legitimate interests assessment and an easy opt-out, and electronic marketing has its own consent rules. The DPO should confirm the basis.
2. **Minimised access:** a view or derived product with only the fields needed (merchant ID, a value band, a segment flag), not raw transactions.
3. **An AI use-case intake** for the email-writing part, because customer data will go into prompts. It's likely Tier 1 (internal content generation with human review), so it should be approved within days, not weeks.

</details>

### AI governance: a front door, not a wall

**In plain English:** every AI idea enters through the same quick doorway, gets sorted by how much harm it could do, and gets checks in proportion. Most ideas walk straight through. A few get a proper interview.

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
  E -->|"yes"| HR{"On the EU AI Act<br/>high-risk list?"}
  HR -->|"yes or unsure"| T3
  HR -->|"no"| F{"Automated decision<br/>without a human?"}
  F -->|"no"| T2["Tier 2<br/>risk assessment and DPIA"]
  F -->|"yes"| T3["Tier 3<br/>AI risk council and legal"]
```

The high-risk-list question sits before the autonomy question on purpose. Creditworthiness of natural persons and recruitment are Tier 3 whether or not a human reviews the output, so premium-finance scoring can't slip into Tier 2 just because an underwriter clicks "accept".

**The everyday analogy:** a hospital emergency department. A triage nurse sees everyone within minutes and sorts them. A sprained wrist goes to the minor injuries stream; chest pain goes straight in. Nobody gets a cardiology work-up for a splinter, and nobody with chest pain waits behind the splinters. Where the analogy breaks: patients turn up whether or not triage is quick. AI ideas don't. If the desk is slow, they leave and use the public chatbot.

#### Worked example: Mohit's support copilot through the door

| Question on the flowchart | Answer for the support copilot | Effect |
|---|---|---|
| Prohibited practice or red line? | No | Continue |
| Customer data or decisions about people? | Yes: ticket history | Continue |
| Affects access to services, jobs, credit or prices? | No: it drafts replies a human sends | **Tier 1** |

But the crisis table says the ticket history contains **card fragments**, and card data never goes to a model. So the steward's decision is "approved, on condition": strip card fragments before tickets are indexed. The tier set the review; the classification set the data rule.

> **Boundary check:** the tier decides how much review a use case gets, not which data rules apply. A Tier 1 use case still can't send data anywhere its classification forbids. And the front door only governs ideas that walk through it, so pair it with DLP and Azure Policy to shut the side doors.

> **Mini-challenge:** ClaimFlow, the claims SaaS, emails to say its next release switches on "AI claim triage" for every customer by default. Nobody at NexaCorp wrote a line of code. Does it need an intake?

<details><summary>Answer</summary>

Yes. It's bought AI that prioritises and routes people's claims, which affects their access to a service, so it's at least a Tier 2 candidate. NexaCorp is the **deployer**. Ask ClaimFlow to keep it off until it's assessed, check the processor terms, and ask for the vendor's evaluation evidence.

</details>

### Risk tiering: four tiers, mapped to the law

**In plain English:** risk tiers are four buckets that decide how much checking an AI use case gets, based on who could be hurt, how badly, and whether a human makes the final call.

NexaCorp's internal tiers are deliberately simple. They're **inspired by** the EU AI Act's risk categories but aren't the same thing, because your internal tiers also cover risks the law doesn't, such as cost, reputation and data leakage.

**The everyday analogy:** building control. A garden shed needs nothing. A loft conversion needs an inspector. A block of flats needs structural engineers and fire-safety sign-off before anyone moves in. Where the analogy breaks: a building's risk is fixed once it's built. An AI use case can drift up a tier quietly when someone adds autonomy or a new data source, so tiers are re-checked on every material change.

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

> **Boundary check:** internal tiers are not a legal classification. Labelling a use case Tier 3 doesn't make it high-risk under the Act, and labelling it Tier 1 doesn't make it safe from the Act. Tiers also judge a **use**, not a model: the same model deployment can serve a Tier 0 use and a Tier 3 use on the same afternoon.

**Edge cases and exceptions:**

- **Indirect influence.** The claims summariser decides nothing, yet its summaries inform claim decisions. Treat indirect influence on decisions about people as "yes", as Template 3 does.
- **Narrow exceptions in the Act.** The Act has exceptions for some Annex III systems that only do narrow procedural or preparatory work. Whether one applies is a legal call, so the form flags the candidate and legal decides. Check the current text.

For how the same tiering idea turns into release gates for engineers, see [LLMOps · Ch 10 · Model risk tiers: controls proportional to harm](#llmops-governance/h-model-risk-tiers-controls-proportional-to-harm).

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

**In plain English:** the register is a list of every AI system in use, with enough detail on each to say who owns it, what it reads, what it can do, how well it was last tested, and how to switch it off.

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

**The everyday analogy:** an airline's fleet list and technical logs. Every aircraft has a registration, an operator, a maintenance history and a grounding procedure. When a safety directive lands for one engine type, the airline lists every affected aircraft in minutes. Where the analogy breaks: aircraft don't swap engines overnight without anyone signing. A model behind a floating version alias can change under you, so pin versions and record them in the entry.

The register is also how you answer the plumber. Her renewal was processed by "renewal risk nudge v2". The register shows it reads the claims and payments data products, produces a *suggestion* that an underwriter accepts or rejects, and was last evaluated in month 6. That's a real answer, sent within the statutory one-month deadline for a subject access request.

#### Worked example: the model retirement drill

Suppose the provider announces that a model version NexaCorp uses will be retired in three months. With the register, the work is a filter and a checklist:

1. Filter the register on the model version. Say it returns four entries (illustrative): the fraud signals agent, the claims summariser, the support copilot and the renewal risk nudge.
2. For each entry, read the tier and the evaluation suite. The two Tier 2 entries need a full re-run against their agreed thresholds and owner sign-off. The Tier 1 entries need the suite to pass.

> **Boundary check:** a register records what people told it. Unless the platform generates entries and deploys are blocked without one, it drifts. It also isn't an audit log: the register says what a system is **allowed** to do, the logs say what it **did**. You need both to answer the plumber.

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

**In plain English:** human oversight means a real person can see what the AI is doing, has time to judge it, and has the power to stop or overrule it. Anything less is decoration.

"Keep a human in the loop" is the most repeated and least specified phrase in AI governance. A human who clicks "approve" on 400 suggestions an hour isn't oversight; it's a rubber stamp with a salary.

**The everyday analogy:** a driving instructor's dual-control car. The instructor's brake pedal is only oversight if the instructor is watching the road rather than a phone, and is allowed to use it without filling in a form. Where the analogy breaks: an instructor supervises one learner at a time. An AI reviewer may face thousands of outputs a day, so oversight needs sampling and measurement that no instructor ever needs.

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

#### Worked example: sizing the reviewers

Start with the arithmetic behind "400 an hour": 3,600 seconds divided by 400 is **9 seconds per item**. Nobody reads an injury section in 9 seconds.

Now size it honestly, with illustrative numbers: 120 drafted fraud cases a day at 6 minutes each is 12 reviewer hours, about one and a half full-time analysts. If the team has one analyst, you have three honest choices: raise the agent's threshold so it drafts fewer cases, add an analyst, or accept that some drafts wait until tomorrow. Quietly letting the analyst skim is not one of the choices.

> **Boundary check:** human review doesn't fix a bias the human shares with the model. It doesn't count as meaningful review under Article 22 if the human can't really change the outcome. And it caps your throughput, so oversight is a capacity decision, not a checkbox on a form.

> **Mini-challenge:** Fraud analysts accept 98% of the cases the fraud agent drafts. Nitin is delighted. Look at the agent's register entry in Template 5. What doesn't add up?

<details><summary>Answer</summary>

The entry says precision on the labelled test set is **0.71**: about 29% of drafted cases are false positives. If analysts accept 98%, then either production is far better than the test set (possible, but you'd want evidence), or analysts are accepting cases they should reject, or "accept" just means "open for investigation" rather than "confirmed fraud". Sample accepted cases and define "accept" before celebrating.

</details>

> 🔗 **Deep dive:** The approval pause in an agent, and where the human boundaries sit for agents that act, are in [Azure AI Playbook · Ch 4 · Step 4: Run it, with the approval pause](#azure-agents/h-step-4-run-it-with-the-approval-pause) and [Agentic SDLC · Ch 11 · Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit).

### Evaluation evidence: prove it, don't feel it

**In plain English:** evaluation evidence is a repeatable test with a pass mark set in advance, run every time the AI changes, with the results kept where an auditor can find them.

The claims team swears the summariser is "really accurate". Jagdish asks how they know. They say, "We'd notice if it wasn't."

**The everyday analogy:** a driving test, not a recommendation from your mum. The examiner follows a set route, marks agreed faults, and one serious fault fails you however good the rest was.

That's not evidence. Evaluation evidence means:

- a **test set** written before you look at results: real, anonymised claim files with summaries checked by senior handlers;
- **measures that match the risk**: for a claims summary, did it miss any injury? did it invent a fact? is every statement grounded in the file?
- **thresholds agreed in advance**: "zero invented facts in 200 test files; at least 97% of material facts present";
- **re-running on every change**: a new model version, prompt or retrieval setting triggers the suite in CI;
- **online signals in production**: override rate, complaints, sampled human review.

At the EA level, your job isn't to design the evaluation. It's to make sure **no Tier 2 or 3 use case reaches production without it**, and that the evidence lives in the register, not in someone's notebook.

#### Worked example: a 98% summariser that fails

Here's a release candidate scored against the Template 4 thresholds. The counts are illustrative:

| Measure | Threshold agreed in advance | Result | Verdict |
|---|---|---|---|
| Material facts present | At least 97% | 1,801 of 1,840, so 97.9% | Pass |
| Ungrounded statements | Zero in 200 files | 1 | **Fail** |

The headline would say "98% accurate", and the release still fails, because the two thresholds measure different harms and aren't averaged.

Even a pass has a limit worth knowing. Zero failures in 200 files doesn't mean the true failure rate is zero. By the "rule of three", it means the rate is probably below about 3 in 200, or 1.5%. If that's too high for invented facts in a claim file, you need more test files, not more confidence. The statistics are in [LLMOps · Ch 2 · The rule of three](#llmops-golden-datasets/h-the-rule-of-three-and-why-the-asr-gate-needs-red-teaming).

> **Boundary check:** a test set proves behaviour on files like the test set. New claim types, very long files and other languages need their own slices. And offline scores don't replace online signals: a model can pass in CI and drift in production as real inputs change.

> 🔗 **Deep dive:** How to build evaluation suites, precision and recall, CI gates and Foundry evaluations is in [Azure AI Playbook · Ch 6 · Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it) and [Agentic SDLC · Ch 12 · Evaluating agents](#agentic-evals).

### Standards as references, not religion

**In plain English:** three documents give AI governance its shared vocabulary: an international standard you can be certified against, a US framework of good practice, and an EU law you must obey. Use them to check you haven't missed anything, not as a project plan.

Three external references will come up in every AI governance conversation. Use them as **vocabulary and checklists**, not as a project to "implement" for a year.

**The everyday analogy:** a recipe book, a cookery-school syllabus and the food hygiene law. The law isn't optional. The syllabus and the book help you cook well, and nobody cooks every recipe in the book.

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

> **Boundary check:** mapping your controls to a standard doesn't make them work, and certification proves that a management system exists, not that a particular model is fair or accurate.

### The EU AI Act timeline, with the hedge

**In plain English:** the Act's duties arrive in stages. Some already apply, and the heaviest ones, for high-risk systems, have been pushed later. Plan for the earliest date that could apply to you, and keep checking, because the dates have moved once already.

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

Counting from today, mid-December 2026, the Annex III date is just under twelve months away. For premium-finance scoring, legal classification, evidence, oversight design and a dry-run audit fit in twelve months, but not if you start in the autumn.

> **Boundary check:** this timeline is the EU's. UK customers fall under the UK GDPR and sector regulators instead, so a product sold in both markets has to meet the stricter rule for each feature. And a date in an EU regulation can be amended again: check EUR-Lex before you commit a plan to it.

### Privacy by design: lawful basis, DPIAs and the right questions

**In plain English:** privacy by design means asking the data protection questions while you design the AI feature, so the answers can still shape it, instead of after launch, when the only answers left are "stop" and "sorry".

AI governance and privacy are not the same thing, but they share a lot of plumbing. GDPR (and the UK GDPR) asks a few questions that every AI use case must answer.

**The everyday analogy:** planning permission versus an enforcement notice. Ask before you build, and the council might ask for a smaller window. Build first, and it might ask you to knock the extension down. Where the analogy breaks: planning permission is granted once, for a building. A lawful basis is tied to a **purpose**, so a new purpose for the same data needs a new answer.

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

#### Worked example: the CV screener through the five questions

| Question | The CV screener's answer | Consequence |
|---|---|---|
| 1. Lawful basis? | Legitimate interests at best | Needs a documented balancing test |
| 2. Purpose compatible? | CVs were sent to apply for the job, so screening fits | Fine, but only for that vacancy |
| 3. Solely automated decision? | Yes: it rejected candidates with no human look | Article 22 problem; must change |
| 4. DPIA needed? | Yes: systematic evaluation of people | Write one before restarting |
| 5. Who is the processor? | The screening vendor | Check the processing agreement exists |

> **Boundary check:** a lawful basis makes processing lawful, not fair or necessary, so minimisation still applies. And a DPIA is a living document. When the model, the data or the purpose changes, it's reopened.

> **Mini-challenge:** Pricing wants to fine-tune a model on five years of claim notes to predict renewal risk. Name three problems. One of them is hiding in Template 1.

<details><summary>Answer</summary>

1. **Purpose:** notes collected to handle claims would now be used for pricing, a new purpose that needs a compatibility assessment and probably a new basis.
2. **Special-category data:** injury notes are health data, so an Article 9 condition is needed and a DPIA. If it prices cover automatically, Article 22 and Tier 3 apply.
3. **Retention:** Template 1 says free-text notes are kept for **3 years**. Five years of notes shouldn't exist. If they do, that's a retention breach to fix first, not a training set.

</details>

> 🔗 **Deep dive:** Where data actually goes when you call a model through Microsoft Foundry, and how PII is checked before a prompt leaves, are covered in [Agentic SDLC · Ch 9 · Where the data actually goes](#agentic-enterprise/h-where-the-data-actually-goes) and [Azure AI Playbook · Guard 3: redact private data with Azure AI Language](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language).

> **Aha!** The DPIA and the AI risk assessment overlap by about 60%. Don't make teams fill in both from scratch. NexaCorp's AI risk assessment template has a privacy section that, once completed, **is** the DPIA draft. The DPO reviews one document, not two.

### The AI platform as a paved road

**In plain English:** the AI platform is a ready-made, approved way to use AI models that's quicker to start with than any shortcut, with the safety checks already built in.

Here's the most important idea in the chapter, and it isn't governance at all. **The best control against shadow AI is a better road.**

Why did the claims team paste files into a public chatbot? Because getting an approved model would have taken months, and the public one took 30 seconds. You won't win that fight with a policy. You win it by making the governed path **faster** than the ungoverned one.

**The everyday analogy:** a pedestrian crossing put where people already walk. Councils learn that fencing off a well-worn path across the grass makes people climb the fence; putting the crossing on the path makes it safe and used.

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

| Step for the claims team | Before the paved road | After the paved road (illustrative) |
|---|---|---|
| Get a model to try | 30 seconds on a public chatbot, ungoverned | One request; a project with private networking the same week |
| Get an approval | No route existed | Tier 0 same day; Tier 1 in two working days |
| Use claims data | Copy and paste | The redacted claims data product, already labelled |

> **Boundary check:** the paved road only wins while it's genuinely faster and offers the models people actually want. It also can't see AI inside third-party SaaS or on personal devices; DLP, procurement and device policy cover those.

**Edge cases and exceptions:**

- **The model a team needs isn't approved.** Publish an "add a model" route with a target time. Without one, the first team that needs a new model goes around you, and the next nine follow.

> 🔗 **Deep dive:** The platform itself, including the gateway, the reference architecture and the paved road for agents, is built step by step in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road), [The reference architecture](#agentic-enterprise/h-the-reference-architecture) and [Azure AI Playbook · API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway). Picking the right project shape before you build is in [AI project types · The use-case canvas](#azure-project-types/h-the-use-case-canvas).

### The cost of AI: unit economics, not surprise invoices

**In plain English:** read AI cost as cost per useful thing done, such as per claim summarised, so you can compare it with what that thing is worth and spot it when it drifts.

Kamini's question from earlier deserves a proper answer. AI cost behaves differently from ordinary cloud cost:

- It scales with **usage and prompt size**, not with servers. A longer prompt costs more on every single call.
- **Reasoning models and agents** can use many times more tokens than a simple call, and the number varies per request.
- Costs hide in **embedding**, **search indexes**, **evaluation runs** and **logging**, not only in the model.

**The everyday analogy:** ordinary cloud is like leasing a car: a monthly fee whether you drive or not. Tokens are a taxi meter. Every journey costs, longer journeys cost more, and a detour (a longer prompt, an agent loop) keeps the meter running.

So you treat each AI use case like a product with **unit economics**: cost per claim summarised, cost per support ticket drafted, cost per fraud case scored. The intake form asks for an estimate. The gateway measures the reality. Vandana Shetty, the FinOps lead from [Chapter 6](#ea-finops), adds an "AI" view to the showback report, per use case and per team.

| Use case | Volume per month (illustrative) | Estimated cost per unit (illustrative) | Value per unit (illustrative) | Verdict |
|---|---|---|---|---|
| Claims summariser | 12,000 claims | £0.04 | 9 minutes of handler time | Strong yes |
| Support copilot | 30,000 tickets | £0.02 | 2 minutes per ticket | Yes |
| Fraud signals agent | 2 million transactions | £0.003 | Depends on fraud caught | Needs evidence |
| Marketing copywriter | 50 campaigns | £1.50 | Unclear | Cheap; measure lift |

Run the first and third rows through, using the table's own illustrative figures:

- **Claims summariser:** 12,000 × £0.04 = £480 a month. Value: 12,000 × 9 minutes = 108,000 minutes, or 1,800 handler hours. That's under 30p per handler hour saved, which is why it's a strong yes.
- **Fraud signals agent:** 2,000,000 × £0.003 = £6,000 a month, the same £6K as its register entry in Template 5. The value column says "depends", so the verdict waits for evidence on fraud caught.

> **Boundary check:** unit economics only work if the unit is right and the value is real. Nine minutes saved is only worth something if handlers use the time. Shared costs, such as the gateway, search indexes and evaluation runs, need an allocation rule too, or every use case looks cheaper than it is.

> 🔗 **Deep dive:** The token maths, provisioned vs pay-as-you-go break-even and chargeback per team are in [Azure AI Playbook · Tokens and cost engineering](#azure-tokens-cost), especially [Part 4: The universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula) and [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team).

> **Mini-challenge:** The fraud agent's cost jumped from £6K to £21K (illustrative) in one month, with the same transaction volume. Name three likely causes and the one data source that would tell you which.

<details><summary>Answer</summary>

Likely causes: a switch to a reasoning model or a larger model; a prompt change that added much more context per call, such as full transaction history instead of a summary; or an agent loop that now calls tools several times per transaction. Retries after throttling can also double calls.

The data source is the **AI gateway's per-call metering**: tokens in and out per request, by model and by use case, before and after the change date. That's why the gateway is on the paved road: without it, you only see one big number on the invoice.

</details>

### Putting it together: NexaCorp's operating model

**In plain English:** the operating model says who decides what, how often they meet, and what the platform does automatically, so most decisions never need a meeting at all.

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

**The everyday analogy:** a football league. The league writes the rules and hears appeals and serious disciplinary cases. Referees enforce the rules in every match. Clubs pick their own teams. The league never picks anyone's starting eleven. Where the analogy breaks: footballers can't play around the referee, but teams can route around a slow council. The council's speed is a design constraint, not a courtesy.

Here's a month in month 9, with illustrative numbers: 23 intake forms arrive. Nine are Tier 0 and approved by the platform. Ten are Tier 1, decided by stewards in a median of a day and a half. Three are Tier 2, with owner, DPO, security and EA sign-off. One is Tier 3. The council's 60 minutes cover that one case, two exceptions and the dashboard.

> **Boundary check:** a monthly council is far too slow for an incident. The kill switch belongs to the use-case owner and Platform on-call, not to the council. And federated ownership only works if owners have the time written into their objectives; otherwise "owner" is an honorary title.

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

> **Mini-challenge:** The 15-engineer team that came with the AuthPilot acquisition wants an AI search over its own support tickets. Which parts of this chapter apply?

<details><summary>Answer</summary>

Not the heavy machinery: no MDM, no mesh, no council. They get the "15-person" row: an owner per database, a README and a classification column. But the intake and the paved road apply in full, because tickets hold customer data. It's probably Tier 1, with a check for card fragments.

</details>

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
- On the EU AI Act high-risk list, as far as you know (credit, recruitment, life or health insurance pricing)? No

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

> **Boundary check:** tools find, label and block; they don't decide. Purview can tell you a table contains sort codes, but only an owner can say whether marketing should have it. Buying the whole suite without named owners gives you very detailed reports about a problem nobody is responsible for.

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

## Check your understanding

1. Why does the chapter insist that a data owner is a business leader, not the database team?

<details><summary>Answer</summary>

Because the owner makes **purpose** decisions: whether injury notes may train a summariser, whether marketing may use payment data. Engineers stay the custodians.

</details>

2. A producer keeps a field's name and type but starts writing pence instead of pounds. Will a schema check in CI catch it?

<details><summary>Answer</summary>

No. A schema check sees the same name and type and passes. The contract's semantics and quality rules, such as range and distribution checks, are what catch a change of meaning.

</details>

3. Premium-finance scoring has an underwriter who reviews every result. Why is it still Tier 3?

<details><summary>Answer</summary>

Because creditworthiness assessment of natural persons is on the EU AI Act's high-risk list whether or not a human reviews it. The intake flowchart asks the high-risk question before the autonomy question for exactly this reason. Legal confirms the classification.

</details>

4. Reviewers approve 400 AI suggestions an hour. What does that tell you?

<details><summary>Answer</summary>

Nine seconds per item: almost certainly a rubber stamp. Size the workload to an honest review time, sample accepted items, and compare acceptance with the system's measured precision.

</details>

5. Your evaluation shows zero invented facts in 200 test files. Can you say the summariser never invents facts?

<details><summary>Answer</summary>

No. By the rule of three, the true rate is probably below about 1.5%, not zero. If that's too high, add test files.

</details>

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
