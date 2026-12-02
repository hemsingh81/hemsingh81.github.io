---
title: Chapter 3 · Risk, fraud, KYC, AML and regulatory guardrails
track: Finance Domain
date: 2026-12-02
summary: How a FinTech proves it knows its customers and watches their money, from KYC tiers, onboarding states and beneficial owners to AML monitoring, alert triage, SAR and STR filing, sanctions screening with fuzzy matching, velocity checks and fraud scores, PCI DSS v4.0.1 scope reduction, RBI card-on-file tokenisation, WORM audit logs on immutable Blob Storage, Azure confidential ledger and Azure SQL ledger, retention, explainable decisions and the EU AMLA, with C# for a KYC state machine, a rule engine and a hash-chained audit event.
---

## In short

Picture a busy members' club. A **doorman** checks every new member's identity before they get a card. A **floor manager** watches what members do once they're inside, and notices the one who keeps buying chips with cash and cashing out an hour later without playing. A **banned list** is pinned behind the bar and has to be updated the day it changes, not next month. The **bar staff** notice when one card is used for 30 drinks in two minutes. And a **CCTV recorder** writes to tape that nobody, not even the owner, can rewind and record over.

A FinTech that moves money needs all five, and they have proper names:

| Club role | Finance name | What it answers |
|---|---|---|
| Doorman | **KYC** (know your customer) and **KYB** (know your business) | Is this person or company who they say they are, and who really owns it? |
| Floor manager | **AML transaction monitoring** (anti-money laundering) | Is the money behaving like money from a legitimate life or business? |
| Banned list | **Sanctions screening** | Is this person, company or country one we're legally forbidden to deal with? |
| Bar staff | **Fraud controls**: velocity checks and risk scores | Is someone stealing from us or from the customer, right now? |
| CCTV tape | **WORM audit logs** (write once, read many) | Can we prove, years later, exactly what we knew and decided, and that nobody changed it? |

The engineering idea that ties them together is simple: **compliance is a set of state machines and append-only records, not a set of policies in a PDF.** An account can't move money unless its KYC state allows it. An alert can't disappear without a decision and a reason. A sanctions list that's older than its freshness target makes the system **fail closed**. An audit row can't be edited, because the storage won't let anyone edit it.

Key facts to anchor on (as of December 2026):

- **PCI DSS v4.0.1** is the only active version. Its **future-dated requirements became mandatory on 31 March 2025**.
- **Immutable Blob Storage** keeps data WORM for a set period or under a **legal hold**. A time-based policy must be **locked** to be compliant with SEC Rule 17a-4(f).
- **Azure SQL ledger** tables and **Azure confidential ledger** make tampering *evident*. Azure SQL can store its database digests automatically in immutable Blob Storage or in Azure confidential ledger.
- The EU's **AMLA** took up its powers on **1 July 2025**. The **AMLR** applies from **10 July 2027**, and direct supervision of selected firms starts in **2028**.
- In India, **RBI card-on-file tokenisation** means merchants may not store card numbers. The final purge deadline was **30 September 2022**.

This chapter is not legal advice. Where a threshold or deadline below isn't from a primary source, the text says "check the current rules".

> 🔗 **Deep dive:** this chapter doesn't re-teach sign-in, tokens or threat modelling. Customer and staff authentication is in [OAuth 2.0 and OIDC flows](#sec-oauth-flows), secret-free access to Azure services is in [Managed identities and Key Vault](#sec-managed-identity), and the method for finding threats before you build is in [Threat modelling with STRIDE](#sec-threat-modeling). The PCI scope-reduction interview answer is [Q55 in the security Tier 3 bank](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope).

## The financial crisis

### Year 1, month 6, Monday 09:00: the letter

ApexWealth & Trade is six months old. The wallet has **400,000** accounts in the US and India. US customers top up with cards and ACH, and Indian customers pay with UPI. ApexWealth doesn't hold a banking licence. In the US, customer money sits in a pooled account at a **partner bank** (sometimes called a sponsor bank, in a "banking as a service" model). In India, UPI flows run through a partner bank that acts as the payment service provider. ApexWealth writes the app and keeps the customer ledger; the banks hold the money and the licences.

That arrangement has a price: **the partner bank's regulators hold the bank responsible for ApexWealth's controls.** So the US partner bank's third-party risk team runs a six-week audit. On Monday morning, **Sudha Kelkar**, ApexWealth's head of compliance and its MLRO (money laundering reporting officer), opens the findings letter. It lists five findings, three of them rated "high".

```mermaid
timeline
  title Year 1, month 6, the audit week
  section Monday
    09.00 : Findings letter arrives with five findings
    10.30 : Sudha briefs Vishwanath and Padmini
    14.00 : Partner bank call, 90-day remediation plan required
  section Tuesday
    09.00 : You are asked to own the technical remediation
    16.00 : PAN found in four months of application logs
  section Wednesday
    11.00 : Sanctions loader found failing silently for 23 days
    15.00 : Full customer base re-screened against the current lists
  section Thursday
    10.00 : Alert backlog triage plan agreed with Damodar
  section Friday
    12.00 : Remediation plan sent, new onboarding capped at Tier 1
```

*Five findings in one letter, and every one of them was a system that did exactly what it had been built to do.*

### The five findings

**Finding 1: 3% of accounts lack completed KYC.** Of 400,000 accounts, **12,000** never finished identity verification. Of those, **1,900** had moved money. The cause is two things together. The onboarding flow let a "pending" customer top up to a small limit while verification ran, which was a deliberate product choice. And a retry path in the verification worker treated a vendor **timeout** as "no adverse result" and set the account to `Active`. Nobody wrote "if the vendor times out, approve". The code just had no state for "we don't know yet".

**Finding 2: AML alerts sat unreviewed for weeks.** The monitoring rules raised **6,400** open alerts. The oldest was **41 days** old. One analyst worked the queue. About 96% of the alerts closed as false positives, so the analyst had learnt to skim, and the queue had no priority order. The partner bank's question was blunt: "Which of these 6,400 should have been a suspicious activity report, and when would you have known?"

```mermaid
pie title The 6,400 open alerts on audit day, by rule
  "Large single top-up over threshold" : 2900
  "Round-amount transfers" : 1400
  "New device and new payee" : 900
  "Many inbound payers in 24 hours" : 520
  "Rapid in and out within 48 hours" : 380
  "Near-threshold cash-like deposits" : 300
```

*The two rules most likely to find real laundering, "many inbound payers" and "rapid in and out", produced 900 of 6,400 alerts and sat in the same first-in, first-out queue as everything else.*

**Finding 3: card numbers in the logs.** A developer on the top-up team had added request logging at `Debug` level while chasing a card processor bug. A configuration change later set production logging to `Debug` for a week, and then nobody set it back. For **four months**, full card numbers (PANs, primary account numbers) flowed into Log Analytics. The scan found about **18,000** distinct PANs. The developer did a reasonable thing in a system that let a log statement see raw card data at all. The real fault was that the API ever received a PAN.

That one finding pulled the **whole logging pipeline into PCI DSS scope**: Log Analytics, the workspace's readers, the export to storage and every analyst laptop that had run a query.

**Finding 4: the audit table could be edited.** ApexWealth's `AuditLog` table lived in the same Azure SQL database as the wallet. Support engineers had `db_owner` "for emergencies". The auditors found one row where a support engineer had corrected a typo in a manual override reason. The edit was harmless, but it proved the point: **if one row can be edited, no row can be trusted.**

**Finding 5: a sanctions list update was never loaded.** A nightly job downloaded the sanctions lists and loaded them into the screening service. Twenty-three days before the audit, the list publisher changed the file layout. The parser read zero new records, logged "loaded 0 changes" at `Information` level, and exited with success. For 23 days, ApexWealth screened every new customer and payment against an old list. The re-screen on Wednesday found no true match, so no prohibited transaction had happened. That was luck, not control.

### Why "train people harder" is the wrong fix

The first suggestion in Monday's meeting was a policy memo: "Analysts must clear alerts within 10 days. Developers must not log card data. Support must not edit audit rows." **Damodar Pai**, the Chief Risk Officer, stopped it. "Every one of these was a system that allowed the failure. If I can't point to the control that *prevents* it, I don't have a control. I have a hope."

**Vishwanath Kamat**, the CEO, asks you for one picture of what changes. You draw the five findings against the five guardrails that remove them.

```mermaid
flowchart LR
  subgraph found["What the audit found"]
    F1["Accounts active<br/>without KYC"]
    F2["Alerts unreviewed<br/>for 41 days"]
    F3["PANs in<br/>application logs"]
    F4["Audit rows<br/>editable by admins"]
    F5["Sanctions list<br/>23 days stale"]
  end
  subgraph fix["The guardrail that prevents it"]
    G1["KYC state machine<br/>money moves only in allowed states"]
    G2["Risk-scored alert queue<br/>with SLA clocks and escalation"]
    G3["Hosted fields and tokens<br/>the API never sees a PAN"]
    G4["Hash-chained events<br/>on WORM storage"]
    G5["List freshness check<br/>fail closed when stale"]
  end
  F1 --> G1
  F2 --> G2
  F3 --> G3
  F4 --> G4
  F5 --> G5
```

*Each finding maps to a control that removes the failure rather than one that asks people to avoid it.*

**Padmini Chitnis**, the CFO, adds the cost. The partner bank can off-board ApexWealth with 90 days' notice, and every US customer's money sits at that bank. Remediation is not a compliance project. It's the company's survival. Sudha owns the regulatory relationship; you own the architecture that makes her answers true.

The rest of this chapter is that architecture.

> **War story:** the most expensive part of finding 3 was the **scope**, not the fix. Once card data touches a system, an assessor treats it as in scope until you prove it's clean. Purging and evidence took six weeks; keeping the PAN out of the API in month 1 would have taken two.

