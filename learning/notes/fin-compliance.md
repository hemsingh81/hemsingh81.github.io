---
title: Chapter 3 · Risk, fraud, KYC, AML and regulatory guardrails
track: Finance Domain
date: 2026-12-02
summary: How a FinTech proves it knows its customers and watches their money, from KYC tiers, onboarding states and beneficial owners to AML monitoring, alert triage, SAR and STR filing, sanctions screening with fuzzy matching, velocity checks and fraud scores, PCI DSS v4.0.1 scope reduction, RBI card-on-file tokenisation, WORM audit logs on immutable Blob Storage, Azure confidential ledger and Azure SQL ledger, retention, explainable decisions and the EU AMLA, with C# for a KYC state machine, a rule engine and a hash-chained audit event.
---

Some emails are read twice before anybody moves. This one has a polite subject line, and the coffee next to it goes cold. After this chapter, you can build the checks on customers and their money into your software. And years later, you can still prove why each decision was made.

## Learning objectives

After reading this page, you'll be able to:

- Explain KYC, AML, sanctions screening and fraud checks
- Reduce PCI DSS scope so your API never sees a card number
- Design a KYC state machine that treats "unknown" as a real state
- Keep audit logs that nobody can quietly change
- Replay any decision from its stored record

## In short

Think of a busy members' club.

- A **doorman** checks each new member's identity before they get a card.
- A **floor manager** watches what members do inside. He notices the one who buys chips with cash and cashes out an hour later without playing.
- A **banned list** is pinned behind the bar. It must be updated the day it changes, not next month.
- The **bar staff** notice when one card buys 30 drinks in two minutes.
- A **CCTV recorder** writes to tape that nobody can rewind and record over, not even the owner.

A FinTech (a finance technology company) that moves money needs all five. They have proper names:

| Club role | Finance name | What it answers |
|---|---|---|
| Doorman | **KYC** (know your customer) and **KYB** (know your business) | Is this person or company who they say they are, and who really owns it? |
| Floor manager | **AML transaction monitoring** (anti-money laundering) | Does the money behave like money from a normal life or business? |
| Banned list | **Sanctions screening** | Does the law forbid us to deal with this person, company or country? |
| Bar staff | **Fraud controls**: velocity checks and risk scores | Is someone stealing from us or from the customer, right now? |
| CCTV tape | **WORM audit logs** (write once, read many) | Can we prove, years later, exactly what we knew and decided, and that nobody changed it? |

One engineering idea links them: **compliance (following the rules) is a set of state machines and append-only records, not a set of policies in a PDF.**

- A state machine is a fixed list of states and the allowed moves between them. An account cannot move money unless its KYC state allows it.
- An alert cannot disappear without a decision and a reason.
- If a sanctions list is older than its freshness target, the system **fails closed** (it blocks, it does not allow).
- Append-only means you only add records. Nobody can edit an audit row, because the storage does not allow it.

Key facts to remember (as of December 2026):

- **PCI DSS v4.0.1** is the only active version. Its **future-dated requirements became mandatory on 31 March 2025**.
- **Immutable Blob Storage** keeps data WORM for a set period or under a **legal hold**. A time-based policy must be **locked** to be compliant with SEC Rule 17a-4(f).
- **Azure SQL ledger** tables and **Azure confidential ledger** make tampering *evident*. Azure SQL can store its database digests automatically in immutable Blob Storage or in Azure confidential ledger.
- The EU's **AMLA** took up its powers on **1 July 2025**. The **AMLR** applies from **10 July 2027**, and direct supervision of selected firms starts in **2028**.
- In India, **RBI card-on-file tokenisation** means merchants may not store card numbers. The final purge deadline was **30 September 2022**.

This chapter is not legal advice. Some limits or deadlines below do not come from a primary (official) source. There the text says "check the current rules".

