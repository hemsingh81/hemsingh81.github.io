---
title: Chapter 8 · Data governance: owners, products and contracts
track: Enterprise Architecture
date: 2026-12-30
summary: In month 7 at NexaCorp, one customer asks what the company holds about her, and it finds her in six systems and nine places. So you give data owners, one customer record, labels, lineage, data products and contracts, without building a queue.
---

"Please tell me what you hold about me, and who has it." A plumber in Leeds writes this one polite sentence to NexaCorp. It sounds like ten minutes of work. After this chapter, you can build a company that answers it in an afternoon: every dataset has an owner, one customer is one customer, and a changed column can't break a report in silence.

## Learning objectives

After reading this page, you'll be able to:

- Explain why every important dataset needs one named business owner.
- Describe data products and data contracts.
- Match one customer across several systems.
- Use classification and lineage to say where data went.
- Choose between a central team, hub and spoke, and data mesh.

## In short

Most companies can tell you where their data is stored. Very few can tell you **whose it is**.

> **Related tracks:** [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance) builds these ideas in the pipeline. [Who May See What](#ds-story) shows how to protect rows and columns.

In month 7, NexaCorp can't answer a simple question from one customer. She is in six systems, under different names. Her claim file is in nine places. Nobody can say who allowed the copies.

Six ideas help, and none of them needs a department that always says no:

- **Ownership comes first.** Every important dataset gets a named business owner, a steward and a classification (sensitivity label).
- **Data products, not data swamps** (messy data nobody understands). Domains (business areas) publish data as products. Each has an owner, a contract, quality promises and a catalogue entry. Data mesh principles help at large scale, and are too much below it.
- **One customer is one customer.** A golden identifier links the records of all systems. Each system keeps its own view.
- **Labels and lineage belong together.** The label says how careful to be. Lineage says where the data came from and where it went.
- **Contracts stop silent breakage.** A data contract is like an API for data. When a producer changes a schema (data shape), the contract check fails in CI. It does not fail in a dashboard three weeks later.
- **The platform enforces the rules.** People decide the hard cases. Machines check the rest.

> [!NOTE]
> This chapter is about data only. AI on top of that data is a job of its own, with its own rules. It's in [Chapter 9 · AI governance](#ea-ai).

## Words you need

| Word | Simple meaning |
|---|---|
| Data owner | A business leader who decides how data may be used |
| Data steward | The person who looks after definitions and quality |
| Domain | One area of the business, such as claims or payments |
| Data product | A dataset packaged so other teams can trust and use it |
| Data contract | A checked promise about what a dataset contains |
| Schema | The list of fields and their types |
| Lineage | Where data came from and where it went |
| Classification | A label that says how sensitive data is |
| Master data | The one agreed record of things like customers |
| Reference data | Agreed lists, such as country codes |
| Data mesh | Teams that create data also publish and own it |
| Subject access request | A person asks which data a company holds about them |

## The organisational crisis

Some weeks begin with a big alarm. This one begins with a polite question.

### Month 7, first Monday: one customer, six records

Three envelopes from NexaCorp arrive at one address in Leeds, all on the same day. The first welcomes a new customer. The second says goodbye to an old one. The third is for a "Mr".

The woman who opens them is a plumber. She works for herself, and she has had the same policy for six years. So she writes an email: *"Please tell me what you hold about me, and who has it."*

This is a subject access request (a person asking to see their data). Under GDPR, NexaCorp has one month to answer her.

"It's one customer," says Nisha, the Head of Data. "Give me an hour."

She needs two days. On Wednesday, she comes into your office with six sheets of paper and closes the door.

"I found her," she says. "Six times."

| System | What she is there | What it says about her |
|---|---|---|
| Payments | A merchant account | Active, last payment this week |
| Insurance | A policyholder | Active for six years |
| Marketing | An email address | New. This one sent the welcome letter |
| Support | Somebody who raised a ticket | A "Mr", with three open tickets |
| Claims | A claimant | One closed claim, an injury note and an old address |
| Old policy system | A closed customer | Gone. This one sent the goodbye letter |

"Which one is right?" you ask.

"All of them, a bit," says Nisha. "And that isn't the bad part. I wanted to see her claim file. It's in the claims system. It's also in eight other places."

Three of the nine places are storage accounts that nobody can explain.

"Who allowed the copies?"

"Nobody said yes," says Nisha. "But nobody said no either. It's nobody's job to say no."

### One cause behind five problems

You spend the rest of the week following each problem back to its cause. They look like five different faults.

| Symptom | What you found | What is missing |
|---|---|---|
| "Customer" means six things | Six systems each have their own customer record, with different keys, fields and meanings of "active" | No master data (one trusted record), no owner of the word "customer" |
| Copies everywhere | Claims data exists in 9 places, including 3 storage accounts nobody can explain | No data products, so teams copy instead of using the original |
| Dashboards wrong without warning | A payments team renamed a column and broke the finance revenue report for 3 weeks | No data contracts |
| Labels mean nothing | 4% of files have a sensitivity label, mostly "General" by default | No classification scheme that anyone enforces |
| Nobody can say who has seen her data | Finding one path of her claim file took days, by hand | No lineage (record of where data came from and went) |

Read the last column again. Each missing thing needs somebody to decide: what a word means, who may copy, when a field may change. So all five lead to the same root cause: **nobody owns the data**.

### The promise to Rajesh

On Friday, Vikram, the CTO, takes you and Nisha to see Rajesh, the CEO. Seema, the CFO, is there already, with a printed report.

"In month 5, this told me that we were bigger than our parent bank," she says. "It took three weeks before somebody asked why. It's correct again now. And nobody believes it."

Rajesh looks at Nisha. "How many customers do we have?"

"I can give you six answers," says Nisha.

It's quiet for a moment.

"I won't pay for a three-year data programme," says Rajesh. "I want one customer to be one customer. I want Seema to trust her report. And this lady in Leeds gets a true answer, on time."

You now have three jobs that pull in different directions:

1. **Answer the letter** completely, within the month.
2. **Stop the next silent break** before it reaches a report.
3. **Don't build a wall.** Teams need data to work. If access takes weeks, they'll make copy number ten.

> **Aha!** No tool is missing here. NexaCorp has 30 databases and several good reporting tools. What's missing is a name. Ask of each problem, "Whose is it?", and you hear the same silence five times.

On the way out, Sanjay, the CISO, stops Nisha. "When you find out who reads the claims data," he says, "write down the AI tools as well. I have a bad feeling about that list." Keep that list in mind. It opens [Chapter 9](#ea-ai).

## The framework in plain English

Start with the owner, not with the tool. Every problem of that week ended at the same question: whose is it?

### Data governance in one picture

**In plain English:** data governance is a small set of habits. With them, a company can answer three questions at any moment. Whose data is this? What does it mean, and how careful must we be? Who uses it, and where did it go?

Think of NexaCorp's data as a restaurant kitchen.

- **Ingredients** are the data: claims, policies, payments, customers.
- **Suppliers** are the domains that produce it: the claims team, payments, underwriting.
- **Labels on the boxes** are the classification: "contains nuts" or "raw chicken".
- **The recipe card** is the data contract: what is in this dish, and what it promises.
- **The delivery notes** are the lineage: where each box came from, and which dishes it went into.
- **The head chef** is the data owner, who decides who may cook with what.

A good kitchen doesn't ask the head chef about every onion. It makes **safe cooking the normal way to cook**. That is the whole idea of this chapter.

```mermaid
flowchart LR
  subgraph own["1 · Own"]
    A["Name an owner<br/>for each domain"]
  end
  subgraph describe["2 · Describe"]
    B["Agree what<br/>the words mean"] --> C["Classify and label<br/>the data"]
  end
  subgraph share["3 · Share and watch"]
    D["Publish data products<br/>with contracts"] --> E["Record where<br/>the data goes"]
  end
  A --> B
  C --> D
  E -->|"lessons feed back"| A
```

The order matters:

1. **Own** the data. Without an owner, nobody can decide the next steps.
2. **Describe** it: what a word means, and how careful to be.
3. **Share it and watch it**, so that teams use the original and you can see where it goes.

None of this is new. What is new is doing it at the speed product teams expect.

### Data ownership: every dataset needs a name on it

**In plain English:** data ownership means one named business person can say yes or no to how a dataset is used. That person is responsible when its quality drops.

The most important sentence in data governance is short: **"That's mine."**

When nobody owns a dataset, three things happen:

- Nobody fixes its quality, because it is not their job.
- Nobody says no to risky uses, because nobody has the right to.
- Every new team makes its own copy, because there is nobody to ask for permission.

**The everyday example:** think of the office fridge. Milk with a name on it gets finished, replaced and sometimes defended. Milk with no name stays there until someone opens it in week three and is sorry.

Nobody throws it away, because it might be someone's. The difference: unowned milk only hurts the office. An unowned customer dataset hurts the customer, and the regulator will ask whose it was.

You need four roles. The names matter less than the split:

| Role | Who at NexaCorp | What they decide | What they don't do |
|---|---|---|---|
| **Data owner** | A business leader, for example the Head of Claims for claims data | Who may use the data, for what purpose, at what risk | Write pipelines |
| **Data steward** (day-to-day carer) | A senior analyst or product manager in the domain | Definitions, quality rules, the catalogue entry, answering questions | Approve high-risk uses alone |
| **Data custodian** (technical keeper) | The engineering team that runs the data store | Security, backups, how access works, the pipeline | Decide the purpose |
| **Data governance lead** | Nisha, with a small council of domain representatives | The shared rules: classification, contracts, retention (how long to keep), the catalogue | Own every dataset from the centre |

> **Watch out!** The owner must be a **business** person, not the database team. Engineers can tell you where the claims data is. Only the Head of Claims can say if it is all right to use injury notes to train a summariser. If you make IT the owner of everything, you get perfect backups and nobody who can decide about purpose.

How do you get owners in practice? You do not send an email asking for volunteers. You use the [capability map from Chapter 2](#ea-capabilities).

Each business capability already has one leader who answers for it. The data that capability creates belongs to that leader. In one afternoon, you and Nisha map NexaCorp's 30 databases to 11 capabilities.

You get a draft owner for 26 of them. The other four turn out to be abandoned, and two are deleted within the month.

#### Worked example: the afternoon that found 26 owners

The method was one question for each database: **which capability writes most of the rows here?** Everybody reads data, because reading is cheap. Writing tells you who creates the data. The custodian teams checked who writes to all 30 databases.

- Twenty-six matched one of the 11 capabilities. Each got that capability's leader as draft owner. A one-line note told them before Friday.
- The four with no writer and no named user were the abandoned ones.

> **Boundary check:** ownership gives you a person who decides, not a decision. An owner who never answers is worse than none, because requests now go to a dead end. Give owners a response time for access requests, and a way to escalate to the governance lead. Count the requests that wait too long. For example, a team that waits three weeks for claims data will make its own copy.

### Domains and data products

**In plain English:** a data product is a dataset packaged for strangers. It has an owner, a label, a written promise and a catalogue entry. So a new user can use it without messaging the person who made it.

Once data has owners, the next question is how other teams **use** it without copying it nine times.

The answer is to treat important data as a **product**. A data product is not just a table. It is a table, or a set of tables, files or events, plus everything a user needs to trust it:

- a named **owner** and a support channel;
- a **contract**: schema, meaning, quality promises and how changes are announced;
- a **classification** and access rules;
- **freshness and availability** promises (for example "updated hourly, 99.5% of the time");
- a **catalogue entry** so people can find it;
- **lineage**, so you can see where it came from and who depends on it.

Zhamak Dehghani's data mesh work lists qualities a data product should have. In other words, it should be:

- discoverable (easy to find) and addressable (has a fixed address);
- understandable and trustworthy;
- natively accessible (usable with the user's normal tools) and interoperable (works with other data);
- valuable on its own, and secure.

If a user must message the producer on Teams to understand a column, it is not a product yet.

**The everyday example:** the same soup can be in a plastic tub in the staff fridge, or in a jar on a shop shelf. The jar has a list of ingredients, a best-before date, the maker's address and a barcode the till can read.

You would serve the jar to a guest. You would smell the tub first.

This is the model NexaCorp ends up with. It is the EA metamodel (model of the things and links you record) from [Chapter 1](#ea-what-is), with data added:

```mermaid
erDiagram
  BUSINESS_CAPABILITY ||--o{ DATA_DOMAIN : "creates data in"
  DATA_DOMAIN ||--|{ DATA_PRODUCT : "publishes"
  DATA_DOMAIN ||--|| DATA_OWNER : "is accountable to"
  DATA_PRODUCT ||--|| DATA_CONTRACT : "is described by"
  DATA_PRODUCT }o--|| CLASSIFICATION : "is labelled"
  DATA_PRODUCT ||--o{ CONSUMER : "serves"
  CONSUMER ||--|| PURPOSE : "has registered"
  TEAM ||--o{ DATA_PRODUCT : "builds and runs"
```

In words:

- A capability creates data in a domain.
- The domain publishes data products.
- Each product has a contract and a label.
- Consumers (reports, teams, applications) use data products. Each one has registered a purpose.
- One team builds and runs each product.

If you can answer every line of that diagram for a dataset, you can answer the plumber's email. AI use cases are consumers, too. [Chapter 9](#ea-ai) adds what they need on top.

#### Worked example: two teams, one definition of "open"

Before the fix, the finance reporting team and the fraud team each read their own copy of the nightly claims extract. These were two of the nine copies in the crisis table. In month 6 they gave different numbers of open claims in the same meeting.

One copy removed withdrawn claims; the other did not. Nobody was wrong, and nobody could say which number to believe.

After the fix, both teams read `claims.claim-events` (Template 1 below). Its contract defines "open" once. The meeting now argues about what the number means, not which number is real.

> **Boundary check:** making data a product has an ongoing cost: an owner, an on-call rota, a contract and a catalogue entry. Only data with two or more real users is worth it. That is the rule in the hard-boundaries table later in this chapter. A table that feeds one team's report is just a table, and that is fine.

> 🔗 **Deep dive:** For "who owns the data?" at service level, see [Services · Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door). It includes one database per service and why the API is the only way in. Domain boundaries come from DDD (domain-driven design). See [Design Patterns · Ch 2 · Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping).

### Data mesh: the four principles, and when not to

**In plain English:** data mesh says the teams that create data should also publish it and look after it. They use shared self-service tools and rules that machines check. They do not send everything to one central data team.

Data mesh is a set of ideas, not a product you can buy. Dehghani describes four principles:

1. **Domain-oriented ownership.** The teams closest to the data own it and publish it, instead of giving everything to a central data team.
2. **Data as a product.** As above: owners, contracts, quality and easy to find.
3. **Self-serve data platform.** A platform team gives domains tools to publish products easily: storage, pipelines, catalogue registration and access control.
4. **Federated computational governance.** A small council of domains sets rules for everyone (classification, interoperability, privacy). The platform **enforces them in code**. A central team does not check everything by hand.

Architects love the fourth principle, because it is [governance as code from Chapter 7](#ea-governance) applied to data.

Now the honest part. Data mesh assumes three things: many domains; enough engineers in each to own a data product properly; and a platform team that can build self-service tools. Many companies copy the words without these conditions. They end up with **data swamps spread everywhere**: twenty half-owned datasets instead of one central one.

**The everyday example:** compare one works canteen with a food market. The canteen cooks everything, and the lunch queue grows as the company grows. A market lets each stall cook its own food.

It works only because the market gives power, water, hygiene inspections and one card machine. A stall with no cook ends up selling cold sandwiches with no labels.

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

This is the decision tree for NexaCorp, one question at a time:

| Question | NexaCorp's answer | Where it leads |
|---|---|---|
| More than about 8 domains producing analytical data (data for reports)? | About 9, so only just | Go to the next question |
| Do domains have engineers who can own a pipeline? | Payments and claims do; the other 7 don't | Hub and spoke for most domains |
| Is there a platform team for self-service tools? | Nisha's team runs one shared platform, not yet self-service for domains | The mesh stays a year-2 target |

NexaCorp has 22 engineering teams, but only about 9 real domains that produce data. Most domain teams have no data engineers. So you and Nisha choose **hub and spoke** (a central team does the building, and domains own the data):

- **Domains own** their data products: the owner, the definitions and the contract.
- **Nisha's central team builds** most pipelines for now, on one shared platform.
- **Two mature domains**, payments and claims, publish their own products from day one, as a pilot for a future mesh.

You write it as an ADR, of course. The key line in the consequences section says: *"We will revisit full domain ownership of pipelines when at least five domains have a data engineer. We are not adopting data mesh as a brand; we are adopting its ownership and contract principles."*

> **Boundary check:** mesh spreads **ownership** out; you still need a strong centre. Federated governance works only if a platform enforces the shared rules in code. Building that is an organisation change over several years, not buying a tool. Without it you get the 30-pipeline story in the war stories below.

> **Ivory tower alert:** The fastest way to make data teams hate you is to announce "We're doing data mesh" at an all-hands. Then you publish a 30-page "data product standard" before any product exists. Start with **one** real data product that a real user uses. Then write the standard from what you learned.

### Master and reference data: the "customer" with six definitions

**In plain English:** master data is the short list of things the whole business talks about, such as customers and policies. Reference data is the agreed lists of words they use, such as country codes and claim types. Both need one agreed version, or nothing connects.

Almost everyone shares some data. If every team defines it differently, nothing connects, and every report counts something else.

There are two kinds:

- **Master data** describes the main things the business works with: customers, policies, products, merchants, brokers. It changes slowly and everything refers to it.
- **Reference data** is the small, controlled lists everything else uses: country codes, currency codes, policy statuses, claim types, industry codes.

At NexaCorp, "customer" is in six systems:

- Payments thinks a customer is a merchant account.
- Insurance thinks it is a policyholder.
- Marketing thinks it is an email address.
- Support thinks it is whoever raised a ticket.

None of them are wrong. They are different views of the same real business.

**The everyday example:** think of a big wedding. The bride's family writes "Auntie from Pune" on its list. The groom's side writes her full name.

The food company writes "table 7, vegetarian". It is the same guest in three records, each correct for its owner. The seating plan is the registry: it says these three entries are one person, without making anyone rewrite their own list.

The difference: guests do not change their names during dinner. Businesses merge, rename and change company numbers. So you must be able to check every match again and undo it.

The fix is not one giant customer table for everyone. Agree a **golden identifier** (one shared ID) and a **master record** for the few fields everyone needs. Let each domain keep its own view.

There are four classic styles of master data management (MDM). In plain words:

| Style | How it works | Effort | When it fits |
|---|---|---|---|
| **Registry** | A central index links each system's IDs to one golden ID; data stays where it is | Low | You mostly need to *match* records across systems |
| **Consolidation** | Copies go into a central hub that builds a golden record for reporting and analytics | Medium | Reporting needs one clean view; daily operations can stay messy for now |
| **Coexistence** | The golden record is copied back to source systems | Medium-high | Several systems must show the same main fields |
| **Centralised** | Only one system can create and change master data | High | The business is ready to change how it works, often after a merger |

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
  G --> AI["Fraud and<br/>service teams"]
  G --> BI["Finance and<br/>regulatory reporting"]
```

NexaCorp starts with **registry plus consolidation**:

- a golden `nexa_customer_id`;
- matching rules owned by a named steward;
- a "Customer 360" data product (one full view of each customer) for analytics.

Operational (day-to-day) systems keep their own records for now. Reference data, such as claim types and policy statuses, moves into one small service with an owner, and everyone reads from it.

#### Worked example: matching one plumbing firm

One small plumbing business in Leeds appears in all four source systems. The records below are made up as an example:

| System | Local ID | Name as stored | What can be matched |
|---|---|---|---|
| Payments | MER-48213 | Leeds Plumbing Services Ltd | Company registration number |
| Insurance | POL-H-99120 | Leeds Plumbing Services | Company registration number, postcode |
| Marketing | 77104 | (none, just an email) | Email domain |
| Support | 5531 | LPS | Email address |

The steward's matching rules run in order of how certain they are:

1. **The exact company number** links payments and insurance automatically.
2. **An email domain only** puts marketing and support into a review queue. A steward confirms both in a minute.

The result is one `nexa_customer_id` with four links to the source records. The registry has not changed any source record.

> **Boundary check:** a registry tells you that records **match**. It does not make them **agree**. Payments may hold the old address and insurance the new one. Then Customer 360 needs survivorship rules: which source wins for which field. The operational systems keep disagreeing until you move to coexistence or centralised MDM.

**Edge cases and exceptions:**

- **A wrong merge.** Two different firms with similar names at the same business park get one ID. A renewal letter goes to the wrong company. Keep automatic rules strict, record every merge, and make "unmerge" a proper, supported action.

> 🔗 **Deep dive:** Services can share reference data without depending too closely on each other. You also need to delete a customer across services for privacy requests. See [Services · Ch 3 · Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs) and [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests).

### Classification and lineage: labels and the family tree

**In plain English:** classification is a label on data that says how careful to be. Lineage is the record of where the data came from and where it went. Together they tell you who may see which data, and show who did.

**Classification** answers "how careful must we be with this?" **Lineage** answers "where did this come from, and where did it go?" You need both. You cannot decide if a team may use a dataset until you know how sensitive it is.

You cannot answer the plumber until you know which systems her data passed through.

**The everyday example:** a hospital blood bank. Every bag has a label (blood group, donor ID, expiry date) and a record of who held it, from donor to patient. A donor may later test positive for an infection.

Then the hospital can find every patient who got that blood within hours, instead of testing everyone. The difference: a blood bag is used once. One dataset feeds dozens of systems at the same time.

So lineage is a web, not a chain, and it grows every time someone makes a copy.

NexaCorp uses four levels. With more than four, people stop using them correctly:

| Level | Examples at NexaCorp | Default rules | May it go to an AI model? |
|---|---|---|---|
| **Public** | Published product pages, press releases | None | Yes, any approved tool |
| **Internal** | Architecture docs, org charts, measures that are not about customers | Staff only | Yes, through the approved AI platform |
| **Confidential** | Customer names, emails, policy details, merchant transactions | Only people who need it; encrypted; access recorded | Only through the approved AI platform, with a registered use case |
| **Highly confidential** | Card data in PCI scope, health and injury details, criminal-offence data, credentials (passwords and keys) | Strict access, DLP (data loss prevention) blocks, special review | Only Tier 2 or 3 use cases with a DPIA, and card data never |

The tiers in the last column belong to AI. They are explained in [Chapter 9](#ea-ai/h-risk-tiering-four-tiers-mapped-to-the-law). Two GDPR ideas apply on top of the table:

- **Special-category data** (Article 9), such as health, ethnicity or biometrics, needs a lawful basis (legal reason) *and also* an Article 9 condition. Injury notes in claims files are health data.
- **Criminal-offence data** (Article 10) has its own rules. Fraud investigation notes may contain it.

Lineage is the family tree of data. Nisha's team rebuilt this path for the claim files, by hand, in three days:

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

The top path is what was happening. The bottom path is what happens after the fix. Lineage is not just a diagram for auditors. It **is** the answer to "who has my data?" The copy at the end of the top path is the first sign of the next problem. [Chapter 9](#ea-ai) takes it from there.

This is how lineage answers the plumber's question:

1. Start from her `nexa_customer_id`.
2. Find every data product that holds her records: claims and payments.
3. List the registered users of those products: reports, teams and applications.
4. Search their logs for her records.

Without lineage, Nisha's team took three days to rebuild one path by hand. With lineage captured automatically, it is one catalogue query and one log search.

> **Boundary check:** labels and lineage are only as good as their coverage. Automatic lineage sees only supported pipelines. A copy in a notebook, or a paste into a chatbot, leaves no trace. That is exactly the top path in the diagram. So label the data, and also close the untracked ways out with DLP. And offer a better way, like the [paved road for AI](#ea-ai/h-the-ai-platform-as-a-paved-road).

**Edge cases and exceptions:**

- **Embeddings are not anonymous.** Embeddings are numbers that stand for the meaning of text. A vector index (a search store of them) built from injury notes can leak the original text. Give it the same label and access rules as the documents.

> **Try this Monday:** Pick your most sensitive dataset. Ask three questions:
> - Who is its business owner?
> - What classification does it have today, in the tool, not in a document?
> - Which systems does it flow into? Name every one.
>
> If you cannot answer all three in an hour, that is the first item on your governance backlog.

### Data contracts: an API for data

**In plain English:** a data contract is a written promise, checked by a machine, from the team that produces a dataset to the teams that use it. It says what the fields are, what they mean, how good they will be, and how much warning you get before they change.

In month 5, a payments engineer renamed `amount` to `amount_minor_units` (pence instead of pounds) in an internal table. It was a good change. But finance's revenue dashboard then showed revenue a hundred times too high for three weeks. At last someone asked why the company was suddenly bigger than its parent bank.

Data contracts solve that problem. A **data contract** is an agreement between a data producer and its consumers (users). It is written down and checked automatically. It says:

- **Schema:** the fields, types and units.
- **Semantics:** what each field means ("amount in minor units, GBP or EUR, never negative except refunds").
- **Quality:** the rules that must be true ("no more than 0.1% nulls (empty values) in `merchant_id`").
- **Service levels:** freshness, availability, retention.
- **Ownership and support:** who to call.
- **Change policy:** how breaking changes are announced, versioned and retired.

The key is enforcement. A contract in a wiki is only a wish. A contract checked in the producer's CI pipeline is a promise.

**The everyday example:** a railway timetable. Thousands of people plan their mornings around it. The railway may change it, but it publishes the new one weeks ahead and runs a changeover period.

The difference: every passenger on the platform can see a late train. Nobody can see a changed unit, because the data still arrives on time, only wrong. So the check must run in the producer's pipeline, before the data leaves.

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

The same contract protects programs that learn from data. The fraud agent reads `payments.transactions` and relies on the contract's semantics. If units change without notice, a model does not show an error. It just gives wrong answers, quietly and with confidence. Contracts turn a silent change into a loud CI failure.

#### Worked example: the hundredfold revenue, step by step

| Step | Before the change | After the rename |
|---|---|---|
| A premium of 1,250 pounds is stored as | `amount = 1250.00` | `amount_minor_units = 125000` |
| The finance report reads the figure as pounds | 1,250 | 125,000 |
| The day's revenue tile | Correct | 100 times too high |
| Who notices | Nobody needs to | A finance analyst, three weeks later |

With the contract in place, the producer's CI compares the new schema with contract v2. Field `amount` has gone. That is a breaking change. `amount_minor_units` is new, which alone would be fine. The build fails on the first finding, before any data moves.

> **Boundary check:** a schema check catches renames, removals and type changes. It cannot catch a change of **meaning** that keeps the same name and type. Suppose the engineer had kept the name `amount` and just started writing pence. The schema check would pass. So the contract also has semantics and quality rules, such as the daily row-count rule in Template 2 and a range check on normal amounts.

There are three kinds of schema drift (schema change over time), each with its own response. See [Data Engineering · Ch 8 · Schema drift: three kinds, three responses](#de-quality-governance/h-schema-drift-three-kinds-three-responses).

> 🔗 **Deep dive:** For the same idea with event schemas, including compatibility modes and schema registries, see [Messaging · Ch 10 · Schemas, testing and migration](#messaging-schemas).

> **Mini-challenge:** The marketing team wants to read `payments.transactions` to build a "high-value merchant" group for an email campaign. The data product is Confidential. What three things must be true before they get access?

<details><summary>Answer</summary>

1. **A registered purpose that fits with the original one**, approved by the data owner (the payments domain owner). Marketing related products to existing customers may rely on legitimate interests (a GDPR legal basis). That needs a written legitimate interests assessment and an easy opt-out. Electronic marketing also has its own consent rules. The DPO should confirm the legal basis.
2. **Access to as little as possible:** a view or a derived product with only the needed fields (merchant ID, a value band, a group flag), not raw transactions.
3. **An end date.** The access is for this one campaign. After it, the group is deleted, and nobody makes a private copy "for next time".

</details>

### Putting it together: who decides about data

**In plain English:** most questions about data never need a meeting. The platform answers the easy ones, the owner answers the normal ones, and a small council answers the rest.

NexaCorp has one council for data and AI. It meets once a month for 60 minutes, and it has two halves. Nisha chairs the data half. Sanjay chairs the AI half, which is in [Chapter 9](#ea-ai/h-putting-it-together-nexacorp-s-operating-model).

```mermaid
flowchart TB
  T["A team needs data"] --> L{"Which label<br/>does it have?"}
  L -->|"Public or Internal"| P["Platform<br/>opens it at once"]
  L -->|"Confidential<br/>or higher"| O["Data owner<br/>decides in 3 days"]
  O -->|"two owners disagree,<br/>or a new kind of use"| C["Council, data half<br/>Nisha chairs, monthly"]
  P --> R["Access is recorded"]
  O --> R
  C --> R
```

The everyday example is a block of flats. Everybody has a key to the front door. For the cellar, you ask the caretaker. Only the question "May we build a sauna?" goes to the yearly meeting. The difference: a neighbour who waits doesn't build a second cellar. A team that waits copies the data.

This is an example month, with illustrative numbers. 31 requests for data arrive:

| Kind of request | Number | Who decides |
|---|---|---|
| Internal data | 22 | The platform, at once |
| Confidential data | Seven | The owner, in a median (middle) time of two days |
| Two owners disagree about one field | Two | The council |

The data half of the council looks at four numbers, and at nothing else:

- how many important datasets have a named owner;
- how long a request for data waits;
- how many breaking changes the contract check stopped, and how many got through;
- how many copies were removed.

**And the plumber?** Her answer goes out sixteen days after her email. It lists six records, which are now one. It lists nine places, and seven of them have been deleted. It names the person who is responsible for her claim file, with a phone number.

> **Boundary check:** a council can't repair a wrong number at night. That belongs to the steward and the team that runs the data. And ownership works only if owners have time for it written into their goals. If not, "owner" is only a title.

## Boundaries, trade-offs and anti-patterns

Every rule costs product teams time. So start each practice when its pain is real, and not before.

**Think of it like this:** three jars in a kitchen don't need labels. Forty jars do.

> [!IMPORTANT]
> Name a business owner for each important dataset first. Every other practice on this page needs somebody who can decide.

### When to use it

Not every company needs every part of this chapter on day one. Use these size and stage triggers:

| Practice | Start it when… | NexaCorp in month 7 |
|---|---|---|
| Named data owners | You have more than one team producing data others use. In practice, from about 50 engineers. | Late |
| Classification scheme (4 levels) | You hold any personal data, so almost always | Exists on paper, not enforced |
| Data catalogue | More than about 20 important datasets, or analysts keep asking "where is…?" | Needed |
| Data contracts | A producer's change has broken a consumer at least twice | Yes: the revenue dashboard |
| MDM registry | The same real-world thing is in 3 or more systems with different IDs | Yes: "customer" ×6 |
| Data mesh principles in full | More than about 8 domains that produce data, each with data engineers, plus a platform team | Not yet: hub and spoke |

### When NOT to use it

"I have a table with the names of our meeting rooms," says Amit. "Who's the data owner? Do I need a contract?"

"You have a list of rooms," says Nisha. "Enjoy it."

Here is where data governance goes too far:

| Situation | Heavy governance looks like | Why it hurts | Lighter alternative |
|---|---|---|---|
| A 15-person startup | A data council, MDM and a catalogue programme | Nobody is left to build the product | One owner per database, a README, a classification column |
| A table that one team uses alone | A contract, a canvas and a catalogue entry | Work for a promise that nobody needs | Leave it as a table. Make it a product when a second team asks |
| Every schema change | Council approval | Turns contracts into a queue | Contracts checked automatically in CI; people only for breaking changes |
| Internal data without personal details | A form for each reader | People copy the data once and never ask again | Open by default, and record who reads it |

> **Ivory tower alert:** maybe your data council writes a standard for column names before one data product exists. Then you have rebuilt the 40-page document from [Chapter 1](#ea-what-is) with a new title. Ship one product that a real team uses, and write down what you learned.

> **Mini-challenge:** When NexaCorp bought AuthPilot, a team of 15 engineers came with it. They have three databases and one customer table. What do you ask of them this month?

<details><summary>Answer</summary>

Three small things: one named owner for each database, a README that says what the fields mean, and a classification column. No catalogue, no council, no mesh. Add one more thing only if other teams use their customers: a link from each of their customer IDs to the golden `nexa_customer_id`.

</details>

### Hard boundaries and failure modes

Every practice here can go wrong when pushed too far:

| Practice | Failure when taken too far | Warning sign | Correction |
|---|---|---|---|
| Ownership | Owners become gatekeepers who refuse all access | Access requests take weeks | Allow Internal data by default; owner review only for Confidential and above |
| Data products | Everything becomes a "product" with an SLA (service promise) | 200 products, 20 used | Make products only from data with two or more users |
| Classification | Everything labelled Highly Confidential "to be safe" | DLP blocks normal work; people learn to get around it | Make Internal the default; also check for labels that are too strict |
| Contracts | Contracts so strict that nothing can change | Producers copy tables to avoid them | Versions and notice periods before removal |
| Data mesh | Domains own data they cannot run | Broken pipelines, nobody on call | Hub and spoke until there are enough people |

### Choosing the data operating model

| | Centralised data team | Hub and spoke | Data mesh |
|---|---|---|---|
| **Ownership** | The central team owns most data | Domains own meaning; the centre builds | Domains own meaning and build |
| **Best size** | Up to about 100 engineers or 5 domains | About 100–500 engineers, mixed maturity | Large, many mature domains |
| **Speed for consumers** | Slow when the centre is busy | Medium | Fast, if the platform is good |
| **Consistency** | High | High | Depends on shared governance in code |
| **Main risk** | The central team becomes a bottleneck | Unclear split of duties | Data swamps spread everywhere |
| **NexaCorp** | Too slow for 22 teams | **Chosen for now** | Year 2 target for mature domains |

### How to choose

> **The rule:** give every important dataset **one owner with a name**, and let the platform do the rest. If data can't hurt a person when it leaks, and nobody depends on it, leave it alone. If it can, or if a second team builds on it, it gets a label, a contract and a line in the lineage.

## Templates and artefacts

Copy these, change the names and use them on Monday. Both are filled in with real NexaCorp content, so you can see what "good" looks like. The templates for AI (3 to 5) are in [Chapter 9](#ea-ai/h-templates-and-artefacts). The full library is on the [template library page](#ea-templates).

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
| Catalogue entry | OneLake catalog, domain Claims |
| Allowed AI uses | Registered Tier 1–2 use cases on the redacted view; Tier 2+ with DPIA for full view |
| Not allowed | Marketing use; training third-party models; export outside the EU/UK regions |
| Cost owner | Claims cost centre CC-4102 |
| Review date | Quarter 1, year 2 |
```

### Template 2 · Data contract

The part for people goes in the catalogue. The part for machines lives next to the producer's code and is checked in CI. The structure below is loosely based on the Open Data Contract Standard. Check its current version for the exact fields.

```markdown
# Data contract: payments.transactions v3

## Summary
- Producer: Payments domain, payments-ledger team
- Owner: VP Engineering, Commerce (Sandeep), delegated to the payments data steward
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

> **Try this Monday:** Open a spreadsheet with four columns: dataset, owner, steward, label. Write down your ten most important datasets from memory. Leave a cell empty if you don't know. The empty cells are your plan for the month.

## The Microsoft and Azure ecosystem

You don't need every Microsoft product to do this. But NexaCorp uses Azure and Microsoft 365, so the tools match the ideas well. Product names here change often, so check the current docs for exact names and features.

"If we buy all nine rows, are we finished?" asks Vikram.

"Then we own nine tools," says Nisha. "And still nobody says: that data is mine."

| Concept | Microsoft tooling | What it gives you | Hedge |
|---|---|---|---|
| Catalogue and domains | **OneLake catalog** in Microsoft Fabric | People find data, see who owns it and how healthy it is. Owners manage access | It governs Fabric items, not everything you own |
| Catalogue for Databricks | **Unity Catalog** | Names, permissions and column lineage for Databricks tables | Only if you run Databricks |
| Lineage | Lineage in Fabric and in Unity Catalog | Which report and table hang on which source | A script or a notebook outside the platform leaves a gap |
| Finding sensitive columns | **Data Discovery & Classification** in Azure SQL | Suggests which columns hold sensitive data, and labels them | It suggests. A steward confirms |
| Finding sensitive data in storage | **Defender for Cloud** (Defender CSPM plan) | Samples storage and databases, and shows where sensitive data sits | You must switch on the data discovery part. It reads samples, not every row |
| Sensitivity labels | **Purview Information Protection** | Labels on files, emails, meetings and, more and more, data assets; labels can turn on encryption | Label support is different for each data source |
| Data loss prevention | **Purview DLP** | Blocks or warns when labelled or sensitive data goes where it should not | Test it in audit mode first |
| Analytics platform | **Microsoft Fabric** and **OneLake** | One logical data lake (large store), domains to group workspaces by business area, shortcuts instead of copies | Fabric features change fast; check current docs |
| EA repository | SAP LeanIX, Ardoq and similar | Link data to capabilities, applications and owners | Features depend on the supplier and edition |

> **Watch out!** Older plans put the catalogue into **Purview Unified Catalog**. On 12 November 2026, Microsoft announced that Purview's data governance part will retire. You can't create new accounts, and support ends on 12 November 2027. Labels, DLP and audit in Purview stay. Data Engineering explains [what retires and where to move](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move).

**OneLake catalog or Unity Catalog?** The deciding fact is where the tables live. The first governs Fabric, the second governs Databricks. NexaCorp's reports run on Fabric, so it uses the OneLake catalog. The contracts stay in Git, where no tool owns them. So a change of catalogue doesn't lose the promises.

This is how the parts fit together for the claims data, after the fix:

```mermaid
flowchart LR
  subgraph src["Claims domain"]
    CL["Claims system"]
    GIT["Contract in Git<br/>checked in CI"]
  end
  subgraph plat["Data platform"]
    OL["OneLake"]
    DP["Data product<br/>claim events"]
    CAT["OneLake catalog"]
  end
  LAB["Purview labels<br/>and DLP"]
  FIN["Finance reports"]
  FR["Fraud team"]
  CL --> OL
  OL --> DP
  GIT -->|"allows the change<br/>or stops it"| CL
  CAT -->|"owner and lineage"| DP
  LAB -->|"how careful to be"| DP
  DP --> FIN
  DP --> FR
```

Some practical notes from NexaCorp's rollout:

- **Start with scanning, not by labelling everything.** Let the tools look at the 30 databases and the data lake first. Then fix the ten biggest surprises. Nisha's first scan found sort codes (UK bank branch numbers) in a marketing table.
- **Remove copies only with their readers.** Before you delete a copy, move its reports to the original. Otherwise the copy comes back within a week.
- **Put the owner's name where people look.** A name in the catalogue, next to the table, is worth more than a name in a policy.

> **Boundary check:** tools find, label and block. They do not decide. A scan can tell you a table has sort codes. Only an owner can say if marketing should have it. If you buy the whole suite without named owners, you get very detailed reports about a problem nobody is responsible for.

This is the data part of the 90-day plan you give Rajesh:

```mermaid
gantt
  title Data governance, first 90 days
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Answer
    Find and answer one customer :a1, 2026-01-05, 16d
    Remove copies nobody can explain :a2, 2026-01-12, 28d
  section Own and describe
    Owners for top 30 datasets :b1, 2026-01-12, 21d
    Scan and classification :b2, 2026-01-12, 35d
    Customer registry, first rules :b3, 2026-02-02, 42d
  section Share safely
    First two data products with contracts :c1, 2026-01-26, 42d
    Contract check in CI for payments :c2, 2026-02-09, 28d
```

The dates are there only so the chart can draw. Read them as weeks 1–13 from the start of month 7. The AI part of the plan is in [Chapter 9](#ea-ai/h-the-microsoft-and-azure-ecosystem).

## War stories

Two stories from other companies. Each time, the idea was good, and one question came too late.

> [!CAUTION]
> Try a blocking rule in audit mode first. It can stop normal business work you did not expect.

> **War story: the label that blocked payroll.** A company rolled out sensitivity labels. It set its DLP policy to block any file labelled "Highly confidential" from leaving the tenant. Two weeks later, payroll failed. The payroll export to the outside provider was labelled automatically, because it had bank details. Nobody had listed the proper data flows first.
>
> **Lesson:** run DLP in audit mode for a month. Look at what it *would* have blocked. Write clear exceptions for real business flows. Then enforce.

> **War story: the data mesh with no mesh.** A large retailer announced a data mesh and made each of 30 domains "own" its data. Most domains had no data engineers. Within a year there were 30 half-built pipelines and no shared standards. A central team was quietly rebuilding the important ones. The principles were good. The conditions were not there.
>
> **Lesson:** first adopt the ownership and contract principles. Move the building work to a domain only when it has people to run it.

## Interview corner

Before you read an answer, say your own first sentence aloud. The first sentence shows if you want to help people or to stop them.

**Q: A customer asks what you hold about them, and it takes your team a week. What do you change?**

The slow answer is a sign, not the problem. I'd fix it in this order:

1. **One identifier** that links the customer's records in all systems.
2. **An owner** for each of these datasets, who can say what may be shared.
3. **Lineage**, so that the list of places comes from a query and not from memory.
4. **Fewer copies**, because each copy is one more place to search and to protect.

Then I'd measure one thing: how long the next request takes.

**Q: Who should own the customer data?**

A business leader, not the database team. I'd take the capability map and ask which capability writes most of the records. "Customer" is shared by many, so one person owns the **definition** and the matching rules. Each domain still owns its own fields. The engineers stay the custodians: they keep it safe and running, but they don't decide the purpose.

**Q: Finance says the revenue report was wrong for three weeks. How do you stop that from happening again?**

A test in the report is too late, because the wrong data has arrived already. I'd put the check where the change is made:

- a data contract for the table, with units and meanings;
- a check in the producer's CI that fails on a breaking change;
- both versions side by side for a fixed time, so that readers can move.

I'd also say what this doesn't catch: a change of meaning with the same name and type. For that, the contract needs quality rules, such as a normal range for amounts.

**Q: Should we adopt data mesh?**

Ask if you have the conditions: many domains that produce data, data engineers inside them, and a platform team for self-service tools. Without those, use the principles you can use now:

- domains own the meaning;
- data as a product;
- contracts;
- governance in code.

Keep a central or hub-and-spoke way of building. Set a measurable point at which you will hand more to the domains.

## Check your understanding

1. Why does the chapter insist that a data owner is a business leader, not the database team?

<details><summary>Answer</summary>

Because the owner makes decisions about **purpose**: may injury notes train a summariser? May marketing use payment data? Engineers remain the custodians.

</details>

2. A producer keeps a field's name and type but starts writing pence instead of pounds. Will a schema check in CI catch it?

<details><summary>Answer</summary>

No. A schema check sees the same name and type, so it passes. The contract's semantics and quality rules catch a change of meaning, such as checks on the range and spread of values.

</details>

3. One customer is in six systems, and each record is a little different. Why not build one big customer table and make everybody use it?

<details><summary>Answer</summary>

Because each system is right about its own part, and changing six systems takes years. A registry gives them one shared ID quickly. Move more into the centre only when the business is ready to work in a new way.

</details>

4. Every file in the claims team has the label "Highly confidential". Is that safe?

<details><summary>Answer</summary>

No. If everything is top secret, the label says nothing. Normal work gets blocked, and people learn to get around the rule. Make Internal the default, and look for labels that are too strict as well.

</details>

5. The catalogue shows complete lineage for a table. A customer asks who has seen her record. Can you answer from the catalogue alone?

<details><summary>Answer</summary>

No. Lineage shows where the data can go, along the paths that the tool knows. For one person's record you also need the access logs. And a copy in a notebook leaves no trace in either.

</details>

## Key takeaways

- **Every important dataset needs one business owner with a name.** Use the capability map to find them, and give them time for the job.
- **Treat important data as products** with owners, contracts, classifications and catalogue entries. Data with only one user can stay a table.
- **Use data mesh principles,** but move the building work only to domains that can run it. Until then, use hub and spoke.
- **Master and reference data** need a golden identifier and an owner. Start with a registry, not one huge MDM programme.
- **Use four classification levels and trace lineage.** Lineage is how you answer "who has my data?"
- **Data contracts, checked in CI,** turn silent breakage into a loud build failure.
- **Match the care to the harm.** Open Internal data by default, and keep the owner's time for the sensitive part.
- **Tools find, label and block. People decide.** Build new catalogues on the OneLake catalog or Unity Catalog, not on Purview Unified Catalog.

## Next steps

- [Chapter 9 · AI governance: front door, risk tiers and register](#ea-ai)
- [Chapter 7 · Governance as code, compliance and technical debt](#ea-governance)

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): the Data Architecture domain and architecture principles.
- Zhamak Dehghani, *Data Mesh: Delivering Data-Driven Value at Scale* (O'Reilly, 2022).
- DAMA International, *DAMA-DMBOK: Data Management Body of Knowledge*, 2nd edition.
- Andrew Jones, *Driving Data Quality with Data Contracts* (Packt, 2023); Bitol project, Open Data Contract Standard (check the current version).
- Regulation (EU) 2016/679 (GDPR), Articles 5, 6, 9, 10 and 15; the UK GDPR and Data Protection Act 2018.
- Microsoft Learn: [OneLake catalog](https://learn.microsoft.com/fabric/governance/onelake-catalog-overview), [Data Discovery & Classification in Azure SQL](https://learn.microsoft.com/azure/azure-sql/database/data-discovery-and-classification-overview), [data security posture in Defender for Cloud](https://learn.microsoft.com/azure/defender-for-cloud/concept-data-security-posture), and the retirement note on [Purview Unified Catalog](https://learn.microsoft.com/purview/unified-catalog). Checked in December 2026.
- Team Topologies, Matthew Skelton and Manuel Pais (IT Revolution, 2019): platform teams and the X-as-a-Service interaction mode.
- Thoughtworks Technology Radar: entries on data products and data contracts (check the current edition).
