---
title: Chapter 1 · How money actually moves: payment rails, clearing and settlement
track: Finance Domain
date: 2026-12-02
summary: Why "the payment succeeded" means four different things, how authorisation, capture, clearing and settlement differ, where every cent of a card fee goes, how 3-D Secure, network tokens, ACH, FedNow, Fedwire, SEPA Instant, Faster Payments and UPI actually work, what ISO 20022 messages carry, how chargebacks unfold, and how to build reconciliation, idempotent payment APIs, webhook handlers and an auth/capture state machine in .NET 10 on Azure.
---

"YOU TOOK MY RENT MONEY TWICE." The ticket arrives on a Monday morning, all in capital letters. The customer is right, but the app shows the payment only once. After this chapter, you can follow a payment from the tap to the bank, and build a "pay" button that's safe to press again.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between authorisation, capture, clearing and settlement
- Compare the card network with bank rails such as ACH, FedNow, SEPA and UPI
- Choose between voids, refunds and reversals to undo a payment
- Design a "pay" call that's safe to retry, using an idempotency key
- Reconcile your own records with what banks and processors report

## In short

When a customer taps "Add $100 to wallet", it feels like one event. It is at least four events. They happen over two or three days and involve five or six companies:

1. **Authorisation.** The customer's bank says "yes, this card is good for $100". It puts a **hold** (reserve) on the money. No money moves.
2. **Capture.** You, the merchant (seller), say "I am taking that $100 now". Still no money moves.
3. **Clearing.** At night, the card network collects every capture from every merchant. It works out who owes whom and sends everyone a file.
4. **Settlement.** Real money moves between banks, minus fees. You receive **$97.30**, not $100, a day or two later.

Bank rails (payment networks) differ too:

- ACH sends payments in groups (batches), and a payment can be returned days later.
- FedNow, Faster Payments, SEPA Instant and UPI are **instant and final**.
- Fedwire and CHAPS move large sums one at a time, using central bank money.

This chapter is about what this means for your software:

- A payment is a **state machine** (a list of allowed states and moves), not a true or false value. "Unknown" is one of its states.
- Every call to a provider can **time out** (no answer) with an unknown result. If you retry without an **idempotency key** (unique ID for the action), you charge people twice.
- **Webhooks** (messages the provider sends to your server) arrive late, twice and in the wrong order.
- Only the **settlement file** and the **bank statement** prove that money moved. So you **reconcile** (compare records) every day.
- Card money can be taken back for months. Instant payments cannot be taken back at all.

Key facts to remember (as of December 2026):

- **FedNow's network limit is $10 million** since 12 November 2025. Banks may set lower limits.
- **Fedwire Funds uses ISO 20022** (a message standard) since 14 July 2025. SWIFT stopped running old (MT) and new (MX) formats together on 22 November 2025.
- **EMV 3-D Secure v2.3.1** is the latest published version; v2.4.0 is in draft.
- **PCI DSS v4.0.1** is the only active version.