> 🔗 **Deep dive:** this chapter does not teach sign-in, tokens or threat modelling again.
>
> - Customer and staff sign-in is in [OAuth 2.0 and OIDC flows](#sec-oauth-flows).
> - Access to Azure services without stored secrets is in [Managed identities and Key Vault](#sec-managed-identity).
> - How to find threats before you build is in [Threat modelling with STRIDE](#sec-threat-modeling).
> - The interview answer on reducing PCI scope is [Q55 in the security Tier 3 bank](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope).

## Words you need

| Word | Simple meaning |
|---|---|
| FinTech | A company that uses software to offer money services |
| KYC | Know your customer: check who a person really is |
| KYB | Know your business: check a company and who owns it |
| AML | Anti-money laundering: stopping dirty money being made to look clean |
| Sanctions | Legal bans on dealing with certain people, companies or countries |
| Alert | A warning from a rule that a person must look at |
| False positive | A warning that turns out to be nothing |
| SAR / STR | A report about suspicious activity, sent to the authorities |
| PAN | The full card number |
| PCI DSS | The security rules for anyone who handles card data |
| Token | A stand-in value that replaces a card number |
| WORM | Write once, read many: data that nobody can change |
| Audit log | A record of who did what, when and why |
| Fail closed | When something is wrong, block instead of allow |

## The financial crisis

### Year 1, month 6, Monday 09:00: the letter

At 09:00 a new email arrives. Rekha reads the subject line twice: *"Third-Party Risk Review: Findings and Required Actions."* She scrolls to the summary table. She counts the word "High" three times.

She calls the CEO before she has finished her coffee. "We have ninety days," she says. "And they want to see evidence, not promises."

ApexWealth & Trade is six months old.

- Its wallet has **400,000** accounts in the US and India.
- US customers add money (top up) with cards and ACH (US bank transfers). Indian customers pay with UPI (India's instant payment system).
- ApexWealth does not have a banking licence.
- In the US, customer money sits in one shared (pooled) account at a **partner bank**. It is sometimes called a sponsor bank, in a "banking as a service" model.
- In India, UPI payments go through a partner bank that acts as the payment service provider.

ApexWealth writes the app and keeps the customer ledger (the record of money). The banks hold the money and the licences.

This has a price: **the partner bank's regulators hold the bank responsible for ApexWealth's controls.** So the US partner bank's third-party risk team runs a six-week audit.

On Monday morning, **Rekha** opens the findings letter. She is ApexWealth's head of compliance and its MLRO (money laundering reporting officer). The letter lists five findings. Three of them are rated "high".

```mermaid
timeline
  title Year 1, month 6, the audit week
  section Monday
    09.00 : Findings letter arrives with five findings
    10.30 : Rekha briefs Rajesh and Seema
    14.00 : Partner bank call, 90-day remediation plan required
  section Tuesday
    09.00 : You are asked to own the technical remediation
    16.00 : PAN found in four months of application logs
  section Wednesday
    11.00 : Sanctions loader found failing silently for 23 days
    15.00 : Full customer base re-screened against the current lists
  section Thursday
    10.00 : Alert backlog triage plan agreed with Prakash
  section Friday
    12.00 : Remediation plan sent, new onboarding capped at Tier 1
```

*The letter has five findings. In each one, the system did exactly what it was built to do.*

### The five findings

**Finding 1: 3% of accounts lack completed KYC.** Of 400,000 accounts, **12,000** never finished identity checks. Of those, **1,900** had moved money. Two things together caused this.

- A customer in "pending" state could top up to a small limit while the check ran. This was a product choice made on purpose.
- When the check vendor (outside company) did not answer in time, the retry code treated this **timeout** as "no bad result". It set the account to `Active`.

Nobody wrote "if the vendor times out, approve". The code just had no state for "we don't know yet".

**Finding 2: AML alerts sat unreviewed for weeks.** The monitoring rules had raised **6,400** open alerts. The oldest was **41 days** old. One analyst worked the list.

About 96% of closed alerts were false positives, so the analyst had learnt to skim. The list had no priority order. The partner bank asked a direct question: "Which of these 6,400 should have been a suspicious activity report, and when would you have known?"

```mermaid
pie title The 6,400 open alerts on audit day, by rule
  "Large single top-up over threshold" : 2900
  "Round-amount transfers" : 1400
  "New device and new payee" : 900
  "Many inbound payers in 24 hours" : 520
  "Rapid in and out within 48 hours" : 380
  "Near-threshold cash-like deposits" : 300
```

*"Many inbound payers" and "rapid in and out" are the two rules most likely to find real laundering. They made 900 of the 6,400 alerts. Those waited in the same first-in, first-out queue as everything else.*

**Finding 3: card numbers in the logs.** A developer on the top-up team wanted to find a card processor bug. They added request logging at `Debug` level (the most detailed level). Later, a configuration change set production logging to `Debug` for a week.

Nobody set it back. For **four months**, full card numbers (PANs, primary account numbers) went into Log Analytics (Azure's log store).

The scan found about **18,000** different PANs. The developer did a reasonable thing in a system that let a log line see raw card data at all. The real fault was that the API ever received a PAN.

That one finding pulled the **whole logging system into PCI DSS scope** (the parts an assessor must check). This meant Log Analytics, everyone who could read it, the export to storage, and every analyst laptop that had run a search.

**Finding 4: the audit table could be edited.** ApexWealth's `AuditLog` table was in the same Azure SQL database as the wallet. Support engineers had `db_owner` (full control) "for emergencies". The auditors found one row where a support engineer had fixed a typo in a manual override reason.

The edit did no harm. But it proved the point: **if one row can be edited, no row can be trusted.**

**Finding 5: a sanctions list update was never loaded.** A nightly job downloaded the sanctions lists and loaded them into the screening service. Twenty-three days before the audit, the list publisher changed the file layout.

The parser (the code that reads the file) read zero new records. It logged "loaded 0 changes" at `Information` level and reported success.

For 23 days, ApexWealth checked every new customer and payment against an old list. The re-check on Wednesday found no true match, so no banned payment had happened. That was luck, not control.

### Why "train people harder" is the wrong fix

The first idea in Monday's meeting was a policy memo: "Analysts must clear alerts within 10 days. Developers must not log card data. Support must not edit audit rows."

**Prakash**, the Chief Risk Officer, stopped it. "In every one of these, the system allowed the failure. If I can't point to the control that *prevents* it, I don't have a control. I have a hope."

**Rajesh**, the CEO, asks you for one picture of what changes. You draw the five findings next to the five guardrails (safety controls) that remove them.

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

*Each finding maps to a control that removes the failure. It does not just ask people to avoid it.*

**Seema**, the CFO, explains the cost. The partner bank can end the contract with ApexWealth with 90 days' notice. Every US customer's money sits at that bank.

So fixing these findings is not just a compliance project. The company's survival depends on it. Rekha manages the relationship with the regulator. You own the architecture that makes her answers true.

The rest of this chapter is about that architecture.

> **Mini-challenge:** finding 1 had two causes. The product let "pending" customers top up a little. And the worker turned a vendor timeout into `Active`. If you could undo only one, which would you pick?

<details><summary>Answer</summary>

The timeout path. A small limit for pending customers is a product choice. The partner bank can approve it and watch it. Turning "we don't know" into "approved" is a silent control failure. It gave unchecked customers full limits and nobody knew. Fix the state model first. Then agree the pending limit with the bank.

</details>

> **War story:** the most expensive part of finding 3 was the **scope**, not the fix. Once card data touches a system, an assessor treats it as in scope until you prove it is clean. Deleting the data and gathering evidence took six weeks. Keeping the PAN out of the API in month 1 would have taken two.

## How the business actually works

Behind every control stands a simple question. Who is this customer? Where does the money go? Does the law forbid us to deal with them? Is somebody stealing right now? And can we prove all of it later?

### Why a FinTech inherits a bank's duties

**In plain English:** ApexWealth has no banking licence, so it uses a bank's licence. The bank still answers to its regulator for everything done under that licence. So it passes the work, and the close checking, to ApexWealth.

By law, banks must know their customers, watch for money laundering, screen for sanctions and keep records. A FinTech may put its app in front of a bank's account. Those duties do not go away.

**Rajesh:** "We don't even have a licence. So why do we get a bank's homework?"

**Rekha:** "Because the contract **passes it on**. The bank is still responsible to its regulator. So it writes our controls into the programme agreement, and then it audits them."

**Rajesh:** "And if I don't like its rules?"

**Rekha:** "Then we look for another bank. And every account moves with us."

Think of a franchise. The brand (the bank's licence) belongs to the franchisor (the brand owner). You run the shop. If your shop sells something it should not, the franchisor loses its licence. So it inspects your kitchen.

But a shop owner can often change franchisors with a few months' notice and keep cooking. ApexWealth's customers' money sits **at** the bank. Changing banks means moving every account, by a deadline the bank sets.

This means three things for the architecture:

1. **Your records are the bank's evidence.** When the examiner asks the bank for every check run on customer 81,224, the bank asks you.
2. **Your ledger must reconcile to the bank's.** The pooled account holds the total; your ledger says who owns each slice ([Chapter 2](#fin-ledger)).
3. **The bank can switch you off.** Treat its risk team as a customer of your architecture. For example, it should get one customer's check history in minutes, not after three emails.

> **Boundary check:** the contract passes on the **work**, not the **liability** (legal responsibility). If ApexWealth's controls fail, the bank faces its regulator, and ApexWealth faces the bank. It also works the other way. The bank can set controls stricter than any law, and you must follow those too. Design to the contract, not only to the law.

**Edge cases and exceptions:**

- **Two partner banks, two rulebooks.** The US bank and the Indian bank each write their own rules. Keep limits, lists and retention (how long you keep data) as settings for each programme, not one global setting.
- **Your own licence later.** ApexWealth may become a registered money services business or a broker-dealer (as it does for trading in year 3). Then some duties apply to it directly. The controls stay. Who you report to changes.

### KYC: the door

**The everyday example:** airport check-in.

- The desk compares your face with your passport (verification).
- It asks where you are going and why (due diligence).
- The airline keeps watching the passenger list in case your name later appears on a no-fly list (ongoing monitoring).

But the airport checks you once per trip, and KYC never ends. A customer checked in month 1 can become high-risk in month 7.

**KYC** has four parts:

| Step | Plain English | Example evidence |
|---|---|---|
| **Identification** | Collect who they say they are | Name, date of birth, address, a government ID number |
| **Verification** | Check that it's true and that it's really them | Database match, ID document check, selfie with liveness |
| **Due diligence** (CDD) | Understand what they'll use the account for and how risky they are | Occupation, expected monthly volume, source of funds for higher tiers |
| **Ongoing monitoring** | Keep the picture current | Periodic refresh, re-screening, trigger reviews when behaviour changes |

Each country has its own rules on what to collect.

- In the US, a bank's customer identification programme expects at least name, date of birth, address and an identification number for people.
- In India, the RBI's KYC directions allow options such as Aadhaar-based e-KYC (online checks with India's national ID), video-based customer identification and officially valid documents.
- India's wallet rules separate **small or minimum-KYC** wallets from **full-KYC** wallets, with different limits.

Check the current rules for both before you set a limit. They change.

> **Boundary check:** KYC proves that a person exists and is who they say they are. It does not prove they are honest. It does not prove they are the one using the account today. A real person can rent out a checked account to a criminal (a mule account). A stolen phone can use it. That is why AML monitoring and fraud controls come after the door.

**Edge cases and exceptions:**

- **Synthetic identities (made-up people).** A real ID number with a made-up name and a new address can pass database checks. Liveness checks (proof that a live person is there) make this harder. So does comparing phone and device history. A group of accounts sharing one device is a strong warning.
- **Thin-file customers.** Students and new arrivals often do not appear in credit bureau databases. Offer a document-and-selfie route instead of rejecting them. Otherwise you lose good customers and learn nothing.
- **Documents that expire.** A passport valid at sign-up can expire in year 2. The `Active → Restricted` move for "expired document" is for this case. Ask for the new one before it happens.

#### KYC tiers: limits that grow with evidence

A **tier** links a level of evidence to a level of permission. It is like a gym. A day pass lets you use the treadmill. The climbing wall needs a signed form first.

ApexWealth's tiers (the limits are illustrative, agreed with the partner bank, not set by law):

| Tier | Evidence | US limits (illustrative) | India limits (illustrative) | Can do |
|---|---|---|---|---|
| **T0 · Registered** | Verified email and phone | $0 | ₹0 | Browse, link nothing |
| **T1 · Basic** | Name, DOB, address, ID number matched to a database; sanctions and PEP screen clear | $1,000 a month in, $500 a month out | Minimum-KYC wallet, with the regulator's limits | Top up, pay merchants |
| **T2 · Verified** | T1 plus ID document, selfie liveness, address check | $10,000 a month in and out | Full-KYC wallet | P2P transfers, bank withdrawals |
| **T3 · Enhanced** | T2 plus source of funds, occupation, EDD review | Set per customer | Set per customer | High volumes, later investing and trading |

A worked example. Customer A is at **T1**, with a $1,000 monthly limit for money coming in. On day 3 they top up **$700**. On day 9 they try **$400**. The check is:

| Item | Amount |
|---|---|
| Month-to-date inbound | $700.00 |
| Requested | $400.00 |
| Total if approved | $1,100.00 |
| T1 limit | $1,000.00 |
| Decision | **Decline** the top-up and offer the T2 upgrade, or allow $300.00 if the product supports partial top-ups |

This table hides two design points.

- The limit check must read **this month's incoming total from the ledger**, not from a counter that can become wrong.
- The "offer upgrade" path must start a **new KYC case**. Do not change the old one, so the T1 evidence stays as it was.

> **Boundary check:** a tier limit controls each account, not a group of accounts. One person with ten T1 accounts can move ten times the limit. Link accounts by device, card fingerprint and bank account. Then the limits apply per person, not only per account.

**Edge cases and exceptions:**

- **Calendar month or rolling 30 days?** With a calendar month, a customer can move $1,000 on the 31st and $1,000 on the 1st. Choose one with the partner bank, write it down, and test the edge day.
- **Refunds and reversals.** A merchant refund is money **in**. Decide if it counts towards the incoming limit. Most programmes do not count refunds of the customer's own spending. So link each refund to the first payment.

#### Onboarding states: "we don't know yet" is a state

**In plain English:** most systems have "yes" and "no". A KYC system also needs "not sure yet". For example, a check vendor that doesn't answer has told you nothing about the person. Money must not move while the answer is "not sure".

Finding 1 happened because the code had no state for "the vendor didn't answer". Every KYC system needs these states, and every money movement must check them:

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

*A vendor timeout goes to ManualReview (a person checks), never to Verified. Money moves only in Active, and only up to the tier's limits.*

These rules make the diagram safe:

- **Unknown is not good.** A timeout, a 500 error from the vendor or a missing field sends the case to `ManualReview`. No code can go from `Verifying` to `Verified` without every check result.
- **States are append-only facts.** Each change writes an event: who, when, why and which evidence. The system works out the current state from the events, so the history cannot be lost.
- **Money asks the state.** The payment service calls one function, `CanMove(customerId, direction, amount)`. It checks the state and the tier limits. No service reads a `status` column and decides by itself.
- **Refresh is a state, not a hidden effect of a timed job.** Higher-risk customers are checked again more often. When the date passes, the account goes to `RefreshDue`. It can have tighter limits until the new check is done.

Here is the normal, successful path with the vendors:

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

*Each check saves its raw result and its version to the case before the decision. So anyone can replay the decision later.*

**Edge cases and exceptions:**

- **Results arrive out of order.** The sanctions result can arrive after the ID result. The case stays in `Verifying` until **every** check sent has answered. If a deadline passes, it moves to `ManualReview`.
- **The vendor changes its answer.** Some vendors send a corrected result hours later. Treat it as a new check result on the same case, with its own event. Never edit the old one.

> **Mini-challenge:** the ID vendor returns `Pass`, and the sanctions screen returns `TimedOut`. Where does the case go, and can the customer top up?

<details><summary>Answer</summary>

`ManualReview`, because anything other than all-pass is not a pass. The customer cannot top up, because only `Active` lets money move. Retry the sanctions screen. If it returns `Pass`, an analyst can approve and record a reason. That record is what the auditor wanted in finding 1.

</details>

#### KYB: the business and the people behind it

**In plain English:** for a business customer, you check that the company is real. Then you follow the chain of owners upwards until you reach the real people who own or run it.

**The everyday example:** Russian dolls (dolls inside dolls). The company is the outer doll. Open it and you find a holding company (a company that owns other companies).

Open that and you find people. You are not finished until you reach a doll that does not open. But a business can sit inside several dolls at once. So you must follow every path and add them up.

A business cannot show a selfie. **KYB** checks the company and then finds the humans who own or control it. These humans are the **beneficial owners** (often called UBOs, ultimate beneficial owners).

Many countries use a **25% ownership** test. They also record at least one person with major **control**, such as a chief executive or a managing partner. The exact tests differ by country. The EU's new AMLR has its own rules. So check the current rules before you fix 25% in your code.

The hard part is **indirect** ownership (owning through another company). Here is a worked example for a made-up business customer, a coffee roaster:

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

*Multiply down every path. Indirect ownership is the percentages along the chain multiplied together.*

| Person | Path | Effective ownership | Beneficial owner at 25%? |
|---|---|---|---|
| Owner A | Direct | 40% | **Yes** |
| Owner B | 60% × 50% | 30% | **Yes** |
| Owner C | 60% × 50% | 30% | **Yes** |
| Managing director | Control, no shares | 0% | **Yes, as the control person** |

Now change one number. Say the holding company owned 40% and Owner A owned 60%. Then Owners B and C would each hold 20%, which is below 25%. They would still be screened for sanctions, because screening covers any connection. But they would not be recorded as beneficial owners.

So store the owners as a **graph with percentages** (dots joined by lines), not as a flat "owners" list. Calculate again whenever any line changes.

KYB also does these things:

- checks that the company is active in the official registry;
- records its **LEI** (a global company ID) if it has one ([Chapter 4](#fin-security-master) explains the LEI);
- runs every owner and control person through T2 KYC;
- screens everyone in the chain;
- checks again when ownership changes.

> **Boundary check:** the 25% test finds owners. It does not find **controllers** who own nothing, such as someone who directs the business through a side agreement. That is why you record the control person separately. A registry only shows what was filed, and that may be out of date. Treat it as evidence, not truth.

**Edge cases and exceptions:**

- **Circular ownership.** Company X owns part of Y, which owns part of X. A simple repeating search never ends. Remember which companies you have visited and limit the depth.
- **Trusts and nominees.** A trust has no shareholders. Record the people who set it up, manage it and benefit from it (settlors, trustees and beneficiaries), following the current rules. A nominee shareholder holds shares for someone else and hides the real owner. So ask who they act for.
- **Sanctions by ownership.** Under US OFAC guidance, a company may be owned 50% or more in total by blocked persons. It is then treated as blocked, even if it is not on the list. The same ownership graph answers that question. Check the current guidance.

> **Mini-challenge:** keep the coffee roaster's structure. But now Owner A also holds 20% of the holding company, and Owners B and C hold 40% each. Who is a beneficial owner at 25%?

<details><summary>Answer</summary>

- Owner A: 40% direct + 60% × 20% = **52%**, so yes.
- Owners B and C: 60% × 40% = **24%** each, so no. They are still screened.
- The managing director is still the control person.

One line in the graph changed, and two people left the register. That is why you calculate again after every change.

</details>

### AML: watching what the money does

KYC checks the person at the door. **AML monitoring** watches what the money does after that. A fully checked person can still launder money (make dirty money look clean).

People usually describe money laundering in three stages:

1. **Placement:** dirty money enters the system. For example, cash is deposited, or a card adds stolen money.
2. **Layering:** the money moves around to hide where it came from: between accounts, countries and products.
3. **Integration:** it comes out looking clean, as a withdrawal, an investment or a purchase.

A wallet is used mostly for **placement and layering**. It is fast. It moves money between people. It can connect to bank accounts in two countries. Launderers want exactly that.

**The everyday example:** a stolen car. First someone drives it away (placement). Then they repaint it, change the number plates and sell it twice (layering).

At last an honest buyer gets it, with papers that look fine (integration). A wallet is like the paint shop. Nobody steals the car there, but the trail is lost there.

> **Boundary check:** monitoring sees only the money that goes through ApexWealth. A launderer who uses five wallets shows you only a fifth of the pattern. So sharing information through the partner bank and the FIU (financial intelligence unit, the government team for these reports) matters. "No alert" never means "clean".

#### Typologies: the patterns you're looking for

A **typology** is a known pattern of laundering. These matter most for ApexWealth:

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

*Regulators, financial intelligence units and industry groups write typologies, and they change. Treat the list as a set of rules you keep working on.*

**Structuring** means splitting a large amount into smaller ones to stay under a reporting limit. In the US, banks report cash transactions over **$10,000**. So structuring there often looks like deposits of $9,000 to $9,900.

In the US, structuring is itself a crime, wherever the money came from. Check the current rules for the limit that applies to your products and country.

A worked example. Customer B has a T2 account. They make these top-ups from four different debit cards over three days.

| Day | Top-up | Running total |
|---|---|---|
| 1 | $9,500 | $9,500 |
| 1 | $9,400 | $18,900 |
| 2 | $9,700 | $28,600 |
| 3 | $9,600 | $38,200 |

No single top-up crosses the limit. But four amounts just under it, in three days, add up to $38,200. A rule that looks at single payments misses this. A rule that counts and adds **amounts near the limit over a moving time window** catches it.

**Mule accounts** receive money from many people and pass it on fast. In India, UPI mules often get many small payments from unrelated people (victims of a scam). They move the money out within hours. The warning signs are:

- a new account;
- many unrelated payers;
- a **pass-through ratio** (money out divided by money in) near 1, so almost everything that comes in goes out;
- a short **dwell time** (how long money stays).

A worked example over 48 hours for customer C in India:

| Measure | Value |
|---|---|
| Inbound UPI credits | 37 credits from 31 distinct payers |
| Total in | ₹2,46,500 |
| Total out | ₹2,41,000 to 2 accounts |
| Pass-through ratio | 2,41,000 ÷ 2,46,500 = **0.978** |
| Median dwell time | 2 hours 10 minutes |
| Account age | 19 days |

Each number alone is normal. Together they are a strong sign of a mule.

**Edge cases and exceptions:**

- **Innocent cases that look similar.** A gig worker (short-job worker) paid by dozens of customers has many payers, like a mule. The pass-through ratio and dwell time show the difference. A gig worker keeps the money and spends it locally.
- **Busy seasons.** Around Diwali and the wedding season in India, people send gifts. Each account gets many more payers. Compare with the customer's own history and the season, not one fixed national limit.
- **Structuring across accounts.** The four near-limit top-ups could go into four family members' accounts. A rule keyed only on the customer misses it. Key rules on shared devices and funding cards too.

> **Mini-challenge:** a 19-day-old account in Pune receives 40 UPI credits from 36 payers in 48 hours, ₹1,80,000 in total. Only ₹12,000 goes out. Mule?

<details><summary>Answer</summary>

Probably not. The pass-through ratio is 12,000 ÷ 1,80,000 = **0.067**, so the money is staying. With a wedding date on the calendar, this is gifting, not layering.

The payer count alone would have raised an alert. Using several signals together keeps the queue clean. If a rule fires, an analyst can still close it with a reason.

</details>

#### Rules vs models

There are two ways to turn signals into alerts.

- **Rules** are written out clearly: "alert if pass-through ratio ≥ 0.9 and inbound ≥ ₹1,00,000 from ≥ 10 payers in 48 hours."
- **Models** (machine learning) learn a score from past labelled cases: "this account's behaviour looks 0.87 like past confirmed mules."

| | Rules | Models |
|---|---|---|
| Explainable to an examiner | Yes, the rule is the explanation | Only with reason codes and documentation |
| Catches a new pattern | No, someone has to write the rule | Sometimes, if the pattern resembles past ones |
| False positives | Usually high | Usually lower, once tuned |
| Needs labelled data | No | Yes, and the labels are your past SARs and closures, which are scarce and biased |
| Governance | Rule change control and testing | Model risk management: validation, drift monitoring, periodic revalidation |
| Good first choice | Yes, at launch | After a year of good labels |

ApexWealth's answer is **both, each with a clear job**.

- Rules are the **floor** (the minimum). They capture known typologies and what regulators expect. A model never turns them off.
- A model **ranks** the alerts, so analysts work on the riskiest first. It can also raise its own alerts for patterns no rule covers.

This fixes the real problem in finding 2. The problem was not too many alerts. It was that they had no order.

**The everyday example:** a recipe and an experienced chef. The recipe (a rule) is written down, repeatable and easy to check. The chef (a model) notices a bad smell before any recipe mentions it.

A good kitchen uses both. It never lets the chef skip the allergy check because "it smelled fine". But a chef can tell you why. A model can only tell you through the reason codes you build into it.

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

*Two rules made 4,300 of the 6,400 alerts and caught little. Improving them first gave the analyst time for the important alerts.*

> **Watch out!** Changing a rule to get fewer false positives is a compliance decision, not an engineering one. Every limit change needs a written test and the MLRO's approval. For example: "we replayed 90 days; the new threshold would have missed 0 of 14 alerts that became SARs". Without this, the examiner will ask: "you raised the threshold the month your queue was full, didn't you?"

> **Boundary check:** a model trained on your past SARs learns what your analysts already caught, and it repeats what they missed. For example, if nobody ever reported a mule account, the model won't put mules at the top. It helps to rank. It does not find the unknown. Any model that affects decisions about customers needs checking (validation), watching for drift (slow change in quality) and documents an examiner can read.

#### Alert triage: a queue with clocks

A good alert queue works like a hospital emergency room, not a shop checkout. Staff sort patients by how serious they are. Each one has a clock. A long wait sends the case to someone more senior (escalation). This sorting is called triage.

| Level | Who | Job | Example clock (set in your policy) |
|---|---|---|---|
| **L1** | Analyst | Review the alert and collect the facts. Close it as a false positive with a reason, or escalate. | High-risk alerts within 2 business days |
| **L2** | Investigator | Open a case. Link related alerts and accounts. Write the story of what happened. | Recommendation within 10 business days |
| **MLRO** | Rekha | Decide whether to file a SAR or STR, restrict or exit the customer | Decision in time to meet the filing deadline |

The rules:

- every alert has an owner and a due time;
- **closing needs a reason code and a note**;
- related alerts on the same customer join into one case;
- old alerts escalate automatically.

Prakash sees queue size, age and missed deadlines (SLA breaches) every day.

**A worked example: clearing the 6,400 (illustrative numbers).** Say one L1 analyst can properly review 60 alerts a day.

| Plan | Alerts reviewed first | Days until the 900 riskiest are reviewed |
|---|---|---|
| First in, first out, one analyst | Oldest first, whatever the rule | Up to 6,400 ÷ 60 ≈ 107 days |
| Ranked queue, one analyst | "Many inbound payers" and "rapid in and out" first | 900 ÷ 60 = 15 days |
| Ranked queue, four analysts (three temporary) | Same | 900 ÷ 240 ≈ 4 days |

Ranking alone gets the dangerous alerts reviewed seven times sooner. Extra people make it four times faster again. In both plans, a human reads every alert before it is closed.

> **Boundary check:** deadline clocks show that you lack people. They do not fix it. If alerts arrive faster than analysts close them, every deadline is missed in the end. For example, with 100 new alerts a day and one analyst who closes 60, the list grows by 40 every day. Compare new alerts and closed alerts every week. Improve noisy rules (with a replay test and MLRO approval) before the list grows.

**Edge cases and exceptions:**

- **Joining alerts into a case.** The case clock starts when the **earliest** alert was found, not when the case is opened. Otherwise joining becomes a way to reset the clock.
- **The analyst is on leave.** Alerts given to an absent analyst keep getting older. Give them to someone else automatically.

#### SAR and STR filing

If the MLRO decides the activity is suspicious, the firm sends a report to its country's **financial intelligence unit** (FIU):

- In the **US**, it is a **SAR** (suspicious activity report) sent to **FinCEN** (the US financial crime agency). Banks generally have **30 calendar days** from first detection to file. There are some extensions when no suspect is identified. A FinTech usually passes information into its partner bank's SAR process. It files itself only if it is a registered money services business.
- In **India**, it is an **STR** (suspicious transaction report) sent to **FIU-IND**, under the PMLA rules (India's anti-money laundering law). The rules set a short deadline, counted in working days from when the firm is sure enough that the activity is suspicious.

Deadlines, limits and who files depend on your licence and your contracts. Check the current rules and your partner bank agreement.

One rule is almost the same everywhere: **no tipping off**. You must not tell the customer, or anyone who might tell them, that a report is being considered or has been sent. This affects engineering directly.

SAR and STR records, and the fact that a case exists, must be **hidden from customer support tools**. A support agent who sees "under SAR review" on screen can tip off the customer by accident.

**Edge cases and exceptions:**

- **"Why is my account restricted?"** Support needs a neutral, prepared answer. It must be true and say nothing about a case, such as "we're completing a routine review".
- **Data access requests.** A customer can ask for a copy of their data under privacy law. This does not automatically include SAR or STR material. Legal exceptions usually apply. Send these requests through compliance, and check the current rules with a lawyer.

> **Mini-challenge:** a support engineer proposes adding a `has_open_case` flag to the customer profile API, "so agents stop promising instant unfreezes". What's wrong with it?

<details><summary>Answer</summary>

It shows that a case exists to every system and person who can read the customer profile. That is exactly the tipping-off risk. The support tool should get only a neutral status ("restricted, routine review"). It should come from a service owned by compliance that shows nothing more.

</details>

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

*The clock starts when the activity is detected, not when someone opens the alert. That is why queue age is something regulators care about.*

### Sanctions screening: the banned list

**In plain English:** the law bans dealing with some people and companies. You must check everyone you deal with, and the other side of every payment. You must check everyone again when the list changes.

**Sanctions** are legal bans on dealing with named people, companies, ships or whole regions. Most AML rules look at what you knew. Sanctions in many countries are close to **strict liability** (you are guilty even if you did not know). That is why an old list is a high finding.

ApexWealth checks against the lists for its markets:

- the US Treasury's OFAC lists;
- the UN Security Council consolidated list;
- the lists that India enforces;
- the EU and UK lists, where the partner banks require them.

Which lists apply to you depends on your licences, your banks and your customers' countries. Check the current rules and your partner agreements.

You screen (check names against the lists) at three moments:

| Moment | What you screen | Why |
|---|---|---|
| **Onboarding** | The customer, and for businesses every owner and control person | Don't open the account |
| **Each payment** | The counterparty name, bank and country | Don't move the money |
| **Each list update** | The **whole customer base** against the changes | A customer who was clean yesterday may be listed today |

Finding 5 missed the third one. When a list changes, you check everyone again against the **delta** (the new and changed entries), not only new customers.

> **Boundary check:** name screening catches **listed** parties. It does not catch an unlisted company owned by listed people (see the ownership rule in the KYB part of [KYC: the door](#fin-compliance/h-kyc-the-door)). It does not catch payments to a banned **region** through an unlisted person. Those need ownership data and location checks, such as the country of the other party's bank.

#### Fuzzy name matching

Names are messy. One company can appear as "North Wind Marine Logistics Ltd", "NORTHWIND MARINE LOGISTIC LIMITED" or "North-Wind Marine Logistics". Exact matching misses all of these. **Fuzzy matching** first cleans both names into a standard form. Then it gives a score for how alike they are.

A worked example with a made-up listed company:

| Step | Listed entry | Payment counterparty |
|---|---|---|
| Raw | North-Wind Marine Logistics Ltd. | NORTHWIND MARINE LOGISTIC LIMITED |
| Upper-case, strip punctuation | NORTH WIND MARINE LOGISTICS LTD | NORTHWIND MARINE LOGISTIC LIMITED |
| Remove legal-form noise words (LTD, LIMITED, LLC, PVT) | NORTH WIND MARINE LOGISTICS | NORTHWIND MARINE LOGISTIC |
| Join split tokens that match a token on the other side | NORTHWIND MARINE LOGISTICS | NORTHWIND MARINE LOGISTIC |
| Simple stemming (drop trailing S) | NORTHWIND MARINE LOGISTIC | NORTHWIND MARINE LOGISTIC |
| Token-set score | **1.00** | |

Before cleaning, comparing letter by letter would score these well below a normal limit. After cleaning, they are the same. Real screening tools do more:

- **Edit-distance scores** (how many letter changes separate two words), such as Jaro-Winkler. These reward the same starting letters and forgive swapped letters ("LOGSITIC").
- **Phonetic keys**, which match names that sound alike.
- **Transliteration** (writing a name in another alphabet). One name in Devanagari, Arabic or Cyrillic can have several correct Latin spellings.
- **Secondary identifiers** (extra facts): date of birth, nationality, registration number, address. A strong name match with a different date of birth is usually a false positive.

You set a **threshold** (a score limit), for example 0.85 (illustrative). Above it, the payment waits and an analyst checks it. A **good-guy list** records false positives already reviewed, so the same customer is not held every day. For example: "customer 51,002 is not the listed person; different date of birth".

Each good-guy entry needs an **expiry date**. It must be **reviewed again when the matching list entry changes**. Otherwise it becomes a hole.

**Edge cases and exceptions:**

- **Very common names** give dozens of near-perfect matches a day. Extra facts do the real work. Without them, analysts are overloaded and start closing without thinking, as in finding 2.
- **Short names and single names** score high against too many entries. Some tools need a minimum word length or a second fact before a match counts.

> **Mini-challenge:** customer 51,002 is on the good-guy list against listed entry L-7781 because the dates of birth differ. Today's list update adds a second date of birth to L-7781 that matches the customer. What should happen?

<details><summary>Answer</summary>

The good-guy entry was tied to the **version** of L-7781 that was reviewed. So the change cancels it. The re-check of new entries raises a high-priority alert. Payments wait until an analyst reviews it again. A good-guy list keyed only on customer ID would have let them through.

</details>

> **Interview tip:** you may be asked "how do you reduce sanctions false positives?". Do not say "raise the threshold". Say "use secondary identifiers to discount matches. Keep a good-guy list tied to the list entry version. Measure the miss rate with seeded test names before and after any change."

#### List freshness: an SLA you can measure

The fix for finding 5 is a **freshness SLA** (a promise on how new the list must be), measured and enforced:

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

*The loader can fail. What matters is that a failure alerts a person. And an old list must stop risky activity, not quietly allow it.*

Three controls removed finding 5.

- **Validation expects change**: if the publisher's timestamp moved but we "loaded 0 changes", that is an error.
- **Freshness is a metric**: the system raises an alert on `active_list_age`, against an internal limit agreed with the MLRO and the partner bank.
- **Stale means closed**: Rajesh agreed that risky activity stops rather than runs without a current list.

> **Mini-challenge:** the publisher posts nothing for three days because nothing changed. Does "validation expects change" page someone?

<details><summary>Answer</summary>

No. The rule is "zero changes **after the publisher's timestamp moved** is an error". If the timestamp has not moved, zero changes is correct. The list is still fresh, because freshness measures when you last **checked** successfully, not when the list last changed. Mixing these up would wake the on-call engineer every quiet weekend.

</details>

### Screening big name lists without missing the deadline

A sanctions screening program compares the names in a payment with a list of banned names. It must also catch close spellings, which is called fuzzy matching. That comparison is costly. If each payment is compared with every entry, a list five times longer means about five times the work.

The danger is that nothing shows until the servers are nearly full. Then one list update pushes them over the edge. Payments wait in a queue, the queue grows faster than it empties, and they miss their cut-off.

**Candidate blocking** means a cheap first step that picks a few likely entries. Only those go to the expensive comparison. The cheap step uses keys made from the name, such as sound-alike codes, short letter groups or sorted name words. Use several keys, because a single key misses names with a typing error at the start. It's a little like using a book's index before you read a page.

The risk is serious: if the first step drops a true match, nobody compares it. So prove that it misses nothing you care about. Run the full comparison and the blocked one side by side on past payments and on made-up misspellings. Every hit from the full run must appear in the blocked run. Agree the method and the test results with your compliance team.

**How to see that it works.** Measure comparisons per payment, waiting time in the queue and p99 screening time (99 in 100 are faster). Load test with a much longer list than today's. Rerun the side-by-side test after every change to keys or lists. Don't simply raise the match threshold to save time, because that changes what you catch.

### Fraud: velocity checks and risk scores

**Fraud** and **AML** use similar signals, but they answer different questions:

| | Fraud | AML |
|---|---|---|
| Who's the bad actor? | Usually someone stealing from the customer or from you | Usually the customer, using you to move dirty money |
| When do you act? | **In milliseconds, before the money moves** | Usually after the fact, in hours or days |
| Who decides? | The risk engine, in real time | An analyst and the MLRO |
| The cost of a mistake | Chargebacks, losses, angry customers | Regulatory action, lost licence |

#### Velocity checks

**In plain English:** fraud usually happens fast and many times. Count how often something happens in a short time. Then you can catch it before the money is gone.

A **velocity check** (a speed check) counts or adds up events for one key over a time window. It is like the bar staff noticing the 30 drinks. Common keys and windows:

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
| 23:44 | P2P $480 to new payee | Customer's 90-day average daily outbound is $35 | Risk +250, total 650 → **step-up** |
| 23:44 | Step-up challenge fails | | **Decline**, freeze outbound, notify the customer by another channel |

> **Boundary check:** velocity rules catch careless and hurried criminals. A patient fraudster who waits a day between steps stays under every window. Use short windows together with longer records of normal behaviour. Accept that you will find some fraud only afterwards.

**Edge cases and exceptions:**

- **Shared devices.** A family using one tablet for three cards looks like card testing. After review, put known households on an allow list. Do not raise the limit for everyone.
- **The velocity store is down.** If Redis (a fast in-memory store) cannot answer, decide for each action. Block (fail closed) outgoing instant payments above a small amount. Allow (fail open) small incoming top-ups. Write this choice down. Do not let a timeout decide it.

> **Why Redis for the counters, and not Cosmos DB?** A velocity check must answer in milliseconds, before the money moves. Redis has counters and sorted sets for a window of minutes or hours. It says yes first and copies later, so it can lose the last seconds. For a counter that lives ten minutes, that's a small risk. Cosmos DB saves each write with several copies. **I'd change when** a lost count could let a large payment through. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

#### Scoring and decision bands

A **risk score** adds up evidence from rules, velocity counters and (later) a model into one number. Decision bands (score ranges) turn the number into an action:

| Score (illustrative, 0–1000) | Action |
|---|---|
| 0–299 | Approve |
| 300–699 | **Step-up**: one-time code, biometric, or 3-D Secure for cards |
| 700–899 | Decline and ask the customer to contact support |
| 900+ | Decline, freeze, open a fraud case |

Every score must have **reason codes**, such as "NEW_DEVICE", "NEW_PAYEE_5MIN" and "AMOUNT_13X_AVG". Reason codes help an analyst understand the decision. They help you answer a customer complaint. They also prove the model is not using something it should not (see [explainability](#fin-compliance/h-explainability-every-decision-can-be-replayed) below).

In India, the RBI's **Authentication Mechanisms for Digital Payment Transactions Directions, 2025** apply from **1 April 2026**. Every domestic digital payment needs two different authentication factors (proofs that it is you). For payments without the physical card, one must be dynamic (new each time).

SMS OTP is still allowed. A risk-based extra check must sit on top of this minimum, not replace it.

> **Mini-challenge:** customer D's three signals add up to 650. If the amount signal had been worth 300 instead of 250, what would the band table do, and is that what you want?

<details><summary>Answer</summary>

The total would be 700. That is in "Decline and ask the customer to contact support". A real customer with a new phone would be refused with no chance to prove who they are.

That is why you test the band limits on past data before release. Write down the trade-off between fraud caught and good customers blocked.

</details>

> **Aha!** Fraud and AML should share **one event stream and one feature store** (a shared store of signals), but keep **separate decision owners and queues**. Fraud signals often spot a mule account first (many new payers). AML analysis then confirms it (pass-through ratio). If the two teams cannot see each other's alerts on a customer, the launderer slips between them.

### Fraud models and card checks: measure before trusting

**Label delay and selection bias.** A fraud model learns from payments marked "fraud" or "honest". The mark often arrives weeks later, when a customer disputes a charge. So last month's data holds many frauds that still look honest, and any test on it misleads you. Test on older months where most disputes have arrived, and train only on data from before the test period. There's a second gap. Refused payments never happened, so you don't know whether they were really fraud. If you mark them all as fraud, the new model copies the old one's mistakes. Teams sometimes let a small random sample of doubtful, low-value payments through to learn the truth. That costs money and carries risk, so the risk team must approve it. Before the model decides anything, run it silently beside the old one and compare them again when the labels are in.

**Exemptions from card challenges.** Strong customer authentication is the extra proof, such as a code, that a buyer gives for some card payments. It reduces fraud but some buyers give up at that step. In the EU, the rules allow exemptions, such as for low-risk payments found by transaction risk analysis. It has conditions on amount and on the payment provider's fraud rate, and the card's bank can still demand a challenge. So you ask for an exemption; you don't get it by right. Score the risk quickly at checkout, ask only for payments that fit, and keep the reason for each request. Confirm the current conditions with your card payment provider and compliance team. To see that it works, watch the challenge rate, the completed-checkout rate and the fraud rate together. A better checkout with rising fraud is no success.

### PCI DSS scope reduction: never touch the card number

**The everyday example:** a jeweller's courier (delivery person) who never opens the box. If you never touch the diamonds, nobody can blame you for a missing one, and you do not need a safe. But you still hand over the box. So the hand-over point (the page that holds the card fields) must be protected too.

**PCI DSS** is the card industry's security standard. Its scope is every system that **stores, processes or transmits** cardholder data, plus every system that can affect their security. A smaller scope makes PCI much cheaper. For example, the card numbers in finding 3 pulled in every analyst laptop that had run a search. To make the scope smaller, make sure card numbers never reach your systems.

The facts for 2026:

- **v4.0.1** (published 11 June 2024) is the only active version; **v4.0 retired on 31 December 2024**.
- **51 of the 64 new requirements were future-dated** and became **mandatory on 31 March 2025**.
- PCI SSC (the body that owns the standard) gave guidance for merchants filling in **SAQ A** (a short self-check form). It named requirements **6.4.3** (scripts on payment pages), **11.6.1** (detecting changes to payment pages) and **12.3.1** (targeted risk analysis) as relevant examples. The rules for who can use SAQ A have changed since. So check the current SAQ before you assume which requirements apply to you.

The full method is in the security track's [Q55 answer](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope). In short:

- Put card entry in the payment processor's **hosted fields** (small frames served from the processor's website). The PAN then goes from the customer's browser straight to the processor.
- Your API receives only a **token**.
- The processor's **vault** (secure store) holds the PAN.

Your systems are then mostly outside the card data environment. The page that holds the frame still matters, because its scripts must be safe.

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

*The PAN takes one path, from the frame to the vault. Every ApexWealth box sees only a token, the last four digits and the card brand.*

The fixes for finding 3, in order:

1. **Stop card numbers coming in.** Move card entry to hosted fields. The top-up API no longer has a `cardNumber` field. The gateway rejects any request with a 13–19 digit string that passes the Luhn check (a test for a valid card number).
2. **Hide them at the source.** In every service, a log processor checks structured log fields for card number patterns plus a Luhn check. It masks (hides) them before they leave the process. This is a safety net, not the main control.
3. **Delete and prove.** Delete the affected Log Analytics data and exported copies with the service's data-purge feature. Check the current docs for how purge works and how long it takes. Keep the evidence.
4. **Detect.** A timed query searches new log data for strings that look like card numbers. It alerts the security team if one appears.

> **Boundary check:** hosted fields keep card numbers out of the **payment path**. They do nothing about other ways a card number can reach you. A customer may type it into support chat, attach a screenshot to a ticket, or say it on a recorded call. Those channels need their own masking and detection.

**Edge cases and exceptions:**

- **Free-text boxes.** Customers paste card numbers into "reason for payment" or chat boxes. Use the same Luhn-based masking on every free-text input, not only on logs.
- **Error messages from providers.** Some error replies repeat your request. Pass provider responses through the same masking. Otherwise the processor's error brings you into PCI scope.

> **Mini-challenge:** after the fix, the scheduled scan finds one PAN-shaped string in Log Analytics. It came from the support chat service. Which control failed, and which worked?

<details><summary>Answer</summary>

The masking in the chat service failed, or did not exist. Card entry moved to hosted fields, but chat was another way in. Detection worked, which is why it is step 4.

Treat it as an incident: delete the data, find the way in, add masking at the source, and scan every service that accepts free text.

</details>

### India: RBI card-on-file tokenisation

India went further than PCI DSS. The RBI (India's central bank) has **card-on-file tokenisation (CoFT)** rules. "Card-on-file" means a saved card.

**Only card issuers and card networks may store saved card data**. Merchants and payment aggregators (companies that collect payments for merchants) had to **delete stored card data**. The final deadline was **30 September 2022**, after several extensions from 1 January 2022.

What replaced stored cards:

- A **token** that works only for **one card at one merchant**. A token made for ApexWealth is useless anywhere else.
- **Token service providers** are the card networks or, where allowed, the card issuers.
- Since **20 December 2023**, the RBI also allows **issuer-level CoFT**, where the issuer tokenises directly.
- The customer must give explicit consent to tokenise, with additional authentication.

Merchants often keep the last four digits and the issuer's name, so customers can recognise saved cards. Check the current RBI circulars (official notices) for exactly what you may keep.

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

*The design that reduces PCI DSS scope in the US is almost the same as the design RBI CoFT requires in India. Build it once.*

**Edge cases and exceptions:**

- **The customer says no to a token.** They can still pay, but must type the card each time (a guest checkout). Never store the card yourself "just for this customer".
- **The card is replaced or expires.** In most cases the network or issuer updates the token. If a payment with an old token fails, ask the customer to add the card again. Do not just retry.

### WORM audit logs: the tape nobody can rewind

**In plain English:** a trustworthy audit trail needs two things. First, storage that lets nobody change a record. Second, a way for an outsider to check that nothing was changed.

Finding 4 asked: "can you prove nobody changed this record?" That question contains two different properties:

| Property | Meaning | Analogy |
|---|---|---|
| **Immutable** (WORM) | The storage refuses to change or delete the record until a date | A bound book written in ink, kept in a safe with a time lock |
| **Tamper-evident** | Any change, even by someone who bypasses the storage, is detectable | Numbered pages, each page signed with a fingerprint of the previous one |

You want both. Immutability stops the support engineer from editing the row. Tamper-evidence (any change shows) lets an auditor *check* that no row was edited, added or removed, without having to trust you.

#### Immutable Blob Storage

Azure **immutable storage for Blob Storage** (Blob Storage is Azure's file store) gives you WORM with two policy types:

- **Time-based retention.** Data stays WORM for a set period, from **1 to 146,000 days**. A policy starts **unlocked**, which is for **testing only**. Once **locked**, you can **extend it but not shorten or delete it**. A container-level policy (a container is a folder of files) allows **at most 5 extensions**. A policy **must be locked** to meet **SEC 17a-4(f)** (a US record-keeping rule).
- **Legal hold.** Data stays WORM **until someone clears the hold**. Use it when you do not know how long to keep the data, for example during a court case or an investigation. Container-level holds need **tags** that name the reason.

Policies apply at **container level** or **version level**. Version-level WORM needs **blob versioning** (keeping old versions) turned on.

**Cohasset Associates** (an outside assessor) checked Azure immutable storage against **SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d)**. The report is in the Microsoft Service Trust Center. Read it carefully.

It says the **storage** can meet the storage rules when you set it up correctly. Rule 17a-4 also requires more than storage, such as indexing, access for regulators and third-party arrangements. Your firm must do those. Check the current rule text with a lawyer.

Does SEC 17a-4 even apply to ApexWealth? Not in year 1. It applies to **broker-dealers** (firms that buy and sell investments for others).

ApexWealth becomes one only in year 3, when it starts trading ([Chapter 7](#fin-trading-anatomy)). In year 1, the reasons are the partner bank's contract and the record rules for KYC and transactions. You still build on locked WORM now.

Moving seven years of audit history later is much harder than choosing the right container today.

> **Watch out!** A locked retention policy **cannot be shortened or deleted**, even by Microsoft support. You also cannot delete the storage account while it holds protected data. If you lock a 10-year policy on a container of test data, you pay to store that test data for 10 years. Test with unlocked policies on a separate container. Lock only through a reviewed infrastructure change.

**Edge cases and exceptions:**

- **Extend, never shorten.** The partner bank may later ask for 10 years instead of 7. Then extend the locked policy (this uses one of the five extensions). If it asks for 5, you cannot shorten. The data stays until its 7 years end.
- **Legal hold and time-based together.** A file under both stays WORM until **both** release it. Removing the hold early does not free data whose retention period has not ended.
- **Append blobs** (files you can only add to). `allowProtectedAppendWrites` lets you add new blocks to a protected append blob. It suits a file still being written. Turn it off for finished files so they are fully sealed.

#### Hash chains: making tampering evident

Immutable storage stops changes through the storage API. A **hash chain** catches everything else. For example, someone copies the data, edits it and puts it back.

**The everyday example:** wax seals on a bundle of letters. Each seal also covers the edge of the letter before. Open one letter, and the seal on the next one breaks too. The anchor is a photo of the last seal, kept by a lawyer across town.

A **hash** is a short fingerprint calculated from data. Each audit event stores the **hash of the previous event**. Change one event and its hash changes.

That breaks the link from the next event, and every one after it. An attacker could calculate the whole chain again. To stop this, you regularly **anchor** (save a copy of) the latest hash where they cannot reach it. Azure confidential ledger is that place.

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

*Editing event 1042 changes its hash, so event 1043's "prev hash" no longer matches. Even if someone recalculates the chain to hide it, it will not match the anchor in the confidential ledger.*

> **Boundary check:** a hash chain proves that what you have is what was written. It does not prove that what was written was true. For example, if an analyst types a wrong birthday, the chain keeps the wrong birthday safe for years. It also only protects events **up to the last anchor**. Anything written in the five minutes since can still be changed without anyone seeing. Use a shorter anchor interval for the most important records.

**Edge cases and exceptions:**

- **The end is deleted.** Remove events 1043 and 1044 and the rest of the chain still links correctly. Only the anchor ("the head was 1044") shows it. So the check must confirm that the chain **reaches** the anchored number, as the [`Verify` method](#fin-compliance/h-3-a-hash-chained-audit-event) below does.
- **Two writers.** If two processes add at the same time, both read event 1044 as the previous one, and the chain splits in two. Give one writer at a time a lock (a lease) for each chain, or use one chain per partition (slice of data).
- **The standard format changes.** A library upgrade may reorder properties, or a local date format may differ. Then every recalculated hash changes. Fix the format and test it against stored events in CI (the automatic build checks).

> **Mini-challenge:** someone with database access deletes events 1043 and 1044 and nothing else. The anchor in the confidential ledger says head 1044. What does verification report?

<details><summary>Answer</summary>

Events 1 to 1042 still link correctly, so a check that only follows the links passes. The check that the chain reaches the anchored head fails. `Verify` returns 1043, the first missing number.

The events also sit in an append-only ledger table, so the deletion would be blocked or show up as a digest mismatch. This is a second layer of safety.

</details>

#### Azure confidential ledger and Azure SQL ledger

These two services have similar names but do different jobs.

**Azure confidential ledger** (ACL) is a managed (Microsoft runs it), **append-only, tamper-evident** store.

- It runs only inside secure hardware (trusted execution environments, AMD SEV-SNP) on the **Confidential Consortium Framework**.
- It uses three or more nodes (servers) that agree with each other (consensus).
- Every write gets a **Merkle-tree receipt** (a proof built from hashes) that another party can check.
- Ledgers are **private** (encrypted) or **public** (plain text). The default is public, and you **cannot change the type later**.
- Users sign in with Entra ID or certificates.
- Records can be grouped by **collection ID**.
- Deleting a ledger is a **hard delete** (gone for good).
- Microsoft Learn now describes ACL as a workload of "Confidential Computing Ledger".
- The older **Azure Managed CCF** service **retired on 22 November 2024**, and Microsoft told customers to use ACL. So do not design on Managed CCF.

**Azure SQL Database ledger** adds tamper-evidence to normal database tables:

- **Updatable ledger tables** allow UPDATE and DELETE, and keep every prior version in a history table.
- **Append-only ledger tables** allow only INSERT.
- The database turns transactions into hashed blocks. The hash of the latest block is the **database digest**. **Automatic digest storage** writes digests to immutable Blob Storage (container `sqldbledgerdigests`) or to Azure confidential ledger.
- **Verification** calculates the hashes again and compares them with the stored digests. Any difference makes it fail.

| Need | Use | Why |
|---|---|---|
| Audit events you query with SQL, joined to cases | **Azure SQL append-only ledger table** | Relational queries, plus tamper-evidence through digests |
| A small, important record that another party must check without trusting you | **Azure confidential ledger** | Receipts, secure hardware (TEEs), consensus. You can give an auditor a receipt. |
| Long-term WORM archive for 5 to 10 years | **Immutable Blob Storage, locked** | Cheap, assessed for SEC 17a-4(f), works with automatic lifecycle rules |
| The money ledger itself | Covered in [Chapter 2](#fin-ledger) | Double-entry rules matter more than the storage |

ApexWealth uses all three:

- audit events go into an **append-only ledger table**;
- SQL digests go **automatically to ACL**;
- the latest hash of the chain is **anchored in ACL** every five minutes;
- hourly files are copied to a **locked immutable container** for long-term keeping.

> **Boundary check:** tamper-**evident** is not tamper-**proof**. A determined administrator may still damage or delete data. But they cannot hide it from a check against digests stored elsewhere. So the check must run on a schedule, and a failure must alert a person. Otherwise nobody reads the evidence.

### Data retention: keep what the law needs, and no more

**In plain English:** you must keep some records for years. You must delete others as soon as you can. You must never keep a few at all. Each record type has its own clock.

**The everyday example:** a hospital records room. The law says patient notes stay for a long, fixed time. The visitor book is shredded every month.

Some things, like a patient's bank PIN, should never have been written down. But a hospital keeps paper in one room. Your data is in databases, logs, backups and analytics copies. Each copy needs the same clock.

Retention (how long you keep data) has rules in both directions:

- regulators require you to **keep** KYC and transaction records for years;
- privacy law requires you to **not keep** personal data longer than needed;
- card rules require you to **never keep** some data at all.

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

*Retention is set for each record type. The clock often starts when the account closes, not when it opens. "Delete the customer" is really several jobs on different dates.*

A customer may ask to be forgotten. The legal duty to keep AML records usually wins for those records. You delete or anonymise (remove the name from) everything else.

India's **Digital Personal Data Protection Act, 2023** and its rules affect this, and so does GDPR for any EU customers. Check the current rules with a lawyer. Two techniques make this practical:

- **Crypto-shredding** (deleting the key) for data you may delete. Encrypt each customer's optional personal data with their own key in Key Vault or Managed HSM (secure key stores). Delete the key, and the data cannot be read anywhere, including in backups.
- **Legal hold beats deletion.** A case or court action may be open. Then the legal hold tag on the container stops the automatic clean-up from deleting anything until the hold is cleared.

**Edge cases and exceptions:**

- **Backups.** A deleted record stays in last month's backup. Crypto-shredding solves this for optional data. For the rest, write down how long backups are kept, so "deleted" has an honest end date.
- **Analytics copies.** Data copied to a data warehouse or a Log Analytics workspace needs the same retention as its source. Label copies with the source record type, so cleanup jobs can find them.

> **Mini-challenge:** the customer in the retention chart closes their account in year 3, month 6, and asks for everything to be deleted. What goes now, and what stays?

<details><summary>Answer</summary>

The marketing profile is deleted now. Debug logs disappear within 30 days. KYC evidence and transaction records stay until 5 years after closure, and audit events until 7 years.

If an AML case or a legal hold is open, those records stay until the hold is cleared, even past their date. The customer gets an answer that explains what stays, what goes and why.

</details>

> 🔗 **Deep dive:** privacy-by-design questions (lawful basis, DPIAs) are in [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions). Deleting personal data from an event log you can only add to is in [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world).

### Privacy traps: restored backups and hashed emails

**Replaying deletion requests after a restore.** A backup is a picture of the past. Restore it, and people you deleted last week come back, with their email settings and all. The database can't remember a deletion that happened after the picture was taken. So keep a small ledger of deletion requests outside that database and its backups' timeline: an internal customer ID and a date, no more. Add one step to the restore runbook. After the data is back, and before jobs or users start, replay the ledger and delete those records again. Do the same for copies in search indexes and reports. Test it in every restore drill by deleting a test customer, restoring an older backup and checking that they stay gone. Backups also need a fixed lifetime, so old data does disappear.

**Hashed data is still personal data.** A hash turns a value into a fixed code that can't simply be turned back. But anyone with a list of likely email addresses can hash each one and compare. The same hash in two tables also links one person's records. This is pseudonymised data: the name is hidden, but the person can still be picked out with extra information. Privacy laws such as the GDPR still treat it as personal data. A keyed hash, with the secret kept away from analysts, is much harder to guess. Better still, give analysts only what the question needs, such as totals by region and month, and hide very small groups. Remember that birth date and postcode together can identify someone. Ask your privacy officer before you call any table anonymous.

### Explainability: every decision can be replayed

Six months after a decision, someone will ask why.

- An examiner asks why a $38,200 structuring pattern did not raise an alert.
- A customer asks why their payment was held.
- A partner bank asks why an account was approved at T2.

"The system decided" is not an answer.

A **decision record** answers it. Every decision that affects money or a customer, by a machine or a human, writes one:

```json
{
  "decisionId": "dec_01JZ7Q3M9K",
  "type": "PaymentRisk",
  "subject": { "customerId": "cus_81224", "paymentId": "pay_7734120" },
  "occurredAt": "2026-06-14T23:44:07.118Z",
  "inputs": { "amountMinor": 48000, "currency": "USD", "deviceAgeDays": 0, "payeeAgeMinutes": 1 },
  "ruleSet": { "id": "fraud-core", "version": "2026.06.02", "hash": "sha256:4be1..." },
  "model": { "id": "ato-score", "version": "3.4.0" },
  "score": 650,
  "reasons": ["NEW_DEVICE", "NEW_PAYEE_5MIN", "AMOUNT_13X_AVG"],
  "outcome": "StepUp",
  "actor": "system",
  "override": null
}
```

**The everyday example:** video replay in cricket. The third umpire (the video referee) does not ask the bowler what happened. They replay the exact frames from the moment of the decision. A decision record is those frames.

- **Save a copy of the inputs**, not only IDs, because the customer's 90-day average changes tomorrow.
- **Record the exact versions** of rules and models with a hash.
- Record **reason codes**, biggest reason first.
- Treat **human overrides** as decisions with a person and a reason.
- Store all of it as **audit events**.

**Edge cases and exceptions:**

- **The model has been retired.** To replay a June decision in December, you need the June model. Keep old model files and their hashes as long as you keep their decisions.
- **Input data was corrected later.** The saved copy shows what the system **knew** then. That is the right answer to "why did you decide that?". Record the correction as a new event. Never rewrite the saved copy.

> **Mini-challenge:** in December, customer D complains that their June payment was blocked "for no reason". What can you show them from the decision record above, and what must you not show?

<details><summary>Answer</summary>

You can explain the decision in plain words from the reason codes: a new device, a payee added minutes earlier, and an amount far above their usual spending. This led to an extra check that they did not pass.

Do not show internal scores, limits or model details, because a fraudster could learn where the line is. Say nothing about any AML case.

</details>

When models make or support decisions about people, you need more than the record. You need validation, bias testing (checking for unfair results), drift monitoring and human oversight. The company-wide version is in [Human oversight: in, on or out of the loop](#ea-data-ai/h-human-oversight-in-on-or-out-of-the-loop).

The EU AI Act dates are in [The EU AI Act timeline, with the hedge](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge).

### The EU AMLA: one rulebook and a new supervisor

**Seema:** "We work in the US and India. Why is there a page about Europe in my folder?"

**Rekha:** "Because our partner banks compare our controls with the EU rules. And with our first EU customer, the EU rules apply to us directly."

The EU's AML package was published in the Official Journal (the EU's law gazette) on **19 June 2024**, in three parts:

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

*The direction is clear: one rulebook instead of 27 national versions, and one central supervisor for the largest firms that work across borders.*

> **Boundary check:** one rulebook does not mean one regulator for everyone. National bodies still supervise most firms. Only selected large cross-border firms move under AMLA's direct supervision. National FIUs and their report formats stay.

For an architect, the AMLR means **one KYC design for every EU country** instead of 27 versions. For example, a customer in Lisbon and a customer in Vienna can go through the same KYC states. Details such as ownership limits are in the AMLR and in technical standards still being written. So check the current text. Secondary sources say direct supervision starts from 1 January 2028.

## Boundaries, compliance and anti-patterns

These are the rules that don't bend, and the choices you still have. You also see where the legal limits are.

> [!IMPORTANT]
> A KYC check that times out is not a pass. Send the case to manual review, and don't let money move.

### Hard domain rules

1. **Unknown is never approved.** A timeout, an error or a missing result goes to manual review.
2. **Money asks one function.** `CanMove` checks KYC state, tier limits, restrictions and sanctions status. No service decides from a status column.
3. **Limits read the ledger**, not a counter that can become wrong.
4. **Every alert has an owner, a clock and a closing reason.** Nothing gets old without anyone noticing.
5. **Rules are the floor; models rank.** A model never turns a typology rule off.
6. **Limit changes need a replay test and MLRO approval.**
7. **No tipping off.** Only the compliance role can see that a case, SAR or STR exists.
8. **Re-check all customers on every list change**, against the delta.
9. **An old list fails closed** for sign-up and cross-border payments.
10. **The PAN never reaches your API.** Hosted fields go in, tokens come out.
11. **Audit events are append-only, hash-chained and anchored** outside the database.
12. **Locked WORM only through reviewed infrastructure changes.**
13. **Retention is per record type**, and legal hold beats automatic deletion.
14. **Every decision writes a decision record** with copies of inputs, versions and reasons.
15. **Compliance staff can read evidence; nobody can edit it.** Admin rights on the database do not give admin rights on the audit trail.

> **Mini-challenge:** which hard rule does each break? (a) The KYC worker sets `Active` when the ID vendor returns HTTP 500. (b) A product manager raises the "large single top-up" limit to clear the backlog. (c) The sanctions job reports success after loading zero changes from a new file.

<details><summary>Answer</summary>

(a) Rule 1: unknown is never approved. (b) Rule 6: limit changes need a replay test and MLRO approval. (c) Rule 9: an old list fails closed, using the check that expects a change.

</details>

### When to use which architecture

**Amit:** "The vendor was the one who didn't answer. Shouldn't we build the identity check ourselves?"

"No, buying that part was right," you say. "Reading a passport is their job. What to do when they're silent is ours. So we build the states around them."

"And if we're not sure about the other rows?" Amit asks. Then read the reason, not the product name. It says how fast you must know, and who must believe you.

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

*An SQL ledger table plus digests stored in ACL moves you up and to the right. A plain audit table, which ApexWealth had, is at the bottom right.*

### Regulatory and risk boundaries

**Rajesh:** "Can't we take the stricter rule in every row and use it for both countries?"

**Rekha:** "For card numbers, yes. We store none, and both sides are happy. For the reports, no. Who files, and where, depends on the country and on our licence there."

| Area | US | India | EU, for reference |
|---|---|---|---|
| Who files suspicious reports | Usually the partner bank, fed by you; or you, if you're a registered MSB | Reporting entity to FIU-IND, under PMLA rules | Obliged entity to the national FIU; AMLR from 10 July 2027 |
| Card data | PCI DSS v4.0.1 by contract with the card networks | PCI DSS plus **RBI CoFT**: no merchant storage since 30 Sep 2022 | PCI DSS |
| Authentication | Risk-based, network rules | **Two factors, one dynamic for non-card-present**, from 1 Apr 2026 | Strong customer authentication under PSD2 |
| Records | Bank programme rules; SEC 17a-4 once a broker-dealer | PMLA record-keeping | AMLR record-keeping |

Say three things aloud in design reviews:

- **This is not legal advice.** Rekha and the lawyers set the real numbers.
- **A vendor's certificates cover the vendor**, not your settings.
- **The RBI expects Indian payment data to stay in India** (localisation). So check the current rules before you copy it to another region for [BCDR](#az-bcdr) (disaster recovery).

## Data model and state machine

One day somebody points at a single decision and asks: why? On that day it's too late to start collecting.

**In plain English:** every decision has a row. Every row says which evidence and which version produced it. Nothing important is overwritten.

The core tables (Azure SQL Database; types shortened):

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

*KYC state is worked out from KYC_EVENT. The CUSTOMER columns are a saved copy for fast reading. AUDIT_EVENT is an append-only ledger table.*

The life cycle of an AML alert and case:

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

*You cannot go from Open to closed without InReview, and you cannot reach Filed without an MLRO decision.*

When compliance restricts an account, money is moved to another bucket, not deleted. A **compliance hold** is a ledger transfer between two liability accounts (accounts showing money you owe). The customer's total does not change, but the money they can spend goes down ([Chapter 2](#fin-ledger) has the entry rules):

| Entry | Account | Debit | Credit |
|---|---|---|---|
| Hold placed | Customer wallet liability · cus_81224 · available | $2,350.00 | |
| | Customer wallet liability · cus_81224 · compliance hold | | $2,350.00 |
| Hold released after review | Customer wallet liability · cus_81224 · compliance hold | $2,350.00 | |
| | Customer wallet liability · cus_81224 · available | | $2,350.00 |

> **Mini-challenge:** after the hold is placed, the customer's app shows a balance. Which number should it show, and what does the ledger's trial balance say?

<details><summary>Answer</summary>

The app shows the **available** balance, which is $2,350.00 lower. It may show the held amount as "under review" without saying why. The trial balance (the check that debits equal credits) is unchanged. One liability account went down and another went up by the same $2,350.00. So ApexWealth still owes the customer the full amount.

</details>

## C# and Azure implementation

Look at the two dotted lines that leave the database. They are the reason why an auditor doesn't have to trust ApexWealth's own word.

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

*Every service reaches data with a managed identity (a login Azure manages), as in [Chapter 4 of the security track](#sec-managed-identity). No connection string contains a password.*

### 1. The KYC state machine

The state machine is a **pure function**. It takes the current state and a command. It returns the new state and the events, or a refusal. It has no I/O (reading or writing), no clock and no randomness. So it is easy to test and replay.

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


> **Boundary check:** the example covers sign-up and restriction only. `Active → RefreshDue`, `Restricted → Active` and `InfoRequested` work the same way and are left out to keep it short. A real state machine needs every arrow in the diagram, each with a test.
The handler around the state machine makes it **idempotent**. The `CommandId` is the primary key of the event row, so a repeated command adds nothing new.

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

> **Watch out!** Serializable isolation (the strictest database locking level) on one case row is fine at KYC volumes. Do not copy it to a busy wallet balance. The ledger chapter uses other techniques. Isolation levels and their costs are in [Concurrency](#db-concurrency).

### 2. A rule-engine sketch

Rules are **data plus a small, versioned function**. The engine checks every rule against a set of totals calculated in advance, and returns the hits with reasons. It is deterministic: the same input and rule set always give the same result.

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
            ? new RuleHit(Id, Version, 400, string.Create(CultureInfo.InvariantCulture,
                $"PASS_THROUGH_{ratio:0.000}_PAYERS_{c.DistinctPayersIn48h}"))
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
    // Records print their numbers in the current culture ("0,5" vs "0.5"),
    // so pin the invariant culture while hashing or two servers disagree.
    public string Hash
    {
        get
        {
            var saved = System.Globalization.CultureInfo.CurrentCulture;
            System.Globalization.CultureInfo.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
            try
            {
                return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
                    string.Join('|', Rules.Select(r => $"{r.Id}:{r.Version}:{r}")))));
            }
            finally { System.Globalization.CultureInfo.CurrentCulture = saved; }
        }
    }

    public (int Score, IReadOnlyList<RuleHit> Hits) Evaluate(TxnContext c)
    {
        var hits = Rules.Select(r => r.Evaluate(c)).OfType<RuleHit>()
            .OrderByDescending(h => h.Score).ThenBy(h => h.RuleId, StringComparer.Ordinal).ToList();
        return (Math.Min(1000, hits.Sum(h => h.Score)), hits);
    }
}
```

**Edge cases and exceptions:**

- **Culture (country number formats).** Build reason codes and hashes with the invariant culture (a fixed format). Some server settings write decimals with a comma. Then `PASS_THROUGH_0.978` becomes `PASS_THROUGH_0,978`, and replays disagree. The `string.Create(CultureInfo.InvariantCulture, ...)` call above prevents this.
- **Rule settings are in the hash.** The rule set hash includes each rule's parameters. So changing a limit changes the hash, even if the code did not change. That is the purpose: the decision record fixes both the logic **and** the settings.

With customer C's numbers (₹2,46,500 in, ₹2,41,000 out, 31 payers, 19-day-old account) and `new PassThroughRule(0.9m, 10_000_000, 10)` (₹1,00,000 in paise), the rule fires with reason `PASS_THROUGH_0.978_PAYERS_31`.

The totals for short windows come from **Azure Managed Redis**. Each key has a sorted set of event IDs, ordered by time. `ZREMRANGEBYSCORE` removes entries outside the window and `ZCARD` counts the rest. This is only the outline. Check the current client docs:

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

Each event is written in a **canonical** (one fixed standard) form: fixed property order, no spaces, UTC times, money in the smallest units. Then it is hashed together with the previous hash. The chain is written to an **append-only ledger table**, so the database's own digests protect it too.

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
        // Invariant culture: a culture-specific time separator would change the hash on another machine.
        var header = string.Create(CultureInfo.InvariantCulture,
            $"{seq}|{type}|{subject}|{actor}|{at.UtcDateTime:yyyy-MM-ddTHH:mm:ss.fffffffZ}|");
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
        // A chain that stops before the anchored head has lost its tail.
        return expected <= anchoredSeq ? expected : null;
    }
}
```

The last line is the important one: it forbids UPDATE and DELETE (outline only; check the current docs):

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

One writer at a time holds a lease for each chain (or there is one chain per partition, such as per day), so sequence numbers do not clash. Every five minutes, an anchor job writes `{seq, hash}` of the latest event to **Azure confidential ledger**.

It saves the returned transaction ID. Later you can fetch the receipt and give it to an auditor. The database's automatic digest storage uses the same ACL instance.

The SDK calls for ACL change between versions, so treat any example as an outline only and check the current docs.

### 4. Immutable storage, as infrastructure

Outline only. Check the current Bicep reference for property names:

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

**Amit:** "That's a long list. Which box do I tick first?"

**Rekha:** "The first one. My 12,000 accounts came in through that door."

**Amit:** "And when may I tick it?"

**Prakash:** "When you can show me. Not when you can tell me."

- [ ] No path from `Verifying` to `Verified` without every check result. Vendor timeouts go to `ManualReview`.
- [ ] `CanMove` is the only gate for moving money, and it reads ledger totals for limits.
- [ ] Every alert has an owner, a due time and an escalation; queue age is on Prakash's daily dashboard.
- [ ] Rule and limit changes ship with a replay report and MLRO approval in the change record.
- [ ] Case and SAR or STR data is readable only by the compliance role; support tools can't see that a case exists.
- [ ] Sanctions list age is a metric with an alert. A check rejects "0 changes" when the publisher shows an update. Old lists fail closed.
- [ ] Every list update triggers a delta re-screen of all customers and owners.
- [ ] Card entry is in hosted fields. The gateway rejects Luhn-valid 13–19 digit strings. Log processors mask PANs. A timed scan alerts on any PAN in logs.
- [ ] India card payments use CoFT tokens only.
- [ ] Audit events are in an append-only ledger table, hash-chained, anchored to Azure confidential ledger, and exported to a locked immutable container.
- [ ] Retention is configured per record type, and legal hold blocks lifecycle deletion.
- [ ] Every automated decision writes a decision record with input snapshots, rule set hash and model version.
- [ ] Ledger verification and chain verification run daily, and a failure is a security incident.

## War stories

Read the first one if you have a job that runs every night and has never complained.

> **War story: the loader that succeeded at doing nothing.** Finding 5 is a very common failure of batch (timed) jobs. Success meant "the process ended without error", not "the list is current". A better parser was not the fix. The fix was a definition of success that included the result ("the active list is newer than the limit"). The system also had to stop risky activity when that was not true.

> **War story: a middle-layer ledger that did not match the bank (public case).** Synapse was a banking-as-a-service middle company (between apps and banks). It filed for bankruptcy in April 2024. Then its ledger did not match its partner banks' records. The trustee's early estimate was an $85M shortfall. The CFPB is the US consumer finance regulator. Its September 2025 stipulated judgment (an agreed court order) mentions a $60–90M gap. That gap is between money held at banks and Synapse's ledger balances (sources below). Here is the lesson for this chapter. When the partner bank asks whose money is whose, your records are the only answer customers have. So is the proof that nobody changed them.

> **War story: the harmless edit.** The typo fix in finding 4 changed nothing important. But nobody could answer the auditor's real question: "how many other rows changed, and how would you know?" Now the same edit is impossible through the database, and you can see it from outside. The engineer was the first to ask to lose their own `db_owner` rights.

## Interview corner

Prakash plays the examiner. "Don't tell me which product you bought," he says. "Tell me what happens when it fails." Say your own answer aloud before you read each reply.

**Q: A vendor timeout during KYC. What should the system do?**
Send the case to manual review and never approve it. "Unknown" is a state. Retrying is fine. But the account stays in a state where money cannot move, or only at the lowest tier the partner bank has agreed. More sign-up questions are in [Tier 1](#fin-interview-tier1).

**Q: Your AML queue has 6,400 alerts and one analyst. What do you do this week and this quarter?**
This week:

- rank the queue by risk, so mule and fast-movement alerts go first;
- join alerts for one customer into one case;
- add temporary analysts.

This quarter:

- improve the two noisy rules with replay tests and MLRO approval;
- add a ranking model on top of the rules;
- put deadline clocks and escalation on every alert.

Never close many alerts without reading them. See [Tier 2](#fin-interview-tier2).

**Q: How do you prove to an auditor that audit logs weren't changed?**
Use append-only ledger tables, with digests stored automatically in Azure confidential ledger. Add a hash chain across events with regular anchors in ACL. Copy to locked immutable Blob Storage. Then show the check working: run it and show it passes. Change a copy and show it fails. See [Tier 3](#fin-interview-tier3).

**Q: How would you design sanctions screening so a list update can't be missed?**
Fetch every hour. Fail the check if an expected change is missing. Switch to the new list version in one step. Re-check all customers against the new and changed entries. Measure list age and alert on it. Block risky activity when the list is too old. Good-guy entries expire, and someone reviews them again when the matching list entry changes.

## Check your understanding

**1. The KYC vendor times out. Which state does the case go to, and can money move?**

<details><summary>Answer</summary>

`ManualReview`. No: only `Active` lets money move.

</details>

**2. Owner B holds 50% of a holding company that owns 40% of the customer. Beneficial owner at 25%?**

<details><summary>Answer</summary>

No: 40% × 50% = 20%. B is still screened for sanctions.

</details>

**3. What happens if the sanctions list is older than its freshness SLA?**

<details><summary>Answer</summary>

Sign-up and cross-border payments are blocked (fail closed) until a checked list is put in place.

</details>

**4. Immutable storage or a hash chain: which lets an auditor verify without trusting you?**

<details><summary>Answer</summary>

The hash chain with an anchor in Azure confidential ledger. Immutability stops edits. Tamper-evidence proves no edit happened. You want both.

</details>

**5. An analyst wants to tell a customer their account is "under SAR review" to calm them down. Allowed?**

<details><summary>Answer</summary>

No. That is tipping off. Use the neutral prepared message.

</details>

## Key takeaways

- A partner bank's licence comes with its duties. Your records are its evidence.
- KYC is a state machine with tiers. "Unknown" is a state, and money asks one function.
- Beneficial ownership is a graph: multiply percentages down every path.
- AML rules are the floor and models rank. Every alert has an owner and a clock, and nobody tips off the customer.
- Sanctions lists need a measured freshness limit, a re-check of changes for all customers, and a switch that blocks when the list is old.
- PCI DSS scope is smallest when your API never sees a PAN. In India, RBI CoFT requires this.
- Immutable (WORM) and tamper-evident are different. Use locked immutable Blob, SQL ledger tables and Azure confidential ledger together.
- Retention is per record type, legal hold beats deletion, and you must be able to replay every decision from its record.
- The EU AMLA and AMLR are making AML rules the same across countries. The AMLR applies from 10 July 2027.

## Next steps

- [Chapter 4 · Asset classes, instruments and security master data](#fin-security-master)
- [Chapter 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger)

## Sources

- PCI Security Standards Council: PCI DSS v4.0.1 publication notice and the future-dated requirements post (blog.pcisecuritystandards.org).
- Reserve Bank of India: card-on-file tokenisation circulars (notifications 12159 and 12573) and the Authentication Mechanisms for Digital Payment Transactions Directions, 2025 (notification 12898).
- European Union: AMLA Regulation (EU) 2024/1620, AMLR (EU) 2024/1624 and Directive (EU) 2024/1640; AMLA's "About AMLA" page.
- Microsoft Learn: immutable storage for Azure Blob Storage overview; Azure confidential ledger overview; Azure Managed CCF overview (retirement). Also the ledger overview and automatic digest storage for Azure SQL, and Azure Managed Redis.
- Microsoft Service Trust Center: Cohasset Associates assessment for SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d).
- US Securities and Exchange Commission: Rule 17a-4; FinCEN for SAR guidance; FIU-IND for STR guidance.
- Consumer Financial Protection Bureau: Synapse Financial Technologies enforcement page and the September 2025 stipulated final judgment.
- Financial Action Task Force typology reports, in general terms, for structuring and money mule patterns.