## How the business actually works

### Why a FinTech inherits a bank's duties

Banks are legally required to know their customers, watch for money laundering, screen for sanctions and keep records. When a FinTech puts its app in front of a bank's account, those duties don't vanish. They're **delegated by contract**. The bank stays responsible to its regulator, so it writes your controls into the programme agreement and audits them.

Think of it as a franchise. The brand (the bank's licence) is the franchisor's. You run the shop. If your shop sells something it shouldn't, the franchisor loses its licence, so it inspects your kitchen.

Three things follow for the architecture:

1. **Your records are the bank's evidence.** When the examiner asks the bank for every check run on customer 81,224, the bank asks you.
2. **Your ledger must reconcile to the bank's.** The pooled account holds the total; your ledger says who owns each slice ([Chapter 2](#fin-ledger)).
3. **The bank can switch you off.** Treat its risk team as a customer of your architecture.

### KYC: the door

**KYC** has four parts, in plain English:

| Step | Plain English | Example evidence |
|---|---|---|
| **Identification** | Collect who they say they are | Name, date of birth, address, a government ID number |
| **Verification** | Check that it's true and that it's really them | Database match, ID document check, selfie with liveness |
| **Due diligence** (CDD) | Understand what they'll use the account for and how risky they are | Occupation, expected monthly volume, source of funds for higher tiers |
| **Ongoing monitoring** | Keep the picture current | Periodic refresh, re-screening, trigger reviews when behaviour changes |

The rules on what to collect differ by country. In the US, a bank's customer identification programme expects at least name, date of birth, address and an identification number for individuals. In India, the RBI's KYC directions recognise options such as Aadhaar-based e-KYC, video-based customer identification and officially valid documents, and India's wallet rules distinguish **small or minimum-KYC** wallets from **full-KYC** wallets with different limits. Check the current rules for both before you set a limit; they change.

#### KYC tiers: limits that grow with evidence

A **tier** pairs a level of evidence with a level of permission. The idea is the same as a gym that lets you use the treadmill on a day pass but wants a signed waiver before the climbing wall.

ApexWealth's tiers (limits are illustrative, set with the partner bank, not by law):

| Tier | Evidence | US limits (illustrative) | India limits (illustrative) | Can do |
|---|---|---|---|---|
| **T0 · Registered** | Verified email and phone | $0 | ₹0 | Browse, link nothing |
| **T1 · Basic** | Name, DOB, address, ID number matched to a database; sanctions and PEP screen clear | $1,000 a month in, $500 a month out | Minimum-KYC wallet, with the regulator's limits | Top up, pay merchants |
| **T2 · Verified** | T1 plus ID document, selfie liveness, address check | $10,000 a month in and out | Full-KYC wallet | P2P transfers, bank withdrawals |
| **T3 · Enhanced** | T2 plus source of funds, occupation, EDD review | Set per customer | Set per customer | High volumes, later investing and trading |

A worked example. Customer A is at **T1** with a $1,000 monthly inbound limit. On day 3 they top up **$700**. On day 9 they try **$400**. The check is:

| Item | Amount |
|---|---|
| Month-to-date inbound | $700.00 |
| Requested | $400.00 |
| Total if approved | $1,100.00 |
| T1 limit | $1,000.00 |
| Decision | **Decline** the top-up and offer the T2 upgrade, or allow $300.00 if the product supports partial top-ups |

Two design points hide in that table. The limit check must read **month-to-date inbound from the ledger**, not from a counter that can drift. And the "offer upgrade" path must start a **new KYC case**, not mutate the old one, so the evidence for T1 stays intact.

#### Onboarding states: "we don't know yet" is a state

Finding 1 happened because the code had no state for "the vendor didn't answer". Every KYC system needs these states, and money movement must check them:

```mermaid
stateDiagram-v2
  [*] --> Started
  Started --> DataCaptured: customer submits details
  DataCaptured --> Verifying: checks dispatched
  Verifying --> Verified: all checks pass
  Verifying --> ManualReview: partial match or vendor timeout
  Verifying --> Rejected: hard fail
  ManualReview --> Verified: analyst approves with reason
  ManualReview --> Rejected: analyst rejects with reason
  ManualReview --> InfoRequested: more documents needed
  InfoRequested --> Verifying: documents received
  InfoRequested --> Abandoned: no reply in 30 days
  Verified --> Active: tier granted
  Active --> Restricted: alert, sanctions hit or expired document
  Restricted --> Active: review clears
  Restricted --> Closed: exit decision
  Active --> RefreshDue: periodic review date reached
  RefreshDue --> Verifying: refresh checks dispatched
  Rejected --> [*]
  Abandoned --> [*]
  Closed --> [*]
```

*A vendor timeout goes to ManualReview, never to Verified. Only Active lets money move, and only up to the tier's limits.*

The rules that make the diagram safe:

- **Unknown is not good.** A timeout, a 500 from the vendor or a missing field sends the case to `ManualReview`. There is no code path from `Verifying` to `Verified` that doesn't have every check result in hand.
- **States are append-only facts.** Each transition writes an event with who, when, why and which evidence. The current state is derived from the events, so the history can't be lost.
- **Money asks the state.** The payment service calls one function, `CanMove(customerId, direction, amount)`, which checks state and tier limits. No service reads a `status` column and decides for itself.
- **Refresh is a state, not a cron job's side effect.** Higher-risk customers are reviewed more often. When the date passes, the account goes to `RefreshDue`, which can carry tighter limits until the refresh completes.

Here is the happy path with the vendors involved:

```mermaid
sequenceDiagram
  participant C as Customer app
  participant O as Onboarding service
  participant IDV as ID verification vendor
  participant S as Sanctions and PEP screening
  participant R as Risk engine
  participant L as Ledger
  C->>O: submit name, DOB, address, ID number
  O->>O: case state DataCaptured, event written
  par checks in parallel
    O->>IDV: verify identity and document
    O->>S: screen name, DOB, country
  end
  IDV-->>O: match, liveness pass
  S-->>O: no match above threshold
  O->>R: initial risk rating from occupation, country, expected volume
  R-->>O: rating Low, tier T2 allowed
  O->>O: state Verified then Active, tier T2, events written
  O->>L: open wallet account with tier limits
  L-->>O: account opened
  O-->>C: welcome, limits shown
```

*Each check writes its raw result and its version to the case before the decision is taken, so the decision can be replayed later.*

#### KYB: the business and the people behind it

A business can't show a selfie. **KYB** verifies the company and then finds the humans who own or control it. Those humans are the **beneficial owners** (often called UBOs, ultimate beneficial owners).

Many regimes use a **25% ownership** test, plus at least one person with significant **control** (a chief executive, a managing partner). The exact tests differ by country and the EU's new AMLR has its own rules, so check the current rules before you hard-code 25%.

The hard part is **indirect** ownership. Here's a worked example for a fictional business customer, a coffee roaster:

```mermaid
flowchart TB
  CR["Coffee roaster LLC<br/>the customer"]
  PA["Owner A<br/>40 percent direct"]
  HC["Holding company<br/>60 percent direct"]
  PB["Owner B<br/>50 percent of holding"]
  PC["Owner C<br/>50 percent of holding"]
  MD["Managing director<br/>no shares, runs the business"]
  PA --> CR
  HC --> CR
  PB --> HC
  PC --> HC
  MD -.->|"control"| CR
```

*Multiply down every path: indirect ownership is the product of the percentages along the chain.*

| Person | Path | Effective ownership | Beneficial owner at 25%? |
|---|---|---|---|
| Owner A | Direct | 40% | **Yes** |
| Owner B | 60% × 50% | 30% | **Yes** |
| Owner C | 60% × 50% | 30% | **Yes** |
| Managing director | Control, no shares | 0% | **Yes, as the control person** |

Now change one number. If the holding company owned 40% and Owner A 60%, Owners B and C would each hold 20% and fall below 25%. They'd still be screened for sanctions (screening is about any connection), but they wouldn't be recorded as beneficial owners. That's why the ownership graph must be stored as a **graph with percentages**, not as a flat "owners" list. The calculation has to be re-run when any edge changes.

KYB also checks that the company is active in the official registry, records its **LEI** if it has one ([Chapter 4](#fin-security-master) explains the LEI), runs every owner and control person through T2 KYC, screens everyone in the chain, and refreshes when ownership changes.

### AML: watching what the money does

KYC checks the person at the door. **AML monitoring** watches what the money does afterwards, because a perfectly verified person can still launder money.

Money laundering is usually described in three stages:

1. **Placement:** dirty money enters the system, for example cash deposited or a card topped up with stolen funds.
2. **Layering:** it moves around to hide where it came from: transfers between accounts, between countries, between products.
3. **Integration:** it comes out looking clean, as a withdrawal, an investment or a purchase.

A wallet sits mostly in **placement and layering**. It's fast, it moves money between people, and it can connect to bank accounts in two countries. That's exactly what launderers want.

#### Typologies: the patterns you're looking for

A **typology** is a known pattern of laundering. These are the ones that matter most for ApexWealth:

```mermaid
mindmap
  root((AML typologies for a wallet))
    Structuring
      Many deposits just under a reporting threshold
      Split across days or accounts
    Mule accounts
      New account, many unrelated payers
      Money out within hours
      Paid to recruit others
    Funnel accounts
      Deposits in many places
      Withdrawals in one place
    Round tripping
      Money leaves and returns via a third party
    Rapid movement
      In and out with nothing left behind
    Account takeover
      New device, new payee, drained balance
    Trade and merchant abuse
      Fake merchant refunds
      Collusive merchant payments
```

*Typologies are written by regulators, financial intelligence units and industry bodies, and they change. Treat the list as a living rule backlog.*

**Structuring** is splitting a large amount into smaller ones to dodge a reporting threshold. In the US, banks report cash transactions over **$10,000**, so structuring there often means deposits of $9,000 to $9,900. Structuring is itself an offence in the US, whatever the source of the money. Check the current rules for the threshold that applies to your products and country.

A worked example: customer B, a T2 account, makes these top-ups from four different debit cards over three days.

| Day | Top-up | Running total |
|---|---|---|
| 1 | $9,500 | $9,500 |
| 1 | $9,400 | $18,900 |
| 2 | $9,700 | $28,600 |
| 3 | $9,600 | $38,200 |

No single top-up is large by the threshold's standard, but four near-threshold amounts in three days add up to $38,200. A rule that only looks at single transactions misses this. A rule that looks at **counts and sums near a threshold over a rolling window** catches it.

**Mule accounts** receive money from many people and pass it on fast. In India, UPI mules often receive dozens of small credits from unrelated people (victims of a scam) and move them out within hours. The signals are a young account, many unrelated payers, a **pass-through ratio** near 1 (almost everything that comes in goes out) and a short **dwell time**. A worked example over 48 hours for customer C in India:

| Measure | Value |
|---|---|
| Inbound UPI credits | 37 credits from 31 distinct payers |
| Total in | ₹2,46,500 |
| Total out | ₹2,41,000 to 2 accounts |
| Pass-through ratio | 2,41,000 ÷ 2,46,500 = **0.978** |
| Median dwell time | 2 hours 10 minutes |
| Account age | 19 days |

Every one of those numbers alone is ordinary. Together they're a strong mule signal.

#### Rules vs models

There are two ways to turn signals into alerts.

**Rules** are explicit: "alert if pass-through ratio ≥ 0.9 and inbound ≥ ₹1,00,000 from ≥ 10 payers in 48 hours." **Models** learn a score from labelled history: "this account's behaviour looks 0.87 like past confirmed mules."

| | Rules | Models |
|---|---|---|
| Explainable to an examiner | Yes, the rule is the explanation | Only with reason codes and documentation |
| Catches a new pattern | No, someone has to write the rule | Sometimes, if the pattern resembles past ones |
| False positives | Usually high | Usually lower, once tuned |
| Needs labelled data | No | Yes, and the labels are your past SARs and closures, which are scarce and biased |
| Governance | Rule change control and testing | Model risk management: validation, drift monitoring, periodic revalidation |
| Good first choice | Yes, at launch | After a year of good labels |

ApexWealth's answer is **both, with clear jobs**. Rules are the **floor**: they encode known typologies and regulatory expectations, and they never get switched off by a model. A model **ranks** the alerts so analysts work the riskiest first, and it can raise its own alerts for patterns no rule covers. That fixes finding 2's real problem: not too many alerts, but no order.

```mermaid
quadrantChart
  title ApexWealth AML rules, before tuning
  x-axis Low false positive rate --> High false positive rate
  y-axis Low risk caught --> High risk caught
  quadrant-1 Keep but tune thresholds
  quadrant-2 Best rules, prioritise
  quadrant-3 Retire or merge
  quadrant-4 Noise, fix or remove
  Rapid in and out: [0.35, 0.85]
  Many inbound payers: [0.40, 0.80]
  Near threshold deposits: [0.55, 0.65]
  New device new payee: [0.70, 0.55]
  Round amount transfers: [0.85, 0.20]
  Large single top-up: [0.92, 0.30]
```

*Two rules produced 4,300 of the 6,400 alerts and caught little. Tuning them first freed the analyst for the alerts that mattered.*

> **Watch out!** Tuning a rule to cut false positives is a compliance decision, not an engineering one. Every threshold change needs a documented test ("we replayed 90 days; the new threshold would have missed 0 of 14 alerts that became SARs") and the MLRO's approval. Otherwise the examiner's question is "you raised the threshold the month your queue was full, didn't you?"

#### Alert triage: a queue with clocks

A good alert queue looks like a hospital emergency department, not a supermarket checkout. Patients are triaged by severity, each has a clock, and a long wait triggers escalation.

| Level | Who | Job | Example clock (set in your policy) |
|---|---|---|---|
| **L1** | Analyst | Review the alert, gather context, close as false positive with a reason or escalate | High-risk alerts within 2 business days |
| **L2** | Investigator | Open a case, link related alerts and accounts, build the narrative | Recommendation within 10 business days |
| **MLRO** | Sudha | Decide whether to file a SAR or STR, restrict or exit the customer | Decision in time to meet the filing deadline |

The rules: every alert has an owner and a due time; **closing needs a reason code and a note**; related alerts on the same customer merge into one case; and aged alerts escalate automatically. Queue depth, age and SLA breaches are a daily metric Damodar sees.

#### SAR and STR filing

If the MLRO concludes that activity is suspicious, the firm files a report with its country's **financial intelligence unit** (FIU):

- In the **US**, it's a **SAR** (suspicious activity report) filed with **FinCEN**. Banks generally have **30 calendar days** from initial detection to file, with some extensions where no suspect is identified. As a FinTech, you usually feed your partner bank's SAR process rather than filing yourself, unless you're a registered money services business.
- In **India**, it's an **STR** (suspicious transaction report) to **FIU-IND**, under the PMLA rules. The rules set a short deadline, measured in working days from when the firm is satisfied that the activity is suspicious.

Both deadlines, the thresholds and who files depend on your licence and your contracts. Check the current rules and your partner bank agreement.

One rule is the same almost everywhere: **no tipping off**. You must not tell the customer, or anyone who might tell them, that a report is being considered or has been filed. That has a direct engineering consequence: SAR and STR records, and the fact that a case exists, must be **invisible to customer support tools**. A support agent who sees "under SAR review" on a screen can tip off by accident.

```mermaid
sequenceDiagram
  participant M as Monitoring engine
  participant Q as Alert queue
  participant A as L1 analyst
  participant I as L2 investigator
  participant ML as MLRO
  participant B as Partner bank or FIU
  participant AU as Audit store
  M->>Q: alert, rule R-17 v4, score 0.91
  Q->>A: assigned, due in 2 business days
  A->>Q: escalate with notes and evidence links
  Q->>I: case opened, three related alerts merged
  I->>I: build narrative, timeline, counterparties
  I->>ML: recommend filing with narrative
  ML->>ML: decide file, restrict account, keep customer unaware
  ML->>B: SAR or STR submitted through the approved channel
  B-->>ML: acknowledgement reference
  ML->>AU: decision record with reason, reference, timestamps
  Note over A,ML: case visible only to the compliance role, never to support tools
```

*The clock starts when the activity is detected, not when someone finally opens the alert. That's why queue age is a regulatory metric.*

### Sanctions screening: the banned list

**Sanctions** are legal bans on dealing with named people, companies, vessels or whole regions. Unlike most AML rules, sanctions are close to **strict liability** in many countries: dealing with a listed party can be a breach even if you didn't know. That's why a stale list is a high finding.

ApexWealth screens against the lists that apply to its markets: the US Treasury's OFAC lists, the UN Security Council consolidated list, and the lists that India enforces, plus the EU and UK lists where the partner banks require them. Which lists bind you depends on your licences, your banks and your customers' countries. Check the current rules and your partner agreements.

You screen at three moments:

| Moment | What you screen | Why |
|---|---|---|
| **Onboarding** | The customer, and for businesses every owner and control person | Don't open the account |
| **Each payment** | The counterparty name, bank and country | Don't move the money |
| **Each list update** | The **whole customer base** against the changes | A customer who was clean yesterday may be listed today |

The third is the one finding 5 missed. When a list changes, you re-screen everyone against the **delta** (the added and changed entries), not just new customers.

#### Fuzzy name matching

Names are messy. The same company can appear as "North Wind Marine Logistics Ltd", "NORTHWIND MARINE LOGISTIC LIMITED" or "North-Wind Marine Logistics". Exact matching misses all of these. **Fuzzy matching** normalises both sides and then scores how similar they are.

A worked example with a fictional listed company:

| Step | Listed entry | Payment counterparty |
|---|---|---|
| Raw | North-Wind Marine Logistics Ltd. | NORTHWIND MARINE LOGISTIC LIMITED |
| Upper-case, strip punctuation | NORTH WIND MARINE LOGISTICS LTD | NORTHWIND MARINE LOGISTIC LIMITED |
| Remove legal-form noise words (LTD, LIMITED, LLC, PVT) | NORTH WIND MARINE LOGISTICS | NORTHWIND MARINE LOGISTIC |
| Join split tokens that match a token on the other side | NORTHWIND MARINE LOGISTICS | NORTHWIND MARINE LOGISTIC |
| Simple stemming (drop trailing S) | NORTHWIND MARINE LOGISTIC | NORTHWIND MARINE LOGISTIC |
| Token-set score | **1.00** | |

Before normalisation, a character-level comparison would score these well below a typical threshold. After it, they're identical. Real screening engines add more:

- **Edit-distance scores** such as Jaro-Winkler, which reward shared prefixes and forgive transposed letters ("LOGSITIC").
- **Phonetic keys**, which match names that sound alike.
- **Transliteration** across scripts, because one name written in Devanagari, Arabic or Cyrillic has several valid Latin spellings.
- **Secondary identifiers**: date of birth, nationality, registration number, address. A strong name match with a different date of birth is usually a false positive.

You set a **threshold** (for example 0.85, illustrative). Above it, the payment holds and an analyst reviews. A **good-guy list** records reviewed false positives ("customer 51,002 is not the listed person; different date of birth") so the same customer isn't held every day. Good-guy entries need an **expiry** and must be **re-reviewed when the matching list entry changes**, or they become a hole.

> **Interview tip:** when asked "how do you reduce sanctions false positives?", don't say "raise the threshold". Say "use secondary identifiers to discount matches, keep a good-guy list tied to the list entry version, and measure the miss rate with seeded test names before and after any change."

#### List freshness: an SLA you can measure

The fix for finding 5 is a **freshness SLA**, measured and enforced:

```mermaid
sequenceDiagram
  participant P as List publisher
  participant L as List loader
  participant V as Validator
  participant S as Screening service
  participant RS as Re-screen job
  participant Q as Alert queue
  participant MO as Monitoring
  L->>P: fetch latest list every hour
  P-->>L: file, published timestamp, checksum
  L->>V: parse into a new list version
  V->>V: schema check, record count within expected change, checksum
  alt validation fails
    V->>MO: page on-call, list version not promoted
  else validation passes
    V->>S: promote version 2026-06-14-03 atomically
    S->>RS: delta of added and changed entries
    RS->>RS: screen all customers against the delta
    RS->>Q: potential matches as high-priority alerts
  end
  MO->>S: check age of active list every 5 minutes
  Note over S,MO: if age exceeds the SLA, onboarding and cross-border payouts fail closed
```

*The loader can fail. What matters is that a failure pages someone and that a stale list stops risky activity instead of silently allowing it.*

Three controls removed finding 5. **Validation expects change**: "loaded 0 changes" after the publisher's timestamp moved is an error. **Freshness is a metric**: `active_list_age` is alerted on against an internal SLA agreed with the MLRO and the partner bank. **Stale means closed**: Vishwanath signed off that risky activity stops rather than runs blind.

### Fraud: velocity checks and risk scores

**Fraud** and **AML** use similar signals, but they answer different questions:

| | Fraud | AML |
|---|---|---|
| Who's the bad actor? | Usually someone stealing from the customer or from you | Usually the customer, using you to move dirty money |
| When do you act? | **In milliseconds, before the money moves** | Usually after the fact, in hours or days |
| Who decides? | The risk engine, in real time | An analyst and the MLRO |
| The cost of a mistake | Chargebacks, losses, angry customers | Regulatory action, lost licence |

#### Velocity checks

A **velocity check** counts or sums events per key over a time window. It's the bar staff noticing the 30 drinks. Typical keys and windows:

| Key | Window | Example rule (illustrative) |
|---|---|---|
| Card fingerprint | 10 minutes | More than 3 top-ups → step-up authentication |
| Device | 1 hour | More than 2 distinct cards on one device → decline and review |
| Customer | 24 hours | Outbound P2P over 3× the 90-day daily average → hold |
| Payee | 24 hours | More than 20 distinct senders to one new payee → mule review |
| IP address range | 5 minutes | More than 50 sign-ups → throttle and CAPTCHA at the edge |

A worked example: a fraudster with a stolen phone signs in to customer D's account at 23:40 and does this:

| Time | Event | Velocity state | Decision |
|---|---|---|---|
| 23:41 | New device sign-in | Device age 0 days | Allow, risk +150 |
| 23:43 | Add new payee | New payee + new device within 5 minutes | Risk +250 |
| 23:44 | P2P $480 to new payee | Customer's 90-day average daily outbound is $35 | Risk +300, total 700 → **step-up** |
| 23:44 | Step-up challenge fails | | **Decline**, freeze outbound, notify the customer by another channel |

#### Scoring and decision bands

A **risk score** adds evidence together, from rules, velocity counters and (later) a model, into one number. Decision bands turn the number into an action:

| Score (illustrative, 0–1000) | Action |
|---|---|
| 0–299 | Approve |
| 300–699 | **Step-up**: one-time code, biometric, or 3-D Secure for cards |
| 700–899 | Decline and ask the customer to contact support |
| 900+ | Decline, freeze, open a fraud case |

Every score must carry **reason codes**: "NEW_DEVICE", "NEW_PAYEE_5MIN", "AMOUNT_13X_AVG". Reason codes are how an analyst understands the decision, how a customer complaint is answered, and how you prove the model isn't deciding on something it shouldn't (see [explainability](#fin-compliance/h-explainability-every-decision-can-be-replayed) below).

In India, the RBI's **Authentication Mechanisms for Digital Payment Transactions Directions, 2025** apply from **1 April 2026**: every domestic digital payment needs two distinct authentication factors, and one must be dynamic for payments that aren't card-present. SMS OTP is still allowed. Risk-based step-up has to fit inside that floor, not replace it.

> **Aha!** Fraud and AML should share **one event stream and one feature store**, but keep **separate decision owners and queues**. A mule account is often first spotted by fraud signals (many new payers) and confirmed by AML analysis (pass-through ratio). If the two teams can't see each other's alerts on the same customer, the launderer walks through the gap.

### PCI DSS scope reduction: never touch the card number

**PCI DSS** is the card industry's security standard. Its scope is every system that **stores, processes or transmits** cardholder data, plus every system that can affect their security. The cheapest PCI programme is the one with the smallest scope, and the way to shrink scope is to make sure card numbers never reach your systems.

The fact base for 2026:

- **v4.0.1** (published 11 June 2024) is the only active version; **v4.0 retired on 31 December 2024**.
- **51 of the 64 new requirements were future-dated** and became **mandatory on 31 March 2025**.
- PCI SSC's guidance named requirements **6.4.3** (scripts on payment pages), **11.6.1** (detecting changes to payment pages) and **12.3.1** (targeted risk analysis) as examples relevant to merchants filling in **SAQ A**. The eligibility wording of SAQ A has changed since, so check the current SAQ before assuming which requirements apply to you.

The full scope-reduction method is in the security track's [Q55 answer](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope). In one paragraph: put card entry in the processor's **hosted fields** (iframes served from the processor's domain), so the PAN goes from the customer's browser straight to the processor; your API receives only a **token**; and the processor's **vault** holds the PAN. Your systems are then mostly out of the cardholder data environment, though the page that hosts the iframe still matters for script integrity.

```mermaid
flowchart LR
  subgraph cust["Customer device"]
    App["ApexWealth web page"]
    HF["Hosted card fields<br/>served by the processor"]
  end
  subgraph proc["Card processor, in PCI scope"]
    PV["Processor vault<br/>holds the PAN"]
    PN["Card networks<br/>and issuer"]
  end
  subgraph apex["ApexWealth on Azure, out of CDE"]
    AFD["Azure Front Door"]
    API["Azure Container Apps<br/>top-up API"]
    DB["Azure SQL Database<br/>token and last four only"]
    LA["Log Analytics<br/>PAN detector on ingest"]
  end
  HF -->|"PAN, CVV over TLS"| PV
  PV -->|"single-use token"| HF
  App -->|"token, amount"| AFD
  AFD --> API
  API -->|"charge with token"| PV
  PV --> PN
  API --> DB
  API -.->|"logs, never PAN"| LA
```

*The PAN takes one path, from the iframe to the vault. Every ApexWealth box sees a token, the last four digits and the card brand.*

The fixes for finding 3, in order:

1. **Stop the inflow.** Move card entry to hosted fields. The top-up API's request schema no longer has a `cardNumber` field; a request containing a 13–19 digit string that passes the Luhn check is rejected at the gateway.
2. **Redact at the source.** A log processor in every service scans structured log fields for PAN patterns plus a Luhn check and masks them before they leave the process. That's a safety net, not the control.
3. **Purge and prove.** Purge the affected Log Analytics data and exported copies, using the service's data-purge capability (check the current docs for how purge works and how long it takes), and keep the evidence.
4. **Detect.** A scheduled query scans new log data for PAN-shaped strings and pages security if one appears.

### India: RBI card-on-file tokenisation

India went further than PCI DSS. Under the RBI's **card-on-file tokenisation (CoFT)** rules, **only card issuers and card networks may store card-on-file data**. Merchants and payment aggregators had to **purge stored card data**, and the final deadline was **30 September 2022**, after several extensions from 1 January 2022.

What replaced stored cards:

- A **token** that is specific to **the card plus the merchant**. A token issued for ApexWealth is useless at any other merchant.
- **Token service providers** are the card networks or, where allowed, the card issuers.
- Since **20 December 2023**, the RBI also allows **issuer-level CoFT**, where the issuer tokenises directly.
- The customer must give explicit consent to tokenise, with additional authentication.

Merchants commonly keep the last four digits and the issuer name so customers can recognise their saved cards; check the current RBI circulars for exactly what may be kept.

```mermaid
sequenceDiagram
  participant U as Customer in India
  participant A as ApexWealth checkout
  participant PA as Payment aggregator
  participant TSP as Token service provider
  participant IS as Card issuer
  U->>A: save this card, gives consent
  A->>PA: tokenisation request through hosted fields
  PA->>TSP: request token for card plus merchant ApexWealth
  TSP->>IS: confirm card and consent
  IS->>U: additional authentication challenge
  U-->>IS: passes challenge
  IS-->>TSP: approved
  TSP-->>PA: token bound to ApexWealth
  PA-->>A: token reference, last four, issuer name
  A->>A: store token reference only
  Note over A,TSP: later payments send the token plus a cryptogram, never the card number
```

*The design that satisfies PCI DSS scope reduction in the US is almost the same design that RBI CoFT makes mandatory in India. Build it once.*

### WORM audit logs: the tape nobody can rewind

Finding 4 asked: "can you prove nobody changed this record?" There are two different properties hiding in that question:

| Property | Meaning | Analogy |
|---|---|---|
| **Immutable** (WORM) | The storage refuses to change or delete the record until a date | A bound book written in ink, kept in a safe with a time lock |
| **Tamper-evident** | Any change, even by someone who bypasses the storage, is detectable | Numbered pages, each page signed with a fingerprint of the previous one |

You want both. Immutability stops the support engineer from editing the row. Tamper-evidence lets an auditor *verify* that no row was edited, inserted or removed, without trusting you.

#### Immutable Blob Storage

Azure **immutable storage for Blob Storage** gives you WORM with two policy types:

- **Time-based retention.** Data stays WORM for a set period, from **1 to 146,000 days**. A policy starts **unlocked**, which is for **testing only**. Once **locked**, it can be **extended but not shortened or deleted**, and a container-level policy allows **at most 5 extensions**. A policy **must be locked** to be compliant with **SEC 17a-4(f)**.
- **Legal hold.** Data stays WORM **until the hold is explicitly cleared**. Use it when the retention period isn't known, for example during litigation or an investigation. Container-level holds need **tags** that name the reason.

Policies apply at **container level** or **version level**; version-level WORM needs **blob versioning** turned on.

On the regulatory side, **Cohasset Associates** assessed Azure immutable storage against **SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d)**, and the report is in the Microsoft Service Trust Center. Read that carefully: it says the **storage** can meet the storage requirements of those rules when configured correctly. Rule 17a-4 has requirements beyond storage, covering things such as indexing, regulator access and third-party arrangements, and those are your firm's job. Check the current rule text with counsel.

Does SEC 17a-4 even apply to ApexWealth? Not in year 1: it applies to **broker-dealers**, and ApexWealth becomes one only in year 3 when it launches trading ([Chapter 7](#fin-trading-anatomy)). In year 1 the drivers are the partner bank's contract and the record-keeping rules for KYC and transactions. You build on locked WORM anyway, because migrating seven years of audit history later is far harder than choosing the right container now.

> **Watch out!** A locked retention policy **cannot be shortened or deleted**, even by Microsoft support, and the storage account can't be deleted while it holds protected data. Lock a 10-year policy on a container full of test data and you're paying for that test data for 10 years. Test with unlocked policies on a separate container; lock only through a reviewed infrastructure change.

#### Hash chains: making tampering evident

Immutable storage stops changes through the storage API. A **hash chain** catches anything else, including someone who copies the data, edits it and swaps it back.

Each audit event carries the **hash of the previous event**. Change one event and its hash changes, which breaks the link from the next event, and every one after it. To stop an attacker recomputing the whole chain, you periodically **anchor** the latest hash somewhere they can't reach, and that's where Azure confidential ledger comes in.

```mermaid
flowchart LR
  E1["Event 1041<br/>KYC case approved<br/>prev hash 9f3a"]
  E2["Event 1042<br/>tier changed to T2<br/>prev hash c71e"]
  E3["Event 1043<br/>manual override<br/>prev hash 04bd"]
  E4["Event 1044<br/>alert closed<br/>prev hash e2a9"]
  ACL["Azure Confidential Ledger<br/>anchor, head hash e2a9 at 1044<br/>with Merkle receipt"]
  BLOB["Immutable Blob Storage<br/>hourly segment files, locked policy"]
  E1 --> E2
  E2 --> E3
  E3 --> E4
  E4 -.->|"every 5 minutes"| ACL
  E4 -.->|"hourly segments"| BLOB
```

*Editing event 1042 changes its hash, so event 1043's "prev hash" no longer matches. Recomputing the chain to hide it would still disagree with the anchor in the confidential ledger.*

#### Azure confidential ledger and Azure SQL ledger

These two services sound alike and do different jobs.

**Azure confidential ledger** (ACL) is a managed, **append-only, tamper-evident** store. It runs only inside hardware trusted execution environments (AMD SEV-SNP) on the **Confidential Consortium Framework**, with three or more nodes kept consistent by consensus. Every write gets a **Merkle-tree receipt** that a third party can verify. Ledgers are **private** (encrypted) or **public** (plaintext); the default is public and the type **can't be changed later**. Users authenticate with Entra ID or certificates. Records can be grouped by **collection ID**. Deleting a ledger is a **hard delete**. Microsoft Learn now describes ACL as a workload of "Confidential Computing Ledger". The older **Azure Managed CCF** service **retired on 22 November 2024**, with customers pointed to ACL, so don't design on Managed CCF.

**Azure SQL Database ledger** adds tamper-evidence to ordinary relational tables:

- **Updatable ledger tables** allow UPDATE and DELETE, and keep every prior version in a history table.
- **Append-only ledger tables** allow only INSERT.
- The database hashes transactions into blocks. The hash of the latest block is the **database digest**. **Automatic digest storage** writes digests to immutable Blob Storage (container `sqldbledgerdigests`) or to Azure confidential ledger.
- **Verification** recomputes the hashes and compares them with the stored digests; any mismatch fails verification.

| Need | Use | Why |
|---|---|---|
| Audit events you query with SQL, joined to cases | **Azure SQL append-only ledger table** | Relational queries, plus tamper-evidence through digests |
| A small, high-value record a third party must verify without trusting you | **Azure confidential ledger** | Receipts, TEEs, consensus; you can hand an auditor a receipt |
| Long-term WORM archive for 5 to 10 years | **Immutable Blob Storage, locked** | Cheap, assessed for SEC 17a-4(f), lifecycle-friendly |
| The money ledger itself | Covered in [Chapter 2](#fin-ledger) | Double-entry rules matter more than the storage |

ApexWealth uses all three: audit events go into an **append-only ledger table**, SQL digests go **automatically to ACL**, the hash-chain head is **anchored in ACL** every five minutes, and hourly segments are exported to a **locked immutable container** for the long tail.

### Data retention: keep what the law needs, and no more

Retention cuts both ways. Regulators require you to **keep** KYC and transaction records for years. Privacy law requires you to **not keep** personal data longer than needed. Card rules require you to **never keep** some data at all.

| Record | Typical driver | Illustrative period | Storage |
|---|---|---|---|
| KYC evidence and CDD | AML record-keeping (US and India both commonly use **5 years** after the relationship ends) | 5 years after closure; check the current rules | Immutable Blob, time-based |
| Transaction records | AML and bank programme rules | 5 years or more after the transaction; check the current rules | Ledger plus immutable archive |
| SAR and STR files | FIU rules; confidential | 5 years from filing; check the current rules | Restricted container, compliance role only |
| Audit events | Partner bank contract; later SEC 17a-4 for broker-dealer records | 7 years (ApexWealth's choice) | SQL ledger table plus locked WORM |
| Full card number, CVV | PCI DSS | **Never stored by ApexWealth** | Processor vault only |
| Marketing profile | Privacy law, consent | Until consent withdrawn | Normal storage, deletable |
| Application debug logs | Operations | 30 days, PAN-free | Log Analytics |

```mermaid
gantt
  title Retention for one customer who closes the account in year 3, month 6
  dateFormat YYYY-MM
  axisFormat Year %-y
  section Relationship
    Account open             :active, rel, 2001-01, 2003-06
  section Kept for the law
    KYC evidence kept        :kyc, 2001-01, 2008-06
    Transactions kept        :txn, 2001-01, 2008-06
    Audit events kept        :aud, 2001-01, 2010-06
  section Deleted early
    Marketing profile        :mkt, 2001-01, 2003-06
    Debug logs, rolling 30 days :dbg, 2003-05, 2003-06
```

*Retention is per record type, and the clock often starts at account closure, not at creation. "Delete the customer" is a set of different jobs on different dates.*

When a customer asks to be forgotten, the legal obligation to keep AML records usually wins for those records, and you delete or anonymise everything else. India's **Digital Personal Data Protection Act, 2023** and its rules, and GDPR for any EU customers, shape this; check the current rules with counsel. Two techniques make this workable:

- **Crypto-shredding** for data you may delete: encrypt each customer's optional personal data with a per-customer key in Key Vault or Managed HSM, and delete the key to make the data unreadable everywhere, including backups.
- **Legal hold overrides deletion.** If a case or litigation is open, the legal hold tag on the container stops the lifecycle policy from deleting anything until the hold is cleared.

> 🔗 **Deep dive:** privacy-by-design questions (lawful basis, DPIAs) are in [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions), and deleting personal data from an append-only event log is in [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world).

### Explainability: every decision can be replayed

Six months after a decision, someone will ask why. An examiner asks why a $38,200 structuring pattern didn't alert. A customer asks why their payout was held. A partner bank asks why an account was approved at T2. "The system decided" is not an answer.

A **decision record** answers it. Every automated or human decision that affects money or a customer writes one:

```json
{
  "decisionId": "dec_01JZ7Q3M9K",
  "type": "PaymentRisk",
  "subject": { "customerId": "cus_81224", "paymentId": "pay_7734120" },
  "occurredAt": "2026-06-14T23:44:07.118Z",
  "inputs": { "amountMinor": 48000, "currency": "USD", "deviceAgeDays": 0, "payeeAgeMinutes": 1 },
  "ruleSet": { "id": "fraud-core", "version": "2026.06.02", "hash": "sha256:4be1..." },
  "model": { "id": "ato-score", "version": "3.4.0" },
  "score": 700,
  "reasons": ["NEW_DEVICE", "NEW_PAYEE_5MIN", "AMOUNT_13X_AVG"],
  "outcome": "StepUp",
  "actor": "system",
  "override": null
}
```

**Snapshot the inputs**, not just IDs, because the customer's 90-day average changes tomorrow. **Pin the versions** of rules and models with a hash. Record **reason codes** in order of contribution. Treat **human overrides** as decisions with a person and a reason. Store all of it as **audit events**.

For models that make or support decisions about people, governance goes beyond the record: validation, bias testing, drift monitoring and human oversight. The enterprise version is in [Human oversight: in, on or out of the loop](#ea-data-ai/h-human-oversight-in-on-or-out-of-the-loop), and the EU AI Act timeline is in [The EU AI Act timeline, with the hedge](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge).

### The EU AMLA: one rulebook and a new supervisor

ApexWealth operates in the US and India, but partner banks benchmark against EU rules, and any EU customers would bring the regime directly.

The EU's AML package was published in the Official Journal on **19 June 2024**, in three parts:

- the **AMLA Regulation (EU) 2024/1620**, which creates the Anti-Money Laundering Authority;
- the **AMLR (EU) 2024/1624**, a single rulebook that applies directly in every member state;
- the **6th AML Directive (EU) 2024/1640**, which covers national supervisors and FIUs.

```mermaid
timeline
  title The EU AML package, key dates
  2024 : 19 June, package published in the Official Journal
       : 26 June, AMLA legally exists
  2025 : 1 July, AMLA takes up its powers in Frankfurt
  2027 : AMLA selects up to 40 obliged entities for direct supervision
       : 10 July, AMLR applies
  2028 : Direct supervision of selected entities begins
  2029 : 10 July, AMLR applies to football agents and clubs
```

*The direction is clear: one rulebook instead of 27 national versions, and a central supervisor for the largest cross-border firms.*

For an architect, the AMLR means **one KYC design for every EU country** instead of 27 variants. Details such as ownership thresholds sit in the AMLR and technical standards still being written, so check the current text. Secondary sources date direct supervision from 1 January 2028.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **Unknown is never approved.** A timeout, an error or a missing result routes to manual review.
2. **Money asks one function.** `CanMove` checks KYC state, tier limits, restrictions and sanctions status. No service decides from a status column.
3. **Limits read the ledger**, not a counter that can drift.
4. **Every alert has an owner, a clock and a closing reason.** Nothing ages silently.
5. **Rules are the floor; models rank.** A model never switches a typology rule off.
6. **Threshold changes need a replay test and MLRO sign-off.**
7. **No tipping off.** Case and SAR or STR existence is invisible outside the compliance role.
8. **Re-screen the whole base on every list change**, against the delta.
9. **A stale list fails closed** for onboarding and cross-border payouts.
10. **The PAN never reaches your API.** Hosted fields in, tokens out.
11. **Audit events are append-only, hash-chained and anchored** outside the database.
12. **Locked WORM only through reviewed infrastructure changes.**
13. **Retention is per record type**, and legal hold beats lifecycle deletion.
14. **Every decision writes a decision record** with input snapshots, versions and reasons.
15. **Compliance staff can read evidence; nobody can edit it.** Admin rights on the database are not admin rights on the audit trail.

### When to use which architecture

| Decision | Choose A when… | Choose B when… |
|---|---|---|
| **Build vs buy** the KYC vendor | Buy: always, for document and liveness checks | Build only the orchestration and state machine around vendors |
| **Build vs buy** transaction monitoring | Build a rule engine when volumes are modest and typologies are simple | Buy a monitoring platform when the partner bank expects a recognised one, or volumes outgrow your team |
| **Real-time vs batch** monitoring | Real-time for fraud and sanctions, because the money hasn't moved yet | Batch (hourly or daily) for AML typologies that need days of history |
| **Velocity store** | Azure Managed Redis sorted sets for windows up to hours | Stream processing over Event Hubs for windows of days, or for joins across keys |
| **Tamper-evidence** | Azure SQL append-only ledger tables for queryable audit events | Azure confidential ledger for anchors and receipts that third parties verify |
| **Long-term archive** | Immutable Blob, locked time-based policy, for known periods | Legal hold when the end date is unknown |

```mermaid
quadrantChart
  title Where each audit store fits
  x-axis Low query flexibility --> High query flexibility
  y-axis Low independent verifiability --> High independent verifiability
  quadrant-1 Queryable and verifiable
  quadrant-2 Verifiable anchors
  quadrant-3 Avoid for audit
  quadrant-4 Queryable, trust the operator
  Confidential ledger receipts: [0.25, 0.92]
  SQL ledger table with digests: [0.80, 0.72]
  Locked immutable Blob: [0.30, 0.65]
  Plain SQL audit table: [0.85, 0.15]
  Application log files: [0.45, 0.08]
```

*Combining an SQL ledger table with ACL-stored digests moves you up and to the right. A plain audit table, which is what ApexWealth had, sits bottom right.*

### Regulatory and risk boundaries

| Area | US | India | EU, for reference |
|---|---|---|---|
| Who files suspicious reports | Usually the partner bank, fed by you; or you, if you're a registered MSB | Reporting entity to FIU-IND, under PMLA rules | Obliged entity to the national FIU; AMLR from 10 July 2027 |
| Card data | PCI DSS v4.0.1 by contract with the card networks | PCI DSS plus **RBI CoFT**: no merchant storage since 30 Sep 2022 | PCI DSS |
| Authentication | Risk-based, network rules | **Two factors, one dynamic for non-card-present**, from 1 Apr 2026 | Strong customer authentication under PSD2 |
| Records | Bank programme rules; SEC 17a-4 once a broker-dealer | PMLA record-keeping | AMLR record-keeping |

Say three things out loud in design reviews. **This isn't legal advice**: Sudha and counsel set the real numbers. **Vendor attestations cover the vendor**, not your configuration. **Indian payment data has RBI localisation expectations**, so check the current rules before replicating it to another region for [BCDR](#az-bcdr).

## Data model and state machine

The core tables (Azure SQL Database; types abbreviated):

```mermaid
erDiagram
  CUSTOMER ||--o{ KYC_CASE : "has"
  KYC_CASE ||--o{ KYC_CHECK : "runs"
  KYC_CASE ||--o{ KYC_EVENT : "records"
  CUSTOMER ||--o{ OWNERSHIP_EDGE : "owned via"
  CUSTOMER ||--o{ SCREENING_RESULT : "screened in"
  SANCTIONS_LIST_VERSION ||--o{ SCREENING_RESULT : "used by"
  CUSTOMER ||--o{ ALERT : "raises"
  ALERT }o--|| AML_CASE : "merged into"
  AML_CASE ||--o| REPORT_FILING : "may produce"
  CUSTOMER ||--o{ DECISION_RECORD : "subject of"
  DECISION_RECORD ||--|| AUDIT_EVENT : "written as"
  CUSTOMER {
    string customer_id PK
    string kind "Person or Business"
    string kyc_state
    string tier
    string risk_rating
  }
  KYC_CASE {
    string case_id PK
    string customer_id FK
    string target_tier
    string state
    datetime opened_at
  }
  KYC_CHECK {
    string check_id PK
    string case_id FK
    string check_type
    string vendor
    string result
    string raw_result_blob_uri
  }
  KYC_EVENT {
    bigint seq PK
    string case_id FK
    string from_state
    string to_state
    string reason
    string actor
  }
  OWNERSHIP_EDGE {
    string owner_id
    string owned_id FK
    decimal percent
    string relation
    date valid_from
  }
  SANCTIONS_LIST_VERSION {
    string list_version_id PK
    string source
    datetime published_at
    datetime activated_at
    int record_count
  }
  SCREENING_RESULT {
    string screening_id PK
    string customer_id FK
    string list_version_id FK
    decimal best_score
    string outcome
  }
  ALERT {
    string alert_id PK
    string customer_id FK
    string rule_id
    string rule_version
    decimal score
    datetime due_at
    string state
  }
  AML_CASE {
    string case_id PK
    string state
    string assigned_to
  }
  REPORT_FILING {
    string filing_id PK
    string case_id FK
    string jurisdiction "US or IN"
    string fiu_reference
    datetime filed_at
  }
  DECISION_RECORD {
    string decision_id PK
    string decision_type
    string rule_set_version
    string outcome
  }
  AUDIT_EVENT {
    bigint seq PK
    string event_type
    binary prev_hash
    binary hash
    datetime recorded_at
  }
```

*KYC state is derived from KYC_EVENT; the CUSTOMER columns are a cached projection. AUDIT_EVENT is an append-only ledger table.*

The AML alert and case lifecycle:

```mermaid
stateDiagram-v2
  [*] --> Open: rule or model fires
  Open --> InReview: analyst picks up
  Open --> Escalated: SLA clock breached
  InReview --> ClosedFalsePositive: reason code and note
  InReview --> CaseOpened: escalate to L2
  Escalated --> InReview: senior analyst picks up
  CaseOpened --> Investigating: related alerts merged
  Investigating --> PendingMlroDecision: recommendation written
  PendingMlroDecision --> Filed: SAR or STR submitted
  PendingMlroDecision --> ClosedNoFiling: MLRO reason recorded
  Filed --> Monitoring: continued activity review
  Monitoring --> Exited: relationship ended
  ClosedFalsePositive --> [*]
  ClosedNoFiling --> [*]
  Exited --> [*]
```

*There's no transition from Open to a closed state without InReview, and no Filed without an MLRO decision.*

When compliance restricts an account, money is moved, not deleted. A **compliance hold** is a ledger transfer between two liability accounts, so the customer's total doesn't change but the available balance does ([Chapter 2](#fin-ledger) has the posting rules):

| Entry | Account | Debit | Credit |
|---|---|---|---|
| Hold placed | Customer wallet liability · cus_81224 · available | $2,350.00 | |
| | Customer wallet liability · cus_81224 · compliance hold | | $2,350.00 |
| Hold released after review | Customer wallet liability · cus_81224 · compliance hold | $2,350.00 | |
| | Customer wallet liability · cus_81224 · available | | $2,350.00 |

## C# and Azure implementation

```mermaid
flowchart LR
  subgraph edge["Edge"]
    AFD["Azure Front Door"]
  end
  subgraph apps["Azure Container Apps"]
    ONB["Onboarding<br/>KYC state machine"]
    RISK["Risk engine<br/>rules and scores"]
    SCR["Screening service"]
    MON["AML monitoring<br/>batch jobs"]
  end
  subgraph data["Data and evidence"]
    SQL["Azure SQL Database<br/>cases, alerts, ledger tables"]
    REDIS["Azure Managed Redis<br/>velocity windows"]
    ACL["Azure Confidential Ledger<br/>digests and anchors"]
    BLOB["Storage Account<br/>immutable containers"]
  end
  SB["Service Bus<br/>sessions per customer"]
  EH["Event Hubs<br/>payment events"]
  KV["Key Vault"]
  AFD --> ONB
  AFD --> RISK
  RISK --> REDIS
  RISK --> SCR
  ONB --> SB
  EH --> MON
  ONB --> SQL
  MON --> SQL
  SQL -.->|"digests"| ACL
  SQL -.->|"hourly export"| BLOB
  ONB -.-> KV
```

*Every service reaches data with a managed identity, as in [Chapter 4 of the security track](#sec-managed-identity); there are no connection strings with passwords.*

### 1. The KYC state machine

The state machine is a **pure function**: given the current state and a command, it returns the new state and the events, or a refusal. No I/O, no clock, no randomness, so it's trivially testable and replayable.

```csharp
public enum KycState
{
    Started, DataCaptured, Verifying, ManualReview, InfoRequested,
    Verified, Active, Restricted, RefreshDue, Rejected, Abandoned, Closed
}

public enum CheckOutcome { Pass, Fail, Partial, TimedOut, Error }

public abstract record KycCommand(Guid CommandId, string Actor, DateTimeOffset At);
public sealed record SubmitDetails(Guid CommandId, string Actor, DateTimeOffset At) : KycCommand(CommandId, Actor, At);
public sealed record DispatchChecks(Guid CommandId, string Actor, DateTimeOffset At) : KycCommand(CommandId, Actor, At);
public sealed record RecordCheckResults(Guid CommandId, string Actor, DateTimeOffset At,
    IReadOnlyList<CheckOutcome> Outcomes) : KycCommand(CommandId, Actor, At);
public sealed record AnalystDecision(Guid CommandId, string Actor, DateTimeOffset At,
    bool Approve, string Reason) : KycCommand(CommandId, Actor, At);
public sealed record GrantTier(Guid CommandId, string Actor, DateTimeOffset At, string Tier) : KycCommand(CommandId, Actor, At);
public sealed record Restrict(Guid CommandId, string Actor, DateTimeOffset At, string Reason) : KycCommand(CommandId, Actor, At);

public sealed record KycTransitioned(Guid CaseId, Guid CommandId, KycState From, KycState To,
    string Actor, string Reason, DateTimeOffset At);

public abstract record TransitionResult
{
    public sealed record Ok(KycState NewState, KycTransitioned Event) : TransitionResult;
    public sealed record Refused(string Why) : TransitionResult;
}

public static class KycMachine
{
    public static TransitionResult Apply(Guid caseId, KycState current, KycCommand cmd)
    {
        TransitionResult Move(KycState to, string reason) =>
            new TransitionResult.Ok(to, new KycTransitioned(caseId, cmd.CommandId, current, to, cmd.Actor, reason, cmd.At));

        return (current, cmd) switch
        {
            (KycState.Started, SubmitDetails) => Move(KycState.DataCaptured, "details submitted"),
            (KycState.DataCaptured or KycState.InfoRequested or KycState.RefreshDue, DispatchChecks)
                => Move(KycState.Verifying, "checks dispatched"),

            // The rule that would have prevented finding 1: anything other than all-pass is not a pass.
            (KycState.Verifying, RecordCheckResults r) when r.Outcomes.Count > 0 && r.Outcomes.All(o => o == CheckOutcome.Pass)
                => Move(KycState.Verified, "all checks passed"),
            (KycState.Verifying, RecordCheckResults r) when r.Outcomes.Any(o => o == CheckOutcome.Fail)
                => Move(KycState.Rejected, "hard fail"),
            (KycState.Verifying, RecordCheckResults)
                => Move(KycState.ManualReview, "partial, timeout or error"),

            (KycState.ManualReview, AnalystDecision d) when string.IsNullOrWhiteSpace(d.Reason)
                => new TransitionResult.Refused("an analyst decision needs a reason"),
            (KycState.ManualReview, AnalystDecision d)
                => Move(d.Approve ? KycState.Verified : KycState.Rejected, d.Reason),

            (KycState.Verified, GrantTier g) => Move(KycState.Active, $"tier {g.Tier} granted"),
            (KycState.Active, Restrict x) => Move(KycState.Restricted, x.Reason),

            _ => new TransitionResult.Refused($"{cmd.GetType().Name} is not allowed in state {current}")
        };
    }
}
```

The handler around the machine makes it **idempotent**: the `CommandId` is the primary key of the event row, so a retried command inserts nothing new.

```csharp
public sealed class KycCaseHandler(KycDbContext db, IAuditWriter audit)
{
    public async Task<TransitionResult> HandleAsync(Guid caseId, KycCommand cmd, CancellationToken ct)
    {
        // Idempotency: the same command twice returns the first outcome.
        var prior = await db.KycEvents.AsNoTracking()
            .FirstOrDefaultAsync(e => e.CommandId == cmd.CommandId, ct);
        if (prior is not null) return new TransitionResult.Ok(prior.To, prior.ToEvent());

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var current = await db.KycCases.Where(c => c.CaseId == caseId)
            .Select(c => c.State).SingleAsync(ct);

        var result = KycMachine.Apply(caseId, current, cmd);
        if (result is TransitionResult.Ok ok)
        {
            db.KycEvents.Add(KycEventRow.From(ok.Event));                 // PK includes CommandId
            await db.KycCases.Where(c => c.CaseId == caseId)
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.State, ok.NewState), ct);
            await audit.AppendAsync("kyc.transitioned", ok.Event, ct);     // same transaction
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        return result;
    }
}
```

> **Watch out!** Serializable isolation on one case row is fine at KYC volumes. Don't copy it to a hot wallet balance; the ledger chapter uses different techniques. Isolation levels and their costs are in [Concurrency](#db-concurrency).

### 2. A rule-engine sketch

Rules are **data plus a small, versioned function**. The engine evaluates every rule against a context of precomputed aggregates and returns hits with reasons. It's deterministic: same context, same rule set, same result.

```csharp
public sealed record TxnContext(
    string CustomerId, long AmountMinor, string Currency, DateTimeOffset At,
    int AccountAgeDays, int DistinctPayersIn48h, long InboundMinor48h, long OutboundMinor48h,
    int NearThresholdCount72h, decimal AvgDailyOutboundMinor90d);

public sealed record RuleHit(string RuleId, string Version, int Score, string Reason);

public interface IRule
{
    string Id { get; }
    string Version { get; }
    RuleHit? Evaluate(TxnContext c);
}

public sealed record PassThroughRule(decimal MinRatio, long MinInboundMinor, int MinPayers) : IRule
{
    public string Id => "AML-MULE-01";
    public string Version => "4";
    public RuleHit? Evaluate(TxnContext c)
    {
        if (c.InboundMinor48h < MinInboundMinor || c.DistinctPayersIn48h < MinPayers) return null;
        var ratio = (decimal)c.OutboundMinor48h / c.InboundMinor48h;
        return ratio >= MinRatio && c.AccountAgeDays <= 90
            ? new RuleHit(Id, Version, 400, $"PASS_THROUGH_{ratio:0.000}_PAYERS_{c.DistinctPayersIn48h}")
            : null;
    }
}

// NearThresholdCount72h is precomputed upstream with ThresholdMinor and Band,
// for example deposits between 90% and 100% of the threshold. They're kept here so the rule hash pins them.
public sealed record StructuringRule(long ThresholdMinor, decimal Band, int MinCount) : IRule
{
    public string Id => "AML-STRUCT-02";
    public string Version => "2";
    public RuleHit? Evaluate(TxnContext c) =>
        c.NearThresholdCount72h >= MinCount
            ? new RuleHit(Id, Version, 350, $"NEAR_THRESHOLD_x{c.NearThresholdCount72h}_72H")
            : null;
}

public sealed record RuleSet(string Name, string Version, IReadOnlyList<IRule> Rules)
{
    // A content hash pins exactly which logic produced a decision.
    public string Hash => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
        string.Join('|', Rules.Select(r => $"{r.Id}:{r.Version}:{r}")))));

    public (int Score, IReadOnlyList<RuleHit> Hits) Evaluate(TxnContext c)
    {
        var hits = Rules.Select(r => r.Evaluate(c)).OfType<RuleHit>()
            .OrderByDescending(h => h.Score).ThenBy(h => h.RuleId, StringComparer.Ordinal).ToList();
        return (Math.Min(1000, hits.Sum(h => h.Score)), hits);
    }
}
```

With customer C's numbers (₹2,46,500 in, ₹2,41,000 out, 31 payers, 19-day-old account) and `new PassThroughRule(0.9m, 10_000_000, 10)` (₹1,00,000 in paise), the rule fires with reason `PASS_THROUGH_0.978_PAYERS_31`.

The aggregates come from **Azure Managed Redis** for short windows. A sorted set per key holds event IDs scored by timestamp; `ZREMRANGEBYSCORE` trims the window and `ZCARD` counts it. Shape only; check the current client docs:

```csharp
public async Task<long> CountInWindowAsync(IDatabase redis, string key, string eventId,
    DateTimeOffset now, TimeSpan window)
{
    var nowMs = now.ToUnixTimeMilliseconds();
    var batch = redis.CreateTransaction();
    _ = batch.SortedSetAddAsync(key, eventId, nowMs);                        // eventId makes retries idempotent
    _ = batch.SortedSetRemoveRangeByScoreAsync(key, 0, nowMs - (long)window.TotalMilliseconds);
    var count = batch.SortedSetLengthAsync(key);
    _ = batch.KeyExpireAsync(key, window + TimeSpan.FromMinutes(5));
    await batch.ExecuteAsync();
    return await count;
}
```

### 3. A hash-chained audit event

Each event is serialised **canonically** (fixed property order, no whitespace, UTC timestamps, amounts in minor units) and hashed together with the previous hash. The chain is written to an **append-only ledger table**, so the database's own digests protect it too.

```csharp
public sealed record AuditEvent(
    long Seq, string EventType, string SubjectId, string Actor,
    DateTimeOffset RecordedAt, string PayloadJson, byte[] PrevHash, byte[] Hash);

public static class AuditChain
{
    static readonly JsonSerializerOptions Canonical = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    public static AuditEvent Next(AuditEvent? previous, string eventType, string subjectId,
        string actor, DateTimeOffset at, object payload)
    {
        var seq = (previous?.Seq ?? 0) + 1;
        var prevHash = previous?.Hash ?? new byte[32];
        var payloadJson = JsonSerializer.Serialize(payload, payload.GetType(), Canonical);
        var hash = Compute(seq, eventType, subjectId, actor, at, payloadJson, prevHash);
        return new AuditEvent(seq, eventType, subjectId, actor, at, payloadJson, prevHash, hash);
    }

    public static byte[] Compute(long seq, string type, string subject, string actor,
        DateTimeOffset at, string payloadJson, byte[] prevHash)
    {
        var header = $"{seq}|{type}|{subject}|{actor}|{at.UtcDateTime:yyyy-MM-ddTHH:mm:ss.fffffffZ}|";
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        sha.AppendData(prevHash);
        sha.AppendData(Encoding.UTF8.GetBytes(header));
        sha.AppendData(Encoding.UTF8.GetBytes(payloadJson));
        return sha.GetHashAndReset();
    }

    // Returns the first broken sequence number, or null if the chain is intact.
    public static long? Verify(IEnumerable<AuditEvent> ordered, byte[] anchoredHeadHash, long anchoredSeq)
    {
        byte[] prev = new byte[32];
        long expected = 1;
        foreach (var e in ordered)
        {
            if (e.Seq != expected || !e.PrevHash.AsSpan().SequenceEqual(prev)) return e.Seq;
            var recomputed = Compute(e.Seq, e.EventType, e.SubjectId, e.Actor, e.RecordedAt, e.PayloadJson, e.PrevHash);
            if (!recomputed.AsSpan().SequenceEqual(e.Hash)) return e.Seq;
            if (e.Seq == anchoredSeq && !e.Hash.AsSpan().SequenceEqual(anchoredHeadHash)) return e.Seq;
            prev = e.Hash; expected++;
        }
        return null;
    }
}
```

The table is an append-only ledger table (shape only; check the current docs):

```sql
CREATE TABLE audit.AuditEvent
(
    Seq          BIGINT         NOT NULL PRIMARY KEY,
    EventType    VARCHAR(64)    NOT NULL,
    SubjectId    VARCHAR(64)    NOT NULL,
    Actor        VARCHAR(128)   NOT NULL,
    RecordedAt   DATETIME2(7)   NOT NULL,
    PayloadJson  NVARCHAR(MAX)  NOT NULL,
    PrevHash     BINARY(32)     NOT NULL,
    Hash         BINARY(32)     NOT NULL
)
WITH (LEDGER = ON (APPEND_ONLY = ON));
```

A writer appends with a single-writer lease per chain (or one chain per partition, such as per day), so sequence numbers don't race. Every five minutes an anchor job writes `{seq, hash}` of the head to **Azure confidential ledger** and stores the returned transaction ID; the receipt can be fetched later and given to an auditor. Automatic digest storage for the database itself is enabled to the same ACL instance. The SDK call shapes for ACL change between versions, so treat any snippet as shape only and check the current docs.

### 4. Immutable storage, as infrastructure

Shape only; check the current Bicep reference for property names:

```bicep
resource auditContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  name: '${storage.name}/default/audit-segments'
  properties: {
    immutableStorageWithVersioning: { enabled: true }
  }
}

resource worm 'Microsoft.Storage/storageAccounts/blobServices/containers/immutabilityPolicies@2023-05-01' = {
  name: 'default'
  parent: auditContainer
  properties: {
    immutabilityPeriodSinceCreationInDays: 2557   // about 7 years, ApexWealth's choice
    allowProtectedAppendWrites: false
  }
}
// Locking is a separate, deliberate step through a reviewed change, never in the same pipeline run.
```

### Production checklist

- [ ] No path from `Verifying` to `Verified` without every check result; vendor timeouts land in `ManualReview`.
- [ ] `CanMove` is the only gate for money movement, and it reads ledger totals for limits.
- [ ] Every alert has an owner, a due time and an escalation; queue age is on Damodar's daily dashboard.
- [ ] Rule and threshold changes ship with a replay report and MLRO approval in the change record.
- [ ] Case and SAR or STR data is readable only by the compliance role; support tools can't see that a case exists.
- [ ] Sanctions list age is a metric with an alert; validation rejects "0 changes" when the publisher shows an update; stale lists fail closed.
- [ ] Every list update triggers a delta re-screen of all customers and owners.
- [ ] Card entry is in hosted fields; the gateway rejects Luhn-valid 13–19 digit strings; log processors mask PANs; a scheduled scan pages on any PAN in logs.
- [ ] India card payments use CoFT tokens only.
- [ ] Audit events are in an append-only ledger table, hash-chained, anchored to Azure confidential ledger, and exported to a locked immutable container.
- [ ] Retention is configured per record type, and legal hold blocks lifecycle deletion.
- [ ] Every automated decision writes a decision record with input snapshots, rule set hash and model version.
- [ ] Ledger verification and chain verification run daily, and a failure is a security incident.

## War stories

> **War story: the loader that succeeded at doing nothing.** Finding 5 is the classic failure of batch jobs: success meant "the process exited 0", not "the list is current". The fix wasn't a better parser. It was a definition of success that included an outcome ("active list is younger than the SLA") and a system that stopped risky activity when the outcome wasn't met.

> **War story: a middleware ledger that didn't match the bank (public case).** After the banking-as-a-service middleware firm Synapse filed for bankruptcy in April 2024, its ledger did not reconcile with its partner banks' records. The trustee's early estimate was an $85M shortfall, and the CFPB's September 2025 stipulated judgment cites a $60–90M gap between bank-held funds and Synapse's ledger balances (sources below). The lesson for this chapter: when the partner bank asks whose money is whose, your records, and the evidence that they weren't altered, are the only answer customers have.

> **War story: the harmless edit.** The typo fix in finding 4 changed nothing that mattered, but nobody could answer the auditor's real question: "how many other rows changed, and how would you know?" Now the same edit is impossible through the database and detectable outside it. The engineer was the first to ask for their own `db_owner` to be removed.

## Interview corner

**Q: A vendor timeout during KYC. What should the system do?**
Route the case to manual review, never approve it. "Unknown" is a state. Retries are fine, but the account stays in a state that doesn't allow money movement, or allows only the lowest tier the partner bank has agreed to. More onboarding questions are in [Tier 1](#fin-interview-tier1).

**Q: Your AML queue has 6,400 alerts and one analyst. What do you do this week and this quarter?**
This week: risk-rank the queue so mule and rapid-movement alerts go first, merge alerts per customer into cases, and add temporary analyst capacity. This quarter: tune the two noisy rules using replay tests with MLRO sign-off, add a ranking model on top of rules, and put SLA clocks and escalation on every alert. Never bulk-close without review. See [Tier 2](#fin-interview-tier2).

**Q: How do you prove to an auditor that audit logs weren't changed?**
Append-only ledger tables with digests stored automatically in Azure confidential ledger, a hash chain across events with periodic anchors in ACL, and exports to locked immutable Blob Storage. Then demonstrate verification: run it, show it pass, tamper with a copy and show it fail. See [Tier 3](#fin-interview-tier3).

**Q: How would you design sanctions screening so a list update can't be missed?**
Hourly fetch, validation that expects change, atomic promotion of a list version, delta re-screen of the whole base, list age as an alerted metric, and fail closed for risky activity when the list is stale. Good-guy entries expire and are re-reviewed when the matching list entry changes.

## Key takeaways

- A partner bank's licence comes with its duties; your records are its evidence.
- KYC is a state machine with tiers. "Unknown" is a state, and money asks one function.
- Beneficial ownership is a graph: multiply percentages down every path.
- AML rules are the floor and models rank. Every alert has an owner and a clock, and nobody tips off the customer.
- Sanctions lists need a measured freshness SLA, a delta re-screen and a fail-closed switch.
- The cheapest PCI DSS scope is the one where your API never sees a PAN; in India, RBI CoFT makes that mandatory.
- Immutable (WORM) and tamper-evident are different properties; use locked immutable Blob, SQL ledger tables and Azure confidential ledger together.
- Retention is per record type, legal hold beats deletion, and every decision must be replayable from its record.
- The EU AMLA and AMLR are harmonising AML; the AMLR applies from 10 July 2027.

## Sources

- PCI Security Standards Council: PCI DSS v4.0.1 publication notice and the future-dated requirements post (blog.pcisecuritystandards.org).
- Reserve Bank of India: card-on-file tokenisation circulars (notifications 12159 and 12573) and the Authentication Mechanisms for Digital Payment Transactions Directions, 2025 (notification 12898).
- European Union: AMLA Regulation (EU) 2024/1620, AMLR (EU) 2024/1624 and Directive (EU) 2024/1640; AMLA's "About AMLA" page.
- Microsoft Learn: immutable storage for Azure Blob Storage overview; Azure confidential ledger overview; Azure Managed CCF overview (retirement); ledger overview and automatic digest storage for Azure SQL; Azure Managed Redis.
- Microsoft Service Trust Center: Cohasset Associates assessment for SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d).
- US Securities and Exchange Commission: Rule 17a-4; FinCEN for SAR guidance; FIU-IND for STR guidance.
- Consumer Financial Protection Bureau: Synapse Financial Technologies enforcement page and the September 2025 stipulated final judgment.
- Financial Action Task Force typology reports, in general terms, for structuring and money mule patterns.