> 🔗 **Deep dive:** this chapter is about how money moves *outside* your system. [Chapter 2](#fin-ledger) covers how you record it *inside* your system: double-entry, entries that never change and integer (whole number) minor units. [Chapter 3](#fin-compliance) covers the fraud, KYC and AML controls on every rail. Settlement of securities (shares and bonds: T+1, CCPs, DVP) is a different subject. It is in [Chapter 9](#fin-risk-settlement).

## Words you need

| Word | Simple meaning |
|---|---|
| Issuer | The customer's card bank |
| Acquirer | The merchant's card bank |
| Card network | The company system that connects the two banks |
| Gateway | The service that takes your payment API call |
| Authorise | The bank approves and holds the money |
| Capture | The merchant claims the held money |
| Clear | Agree who owes whom |
| Settle | The money really moves |
| Void | Cancel before capture |
| Refund | Send money back with a new payment |
| Chargeback | The card bank takes the money back after a complaint |
| Interchange | The fee that goes to the card bank |
| Reconcile | Compare your records with other records |
| Idempotency key | A unique ID that makes a retry safe |
| Webhook | A message the provider sends to your server |

## The financial crisis

The wallet has been live since Thursday. Now almost every day of the week brings another kind of unhappy customer.

### Year 1, week 2, Monday 08:10: "you charged me twice"

It is 08:10, and the operations lead is still wearing his coat. The support screen on the wall was green all weekend. Now it shows one red bar that keeps growing.

A support agent turns her chair, still wearing her headset. "They're all the same ticket," she says. "Every one of them." The newest ticket is in capital letters: *"YOU TOOK MY RENT MONEY TWICE."*

ApexWealth & Trade launched its wallet on a Thursday. US customers add money by card or by ACH bank pull (ApexWealth takes it from their bank). Indian customers add money by UPI. By Monday morning, the support queue has 1,240 tickets with the same subject: *"Charged twice for one top-up."*

**Pankaj**, the operations and reconciliation lead, pulls three customers' card statements. Each shows two $100.00 charges a few seconds apart. Each wallet shows one $100.00 top-up.

It takes an hour to find the cause:

1. The capture job calls the payment gateway to capture the money. It waits 10 seconds.
2. On Friday evening, the gateway became slow because of weekend traffic. Some capture calls took 11 or 12 seconds.
3. The job saw a timeout and thought the call had failed. It **sent a new capture request**.
4. But the gateway had finished the first one.

Each request looked new, because it had no idempotency key. So the gateway did exactly what it was asked: it captured twice.

The developer who wrote the capture job copied the gateway's quick-start sample. The sample had no idempotency key. The code review did not ask for one. The test system never timed out. The system allowed the mistake.

### Tuesday: the money that never arrived

Tuesday brings a different ticket: *"My top-up says Processing. It's been four days."*

The wallet design said: add the money to the wallet as **available** only after the card money has **settled**. This limits losses from chargebacks. That is a sensible rule.

The problem was this: "settled" was a flag set by a reconciliation job, and that job was planned for month 2. Nobody was reading the acquirer's daily settlement file. The money was in ApexWealth's bank account, but the wallets did not know.

**Seema**, the CFO, asks a simple question: "How much customer money is in our bank account that isn't in any customer's wallet?" Nobody can answer it. When Pankaj adds up the settlement files by hand, the answer is **4,300 top-ups worth $412,000**, stuck in "Processing" since Thursday.

### Wednesday: the UPI requests nobody could answer

In India, top-ups use **UPI collect**. ApexWealth sends a payment request to the customer's UPI app. The customer approves it with a PIN, and the money arrives. On Wednesday evening, a bank was doing maintenance. **1,870 collect requests worth ₹3,140,000 (₹31.4 lakh)** got no answer at all. Not success, not failure: only a timeout.

The software treated a timeout as a failure. It told customers "Payment failed, please try again", and many did.

- Some first requests then **succeeded** late, so those customers paid twice.
- Other requests really failed, but the bank had still taken the money. The bank would return it some days later.

Customers saw money leave their bank and not arrive in the wallet.

### Week 6: the chargeback wave

Some customers were charged twice. Others had top-ups that were stuck. They did the obvious thing: they called their card bank and disputed (complained about) the charge. In week 6, **640 chargebacks worth $61,800** arrive in one week. Each one has an acquirer fee (illustrative: $15.00, so another $9,600).

The acquirer's risk team emails **Rajesh**, the CEO. ApexWealth's dispute ratio (share of payments disputed) is now high enough to put it under special network monitoring. The acquirer asks for a plan to fix it.

It is worse for top-ups that were already **spent**. A customer added $100, sent $100 to a friend, then disputed the $100 card charge. ApexWealth loses the $100 *and* the fee.

"Why did they go to their bank and not to us?" Rajesh asks.

"They did come to us," Pankaj says. "We gave them a ticket number. The bank gave them their money."

```mermaid
timeline
  title Year 1, weeks 1 to 6, the payments crisis
  section Week 1
    Thursday : Wallet launches in the US and India
    Friday evening : Gateway slows, capture calls time out and are retried without a key
  section Week 2
    Monday 08.10 : 1,240 double-charge tickets
    Tuesday : 4,300 top-ups worth 412,000 dollars stuck in Processing
    Wednesday : 1,870 UPI collect requests return no status
    Thursday : Pankaj reconciles three settlement files by hand
  section Week 6
    Monday : 640 chargebacks worth 61,800 dollars arrive
    Friday : Acquirer warns about the dispute ratio
```

*Every failure had the same cause. The system treated a payment as one event with two results. It is really several events, with at least four results.*

```mermaid
pie title Week 2 support tickets by cause
  "Charged twice for one top-up" : 1240
  "Top-up stuck in Processing" : 3960
  "UPI payment failed but money left my bank" : 1870
  "Other" : 430
```

### What the review found

In week 3, Rajesh asks you, the new principal FinTech architect, to lead the review. You start by saying: "Nobody here was careless. We built a payments system only for the normal case. The normal case is about 98% of traffic. This review is about the other 2%."

| # | Finding | What it caused |
|---|---|---|
| 1 | No idempotency keys on capture, refund or payout (money sent out) calls | 1,180 customers charged twice, $96,420 in extra captures |
| 2 | Timeouts treated as failures | Double charges on cards, money taken twice on UPI |
| 3 | Nobody compared the acquirer settlement file | $412,000 of settled money did not show in wallets |
| 4 | Nobody compared with the bank statement | Nobody could prove that the cash in the bank matched the ledger |
| 5 | Webhooks processed without checking the signature (proof of sender) or removing repeats | A repeated "capture succeeded" webhook added money to one wallet twice in testing |
| 6 | Money could be spent before the chargeback risk had passed | Money was disputed after it had been sent to others |
| 7 | One "status" column with only `OK` and `FAILED` | No way to say "authorised but not captured" or "unknown" |

Seema adds the finance view: "Every morning, we must match our ledger to the settlement file and the bank statement. Until we can, we don't know what we owe customers. That is not a payments problem. It is a question about whether we can pay our debts."

> **Mini-challenge:** someone in the review suggests a quick fix. The slow calls took 11 or 12 seconds, so change the capture timeout from 10 seconds to 30. Would that have stopped the double charges?

<details><summary>Answer</summary>

It would stop only *that Friday's* repeats. It does not solve the problem:

- A gateway can be slower than any number you choose.
- A connection can break **after** the gateway has saved the capture.
- The capture job can crash after sending, before reading the reply.

In each case you still ask "did it happen?". A retry without a key answers by charging again. A longer timeout also keeps a worker busy for longer on every slow call. The real fix needs two things together:

- an idempotency key, so a retry does no harm;
- an "unknown" state, so nobody assumes failure.

</details>

You teach the rest of this chapter to the team in weeks 3 and 4, and they build it.

## How the business actually works

No code yet, only money. First come the four steps of a card payment, then bank rails, disputes, checking records and safe retries.

### Four verbs: authorise, capture, clear, settle

**In plain English:** "the payment went through" hides four separate steps.

1. The customer's bank agrees to keep money aside.
2. You claim it.
3. Everyone's claims are added up.
4. Money actually moves between banks.

Each step can fail, and each happens at a different time.

Think about checking into a hotel. At the front desk, they swipe your card and **put a hold** of $300 on it for extra costs. The money you can spend on the card goes down by $300, but nobody has been paid. That is **authorisation**.

When you leave, the bill is $240. The hotel tells the bank "take $240 of that hold". That is **capture**. The rest of the hold is freed.

That evening, the hotel's bank sends all of the day's captures to the card network. The network works out how much each bank owes each other bank. It does this across millions of merchants and thousands of banks. That is **clearing**: agreeing the numbers.

The next day, the banks actually move the money through the network's settlement banks. They move only net amounts (the difference). The hotel's bank pays the hotel, minus fees. That is **settlement**: moving the money.

But the hotel authorised $300 and captures only $240. A wallet top-up is almost always captured in full.

Also, a hotel cannot capture a hold that has expired after you left. ApexWealth cannot either, so the capture job runs within minutes, not days.

| Stage | Plain English | Money moves? | Who does it | Typical timing |
|---|---|---|---|---|
| Authorisation | "Is this card good for $100? Hold it." | No, only a hold | Issuer, through the network | Seconds |
| Capture | "I'm taking $100 of that hold." | No | Merchant, through gateway and acquirer | Seconds to days later |
| Clearing | "Here are all today's captures. Who owes whom?" | No, only numbers agreed | Network, between acquirers and issuers | At night, in batches |
| Settlement | "Pay the net amounts." | Yes, between banks | Network settlement banks, then acquirer to merchant | Next business day or two |
| Funding | "Acquirer pays the merchant's bank account." | Yes | Acquirer, often by ACH or wire | As the acquirer contract says |

Three things confuse engineers:

- **Authorisation is not money.** A hold expires if you do not capture it (how long depends on current network rules). If you add money to a wallet at authorisation, you are lending it.
- **Capture is not money either.** It is a promise. Fees, chargebacks and the acquirer's risk holds can still reduce it.
- **Settlement is net.** You get one bank payment for the day's total, minus fees, refunds and chargebacks. Matching it back to 18,000 captures is reconciliation.

For top-ups, ApexWealth **authorises and captures separately**. So fraud checks can run between the two. If they pass, it captures within minutes.

**A worked example: one $100.00 top-up, as three parties see it.** A customer in Ohio adds money at 10:02 on a Monday. The times are illustrative. The amounts use this chapter's fee table.

| When | Step | Customer's bank shows | ApexWealth's wallet shows | ApexWealth's bank account |
|---|---|---|---|---|
| Mon 10:02:00 | Authorised | $100.00 pending | Top-up started | Nothing |
| Mon 10:02:01 | Fraud checks pass, captured | $100.00 pending | $100.00 pending | Nothing |
| Mon 23:00 | Acquirer cut-off (daily deadline). The capture goes into the day's batch | $100.00 pending | $100.00 pending | Nothing |
| Tue overnight | Cleared by the network | $100.00 posted | $100.00 pending | Nothing |
| Wed morning | Settled and funded | $100.00 posted | $100.00 pending, matched by recon | +$97.30, inside one net credit |
| After the risk window | Released | $100.00 posted | $100.00 available | $97.30 |

Look at the columns: they do not agree until Wednesday. The customer's bank thinks the money left on Monday. ApexWealth's bank sees it two days later, $2.70 smaller. Every ticket in week 2 came from this gap.

> **Boundary check** (where this rule stops being true): the four steps describe **card** payments. Mostly they are "dual-message" payments, where authorisation and clearing are separate messages. Some debit networks use one message that authorises and clears together. Push rails (the payer sends) such as FedNow and UPI have no separate capture. The payer's bank sends the money, and it is final. Do not force a bank transfer into an authorise/capture state machine that it does not have.

**Edge cases** (unusual situations) **and exceptions:**

- **The hold expires before you capture.** The capture may be refused, or accepted at a worse interchange rate. Capture top-ups within minutes. Treat `AuthExpired` as a real final state, not an error.
- **Partial capture.** If you capture less than you authorised, release the rest yourself, unless your processor's documents say it does this. If you do not, the customer still sees a hold.
- **Over-capture.** Capturing more than authorised is allowed only for a few types of merchant, for example for tips. A wallet never does it. The state machine later in this chapter rejects it.
- **The 23:00 cut-off.** A capture at 23:04 goes into tomorrow's batch. In reconciliation, this is a timing difference, not a lost payment.

> **Mini-challenge:** a $100.00 top-up is authorised at 10:02. At 10:02:01, the fraud check says "no". Nobody captures. What does the customer see in the next few days, and what should the system have done?

<details><summary>Answer</summary>

Without a void, the $100.00 hold stays on the customer's card until the card bank lets it expire. This can take days. To the customer, it looks like a charge for nothing, and some will dispute it.

The system should send a **void** (cancel the authorisation) as soon as it decides not to capture. Then the card bank frees the money, usually within minutes or hours.

</details>

### Voids, refunds and reversals

**In plain English:** how you undo a card payment depends on how far it has gone. If you stop it before it is claimed, you simply cancel it. After it is claimed and cleared, you can only send a new payment back.

**The everyday example:** in a restaurant, you see a mistake on the bill before you pay. The waiter cancels it and prints a new one. After you have paid and left, the restaurant cannot cancel your payment.

It gives you cash back, which is a new transaction. If you do not go to the restaurant, and complain to your bank, that is a chargeback.

The way to undo a card payment depends on how far it has gone:

| You want to undo it... | It's called | Effect on the customer | Cost to you |
|---|---|---|---|
| After authorisation, before capture | **Void** (cancel the authorisation) | Hold freed, often within minutes or hours, depending on the card bank | Usually little or nothing |
| After capture, before the clearing cut-off | **Void of the capture** (some processors allow it) | Never appears on the statement | Usually little or nothing |
| After clearing | **Refund** (a credit transaction) | The charge appears, then a separate credit days later | You usually still pay the first fee (check your contract) |
| The customer's bank forces it | **Chargeback** | Customer gets money back. You must prove your case to get it back | The amount plus a dispute fee |

A **refund** does not delete anything. It is a new transaction in the opposite direction, with its own clearing and settlement. For example, the statement shows $100.00 out, and days later $100.00 back: two lines, not an empty page. [Chapter 2](#fin-ledger) builds the whole ledger on the same idea: "reverse, do not edit".

> **Boundary check:** a void releases the hold from your side. But the card bank decides **when** the customer sees the money again. Some banks do it in minutes. Some wait until the hold expires. Tell customers "your bank will release the hold", never "you'll see it in five minutes". Also, most contracts do not return the first fee on a refund. So refunding a repeated charge still costs you.

**Edge cases and exceptions:**

- **Refund to a closed or replaced card.** The card bank usually sends it to the new card, but sometimes it comes back. Keep a backup (add it to the wallet or send a bank transfer, as your policy says) and a break (mismatch) type for it.
- **Refund after a chargeback has opened.** The customer can get the money twice. When a dispute is open, stop refunds on that payment and handle it through the dispute.

> **Mini-challenge:** on day 40, a customer disputes a $100.00 top-up with their bank. On day 41, a support agent does not know this and clicks "Refund". What happens to the money, and how does this chapter's state machine stop it?

<details><summary>Answer</summary>

The chargeback has already taken $100.00 back from ApexWealth. The refund sends another $100.00. So the customer is paid twice, and ApexWealth also pays the dispute fee.

In the [state machine](#fin-payments/h-the-card-payment-state-machine), `Disputed` has no `RefundConfirmed` move. So the refund is rejected as not allowed. The support tool should check the payment's state before it even shows the button.

</details>

### Partial refunds when a discount no longer applies

A discount with a condition, such as "20 off when you spend 100", belongs to the whole basket. When one item comes back, the basket may no longer meet the condition. Refunding the item's shelf price then gives back money the customer never paid. It can also reward people who add items only to get the discount.

There are two common rules. The figures are for illustration: items of 60, 30 and 30, so 120, with 20 off. The customer paid 100 and returns one item of 30.

| Rule | How it works | Refund |
|---|---|---|
| Share the discount | The 30 item carried 30/120 of the 20, which is 5 | 25 |
| Recalculate the basket | The rest costs 90, so the discount is lost | 10 |

Sharing is easy to explain. Recalculating protects the offer, but customers may feel punished. The business chooses, the legal team checks the published terms, and the code follows that one rule.

**What to do in the system.** Store each line's share of the discount when the order is made, so a later price change can't alter it. Round carefully, and give any leftover penny to one named line. Record each refund as a new transaction that points to the original payment. Keep a "refunded so far" total, and refuse any refund that would take it above the amount paid. Check this inside one database transaction, so two requests at the same moment can't both pass. Give each refund its own idempotency key, which stops a retry from paying twice.

**How to see that it works.** Test returning items one by one, in every order. The refunds must add up to exactly what was paid, never more.

### The four-party card model

**In plain English:** when a customer pays by card, their bank and your bank never talk directly. A card network is between them and passes the messages. A gateway is between you and your bank. If you know who is who, you know who can say no, who takes the fee and whom to call when something breaks.

**The everyday example:** an international letter. You give it to your local post office (the acquirer). It passes it to the international sorting centre (the network).

The centre delivers it to the other person's post office (the issuer). That post office decides whether to accept it. But a letter carries everything inside it. Here the message (authorisation) takes one second, and the money does not travel with it.

The money comes days later, in large groups, by a different route.

A card payment has four main parties. Every merchant also meets two more in the middle:

| Party | Who they are | What they do | ApexWealth example |
|---|---|---|---|
| **Cardholder** | The person paying | Owns the card | A customer in Ohio topping up $100 |
| **Issuer** | The cardholder's bank | Approves or refuses, sends the bill to the cardholder, takes the risk that they do not pay | The customer's bank |
| **Merchant** | The business being paid | Sells something, asks for authorisation and capture | ApexWealth, selling wallet balance |
| **Acquirer** | The merchant's bank for cards | Connects the merchant to networks, pays the merchant, takes the merchant's risk | ApexWealth's acquiring bank |
| **Card network** | The card system | Passes messages, sets the rules, runs clearing and settlement between issuers and acquirers | A card network (named here only as a type) |
| **Gateway / processor** | Technology between the merchant and acquirer | Takes the API call, tokenises the card (replaces the number), talks to the acquirer, sends webhooks | ApexWealth's payment provider |

```mermaid
flowchart LR
  CH["Cardholder<br/>customer app"] -->|"card details<br/>or network token"| M["Merchant<br/>ApexWealth wallet API"]
  M -->|"auth and capture API"| GW["Gateway and processor"]
  GW --> ACQ["Acquirer<br/>merchant's bank"]
  ACQ -->|"ISO 8583 style<br/>auth message"| NET["Card network"]
  NET --> ISS["Issuer<br/>cardholder's bank"]
  ISS -->|"approve or decline"| NET
  NET --> ACQ
  ISS -.->|"monthly statement"| CH
  ACQ -.->|"net funding, T+1 or T+2"| MB["Merchant bank account"]
```

*Messages use the solid lines and take about a second. Money uses the dotted lines, a day or more later.*

> **Boundary check:** not every card system has four parties. In a **three-party** system, the network itself gives out the cards and signs up the merchants. So the issuer, network and acquirer are one company. The steps are similar, but fees and dispute rules come from one contract. Before you design fee or dispute reports, check which model each card brand you accept uses.

**Edge cases and exceptions:**

- **Stand-in processing.** If the card bank is down, the network may approve or refuse for it, within limits the bank has set. You get an approval that the bank hears about later, so it can still be disputed.
- **Payment facilitators.** Many small merchants have no contract with an acquirer. Their gateway is the official seller (merchant of record), and they are sub-merchants. That contract decides who answers for a chargeback.

> **Mini-challenge:** the gateway returns "declined" (refused). Who really made that decision, and who can tell you why?

<details><summary>Answer</summary>

Almost always the **issuer**, or the network acting for it. The gateway and acquirer only pass on the decline code. Only the cardholder can ask the card bank for the real reason.

So the app should show a helpful message ("your bank declined this; try another method or contact them"). It should not retry the same card.

</details>

Follow one $100 top-up, and look at the key that each call carries:

```mermaid
sequenceDiagram
  participant App as Customer app
  participant W as Wallet API
  participant G as Gateway
  participant A as Acquirer
  participant N as Card network
  participant I as Issuer
  App->>W: POST top-up 100.00 USD with Idempotency-Key
  W->>G: authorise 10000 minor units, token, key auth-7f3a
  G->>A: auth request
  A->>N: auth request
  N->>I: auth request
  I->>I: check funds, fraud score, card status
  I-->>N: approved, auth code 482913, hold 100.00
  N-->>A: approved
  A-->>G: approved
  G-->>W: authorised, payment id pay_91c2
  W->>W: fraud checks pass in 300 ms
  W->>G: capture pay_91c2 10000, key cap-7f3a
  G-->>W: captured
  W-->>App: top-up pending settlement
```

*There are two separate calls with two separate idempotency keys. If the capture call times out, the retry sends `cap-7f3a` again. The gateway then returns the first result and does not capture twice.*

The customer is asleep when the rest happens:

```mermaid
sequenceDiagram
  participant G as Gateway
  participant A as Acquirer
  participant N as Card network
  participant I as Issuer
  participant SB as Settlement bank
  participant MB as ApexWealth bank account
  G->>A: day T capture batch, cut-off 23.00
  A->>N: clearing file, every capture with interchange category
  N->>N: compute net positions per issuer and acquirer
  N->>I: clearing file, amounts to post to cardholders
  N->>A: clearing file, amounts due less interchange
  I->>SB: pay net amount owed
  SB->>A: pay net amount due
  A->>A: deduct its own fees, refunds, chargebacks, reserves
  A->>MB: one net credit for the day
  A->>G: settlement report, line per transaction
  G-->>MB: settlement report available by API or SFTP
```

*Clearing agrees the numbers. Settlement moves the money. Only the settlement report connects one bank payment to thousands of captures.*

### Where the money goes: a $100 top-up, cent by cent

**In plain English:** card payments are not free. Three groups take a part of every payment: the customer's bank, the card network and your payment provider. Each part is a percentage plus a fixed fee.

**The everyday example:** selling a house through an agent. The buyer pays the full price. The agent, the lawyer and the land office each take their fee. You get what is left. But you can talk to an agent about the price. The biggest card fee, interchange, you cannot negotiate at all: the network sets it for the card bank.

When a customer adds $100 by credit card, ApexWealth does not get $100. The difference is the **merchant discount**: the total of everyone's fees. All the numbers below are **illustrative**. Real interchange depends on many things, such as:

- the card type, network and country;
- the merchant category (type of business);
- whether the card was physically there.

It also changes. Check the current network rate tables and your acquirer contract.

| Line | Who gets it | Illustrative rate | On $100.00 |
|---|---|---|---|
| Interchange | Issuer (paid by the acquirer, passed to you) | 1.80% + $0.10 | $1.90 |
| Network assessment and scheme fees | Card network | 0.14% | $0.14 |
| Acquirer and gateway margin | Acquirer and gateway | 0.36% + $0.30 | $0.66 |
| **Total merchant discount** | | | **$2.70** |
| **Net to ApexWealth** | | | **$97.30** |

```mermaid
pie title Where 100 dollars of card top-up goes, illustrative
  "Net to ApexWealth" : 97.30
  "Interchange to the issuer" : 1.90
  "Network fees" : 0.14
  "Acquirer and gateway margin" : 0.66
```

*Interchange is the biggest part of the fee. It goes to the cardholder's bank, not to your provider. So negotiating with your gateway changes only the smallest part.*

Interchange pays for the card bank's risks: credit risk (customers not paying), fraud losses and rewards. So **debit** cards are usually cheaper than credit cards. US debit interchange for large card banks is limited by law; check the current rules.

The same $100 top-up with different payment methods, illustrative:

| Funding method | Cost on $100.00 | Net received | Arrives | Can the money be taken back? |
|---|---|---|---|---|
| Credit card | $2.70 | $97.30 | T+1 to T+2 | Yes, chargebacks for months |
| ACH debit (pull) | $0.25 | $99.75 | 1–3 business days | Yes, returns |
| FedNow or RTP credit (customer pushes) | $0.05 | $99.95 | Seconds | No, final |

And in India:

| Funding method | Illustrative cost on ₹10,000.00 | Net received | Notes |
|---|---|---|---|
| UPI (the customer sends from their app) | ₹0.00 | ₹10,000.00 | UPI P2M (person to merchant) has zero MDR for most merchants under current government policy. Check the current rules and your PSP (payment service provider) contract |
| Domestic credit card, 1.80% MDR | ₹180.00 + 18% GST (Indian sales tax) on the fee = ₹212.40 | ₹9,787.60 | The GST rate on MDR is only an example; check the current rules |

> **Aha!** For a wallet, card top-ups are expensive *and* can be taken back. So most wallets push users to bank rails for large top-ups and limit card top-ups. Rajesh's decision in week 4: card top-ups are limited to $500 per day, and the app promotes ACH and instant bank transfers.

If ApexWealth adds the full $100 to the wallet, it pays the $2.70 itself as a processing cost. Charging it to the customer is a surcharge (extra fee), and network and local rules control it. [Chapter 2](#fin-ledger) shows the journal entries.

> **Boundary check:** the table assumes **interchange-plus** pricing, where you see each part. With a **blended** price ("2.9% + $0.30, all in"), you see only the total. Then you cannot tell if a fee change came from the card bank or the provider. Also, some acquirers send a monthly fee invoice instead of taking fees from each day's payment. That changes what the bank payment looks like. Find out which you have before you build reconciliation.

**Edge cases and exceptions:**

- **Fixed fees hurt small amounts.** The fixed parts, $0.10 and $0.30, hardly matter on $100. They are very large on a $10 top-up (see the mini-challenge).
- **Premium and company cards** have higher interchange than normal personal cards. If your customers use different cards, your fees change without any contract change.

> **Mini-challenge:** using the same illustrative rates, what does a **$10.00** card top-up cost, as a percentage?

<details><summary>Answer</summary>

| Part | Calculation on $10.00 | Cost |
|---|---|---|
| Interchange | 1.80% of $10.00 is $0.18, plus $0.10 | $0.28 |
| Network | 0.14% | $0.014 |
| Acquirer and gateway | 0.36% is $0.036, plus $0.30 | $0.336 |
| Total | | $0.63, or **6.3%** |

On $100, the total was 2.7%. So many wallets set a minimum card top-up. For small payments, the fixed fees decide the cost, not the percentages.

</details>

### 3-D Secure: proving the cardholder is there

**In plain English:** online, a shop cannot see your face or your card. 3-D Secure lets **your own bank** check that it is really you. Usually you do not notice it. Sometimes the bank sends you a code or asks you to approve in your banking app.

**The everyday example:** a hotel receptionist does not recognise a visitor. She calls the guest in room 412 to ask if they expect someone. Most of the time she knows the face and lets the visitor in without calling (frictionless, meaning no extra step).

But here the "receptionist" is the card bank, not ApexWealth. So ApexWealth cannot decide who gets the extra check. It can only send good data, which makes approval without a check more likely.

In online card payments, the merchant cannot see the card or the person. **EMV 3-D Secure (3DS)** lets the **card bank** check the cardholder's identity during checkout, before authorisation. The latest **published** version is **EMV 3DS v2.3.1** (August 2022).

**v2.4.0** is a draft (Draft 1 dated June 2026). Before you name a version in a contract, check the current status on EMVCo's specifications page.

The steps:

- The gateway's **3DS Server** sends device and account data to the card bank's **Access Control Server (ACS)**.
- Low risk: a silent **frictionless** approval.
- Higher risk: a **challenge** (a one-time code or approval in the banking app).

In both cases you get an **authentication value** and an **ECI** (result code) to put in the authorisation.

```mermaid
sequenceDiagram
  participant App as Customer app
  participant S as 3DS Server at the gateway
  participant DS as Network directory server
  participant ACS as Issuer ACS
  participant W as Wallet API
  App->>S: start authentication, device data, amount 100.00
  S->>DS: authentication request
  DS->>ACS: authentication request
  ACS->>ACS: risk-based assessment
  alt low risk
    ACS-->>DS: frictionless, authenticated
  else higher risk
    ACS-->>DS: challenge required
    DS-->>S: challenge required
    S-->>App: show issuer challenge
    App->>ACS: one-time code or banking app approval
    ACS-->>DS: result, authenticated
  end
  DS-->>S: authentication value and ECI
  S-->>W: authenticated, cryptogram attached
  W->>W: send authorisation with the cryptogram
```

*A frictionless check takes one second, and the customer never sees it. A challenge makes payment harder, so some customers give up. That is why card banks prefer to avoid it.*

Why this matters to you:

- **Liability shift** (who pays for fraud moves). In many fraud disputes, if authentication succeeded, the card bank pays for the fraud, not the merchant. The exact rules depend on the network, region and reason code, and they change. Check the current network rules.
- **Regulation.** In the EU and UK, the law requires Strong Customer Authentication (two proofs of identity) under PSD2. PSD3 and the PSR are not yet in force. So 3DS is the normal way for online card payments, with some allowed exceptions. In India, the RBI's **Authentication Mechanisms for Digital Payment Transactions Directions, 2025** (from 1 April 2026) require two different proofs for every domestic digital payment. When the card is not physically present, one proof must be dynamic (new each time).

**A worked example, illustrative numbers.** On a Monday there are 1,000 card top-ups.

- 920 are approved frictionlessly, and 80 get a challenge.
- Of the 80, 68 pass and 12 customers give up.
- ApexWealth loses 12 top-ups because of the extra step.
- It has proof for 988 that the real cardholder approved them.

If a fraud dispute arrives for any of those 988, the card bank usually pays, under current network rules.

> **Boundary check:** 3DS proves **who** paid, not that the payment was **correct**. The liability shift covers fraud disputes ("I didn't make this payment"). It does not cover "charged twice", "never received" or "cancelled" disputes. Much of week 6 was these. Also, one successful authentication cannot be used again for a different amount.

**Edge cases and exceptions:**

- **The card bank's ACS is not available.** You may get an "attempted" result instead of full authentication. Rules for attempts differ by network. Save exactly what came back.
- **Recurring (repeating) and merchant-started payments**, such as an automatic monthly top-up, cannot challenge a customer who is not there. Authenticate the first payment and point to it on later ones, as your gateway's documents say.
- **Exemptions** (low value, transaction risk analysis) in Europe skip the challenge. But then the fraud liability usually goes back to the side that asked for the exemption.

> **Mini-challenge:** a customer's $100.00 top-up passed a 3DS challenge. Because of the week-2 double capture, the customer disputes it with the reason "duplicate processing". Does the 3DS result win the dispute?

<details><summary>Answer</summary>

No. The customer is not saying it was fraud. They say they were charged twice, and that is true. 3DS proves they approved **one** payment. The correct step is to refund the repeat before any dispute. That costs less than losing the dispute.

</details>

### Network tokenisation: never hold the card number

**In plain English:** you do not keep the customer's real card number. You keep a replacement number that works only for your business, and only with a new one-time code. If someone steals it, it is almost useless elsewhere.

**The everyday example:** a hotel key card. It opens one room, for one stay. Reception can cancel it and make a new one in seconds.

The card number is like a master key that opens every door. But a thief who controls a customer's account can still use the token at **your** checkout. So tokenisation protects card numbers, not accounts.

If you store the card number (the **PAN**), your systems must follow **PCI DSS** (they are "in scope"). **Network tokenisation** replaces the PAN with a **payment token** from a **Token Service Provider** (TSP), run by the network or card bank. The token:

- works for only one merchant or channel (**domain-restricted**);
- is used with a new **cryptogram** (one-time security code) on each transaction;
- **keeps working when the card is replaced**.

| | Stored PAN (old way) | Gateway token | Network token |
|---|---|---|---|
| Who creates it | Nobody: you store the real number | Your gateway | The card network's TSP |
| Works with another gateway? | Yes, which is the risk | No, only that gateway | Yes, if your new gateway supports network tokens |
| Updated when the card is replaced? | No | Sometimes, through account updater services | Yes, by the network |
| Your PCI scope | Full | Smaller | Smaller |
| India rules | Not allowed for merchants since 30 Sep 2022 | Allowed as an interface to CoFT | Card-on-file tokenisation (CoFT) |

In India, **only card banks and networks may store card data**. Merchants had to delete it by **30 September 2022**. ApexWealth's week-4 rule: **no PAN ever reaches its servers.** It uses hosted card fields (input boxes run by the gateway) and network tokens.

"Then how does a customer know which card they saved?" Amit asks.

"By the last four digits," you say. "That's all we store."

"And if somebody copies the table with the tokens?"

"Then they have a list that works only with us, and only with a new one-time code."

> **Boundary check:** tokens make PCI DSS scope smaller, but do not remove it. The page that loads the hosted card fields is still in scope, including the payment-page script requirements 6.4.3 and 11.6.1. Also, not every card bank supports network tokens yet. So for some cards you will use gateway tokens too.

**Edge cases and exceptions:**

- **Token creation fails** for some card banks or card types. Use the gateway's token instead, and record which kind each saved card has.
- **Changing gateways.** Network tokens can move with you if the new gateway supports them. Gateway tokens need a data move, and the old gateway must agree. Ask about this before you sign, not when you leave.

> 🔗 **Deep dive:** other tracks cover related topics:
>
> - How to make PCI scope smaller (hosted fields, tokenisation, segmentation): [PCI scope reduction: don't protect card numbers you never touch](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) in the Enterprise Architecture track.
> - How to model threats: [Chapter 6 of the Security track](#sec-threat-modeling).
> - Senior-level PCI scoping questions: the [Security Tier 3 interview bank](#sec-interview-tier3).
>
> [Chapter 3](#fin-compliance)'s crisis is about card numbers showing up in logs, and the audit that finds them.

### Bank rails: how money moves without a card

Cards work on top of the banking system. Under them, banks move money through **payment rails**: shared systems with rules, operators and settlement accounts, usually at the central bank. Two questions describe every rail:

1. **Gross or net?** A **gross** rail settles each payment alone, in full, when it happens. A **net** rail collects many payments and settles only the difference between what each bank owes and is owed, at set times. Net needs less ready money (liquidity). Gross removes the risk that a bank fails between payment and settlement.
2. **Push or pull?** In a **push** (credit transfer), the payer's bank sends money out. In a **pull** (direct debit), the receiver asks for money from the payer's account, with the payer's written permission (mandate). A pull can be returned. A push cannot, but it can go to the wrong person or to a criminal. For example, a top-up by ACH debit is a pull, and a UPI payment that the customer sends from their app is a push.

An example: a net rail is like friends who write down what each one owes all week, then pay with one transfer each on Friday. A gross rail is paying cash for each order at once.
But friends have only trust. On a real net rail, the central bank or rail operator protects the Friday payment with rules and collateral (security money). So one missing friend does not leave the others short.

#### ACH: batches, windows and returns

The US **Automated Clearing House** network moves salaries, bill payments and account-to-account transfers in **batches** (groups). **Nacha** sets the rules. The Federal Reserve (FedACH) and a private operator do the clearing. ApexWealth uses ACH **debits** to take top-ups from a customer's bank account, with the customer's permission.

**In plain English:** ACH is the slow, cheap rail that works in batches. You send a file of requests: "please take $X from this account". They are delivered at night, and the money arrives a day or so later. But the customer's bank can still send it back days, or weeks, later.

**The everyday example:** an office mail tray that is emptied at five o'clock. What is in it goes out tonight. What is too late waits until tomorrow. And a letter can come back "return to sender" long after you forgot you posted it.

The steps:

1. ApexWealth's bank (the **ODFI**) sends a file of debits to the ACH operator before a submission window (time slot) closes.
2. The operator delivers them to each customer's bank (the **RDFI**).
3. It settles the **net** amounts between banks on the settlement date.
4. If the customer's bank cannot take the money, it sends a **return** with a reason code.

Returns make ACH dangerous for a wallet. The money looks settled, then it goes back:

| Return code | Meaning | Typical window (check the current Nacha rules) | Wallet risk |
|---|---|---|---|
| R01 | Insufficient funds | About 2 banking days after settlement | Customer spent money they didn't have |
| R02 | Account closed | About 2 banking days | Often fraud or a stale account |
| R03 | No account, or unable to locate | About 2 banking days | Typing error, or a fake account number |
| R10 | Customer says the debit wasn't authorised | Up to about 60 calendar days for consumer accounts | A late risk: a stolen account, or a real customer falsely denying it |

**Same Day ACH** adds several settlement times on the same day, with a limit per payment. Check the current Nacha rules for the times and the limit.

A worked example of the risk. A new customer takes **$1,000** by ACH on Monday:

| Day | Event | Wallet balance shown | ApexWealth's exposure if funds were made available on settlement |
|---|---|---|---|
| Monday | Debit submitted in the evening window | $1,000 pending | $0 |
| Tuesday | Settlement date, cash arrives in ApexWealth's bank | $1,000 available (if released) | $0, cash in hand |
| Tuesday 14:00 | Customer sends $1,000 out by instant payment | $0 | $1,000 at risk |
| Wednesday | Customer's bank returns R01 | -$1,000 | **$1,000 lost**, cash pulled back |

ApexWealth's week-4 rule makes ACH top-ups **available in steps**:

- Customers with a good history get up to $250 at settlement.
- They get the rest after the short return window.
- New customers can send only limited ACH money by instant payment, until the risk of a "not authorised" return has passed.

[Chapter 3](#fin-compliance) sets those limits by risk score. [Chapter 2](#fin-ledger) shows that "pending", "held" and "available" are separate balances.

```mermaid
gantt
  title One ACH debit, Monday to Wednesday, illustrative times in ET
  dateFormat YYYY-MM-DD HH:mm
  axisFormat %a %H:%M
  section ApexWealth
  Build debit file from approved top-ups :a1, 2026-03-02 14:00, 4h
  Submit before the evening window :milestone, m1, 2026-03-02 18:00, 0m
  section ACH operator
  Sort and deliver to receiving banks :a2, 2026-03-02 18:00, 10h
  Net settlement between banks :milestone, m2, 2026-03-03 08:30, 0m
  section Customer bank
  Post debits to customer accounts :a3, 2026-03-03 06:00, 6h
  Return window for R01 R02 R03 :a4, 2026-03-03 08:30, 48h
  section ApexWealth ops
  Read returns file, reverse wallet credits :a5, 2026-03-04 07:00, 3h
```

*Settlement is not the end. For a pull payment, the return window is part of the payment's life.*

> **Boundary check:** "settled" on ACH means the banks moved the money. It does not mean you can keep it. Same Day ACH makes settlement faster, but the return windows stay the same. Before ACH money can leave by an instant rail, decide how much return risk you will accept.

**Edge cases and exceptions:**

- **Notification of change (NOC).** The customer's bank accepts the debit but says "this account number has changed". Update the saved details before the next debit, or it may fail.
- **A return after the customer has gone.** The money was taken out and the account is empty. The wallet balance goes below zero, and you must try to collect the debt. That is why money becomes available in steps.

> **Mini-challenge:** a customer with a good history takes $1,000 by ACH on Monday, and it settles on Tuesday morning. Under the week-4 rule, how much can they send by instant payment on Tuesday afternoon?

<details><summary>Answer</summary>

**$250**, the amount that customers with good history get at settlement. The other $750 becomes available after the short return window. This protects ApexWealth from the R01 loss in the table above. New customers have an even lower limit for instant payments of ACH money.

</details>

#### FedNow and instant credit transfers

The Federal Reserve Banks run the **FedNow Service**. It started on **20 July 2023**. It is an **instant credit transfer** rail that works 24x7x365.

The payer's bank pushes money, the receiver's bank confirms, and the money is ready in seconds. Settlement is **final and cannot be cancelled**. It uses central bank money, one payment at a time.

**The everyday example:** giving someone cash. It is instant and finished. If you gave it to the wrong person, you must ask for it back, and they can say no.

The network limit was $500,000 at the start. It went up to $1 million in June 2025. It is **$10 million since 12 November 2025**. **Banks may set lower limits**, and most do for personal accounts. FedNow uses **ISO 20022** from the start.

For ApexWealth, instant rails change where the risk is:

- **Incoming** instant payments are excellent top-ups: final, cheap and ready at once. There are no chargebacks and no returns.
- **Outgoing** instant payments (wallet withdrawals) are final too. A criminal who takes over an account can withdraw $5,000 by FedNow, and you cannot call it back. All checks must happen *before* sending. Check the receiver's name and limit how often and how much. Add a waiting time for new receivers, and check the device ([Chapter 3](#fin-compliance)).

> **Boundary check:** "final" means you have no **right** to take it back. The sender's bank can ask for a return, but the receiving bank and its customer do not have to agree. A criminal's receiving account (mule account) is usually empty by then. Plan as if every instant payment you send is gone for ever.

**Edge cases and exceptions:**

- **The receiving bank is offline.** An instant payment is rejected. It is not saved to send later. Show the customer a clear failure and let them choose another rail.
- **Your bank's limit is lower than the network's.** The $10 million network limit does not matter if your partner bank allows much less for consumer payments. Read your own limits from your settings, not from this page.

#### RTGS: Fedwire and CHAPS

A **real-time gross settlement** (RTGS) system is the central bank's own record of bank balances. Each payment moves money from one bank's account at the central bank to another's, at once and one by one. Large, urgent payments go here: house purchases, loans between banks, and the money side of securities settlement.

- **Fedwire Funds** is the US RTGS. It changed to **ISO 20022** all at once on **14 July 2025**, replacing its own old format. Some later items (hybrid postal address, investigation messages) were planned for the November 2026 release. Check the current Fedwire release notes for what really went live. It works business-day hours, not 24/7; check the current schedule.
- **CHAPS** is the UK's large-payment system, based on RTGS and run by the Bank of England. It uses **ISO 20022 since 19 June 2023**. Rejecting free-text addresses is delayed to the November 2027 release.

ApexWealth uses Fedwire only for its own money management: moving large amounts between its safeguarding account and its operating (daily business) account. In year 3, it also uses it to pay for securities settlement.

#### SEPA Instant and Verification of Payee

In the euro area, **SEPA Instant Credit Transfer** sends euros between accounts in seconds, 24/7. The **Instant Payments Regulation (EU) 2024/886** made it required, in steps. A PSP is a payment service provider.

| Requirement | Euro-area PSPs | Non-euro-area PSPs | Payment and e-money institutions |
|---|---|---|---|
| Receive instant payments | 9 Jan 2025 | 9 Jan 2027 | 9 Apr 2027 |
| Send instant payments | 9 Oct 2025 | 9 Jul 2027 | 9 Apr 2027 (euro area); 9 Jul 2027 (non-euro) |
| Instant must not cost more than standard | 9 Jan 2025 | 9 Jan 2027 | — |
| **Verification of Payee** | **9 Oct 2025** | 9 Jul 2027 | — |

**Verification of Payee (VoP)** checks the receiver's name against the IBAN (account number) before the payer confirms: match, close match or no match. It applies to instant and normal transfers. Push payments are final, so warning people about a wrong name is the cheapest fraud protection.

The regulation also sets a target of ten seconds to complete; check the current text.

#### UK Faster Payments

**Pay.UK** runs **Faster Payments** 24/7/365. The system's limit per transaction is **£1 million** (since February 2022), and banks set lower limits. The UK's name check before payment is **Confirmation of Payee**. Check the current Pay.UK and PSR rules to see who must offer it.

In an **authorised push payment (APP) scam**, a criminal tricks the victim into sending money. Since **7 October 2024**, victims of APP scams over Faster Payments must be paid back. The limit is **£85,000 per claim** (PSR policy statement PS24/7; the same limit applies to CHAPS).

For a wallet, this is a direct cost in profit and loss. So checks on outgoing payments save more money than they cost.

#### UPI: India's real-time rail

**NPCI** runs **UPI** (Unified Payments Interface). ApexWealth's Indian customers use it for almost everything. It is designed differently from the rails above, so it is worth understanding well.

The parties:

| Party | Role | ApexWealth example |
|---|---|---|
| Payer PSP | The app the payer uses (a bank's app or a third-party app) | The customer's UPI app |
| Remitter bank | The payer's bank, which debits the account | The customer's bank |
| **NPCI UPI switch** | Passes every request on, applies the rules, keeps the central record of status | The switch |
| Payee PSP | The app or bank service of the person or merchant being paid | ApexWealth's PSP bank |
| Beneficiary bank | The payee's bank, which credits the account | ApexWealth's collection account bank |

People are identified by a **UPI ID** (like `name@bank`). The payer approves every payment in their own app with a UPI PIN. A fingerprint or face on the phone can also be used, per NPCI's October 2025 circular as reported; check the current limits.

- **Push (pay):** the customer starts the payment. They scan a QR code or open an "intent" link, which opens their UPI app with the amount filled in. This is the safer way.
- **Collect (pull):** ApexWealth asks for money and the customer approves. Criminals misused collect, so **NPCI stopped P2P (person to person) collect from 1 October 2025** (per secondary sources). Merchant collect is a different flow; check the current NPCI circulars.

The customer gets **confirmation in seconds**. The banks settle later through NPCI, in **several net rounds a day**.

**The unknown-status problem.** A request passes through four or five steps. If one bank is slow, the request can **time out** with no final answer. The money may or may not have left the payer's account. This is what broke ApexWealth in week 2.

**The everyday example:** you give a parcel to a delivery company, and the tracking page goes empty. The parcel is not lost and not delivered. It is somewhere you cannot see. Sending a second parcel does not find the first one. Calling the company with the **same** tracking number does.

**A worked example: one ₹5,000.00 collect request, before and after.**

| Time | Week 2 design | Week 4 design |
|---|---|---|
| 21:40 | Request `UPI-88412` sent | Request `UPI-88412` sent |
| 21:41 | Timeout. App says "Payment failed, try again" | Timeout. State `Unknown`. App says "We're confirming your payment" |
| 21:42 | Customer approves a **new** request, `UPI-88530`; it succeeds | Status checks on `UPI-88412` return "pending" |
| 21:47 | `UPI-88412` succeeds late: customer has paid ₹10,000.00 for one top-up | Status check returns success; wallet credited ₹5,000.00 once |
| Next day | Ticket, refund, possibly a complaint to the bank | Nothing to do |

The rules for unknown status:

1. **A timeout means "unknown", not failure.** Tell the customer "We're confirming your payment", never "try again".
2. **Never start again with a new transaction ID.** That is a second payment.
3. **Check the status of the first request** again and again, waiting longer each time (backoff), until it is final. NPCI's API has a status check; this is only the general idea, so check the current specification.
4. **Follow the RBI's time limits** for automatically returning money from failed debits. If you miss them, you must pay the customer compensation. Check the current circular.
5. **Reconcile with the settlement report** in each round.

```mermaid
sequenceDiagram
  participant W as Wallet API
  participant PP as ApexWealth PSP bank
  participant SW as NPCI UPI switch
  participant RB as Customer bank
  participant App as Customer UPI app
  W->>PP: collect request 5000.00 INR, txn ref UPI-88412
  PP->>SW: collect request
  SW->>App: approval request via the customer's PSP
  App->>App: customer enters UPI PIN
  App->>SW: approved
  SW->>RB: debit request
  RB->>RB: core banking slow, in maintenance window
  SW--xPP: no response before timeout
  PP-->>W: timeout, status unknown
  W->>W: mark UPI-88412 as Unknown, tell customer we are confirming
  loop every 30 s, then every 5 min, up to the cut-off
    W->>PP: status check UPI-88412
    PP->>SW: status check
    SW-->>PP: pending
  end
  RB-->>SW: debit succeeded at 21.47
  W->>PP: status check UPI-88412
  PP-->>W: success, RRN 512834470021
  W->>W: credit wallet once, keyed by UPI-88412
```

*This is the week-2 fix in one picture. A timeout starts a loop that checks the status of the same request. It never creates a new payment.*

```mermaid
stateDiagram-v2
  [*] --> Initiated: collect or intent created
  Initiated --> AwaitingApproval: request delivered to payer app
  AwaitingApproval --> Expired: payer did not approve in time
  AwaitingApproval --> Processing: payer approved with PIN or biometric
  Processing --> Success: switch reports success
  Processing --> Failed: switch reports failure
  Processing --> Unknown: timeout, no final response
  Unknown --> Success: status check returns success
  Unknown --> Failed: status check returns failure
  Unknown --> Unknown: status check returns pending
  Failed --> AutoReversed: payer debited but payment failed, bank reverses
  Success --> Refunded: merchant refund sent
  Success --> [*]
  Failed --> [*]
  Expired --> [*]
  AutoReversed --> [*]
  Refunded --> [*]
```

*"Unknown" is a real state. It has only two ways out: success or failure, as the switch reports it. A customer can never move a payment out of it.*

> **Boundary check:** a status check tells you what the switch knows now. It is not the final answer about money. A few transactions stay pending for hours. Only the settlement report or the bank's reversal closes them. The resolver (status-checking job) needs a deadline. After it, a person takes over, not a loop.

**Edge cases and exceptions:**

- **Limits on status checks.** NPCI limits how often PSPs may call status-check APIs. Reports in 2025 describe a minimum wait before the first check and only a few checks per time window. The 30-second and 5-minute schedule here is illustrative. Set it to match the current circular and your PSP's limits.
- **Money taken, then failed.** The customer's bank took the money, but the switch reports failure. The bank must return it automatically within the RBI's time limit. Tell the customer this, and do not add money to the wallet.

> **Mini-challenge:** while `UPI-88412` is `Unknown`, the customer taps "Top up ₹5,000" again. Should the app allow it?

<details><summary>Answer</summary>

It can, but only as a clearly **separate** top-up. First show that ₹5,000.00 is already being confirmed ("Do you want to add another ₹5,000?").

- If you allow it silently, you repeat week 2.
- If you block all top-ups for hours, you punish the customer because the bank is slow.

In both cases, never send the first request again as a new payment.

</details>

#### The rails side by side

"Which rail is the best?" Rajesh asks.

"Read the column *Final?* first," you say. "It tells you who has the problem when something goes wrong: us, or the customer."

| Rail | Push or pull | Speed to payee | Settlement | Final? | Hours | Limit (scheme) | Main wallet risk |
|---|---|---|---|---|---|---|---|
| Cards | Pull | Seconds to authorise. Money in T+1–T+2 | Net, via the network | No, chargebacks for months | 24/7 | Card and issuer limits | Chargebacks, customers falsely denying payments |
| ACH | Both | Same day to 2 days | Net, batches | No, returns | Business-day windows | Same Day ACH cap; check Nacha | Returns, especially R10 |
| FedNow | Push | Seconds | Gross, central bank money | Yes | 24x7x365 | $10M network; banks set lower | Criminals sending money out |
| Fedwire Funds | Push | Seconds | Gross, central bank money | Yes | Business days | None in practice | Human errors on large amounts |
| SEPA Instant | Push | Seconds | As the system and clearing house define | Yes | 24/7 | Set by the system and PSP limits | APP fraud, reduced by VoP |
| Faster Payments | Push | Seconds | Settled later as net amounts, with money deposited in advance | Yes | 24/7 | £1M; banks set lower | APP fraud, victims paid back up to £85,000 |
| UPI | Push (and merchant collect) | Seconds | Net, several rounds a day | Yes, once successful | 24/7 | Set by NPCI and bank limits | Unknown status, criminals' receiving accounts |

```mermaid
quadrantChart
  title Rails by speed and by how reversible a payment is
  x-axis Slow to the payee --> Instant to the payee
  y-axis Final once sent --> Reversible after the fact
  quadrant-1 Fast but clawback risk
  quadrant-2 Slow and reversible
  quadrant-3 Slow and final
  quadrant-4 Fast and final
  Cards: [0.55, 0.92]
  ACH debit: [0.2, 0.75]
  ACH credit: [0.25, 0.3]
  Fedwire: [0.8, 0.08]
  FedNow: [0.92, 0.06]
  Faster Payments: [0.9, 0.12]
  SEPA Instant: [0.88, 0.1]
  UPI: [0.93, 0.15]
```

*For a wallet, the rails in the top half need holds before money can leave. The bottom-right rails need checks before money leaves, because nothing can bring it back.*

> **Mini-challenge:** pick a rail for each case:
>
> - (a) At 15:00 on a Tuesday, Seema moves $250,000 from the safeguarding account to the operating account.
> - (b) At 23:30 on a Sunday, a US customer adds $40 and wants to spend it now.
> - (c) A customer in Pune adds ₹2,000.

<details><summary>Answer</summary>

- (a) **Fedwire.** It is a large, urgent money move in business hours, settled one by one in central bank money.
- (b) **FedNow or RTP**, sent from the customer's bank. It is final, ready at once, with no chargeback. A card would also work, but costs more and can be taken back.
- (c) **UPI**, by intent link or QR code. Under current policy, most person-to-merchant payments have no merchant fee. The customer gets confirmation in seconds.

</details>

### Open banking: paying and reading data through the bank

**Open banking** lets a licensed company connect to a customer's bank account, with the customer's permission. It uses the bank's own API (a door for software), so the customer never gives their bank password to that company. In the EU and UK, PSD2 (the payment services law) set this up. This isn't legal advice.

**The everyday example:** you let a house sitter in with a key that opens only the front door, and only this week. You don't hand over your whole key ring.

There are two main services:

| Service | What it does | Example for a wallet |
|---|---|---|
| Account information | Reads balances and transactions | Check the account belongs to the customer |
| Payment initiation | Asks the bank to send a payment | "Top up from your bank" with no card |

A top-up by payment initiation goes like this:

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as ApexWealth app
    participant P as Licensed provider
    participant B as Customer's bank
    C->>A: Top up 100.00 by bank
    A->>P: Create payment with a reference
    P->>B: Start payment
    B->>C: Ask to approve in the bank app
    C->>B: Approve
    B-->>P: Payment status
    P-->>A: Webhook with the status
```

A webhook is a call that tells your system something happened. The bank proves who the customer is, using strong customer authentication (two proofs of identity). Then the money moves on a bank rail such as Faster Payments or SEPA.

"Accepted by the bank" isn't the same as "the money arrived". Credit the wallet only when your rules say the money is final, or show it as pending. Match it later with the bank statement, using your reference.

**Use it** for account top-ups and larger payments, where card fees matter. **Don't use it** as a like-for-like card replacement. There's no card scheme chargeback, so you must design refunds and complaints yourself. Bank coverage and reliability also differ, so keep another way to pay.

The mistake people make is treating consent as permanent. Customers can withdraw it, and it can expire. Store what was agreed, for how long and for which account, and handle "access refused" as a normal result. Rules and coverage differ by country, so check them for each market.

### ISO 20022: the language of bank payments

For many years, banks used short, hard-to-read messages with a fixed format (SWIFT MT messages, national formats). **ISO 20022** replaces them with XML messages. These have a clear structure and much more data. Examples are full names and addresses in separate fields, purpose codes, payment details and end-to-end references. (These references are IDs that stay the whole way.) The change is now mostly done:

- Fedwire changed in July 2025, and CHAPS in June 2023.
- **SWIFT stopped running old (MT) and new (MX) formats together for cross-border payment instructions on 22 November 2025**.
- FedNow and SEPA Instant used ISO 20022 from the start.
- UPI uses NPCI's own XML API, not ISO 20022.

**In plain English:** ISO 20022 is a shared set of words for bank payment messages. Every piece of information has its own labelled box. So a reference you write at one end arrives unchanged at the other.

**The everyday example:** compare a short telegram ("PAY 2500 USD SMITH REF WDR5F") with a hospital form that has a named box for every detail. The form takes longer to fill in, but nobody has to guess which word was the family name.

Message names follow a pattern: `area.number.variant.version`. You will see three areas:

| Family | Plain English | Who talks to whom | Messages you'll see |
|---|---|---|---|
| **pain** (starting a payment) | "Bank, please pay these people" | Customer to bank | `pain.001` credit transfer initiation; `pain.002` status report; `pain.008` direct debit initiation; `pain.013` request to pay |
| **pacs** (clearing and settlement) | "Bank to bank: here is the payment" | Bank to bank, or bank to rail | `pacs.008` customer credit transfer; `pacs.009` bank-to-bank transfer; `pacs.002` status; `pacs.004` return |
| **camt** (account reporting) | "Here is what happened on your account" | Bank to customer, and investigations | `camt.053` end-of-day statement; `camt.052` report during the day; `camt.054` debit or credit notice; `camt.056` cancellation request; `camt.029` result of investigation |

For engineers, the important part is the **identifiers**, because you reconcile with them:

- **`MsgId`**: unique for each message, set by the sender. Useful for removing repeats.
- **`EndToEndId`**: set by the first payer and passed **unchanged** to the receiver. Put your own payment ID here, and you can find it on the other side.
- **`UETR`**: a UUID that follows the payment through every bank in a cross-border chain.
- **`RmtInf`**: remittance (payment) information, in fields or free text. Invoice numbers go here.

Here is a much shortened `pacs.008`, to show the shape. Real messages have many more required elements, and each rail publishes its own usage guidelines.

```xml
<FIToFICstmrCdtTrf>
  <GrpHdr>
    <MsgId>APXW-20260303-000187</MsgId>
    <CreDtTm>2026-03-03T14:05:11Z</CreDtTm>
    <NbOfTxs>1</NbOfTxs>
  </GrpHdr>
  <CdtTrfTxInf>
    <PmtId>
      <EndToEndId>WDR-5f1c2b</EndToEndId>
      <UETR>8a3f1c0e-2d4b-4c1a-9b7e-1f2a3b4c5d6e</UETR>
    </PmtId>
    <IntrBkSttlmAmt Ccy="USD">2500.00</IntrBkSttlmAmt>
    <Dbtr><Nm>ApexWealth and Trade Inc</Nm></Dbtr>
    <Cdtr><Nm>Customer name as held on the wallet</Nm></Cdtr>
    <RmtInf><Ustrd>Wallet withdrawal WDR-5f1c2b</Ustrd></RmtInf>
  </CdtTrfTxInf>
</FIToFICstmrCdtTrf>
```

Look at the amount: `2500.00` is a **decimal text with the currency's number of decimal places**, never a float. Chapter 2 makes this a strict rule.

**A worked example: following one withdrawal.** A customer takes out $2,500.00.

1. ApexWealth sends the `pacs.008` above with `EndToEndId` `WDR-5f1c2b`.
2. The next morning, the bank's `camt.053` statement shows a debit of 2500.00 USD with the same `EndToEndId`.
3. The recon matcher pairs them on that key. It does not need amounts or dates.
4. If the receiver's bank rejects it, a `pacs.004` return arrives with `WDR-5f1c2b` as the **original** end-to-end ID. The resolver puts the money back in the wallet.

> **Boundary check:** ISO 20022 is a dictionary, not one single format. Each rail publishes its own usage guidelines, with different required fields and lengths. A message that is valid for one rail can be rejected by another. Data can still be cut short where a payment passes through an older system.

**Edge cases and exceptions:**

- **Field lengths.** `EndToEndId` is a short text field (35 characters in the common versions). A GUID with hyphens fits. A long combined key may not. Check each rail's guidelines.
- **Returns and recalls** point to the original message's IDs, not their own. Save the IDs you send, so you can find the payment that a `pacs.004` or `camt.056` points to.

### Chargebacks: the customer's bank takes the money back

A **chargeback** is the card network's dispute process. The cardholder tells the card bank "I didn't make this payment" or "I didn't get what I paid for". The card bank can **take the money back from the acquirer**, who takes it from the merchant.

This happens before anyone has proved anything. Then the merchant can argue against it.

**The everyday example:** a refund is the shop's returns desk. A chargeback is the customer going to their bank instead of the shop. The bank gives them the money back first and asks the shop for its side later. The shop is treated as wrong until it proves it is right.

The steps (names differ by network):

1. The card bank files a **chargeback** with a **reason code**. The amount and a fee are taken from the merchant.
2. The merchant **represents** (sends it back) with evidence, such as the 3DS result and wallet activity.
3. If the card bank still disagrees, **pre-arbitration and arbitration** (a final judge) follow. The loser pays.

**Each network's current rules set the time limits, and they change often.** As a general guide:

- With both major networks, the cardholder's bank usually has **120 days** to raise most disputes.
- The start date differs (the processing date, or the expected delivery or service date).
- Some reasons allow up to **540 days**.
- Some authorisation disputes have shorter limits.
- Acquirers usually give merchants **less than 30 days** to reply.

In design documents, always write "per current network rules".

```mermaid
timeline
  title One disputed 100 dollar top-up, illustrative timeline
  section Day 0 to 2
    Day 0 : Top-up authorised and captured
    Day 1 : Settled, wallet credited and spent
  section Day 2 to 120
    Day 40 : Cardholder disputes with their issuer
    Day 42 : Chargeback debited from ApexWealth, plus fee
    Day 45 : Acquirer asks for evidence, merchant deadline set
  section Response
    Day 58 : ApexWealth submits 3DS result and wallet activity
    Day 80 : Issuer accepts, or escalates to pre-arbitration
  section Long tail
    Up to day 540 : Some reason codes allow very late disputes
```

*The time limit is long and differs by case. Any money you released on day 1 can be taken back months later.*

The cost of one lost chargeback, with this chapter's illustrative numbers:

| Item | Amount |
|---|---|
| Top-up reversed | $100.00 |
| Original processing fees, not returned (illustrative) | $2.70 |
| Chargeback fee from the acquirer (illustrative) | $15.00 |
| **Total loss** if the wallet balance was already spent | **$117.70** |
| Loss if the funds were still held in the wallet | $17.70 (recover the $100 from the wallet) |

That last row shows why **holds matter**. ApexWealth's week-4 rules:

- Money from a card can be **spent inside the wallet** quickly, but **sent to a bank** only after a delay based on risk.
- Every top-up has a **3DS result**. An authenticated payment (frictionless or challenged) is the strongest proof in fraud disputes.
- **Clear statement names** ("APEXWEALTH WALLET TOPUP"), so customers recognise the charge.
- **Refund early.** When you find a repeated charge, refund it before the customer disputes it. A refund costs the fee. A chargeback costs the fee, the dispute fee and a worse dispute ratio.

[Chapter 3](#fin-compliance) covers how to score fraud risk in disputes (speed limits on activity, device fingerprints, patterns of false denial).

> **Boundary check:** if you win a dispute, you get the amount back, but rarely the fee. Every dispute counts in your dispute ratio, won or lost. Representment (arguing back) works for fraud claims with strong evidence. It rarely works when the customer really was charged twice. Preventing the dispute (refunding repeats first) is better than winning it.

**Edge cases and exceptions:**

- **A dispute on a partly refunded payment.** The customer may dispute the full amount after getting part of it back. Reply with the refund as proof. This is why the state machine allows `PartiallyRefunded` to move to `Disputed`.
- **The acquirer's deadline is shorter than the network's.** Order the operations queue by the acquirer's `respond_by` date, not the network's.

> **Mini-challenge:** which two week-4 rules would have helped most with the week-6 losses: the 3DS rule, the withdrawal delay, clear statement names or early refunds?

<details><summary>Answer</summary>

- **Early refunds**, because most week-6 disputes came from real double charges and stuck top-ups. ApexWealth had no defence for those.
- The **withdrawal delay**, because the expensive cases were top-ups already sent to others. ApexWealth lost the $100 and the fee.

3DS helps only with fraud claims. Clear statement names help a little.

</details>

### Reconciliation: proving the money actually moved

Reconciliation answers one question every day: **does what we think happened match what outside companies say happened?** It is like checking your own money notes against the bank statement. But a computer does it for millions of rows.

**Three-way reconciliation** compares three records:

- your **ledger**;
- the **settlement report** from the acquirer (or NPCI, or the ACH operator);
- the **bank statement** (best as a `camt.053`).

**Leg A** (check A) matches the ledger to the report **line by line**. **Leg B** matches the report's **net total** to the bank payment. Seema can say the ledger is right only when both match.

"If the bank total is right, aren't we finished?" Rajesh asks.

"No," Seema says. "The total tells me how much came. It doesn't tell me whose it is."

```mermaid
flowchart LR
  subgraph src["Three sources"]
    L["Internal ledger<br/>captures, refunds, fees"]
    S["Acquirer settlement file<br/>line per transaction"]
    B["Bank statement<br/>camt.053 credits"]
  end
  L --> MA{"Leg A<br/>match line by line"}
  S --> MA
  S --> MB{"Leg B<br/>net total vs bank credit"}
  B --> MB
  MA -->|"matched"| OK["Matched set"]
  MA -->|"unmatched"| BR["Break queue<br/>typed and aged"]
  MB -->|"ties"| OK
  MB -->|"differs"| BR
  BR --> OPS["Pankaj's team<br/>investigate and resolve"]
  OPS -->|"adjusting entry"| L
```

*Leg A proves every transaction was settled as recorded. Leg B proves the settled money really arrived.*

Match first on an **exact key** (the processor reference saved at capture). Then match on **details** (amount, currency, date, last four digits). Anything left over is a **break**:

| Break type | Common cause | Usual resolution |
|---|---|---|
| **Timing** | Captured after the processor's daily cut-off | Clears itself tomorrow |
| **Missing in file** | Capture timed out and never reached the processor | Capture again with the same key, or reverse |
| **Missing in ledger** | Repeated capture, or one you did not record | Refund the repeat, or record the entry |
| **Amount mismatch** | Partial capture, FX, or a rounding bug | Correcting entry, and fix the real cause |
| **Fee mismatch** | Wrong interchange category | Tell the acquirer and record the real fee |
| **Duplicate in file** | Processor sent a batch again | Tell the processor |
| **Status mismatch** | A refund failed without any error | Send again with its original key |
| **Bank leg** | Reserve (money held back) kept, chargebacks subtracted | Match the acquirer's funding report |

A worked example: Pankaj's recon (reconciliation) for one day in week 5, after the fixes.

| Source | Count | Gross | Fees | Net |
|---|---|---|---|---|
| Ledger captures, day T | 18,415 | $1,236,840.00 | — | — |
| Acquirer settlement file, day T | 18,414 | $1,236,760.00 | $33,386.52 | $1,203,373.48 |
| Bank statement credit, T+1 | 1 credit | — | — | $1,203,373.48 |

Leg B matches to the cent: the file's net amount equals the bank payment. Leg A does not match, so these are the breaks:

| Break | Ledger side | File side | Count | Explanation |
|---|---|---|---|---|
| Exact matches | $1,236,400.00 | $1,236,400.00 | 18,410 | Matched on processor reference |
| Timing | $150.00 | — | 2 | Captured at 23:04 and 23:11, after the 23:00 cut-off |
| Amount mismatch | $100.00 | $90.00 | 1 | Partial capture of $90.00 recorded as $100.00 |
| Missing in file | $190.00 | — | 2 | Capture calls timed out and never reached the processor |
| Missing in ledger | — | $270.00 | 3 | Duplicate captures from a client retry without a key |
| **Total** | **$1,236,840.00** | **$1,236,760.00** | | Net difference **$80.00** |

Check the sum: $150 + $100 + $190 − $90 − $270 = **$80.00**. This is exactly the gap between the two gross totals. A good recon explains every cent of the difference, by type.

"Eighty dollars out of 1.2 million," Amit says. "Is that worth a morning?"

"It isn't eighty dollars," Pankaj says. "It's eight payments. Three of them are money that we took twice."

> **Watch out!** A recon that compares only **totals** can say "matched" when a $270 repeat and a $270 missing capture cancel each other. Always match **line by line** first, then compare totals.

Breaks that are not solved go into a **suspense account**, each with an owner and an age. Nobody removes them silently. For example, the $10.00 from the partial capture waits there, with a name next to it, until somebody has corrected the entry. Seema sees, on the same day, any break older than 5 business days or over $10,000.

> **Boundary check:** reconciliation proves that two records **agree**, not that either one is right. If ApexWealth and the processor both record a capture that the customer never approved, recon matches perfectly. It also looks backwards: on Wednesday it tells you about Monday. Use it together with live checks, not instead of them.

**Edge cases and exceptions:**

- **Time zones.** The acquirer's day may end at 23:00 Eastern. Your ledger's day may end at midnight UTC. Agree the cut-off in one time zone, or you get false timing breaks every evening.
- **Corrected files.** A processor sometimes sends a corrected file again. Save both and never overwrite. Reconcile with the newest one and keep the older one for audit.

> **Mini-challenge:** one day's file has a net total of $9,730.00, and Leg A matches perfectly. But the bank payment is $9,615.00. Which leg fails, and what is the most likely cause, using this chapter's numbers?

<details><summary>Answer</summary>

**Leg B.** The difference is $115.00. That is exactly one $100.00 chargeback plus the illustrative $15.00 fee, taken from the day's payment. Match it with the acquirer's funding or dispute report, record the chargeback entries, and Leg B matches.

</details>

> 🔗 **Deep dive:** reconciliation is a general pattern: compare your system with an outside source of truth and fix the differences. See [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) in the Services track. This chapter is the version for payments.

### Set limits before you auto-close small differences

Reconciliation compares your records with the bank's or the provider's records. Some differences are tiny, such as a rounding penny. A rule that writes them off automatically saves the team much work. A write-off means you accept the difference and book it as a gain or loss.

The danger is that "small" is judged one item at a time. Suppose a fee table is wrong by 0.20 on every payment. With 30,000 payments a day, the rule quietly hides 6,000 a day. Every report says "matched", and the real fault can run for months.

**What to do.** Give the rule several limits, not one. The numbers are for illustration.

| Limit | Example | When it's crossed |
|---|---|---|
| Per item | 0.50 | A person reviews the item |
| Per day, in total | 200 | The rule stops and raises an alert |
| Same difference repeating | 100 times | Treat it as a likely bug |

Book every automatic write-off to its own ledger account, with a link to the payment and the rule that closed it. Never edit the original entries. Add up gains and losses separately, because they can cancel each other and look like nothing. Let finance own the limits, and review them on a set date.

**How to see that it works.** Show the daily count and total of write-offs on the same screen as open differences. A sudden rise means something changed upstream. Test the rule by feeding it a file where many payments are wrong by the same small amount. It should stop and call someone, not report a clean day.

### Idempotency keys: making "pay" safe to retry

The double charge in week 2 had one main cause: **the server could not tell a retry from a new request**. An **idempotency key** fixes this.

- The client creates a unique key for each *intent* (planned action), for example "top up $100, attempt for order 7f3a".
- It sends the key with every retry of that intent.
- The server saves the key with the result.
- If the same key arrives again, the server returns the **saved result** and does not do the work again.

It is like a lift button: if you press it five times, only one lift comes.

But a lift button does not care if you wanted a different floor. A payment key must notice that the second press asked for something different. That is why rule 2 saves a request hash.

Rules for payment APIs:

1. **One key for each business intent.** Create it before the first attempt and use it for every retry. It belongs to one customer and one endpoint.
2. **Save a request hash** (a short fingerprint of the request). The same key with a different amount is a client bug, so reject it.
3. **The first request wins, in one safe step**, using a unique constraint. A repeat at the same time gets "in progress" (409) or the saved response.
4. **Replay only final results.** A decline is final. A 503 (temporary error) from a service you depend on is not.
5. **Pass it on to the next service**, using a key you build from your own IDs (`cap-{paymentId}`). Keep it longer than any retry can last.

```mermaid
sequenceDiagram
  participant C as Client app
  participant API as Wallet API
  participant DB as Azure SQL idempotency table
  participant G as Gateway
  C->>API: POST top-up, Idempotency-Key k-7f3a, 100.00
  API->>DB: insert k-7f3a, request hash, state InProgress
  DB-->>API: inserted
  API->>G: capture, key cap-pay_91c2
  G--xAPI: timeout after 10 s
  API->>DB: keep k-7f3a InProgress, outcome unknown
  API-->>C: 202 accepted, processing
  C->>API: POST top-up, Idempotency-Key k-7f3a, 100.00
  API->>DB: insert k-7f3a
  DB-->>API: duplicate key, InProgress
  API->>G: capture, key cap-pay_91c2 again
  G-->>API: already captured, original result
  API->>DB: k-7f3a Completed, store response
  API-->>C: 200 captured, same payment id
```

*The gateway saw the same key twice and captured only once. This fixes the week-2 bug at both levels.*

> **Boundary check:** an idempotency key stops **one intent** from being repeated. It does nothing for two different intents. Two taps on two devices create two keys and two payments. Only a balance check under a lock ([Chapter 2](#fin-ledger)) stops that double spend. Keys also expire. A retry after the key is deleted is a new payment.

**Edge cases and exceptions:**

- **The first try failed the input check** (a 400). Do not save it as final. The client may fix the request and use the key again.
- **Two repeats at the same time.** The second request arrives while the first is still running. The unique constraint makes you return 409 or "in progress". Never run both.

> **Mini-challenge:** a client sends `k-7f3a` with $100.00, then sends `k-7f3a` again with $1,000.00. What should the API return?

<details><summary>Answer</summary>

Return an error, such as 422, saying the key was used again with a different request. The saved request hash does not match. So this is a client bug, not a retry. Returning the $100.00 result would hide the bug. Capturing $1,000.00 would be a new payment with an old key.

</details>

> 🔗 **Deep dive:** for all the details (storage, races, how long to keep keys, the inbox pattern for message receivers), see [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). Also see the interview answer [Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). Removing repeated messages is in [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

## Boundaries, compliance and anti-patterns

Ten rules come first, then the design choices, then the legal limits.

> [!IMPORTANT]
> A payment can end in an "unknown" state, for example after a timeout. Find the answer by asking the provider. Never guess.

### Hard domain rules

1. **A payment is a state machine with an "unknown" state.** Find the answer by asking, never by guessing.
2. **Every call that moves money carries an idempotency key.** For your own retries, build it the same way each time.
3. **Never add money the customer can spend at authorisation.**
4. **Availability depends on whether money can be taken back.** Card and ACH money has withdrawal limits until that risk has passed.
5. **Check instant payments before sending them**: fraud, sanctions, receiver's name.
6. **Webhooks are only hints.** Check the sender, remove repeats, apply them through the state machine.
7. **The settlement file and bank statement are the truth.** Reconcile both legs every day.
8. **Refunds are new transactions** linked to the first one, never edits.
9. **Amounts are integer minor units or exact decimal text** with an ISO 4217 code. Never floats.
10. **No card number in your systems.**

"Rule 4 is hard on honest customers," Rajesh says. "They paid. Why can't they take the money out?"

"Think of week 6," Seema says. "Somebody added $100, sent it to a friend and disputed the charge. We paid that $100, and the fee."

### When to use which architecture

Read the last column first. It says when a good choice becomes the wrong one.

| Decision | Choose this | When | Avoid it when |
|---|---|---|---|
| Separate auth and capture | Authorise now, capture after checks | Fraud checks need a moment, or the amount may change | Instant digital goods, where one "sale" call is simpler |
| Card or bank rail for top-ups | Bank rails (ACH, FedNow, UPI) | Large amounts and repeating top-ups | The customer needs money at once and has no instant bank option |
| Webhooks or polling (asking again and again) | Webhooks for speed, plus a polling check for safety | Always use both, because webhooks get lost | Never depend only on webhooks |
| PSP or direct acquiring (your own acquirer contract) | A PSP or gateway | Year 1: speed, smaller PCI scope, many payment methods | Very high volume, where interchange-plus prices and control of routing save money |
| Status resolution | A separate resolver job with backoff and a deadline | UPI, ACH, any rail with pending states | Asking the customer to "try again" |
| Recon engine | A batch matcher for files, plus a live matcher for early warnings | Daily files plus reports during the day | Spreadsheets after week 1 |

"If webhooks are so quick, why do we also ask?" Amit says.

"Because a webhook can get lost," you say. "And a lost message never tells you that it's lost."

### Regulatory and risk boundaries

This is not legal advice. Payment rules differ by country and change often. Check the current rules with your compliance team (at ApexWealth, **Rekha**).

- **PCI DSS v4.0.1** is the only active version. Its later-dated requirements (including 6.4.3 and 11.6.1 for payment page scripts) are required since 31 March 2025. The cheapest way to comply is never to touch card data.
- **India:** several rules apply:
  - RBI card-on-file tokenisation (merchants may not store card data since 30 September 2022);
  - the RBI authentication directions (two proofs, one dynamic when the card is not present, from 1 April 2026);
  - NPCI's UPI rules, including the end of P2P collect and limits on API calls;
  - RBI time limits for failed transactions.
- **EU:** PSD2 is still the law. PSD3 and the PSR were not yet published in the Official Journal as of December 2026. The Instant Payments Regulation deadlines and Verification of Payee already apply in the euro area.
- **UK:** APP scam victims are paid back up to £85,000 per claim on Faster Payments and CHAPS since 7 October 2024.
- **US:** consumer protection rules for electronic transfers, Nacha rules for ACH, and state money-transmission licences for wallets. Check the current rules.
- **Card networks:** dispute time limits, monitoring limits and surcharge rules come from current network rules, not from law.
- **Safeguarding customer money** (keeping it separate and reconciled) is a condition of the licence in most countries. [Chapter 2](#fin-ledger) and [Chapter 3](#fin-compliance) cover it.

Most of week 2 came from one bad design: a `status` column that held only `OK` or `FAILED`. For example, "the bank has not answered" had to be one of the two, so it became `FAILED`. Each rule above replaces a part of it.

> **Mini-challenge:** which hard rule does each one break?
>
> - (a) The wallet money becomes spendable when `authorization.approved` arrives.
> - (b) A webhook moves a payment to `Settled`.
> - (c) A UPI timeout shows "Payment failed".

<details><summary>Answer</summary>

- (a) Rule 3: never add money at authorisation.
- (b) Rule 7: only the settlement file proves settlement (and rule 6: webhooks are hints).
- (c) Rule 1: a timeout is "unknown", and you find the answer by asking.

</details>

## Data model and state machine

A **state machine** is a fixed list of states and the allowed moves between them. It stops a payment from jumping to a state that makes no sense.

### The tables

**In plain English:** keep three things separate: what you were asked to do, what happened, and what outside companies say happened. Only then can you compare them.

For example, "capture $100.00" is what you were asked. "No answer after 10 seconds" is what happened. The line in the settlement file is what the outside world says.

Only one thing is changed in place: the payment's current state. It is a projection (a result calculated from) its events. [Chapter 2](#fin-ledger) uses the same idea for balances.

| Table | One row per | Rule |
|---|---|---|
| `payment` | Payment intent | `state` and `version` are calculated from events. `version` is used for optimistic concurrency |
| `payment_event` | State change | Only add rows. Unique on `provider_event_id` |
| `idempotency_key` | Client intent | Unique on (`scope`, `idem_key`). Stores `request_hash` and the response |
| `webhook_inbox` | Provider event | Primary key (`provider`, `event_id`) removes repeats |
| `settlement_file` | File received | The original file in immutable (cannot change) Blob Storage, with its SHA-256 |
| `settlement_line` | Line in a file | Read into fields, never edited |
| `recon_break` | Difference not yet explained | Has a type and an age. Linked to the ledger entry that solved it |
| `dispute` | Chargeback | `respond_by` sets the order of the operations queue |

```mermaid
erDiagram
  PAYMENT ||--o{ PAYMENT_EVENT : "changes state through"
  PAYMENT ||--o{ DISPUTE : "may have"
  IDEMPOTENCY_KEY |o--o| PAYMENT : "created"
  WEBHOOK_INBOX ||--o| PAYMENT_EVENT : "becomes"
  SETTLEMENT_FILE ||--|{ SETTLEMENT_LINE : "contains"
  PAYMENT_EVENT ||--o| RECON_MATCH : "matched by"
  SETTLEMENT_LINE ||--o| RECON_MATCH : "matched by"
  RECON_BREAK }o--o| SETTLEMENT_LINE : "explains"
  RECON_BREAK }o--o| PAYMENT_EVENT : "explains"
  PAYMENT {
    uuid payment_id PK
    string customer_id
    string rail
    bigint amount_minor
    string currency
    string state
    int version
    string provider_payment_ref
  }
  PAYMENT_EVENT {
    uuid payment_id FK
    int seq
    string trigger
    string to_state
    bigint amount_minor
    string provider_event_id UK
    datetime occurred_at
  }
  SETTLEMENT_LINE {
    uuid file_id FK
    int line_no
    string provider_ref
    bigint amount_minor
    bigint fee_minor
    string currency
  }
  RECON_BREAK {
    uuid break_id PK
    string type
    bigint ledger_minor
    bigint file_minor
    date opened_on
    string status
  }
```

*Events, files and breaks are facts that you only add, never change. Only `payment.state` and `recon_break.status` change, and both keep a history of events.*

**Edge cases and exceptions:**

- **Providers that reuse event IDs** across environments or event types. Make the inbox key (`provider`, `event_id`), and add the event type if needed. Never use the ID alone.
- **A state that goes wrong.** If `payment.state` ever disagrees with its events, the events are right. Rebuild the state from `payment_event` with a controlled job, never by hand.

### The card payment state machine

Look for the two states with "Unknown" in their name. In week 2, the system had no word for them.

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Authorising: AuthRequested
  Authorising --> Authorised: AuthApproved
  Authorising --> Declined: AuthDeclined
  Authorising --> AuthUnknown: AuthTimedOut
  AuthUnknown --> Authorised: status check approved
  AuthUnknown --> Declined: status check declined
  Authorised --> Voided: VoidConfirmed
  Authorised --> AuthExpired: hold lapsed
  Authorised --> Capturing: CaptureRequested
  Capturing --> Captured: CaptureConfirmed
  Capturing --> CaptureUnknown: CaptureTimedOut
  CaptureUnknown --> Captured: retry with same key confirms
  CaptureUnknown --> Authorised: retry with same key reports failure
  Capturing --> Authorised: CaptureFailed
  Captured --> Settled: SettlementMatched
  Settled --> PartiallyRefunded: RefundConfirmed
  PartiallyRefunded --> Refunded: RefundConfirmed, total reached
  Settled --> Refunded: RefundConfirmed in full
  Settled --> Disputed: ChargebackOpened
  Disputed --> DisputeWon: issuer accepts evidence
  Disputed --> DisputeLost: issuer or network rules against
  Declined --> [*]
  Voided --> [*]
  AuthExpired --> [*]
  Refunded --> [*]
  DisputeWon --> [*]
  DisputeLost --> [*]
```

*There are two "unknown" states, one for each call that can time out. Only reconciliation can reach `Settled`, never a webhook.*

> **Mini-challenge:** a `capture.succeeded` webhook arrives while the payment is still `Authorising`, because the authorise call's response is slow. Is it stale (old), illegal or early? What should happen?

<details><summary>Answer</summary>

**Early.** `IsStale` returns false, and the move is not allowed yet. So the processor throws an error, and Service Bus delivers the message again. Usually the authorisation arrives first and the retry works.

Allow enough delivery attempts (or delay the message). Then an early event does not go to the dead-letter queue while the payment is still catching up.

</details>

### How the lifecycle hits the ledger

Each state change that moves value records a **balanced journal entry**. [Chapter 2](#fin-ledger) explains debits, credits and why the wallet is a liability. This is a $100.00 card top-up with this chapter's illustrative $2.70 fee, paid by ApexWealth:

| Event | Debit | Credit | Amount |
|---|---|---|---|
| Authorised | (no entry; a memo hold only) | | |
| Captured | Card settlement receivable | Customer wallet: pending | $100.00 |
| Settled (file matched, bank credit arrived) | Bank: safeguarding USD | Card settlement receivable | $97.30 |
| | Card processing expense | Card settlement receivable | $2.70 |
| Funds released after the risk window | Customer wallet: pending | Customer wallet: available | $100.00 |
| Chargeback lost, wallet balance still held | Customer wallet: available | Bank: safeguarding USD | $100.00 |
| | Chargeback fee expense | Bank: safeguarding USD | $15.00 |

"Only $97.30 arrived," Amit says. "Why does the wallet still say $100.00?"

"Because the customer gave $100.00," Seema says. "So that's what we owe them. The $2.70 is our cost."

After settlement, the receivable (money owed to you) is exactly zero: $100.00 in, $97.30 + $2.70 out. A receivable that is not zero after settlement **is** a reconciliation break. That is why recon and the ledger use the same account names.

> **Mini-challenge:** after settlement, the card settlement receivable for one top-up shows a **$0.30 credit** balance. The bank payment was $97.60. What went wrong?

<details><summary>Answer</summary>

The fee was recorded as the expected $2.70, not the real $2.40 in the file. So $97.60 + $2.70 = $100.30 was credited against $100.00 debited. Record the **real** fee from the settlement line. Then ask the acquirer why the interchange category was different.

</details>

## C# and Azure implementation

Now you turn the rules into code on Azure. The examples cover state changes, safe capture, webhooks (messages a provider sends you), UPI status checks and record matching.

The target is **.NET 10 (LTS)** (long-term support). All amounts are `long` minor units with an ISO 4217 currency code. The full `Money` type is in [Chapter 2](#fin-ledger). Azure SDK and service property names only show the general idea; check the current docs.

### The Azure shape

```mermaid
flowchart LR
  App["Customer app"] --> AFD["Azure Front Door"]
  AFD --> API["Azure Container Apps<br/>wallet and payments API"]
  GW["Gateway webhooks"] --> AFD
  API --> SQL["Azure SQL Database<br/>payments, inbox, recon"]
  API --> KV["Key Vault<br/>webhook secrets, gateway keys"]
  API --> REDIS["Azure Managed Redis<br/>rate limits only"]
  SQL -->|"inbox and outbox relay"| SB["Service Bus<br/>sessions per payment"]
  SB --> WK["Azure Container Apps<br/>event processor"]
  WK --> SQL
  SFTP["Acquirer and NPCI<br/>settlement files"] --> BLOB["Storage Account<br/>immutable settlement files"]
  BLOB --> RJ["Azure Container Apps job<br/>recon matcher"]
  RJ --> SQL
  WK --> LA["Log Analytics"]
```

*The API and the processor share one database, so state changes and outgoing messages are saved together. Redis never holds money data.*

For example, the state `Captured` and the message about it are both saved, or neither is.

Two Service Bus details matter:

- **Sessions** (session ID = payment ID) keep messages of one payment in order (FIFO, first in first out). You must turn them on when you create the entity.
- **Duplicate detection** on `MessageId` catches repeated sends. The default window is 10 minutes, up to 7 days. Receivers must still be idempotent.

> **Why Service Bus for payment events, and not Event Grid?** An authorisation and a capture of one payment must stay in order. Service Bus sessions do that. Event Grid has no order, no sessions and no lock, and it gives up after 24 hours at most. It's simpler and has no base price, so it's fine for small news. **I'd change when** the event only says "a settlement file has arrived", and a repeat does no harm. [Duel in detail](#why-events/h-event-grid-or-service-bus)

Settlement files go to a Storage Account with a **locked** time-based retention policy. Webhook secrets are in Key Vault, read with a [managed identity](#sec-managed-identity).

### 1. The auth/capture state machine

This is a table of allowed state changes, and nothing else. The same state and trigger (event) always give the same answer.

**In plain English:** the code is a lookup table. If a (state, trigger) pair is not in it, the change is refused, whoever asks.

```csharp
using System.Collections.Frozen;
using static ApexWealth.Payments.PaymentState;
using static ApexWealth.Payments.PaymentTrigger;

namespace ApexWealth.Payments;

public enum PaymentState
{
    Created, Authorising, AuthUnknown, Authorised, Declined, Voided, AuthExpired,
    Capturing, CaptureUnknown, Captured, Settled, PartiallyRefunded, Refunded,
    Disputed, DisputeWon, DisputeLost
}

public enum PaymentTrigger
{
    AuthRequested, AuthApproved, AuthDeclined, AuthTimedOut, VoidConfirmed, HoldLapsed,
    CaptureRequested, CaptureConfirmed, CaptureFailed, CaptureTimedOut,
    SettlementMatched, RefundConfirmed, ChargebackOpened, DisputeWonNotice, DisputeLostNotice
}

public static class PaymentStateMachine
{
    private static readonly FrozenDictionary<(PaymentState, PaymentTrigger), PaymentState> Transitions =
        new (PaymentState From, PaymentTrigger On, PaymentState To)[]
        {
            (Created, AuthRequested, Authorising),
            (Authorising, AuthApproved, Authorised),
            (Authorising, AuthDeclined, Declined),
            (Authorising, AuthTimedOut, AuthUnknown),
            (AuthUnknown, AuthApproved, Authorised),
            (AuthUnknown, AuthDeclined, Declined),
            (AuthUnknown, AuthTimedOut, AuthUnknown),
            (Authorised, VoidConfirmed, Voided),
            (Authorised, HoldLapsed, AuthExpired),
            (Authorised, CaptureRequested, Capturing),
            (Capturing, CaptureConfirmed, Captured),
            (Capturing, CaptureFailed, Authorised),
            (Capturing, CaptureTimedOut, CaptureUnknown),
            (CaptureUnknown, CaptureConfirmed, Captured),
            (CaptureUnknown, CaptureFailed, Authorised),
            (CaptureUnknown, CaptureTimedOut, CaptureUnknown),
            (Captured, SettlementMatched, Settled),
            (Settled, RefundConfirmed, PartiallyRefunded),
            (PartiallyRefunded, RefundConfirmed, PartiallyRefunded),
            (Settled, ChargebackOpened, Disputed),
            (PartiallyRefunded, ChargebackOpened, Disputed),
            (Disputed, DisputeWonNotice, DisputeWon),
            (Disputed, DisputeLostNotice, DisputeLost),
        }.ToFrozenDictionary(t => (t.From, t.On), t => t.To);

    // Rough order of the happy path, used to recognise stale, out-of-order webhooks.
    private static readonly FrozenDictionary<PaymentState, int> Rank = new Dictionary<PaymentState, int>
    {
        [Created] = 0, [Authorising] = 1, [AuthUnknown] = 1, [Authorised] = 2,
        [Capturing] = 3, [CaptureUnknown] = 3, [Captured] = 4, [Settled] = 5,
        [PartiallyRefunded] = 6, [Refunded] = 7, [Disputed] = 6, [DisputeWon] = 8, [DisputeLost] = 8,
        // Failed end states rank below everything: a late approval after a decline is a conflict, not a stale event.
        [Declined] = -1, [Voided] = -1, [AuthExpired] = -1,
    }.ToFrozenDictionary();

    public static bool TryNext(PaymentState from, PaymentTrigger on, out PaymentState to) =>
        Transitions.TryGetValue((from, on), out to);

    public static bool IsStale(PaymentState current, PaymentTrigger on) => on switch
    {
        AuthApproved or AuthTimedOut => Rank[current] >= Rank[Authorised],
        CaptureConfirmed or CaptureTimedOut => Rank[current] >= Rank[Captured],
        _ => false
    };
}

public sealed class IllegalTransitionException(Guid paymentId, PaymentState from, PaymentTrigger on)
    : InvalidOperationException($"Payment {paymentId}: {on} is not legal from {from}.");

public sealed record Payment(
    Guid PaymentId,
    string CustomerId,
    long AmountMinor,
    string Currency,
    PaymentState State,
    long CapturedMinor,
    long RefundedMinor,
    int Version)
{
    public Payment Apply(PaymentTrigger on, long amountMinor = 0)
    {
        if (!PaymentStateMachine.TryNext(State, on, out var next))
            throw new IllegalTransitionException(PaymentId, State, on);

        return on switch
        {
            CaptureConfirmed when amountMinor <= 0 || amountMinor > AmountMinor =>
                throw new InvalidOperationException("Capture must be positive and no more than the authorised amount."),
            CaptureConfirmed => this with { State = next, CapturedMinor = amountMinor, Version = Version + 1 },
            RefundConfirmed => ApplyRefund(amountMinor),
            _ => this with { State = next, Version = Version + 1 }
        };
    }

    private Payment ApplyRefund(long amountMinor)
    {
        long total = checked(RefundedMinor + amountMinor);
        if (amountMinor <= 0 || total > CapturedMinor)
            throw new InvalidOperationException($"Refund of {amountMinor} would exceed captured {CapturedMinor}.");
        var state = total == CapturedMinor ? Refunded : PartiallyRefunded;
        return this with { State = state, RefundedMinor = total, Version = Version + 1 };
    }
}
```

Three design choices are important:

- **A record that cannot change, with `with` expressions.** `Apply` returns a new `Payment`. The caller saves it only if `Version` is still the one it read. This is the optimistic concurrency check that the [concurrency page](#db-concurrency) explains.
- **Amount rules sit next to the state changes.** A capture cannot be more than the authorisation. Refunds cannot be more than captures. `checked` arithmetic throws an error on overflow instead of giving a wrong number.
- **`IsStale` separates "late" from "not allowed".** A `capture.succeeded` webhook that arrives after the payment is already `Settled` is late and harmless: log it and drop it. A `RefundConfirmed` on a `Declined` payment is not allowed: send it to the dead-letter queue and alert someone.

### 2. Capture with an idempotency key and an unknown outcome

```csharp
public sealed class CaptureService(IGatewayClient gateway, PaymentRepository repo, TimeProvider clock)
{
    public async Task<Payment> CaptureAsync(Guid paymentId, long amountMinor, CancellationToken ct)
    {
        var payment = await repo.GetAsync(paymentId, ct);
        if (payment.State is Captured or Settled or PartiallyRefunded or Refunded)
            return payment; // already done: safe repeat

        if (payment.State is Authorised)
        {
            payment = payment.Apply(CaptureRequested);
            await repo.SaveAsync(payment, expectedVersion: payment.Version - 1, ct);
        }
        else if (payment.State is not (Capturing or CaptureUnknown))
        {
            throw new IllegalTransitionException(paymentId, payment.State, CaptureRequested);
        }

        // Deterministic downstream key: every retry of this capture, from any process, sends the same key.
        var key = $"cap-{paymentId:N}";
        GatewayResult result;
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(10));
            result = await gateway.CaptureAsync(payment.PaymentId, amountMinor, key, timeout.Token);
        }
        catch (Exception ex) when (ex is TimeoutException or OperationCanceledException or HttpRequestException
                                   && !ct.IsCancellationRequested)
        {
            // Unknown, not failed. The resolver retries with the SAME key; the gateway returns the original result.
            var unknown = payment.Apply(CaptureTimedOut);
            await repo.SaveAsync(unknown, expectedVersion: payment.Version, ct);
            await repo.ScheduleResolutionAsync(paymentId, key, clock.GetUtcNow().AddSeconds(30), ct);
            return unknown;
        }

        var next = result.Succeeded
            ? payment.Apply(CaptureConfirmed, result.CapturedMinor)
            : payment.Apply(CaptureFailed);
        await repo.SaveAsync(next, expectedVersion: payment.Version, ct);
        return next;
    }
}
```

`repo.SaveAsync` does all of this in one transaction:

- updates `payment` with `WHERE payment_id = @id AND version = @expected`;
- inserts the `payment_event` row;
- for changes that move value, records the ledger entries and an outbox message.

If the version check fails, someone else changed the payment first. Read it again and decide again.

> **Mini-challenge:** the process crashes after the gateway captures, but before `SaveAsync` runs. What state is the payment in, and what fixes it?

<details><summary>Answer</summary>

It is stuck in `Capturing`. No status check was scheduled, because only the timeout branch schedules one. Add a sweeper (cleanup job) that finds payments left in `Capturing` for more than about a minute and calls `CaptureAsync` again.

The same `cap-` key makes the gateway return the first result, and the payment moves to `Captured` once.

</details>

### 3. The webhook handler: verify, store, acknowledge

The endpoint does as little as possible:

1. Check the signature and the age of the message.
2. Save the original event in an inbox, keyed by the provider's event ID.
3. Return 200.

The HMAC (secret-key signature) method below is a common shape. Use exactly what your provider's documents say. The attacks behind it are described in [Mitigation T02: verifying the partner webhook](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook).

```csharp
using System.Security.Cryptography;
using System.Text;

public static class WebhookSignature
{
    // Accept the current and the previous secret, so rotation never drops events.
    public static bool IsValid(byte[] body, string timestamp, string signatureHex, params byte[][] secrets)
    {
        byte[] presented;
        try { presented = Convert.FromHexString(signatureHex); }
        catch (FormatException) { return false; }

        byte[] signedPayload = [.. Encoding.UTF8.GetBytes(timestamp + "."), .. body];
        foreach (var secret in secrets)
        {
            byte[] expected = HMACSHA256.HashData(secret, signedPayload);
            if (CryptographicOperations.FixedTimeEquals(expected, presented))
                return true;
        }
        return false;
    }
}

public static class WebhookEndpoints
{
    public static void MapGatewayWebhooks(this WebApplication app)
    {
        app.MapPost("/webhooks/gateway", async (
            HttpRequest request,
            WebhookSecrets secrets,      // loaded from Key Vault, refreshed on rotation
            WebhookInbox inbox,
            TimeProvider clock,
            CancellationToken ct) =>
        {
            using var buffer = new MemoryStream();
            await request.Body.CopyToAsync(buffer, ct);
            byte[] body = buffer.ToArray();   // verify the raw bytes, never re-serialised JSON

            if (!request.Headers.TryGetValue("X-Gateway-Timestamp", out var ts) ||
                !request.Headers.TryGetValue("X-Gateway-Signature", out var sig) ||
                !long.TryParse(ts, out var unixSeconds))
                return Results.Unauthorized();

            var age = clock.GetUtcNow() - DateTimeOffset.FromUnixTimeSeconds(unixSeconds);
            if (age.Duration() > TimeSpan.FromMinutes(5))
                return Results.Unauthorized();   // replayed or badly delayed

            if (!WebhookSignature.IsValid(body, ts!, sig!, secrets.Current, secrets.Previous))
                return Results.Unauthorized();

            var header = GatewayEventHeader.Parse(body);   // id, type, payment id only
            await inbox.InsertIfAbsentAsync("gateway", header.EventId, header.PaymentId, body, ct);
            return Results.Ok();   // duplicates also get 200, so the provider stops retrying
        });
    }
}
```

> **Boundary check:** the signature proves that the event came from someone who has the secret. It does not prove that the content is current. So the processor still runs every event through the state machine.

If the same event arrives again, it hits the inbox primary key and nothing happens. A relay (forwarding job) sends the unsent rows to Service Bus with `MessageId = event_id` and `SessionId = payment_id`. This is the outbox pattern in the other direction ([the relay](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice)).

The processor:

```csharp
public sealed class GatewayEventProcessor(PaymentRepository repo, ILogger<GatewayEventProcessor> log)
{
    public async Task HandleAsync(GatewayEvent e, CancellationToken ct)
    {
        for (var attempt = 1; attempt <= 3; attempt++)
        {
            if (await repo.HasAppliedProviderEventAsync(e.EventId, ct))
                return; // already applied: idempotent consumer

            var payment = await repo.GetAsync(e.PaymentId, ct);
            var trigger = e.Type switch
            {
                "authorization.approved" => AuthApproved,
                "authorization.declined" => AuthDeclined,
                "capture.succeeded" => CaptureConfirmed,
                "capture.failed" => CaptureFailed,
                "refund.succeeded" => RefundConfirmed,
                "dispute.opened" => ChargebackOpened,
                "dispute.won" => DisputeWonNotice,
                "dispute.lost" => DisputeLostNotice,
                _ => throw new NotSupportedException($"Unknown event type {e.Type}")
            };

            if (!PaymentStateMachine.TryNext(payment.State, trigger, out _))
            {
                if (PaymentStateMachine.IsStale(payment.State, trigger))
                {
                    log.LogInformation("Stale {Type} for {PaymentId} in {State}, ignored", e.Type, e.PaymentId, payment.State);
                    await repo.RecordIgnoredEventAsync(e, payment.State, ct);
                    return;
                }
                throw new IllegalTransitionException(payment.PaymentId, payment.State, trigger); // to DLQ after retries
            }

            var next = payment.Apply(trigger, e.AmountMinor);
            if (await repo.TrySaveAsync(next, expectedVersion: payment.Version, providerEventId: e.EventId, ct))
                return;
            // Version conflict: another event for this payment won the race. Reload and try again.
        }
        throw new DBConcurrencyException($"Could not apply {e.EventId} after 3 attempts.");
    }
}
```

Note what the processor does **not** do: it never moves a payment to `Settled`. Only the recon matcher does that, because only the settlement file proves that the money moved.

### 4. The UPI unknown-status resolver

```csharp
public sealed class UpiStatusResolver(
    IUpiPspClient psp, UpiRepository repo, TimeProvider clock, ILogger<UpiStatusResolver> log) : BackgroundService
{
    private static readonly TimeSpan EscalateAfter = TimeSpan.FromHours(4);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15), clock);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            var due = await repo.GetUnknownDueAsync(clock.GetUtcNow(), batchSize: 200, stoppingToken);
            foreach (var txn in due)
            {
                // Always the ORIGINAL reference. Never initiate a new payment to "retry".
                var status = await psp.CheckStatusAsync(txn.TxnRef, stoppingToken);
                switch (status.Result)
                {
                    case UpiResult.Success:
                        await repo.MarkSuccessAsync(txn.TxnRef, status.Rrn!, stoppingToken); // posts ledger, keyed by TxnRef
                        break;
                    case UpiResult.Failure:
                        await repo.MarkFailedAsync(txn.TxnRef, status.ReasonCode, stoppingToken);
                        break;
                    case UpiResult.Pending when clock.GetUtcNow() - txn.InitiatedAt > EscalateAfter:
                        log.LogWarning("UPI {TxnRef} still pending after {Hours} h, escalating", txn.TxnRef, EscalateAfter.TotalHours);
                        await repo.EscalateToOpsAsync(txn.TxnRef, stoppingToken);
                        break;
                    default:
                        await repo.RescheduleAsync(txn.TxnRef, txn.Attempts + 1,
                            clock.GetUtcNow() + Backoff(txn.Attempts), stoppingToken);
                        break;
                }
            }
        }
    }

    // Illustrative schedule: tune it to NPCI's current status-check limits and your PSP's.
    private static TimeSpan Backoff(int attempts) => attempts switch
    {
        < 6 => TimeSpan.FromSeconds(30),
        < 18 => TimeSpan.FromMinutes(5),
        _ => TimeSpan.FromMinutes(30)
    };
}
```

`MarkSuccessAsync` adds the money to the wallet through a ledger record whose idempotency key is the UPI transaction reference. So even if two resolver copies run at the same time, the customer gets the money once. Escalated items (sent to a person) are also checked against the next NPCI settlement report.

### 5. The recon matcher

First match exactly on the processor reference. Then give every leftover a break type. The last check proves that the breaks explain the whole difference between the two gross totals.

```csharp
public sealed record LedgerCapture(string ProviderRef, Guid PaymentId, long AmountMinor, string Currency,
                                   DateTimeOffset CapturedAt);
public sealed record SettlementLine(int LineNo, string ProviderRef, long AmountMinor, long FeeMinor, string Currency);

public enum BreakType { Timing, MissingInFile, MissingInLedger, AmountMismatch, DuplicateInFile, CurrencyMismatch }

public sealed record ReconBreak(BreakType Type, string ProviderRef, long LedgerMinor, long FileMinor, string Currency);

public sealed record ReconResult(
    IReadOnlyList<(LedgerCapture Ledger, SettlementLine Line)> Matched,
    IReadOnlyList<ReconBreak> Breaks,
    long LedgerGrossMinor,
    long FileGrossMinor)
{
    // Every minor unit of difference must be explained by a break.
    public bool FullyExplained =>
        Breaks.Sum(b => b.LedgerMinor - b.FileMinor) == LedgerGrossMinor - FileGrossMinor;
}

public static class ReconMatcher
{
    public static ReconResult Match(IReadOnlyList<LedgerCapture> ledger, IReadOnlyList<SettlementLine> file,
                                    DateTimeOffset fileCutOff)
    {
        var matched = new List<(LedgerCapture, SettlementLine)>(ledger.Count);
        var breaks = new List<ReconBreak>();
        var byRef = new Dictionary<string, SettlementLine>(file.Count, StringComparer.Ordinal);

        foreach (var line in file)
            if (!byRef.TryAdd(line.ProviderRef, line))
                breaks.Add(new(BreakType.DuplicateInFile, line.ProviderRef, 0, line.AmountMinor, line.Currency));

        foreach (var cap in ledger)
        {
            if (byRef.Remove(cap.ProviderRef, out var line))
            {
                if (line.Currency != cap.Currency)
                    breaks.Add(new(BreakType.CurrencyMismatch, cap.ProviderRef, cap.AmountMinor, line.AmountMinor, cap.Currency));
                else if (line.AmountMinor != cap.AmountMinor)
                    breaks.Add(new(BreakType.AmountMismatch, cap.ProviderRef, cap.AmountMinor, line.AmountMinor, cap.Currency));
                else
                    matched.Add((cap, line));
            }
            else
            {
                var type = cap.CapturedAt >= fileCutOff ? BreakType.Timing : BreakType.MissingInFile;
                breaks.Add(new(type, cap.ProviderRef, cap.AmountMinor, 0, cap.Currency));
            }
        }

        foreach (var orphan in byRef.Values.OrderBy(l => l.LineNo))
            breaks.Add(new(BreakType.MissingInLedger, orphan.ProviderRef, 0, orphan.AmountMinor, orphan.Currency));

        return new(matched, breaks, ledger.Sum(c => c.AmountMinor), file.Sum(l => l.AmountMinor));
    }
}
```

When you run `Match` on the week-5 example, you get 18,410 matched pairs and 8 breaks:

- 2 timing;
- 1 amount mismatch;
- 2 missing in file;
- 3 missing in ledger.

`FullyExplained` is true: 15,000 + (10,000 − 9,000) + 19,000 − 27,000 = 8,000 minor units. This is the **$80.00** gap.

In a real system:

- run it once per currency (a sum of mixed currencies has no meaning);
- add a second matching step, by details, for lines with no reference;
- send matched lines on to the leg-B check against the `camt.053` bank payment.

> **Try this yourself:** write a unit test. Give `Match` a ledger and a file where a $270 repeat and a $270 missing capture cancel each other. A totals-only recon shows zero difference. Check that this matcher still returns two breaks.

### Production checklist

"It works in the test system," Amit says. "Can I tick the boxes?"

"In week 2, the test system never timed out," Pankaj says. "Make it time out first. Then tick them."

- [ ] Every payment has a clear state machine with `AuthUnknown` and `CaptureUnknown` states. A change that is not allowed throws an error.
- [ ] Every API that moves money takes an `Idempotency-Key`. Keys are unique on (scope, key), save a request hash and replay the saved response.
- [ ] Every call to a gateway, bank or PSP carries a key built from your own IDs, the same on every retry.
- [ ] Timeouts become "unknown" and start a resolver with backoff and a deadline to escalate. Nothing asks customers to "try again".
- [ ] Webhooks: check the HMAC on the raw body and allow only a small time difference. Accept two secrets while changing them. Save to an inbox keyed by provider event ID, reply 2xx fast and process later.
- [ ] Events that are late or out of order are recognised and logged, not applied.
- [ ] Only reconciliation with the settlement file sets `Settled`.
- [ ] Every day, three-way recon (ledger, settlement file, bank statement), line by line, per currency. Breaks have a type and an age, and there is a suspense account.
- [ ] Original settlement files and statements are saved in immutable Blob Storage with a locked retention policy, with their SHA-256 recorded.
- [ ] Availability rules by money source: card and ACH money has withdrawal limits until the take-back risk falls. Instant push money is available at once.
- [ ] Instant payments going out pass name, speed-limit and sanctions checks before sending.
- [ ] No card number anywhere: hosted fields, network tokens, and tests in CI that check logs.
- [ ] Alerts on the number of unknown states, the age of breaks and the dispute ratio (more monitoring is in the [Observability and SRE track](#sre-story)).

## War stories

The first story is public and very big. The other two are small: a missing row and a button.

> **War story:** *The ledger that did not match the bank.* In 2024, a middleware company for banking-as-a-service went bankrupt. Its record of end-customer balances did not match its partner banks' records. The trustee (person managing the bankruptcy) first estimated that **$85 million** was missing. The CFPB's 2025 court judgment, agreed by the parties, gives a gap of **$60–90 million**. Customers could not use their money for months. **Lesson:** a ledger that is not checked every day against the bank's records is only an opinion, not a record. (Source: CFPB, listed below.)

> **War story:** *The webhook that arrived before the API response.* A payments team created its payment row only after the gateway's authorise call returned. Under heavy load, the `authorization.approved` webhook sometimes arrived first. It found no row, and the system replied 404 until the provider stopped trying. Thousands of holds expired without being used. **Lesson:** create the payment row before you call the provider. Save every webhook in an inbox, even if you cannot apply it yet.

> **War story:** *The refund that ran twice.* A support tool's "Refund" button called the refund API without an idempotency key. The response was slow, and an agent clicked twice. Two refunds settled. Nobody noticed the second one until recon showed that the refunded total was greater than the captured total. **Lesson:** refunds and payouts need idempotency as much as charges do. The state machine should also reject a refund bigger than the captured amount, as `ApplyRefund` does above.

## Interview corner

Answer each question out loud before you read the reply. The full answers, with diagrams and Chief Risk Officer follow-up questions, are in the [Tier 1](#fin-interview-tier1), [Tier 2](#fin-interview-tier2) and [Tier 3](#fin-interview-tier3) interview banks.

**Q1. What's the difference between authorisation, capture, clearing and settlement?**

Authorisation approves and holds the money. Capture claims some or all of the hold. Neither one moves money.

Clearing agrees the day's net amounts between acquirers and issuers. Settlement moves the net money, and the acquirer pays the merchant minus fees. A void cancels before clearing.

A refund is a new transaction after it. I model these as states, with "unknown" states for timeouts. I mark a payment settled only when recon matches it to the settlement file.

**Q2. A capture call to the gateway times out. What does your system do?**

It treats the result as unknown, not failed. The payment moves to `CaptureUnknown`. A resolver retries the capture with the **same** idempotency key (`cap-{paymentId}`).

So the gateway does it only once, or returns the first result. The client gets a 202 with the payment ID. If the resolver gets no answer before a deadline, it passes the case to a person, and the next settlement file decides.

ApexWealth charged 1,180 customers twice because it retried with a new request.

**Q3. Where does the fee on a $100 card payment go?**

With illustrative numbers: about $1.90 interchange to the issuer, $0.14 network fees, and $0.66 to the acquirer and gateway. So the merchant receives $97.30. Interchange is the biggest part and depends on card type, region and channel.

So negotiating with your gateway changes only the smallest part. For a wallet, this is why card top-ups are limited and bank rails are encouraged.

**Q4. How do you reconcile card payments?**

Three-way: compare the ledger with the settlement file line by line, then the file's net amount with the bank payment, per currency. Leftovers become breaks with a type and an age in a suspense account. The breaks must explain the whole gross difference, because errors can cancel each other.

## Check your understanding

**1. A top-up is authorised and captured. Has any money moved?**

<details><summary>Answer</summary>

No. Money moves at settlement, a day or two later, net of fees.

</details>

**2. What happens if a UPI timeout is treated as a failure and the customer retries?**

<details><summary>Answer</summary>

The first request can succeed late, so the customer pays twice. Treat it as unknown and check the first request.

</details>

**3. A customer who changed device an hour ago asks to send out $5,000 by FedNow. Why must the checks run before sending?**

<details><summary>Answer</summary>

FedNow is final: you have no right to call it back. A new device and a large withdrawal should cause a waiting period or an extra identity check before the payment leaves.

</details>

**4. Leg B matches, and Leg A shows a $270 repeat and a $270 missing capture. Is the day reconciled?**

<details><summary>Answer</summary>

No. The two breaks cancel each other in the totals, but both need fixing.

</details>

**5. Which proves a payment settled: the webhook, the API response or the settlement file?**

<details><summary>Answer</summary>

The settlement file, matched line by line and connected to the bank payment.

</details>

## Key takeaways

1. **"Paid" has four stages.** Authorisation and capture are promises. Clearing agrees the numbers. Settlement moves the money.
2. **Every outside call can end in "unknown".** Make it a state. Find the answer by asking, with the same reference and the same idempotency key.
3. **Use idempotency keys at both levels**: from the client to you, and from you to every provider.
4. **Webhooks are only hints.** Check them, save them in an inbox, reply fast, apply them through a state machine, and accept repeats and wrong order.
5. **Whether money can be taken back decides when it is available.** Cards and ACH can take money back for weeks or months. Instant rails cannot send it back at all.
6. **Reconcile every day, line by line, three ways.** The settlement file and bank statement are the truth. Your ledger is only a claim until they agree.
7. **Never touch card numbers.** Hosted fields and network tokens keep the PCI DSS v4.0.1 scope small.

## Next steps

- [Chapter 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger)
- [Interview bank · Tier 1, ledgers, payments, NAV, order types and security master](#fin-interview-tier1)

## Sources

This chapter is not legal, tax or investment advice. Rules and limits change. Check the current versions.

- Federal Reserve: [FedNow Service launch, 20 July 2023](https://www.federalreserve.gov/newsevents/pressreleases/other20230720a.htm) and Federal Reserve Financial Services: [FedNow transaction limit increase to $10 million](https://www.frbservices.org/news/communications/111225-fednow-transaction-limit-increase)
- Federal Reserve Financial Services: [Fedwire Funds Service disclosure (ISO 20022)](https://www.frbservices.org/wp-content/uploads/funds-service-disclosure.pdf) and [ISO 20022 harmonised data requirements](https://www.frbservices.org/news/fed360/issues/060226/industry-perspective-iso-20022-harmonized-data-requirements)
- SWIFT: [MT to ISO 20022 conversion FAQ](https://www.swift.com/standards/iso-20022/iso-20022-faqs/mt-iso-20022-conversion) and [completion of the ISO 20022 switch](https://www.swift.com/about-us/media-centre/press-releases/global-financial-community-completes-switch-iso-20022-paving-way-new-levels-cross-border-payment-speed-and-innovation-around-world)
- Bank of England: [ISO 20022 in RTGS and CHAPS](https://www.bankofengland.co.uk/payments/rtgs-renewal-programme/iso-20022)
- European Central Bank: [Instant Payments Regulation deadlines](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.en.html)
- Pay.UK: [Faster Payment System transaction limits](https://www.wearepay.uk/what-we-do/payment-systems/faster-payment-system/transaction-limits/)
- Payment Systems Regulator: [PS24/7, APP scams reimbursement maximum level](https://www.psr.org.uk/ps24-7-app-scams-reimbursement-confirming-max-level/)
- Reserve Bank of India: [Card-on-file tokenisation](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12159&Mode=0), [issuer-level CoFT](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12573&Mode=0) and [Authentication Mechanisms for Digital Payment Transactions Directions, 2025](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12898)
- NPCI: UPI product and circulars pages (the 2025 changes are summarised from secondary sources; check NPCI's current circulars)
- EMVCo: [EMV specifications (3-D Secure)](https://www.emvco.com/specifications) and [EMV Payment Tokenisation](https://www.emvco.com/emv-technologies/payment-tokenisation/)
- PCI Security Standards Council: [PCI DSS v4.0.1](https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1) and [future-dated requirements](https://blog.pcisecuritystandards.org/now-is-the-time-for-organizations-to-adopt-the-future-dated-requirements-of-pci-dss-v4-x)
- Card network dispute guides: [Visa merchant dispute management guidelines](https://usa.visa.com/dam/VCOM/global/support-legal/documents/merchants-dispute-management-guidelines.pdf) and [Mastercard chargeback guide](https://www.mastercard.us/content/dam/mccom/en-us/documents/rules/chargeback-guide.pdf)
- Nacha: ACH operating rules (return codes and windows; check the current rulebook)
- ISO 20022: message catalogue for the pain, pacs and camt business areas (iso20022.org)
- CFPB: [Synapse Financial Technologies enforcement action](https://www.consumerfinance.gov/enforcement/actions/synapse-financial-technologies-inc/) and [stipulated final judgment, September 2025](https://files.consumerfinance.gov/f/documents/cfpb_synapse-fin-tech_stipulated-final-judgment-order_2025-09.pdf)
- Microsoft Learn: [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions), [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) and [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- Microsoft Learn: [Azure Payment HSM overview](https://learn.microsoft.com/en-us/azure/payment-hsm/overview), for teams whose PCI scope includes PIN or 3DS cryptography
- Books, in general terms: Carol Coye Benson and Scott Loftesness, *Payments Systems in the U.S.*, for the plain-English model of rails and card economics
- FCA: [Account information services and payment initiation services](https://www.fca.org.uk/firms/account-information-services-payment-initiation-services); EU: [Directive (EU) 2015/2366 (PSD2)](https://eur-lex.europa.eu/eli/dir/2015/2366/oj/eng)
