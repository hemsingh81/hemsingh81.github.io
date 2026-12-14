---
title: Chapter 1 · How money actually moves: payment rails, clearing and settlement
track: Finance Domain
date: 2026-12-02
summary: Why "the payment succeeded" means four different things, how authorisation, capture, clearing and settlement differ, where every cent of a card fee goes, how 3-D Secure, network tokens, ACH, FedNow, Fedwire, SEPA Instant, Faster Payments and UPI actually work, what ISO 20022 messages carry, how chargebacks unfold, and how to build reconciliation, idempotent payment APIs, webhook handlers and an auth/capture state machine in .NET 10 on Azure.
---

## In short

When a customer taps "Add $100 to wallet", it feels like one event. It's at least four, spread over two or three days and five or six companies:

1. **Authorisation.** The customer's bank says "yes, this card is good for $100" and puts a **hold** on the money. No money moves.
2. **Capture.** You, the merchant, say "I'm actually taking that $100 now". Still no money moves.
3. **Clearing.** Overnight, the card network collects every capture from every merchant, works out who owes whom, and sends everyone a file.
4. **Settlement.** Real money moves between banks, net of fees. You receive **$97.30**, not $100, a day or two later.

Bank rails differ too. ACH batches payments and can bounce days later; FedNow, Faster Payments, SEPA Instant and UPI are **instant and final**; Fedwire and CHAPS move large sums one by one in central bank money.

The engineering consequences are the point of this chapter:

- A payment is a **state machine**, not a boolean, and "unknown" is one of its states.
- Every provider call can **time out with an unknown outcome**. Retrying without an **idempotency key** charges people twice.
- **Webhooks** arrive late, twice and out of order.
- Only the **settlement file** and the **bank statement** prove money moved, so you **reconcile** daily.
- Cards can be clawed back for months; instant payments can't be clawed back at all.

Key facts to anchor on (as of December 2026):

- **FedNow's network limit is $10 million** since 12 November 2025; institutions may set lower limits.
- **Fedwire Funds runs on ISO 20022** since 14 July 2025, and SWIFT's MT/MX coexistence ended on 22 November 2025.
- **EMV 3-D Secure v2.3.1** is the latest published version; v2.4.0 is in draft.
- **PCI DSS v4.0.1** is the only active version.

> 🔗 **Deep dive:** this chapter is about how money moves *outside* your system. How you record it *inside* your system, with double-entry, immutable entries and integer minor units, is [Chapter 2](#fin-ledger). The fraud, KYC and AML controls that sit on top of every rail are [Chapter 3](#fin-compliance). Securities settlement (T+1, CCPs, DVP) is a different animal and lives in [Chapter 9](#fin-risk-settlement).

## The financial crisis

### Year 1, week 2, Monday 08:10: "you charged me twice"

It's 08:10, and the operations lead hasn't taken his coat off. The support dashboard on the wall, green all weekend, now shows one red bar that keeps growing. A support agent swivels round with her headset still on. "They're all the same ticket," she says. "Every one of them." The newest is in capitals: *"YOU TOOK MY RENT MONEY TWICE."*

ApexWealth & Trade launched its wallet on a Thursday. US customers top up by card or by ACH bank pull; Indian customers top up by UPI. By Monday morning, the support queue has 1,240 tickets with the same subject line: *"Charged twice for one top-up."*

**Venkatesh Gowda**, the operations and reconciliation lead, pulls three customers' card statements. Each shows two $100.00 charges a few seconds apart. Each wallet shows one $100.00 top-up.

The cause takes an hour to find. The capture job calls the payment gateway's capture endpoint with a 10-second timeout. On Friday evening the gateway slowed down under weekend load. Some capture calls took 11 or 12 seconds. The job saw a timeout, assumed failure and **sent a new capture request**. The gateway had in fact completed the first one. Because each request was new (no idempotency key), the gateway did exactly what it was told: it captured twice.

The developer who wrote the capture job did what the gateway's quick-start sample did. The sample had no idempotency key. The code review didn't ask for one, and the test environment never timed out. The system allowed it.

### Tuesday: the money that never arrived

Tuesday brings a different ticket: *"My top-up says Processing. It's been four days."*

The wallet design said: credit the customer's wallet as **available** only when the card money has **settled**, to limit chargeback losses. That's a sensible rule. The problem was that "settled" was a flag set by a reconciliation job that was on the backlog for month 2. Nobody was reading the acquirer's daily settlement file. The money was sitting in ApexWealth's bank account; the wallets didn't know.

**Padmini Chitnis**, the CFO, asks a simple question: "How much customer money is in our bank account that isn't in any customer's wallet?" Nobody can answer it. When Venkatesh adds up the settlement files by hand, the answer is **4,300 top-ups worth $412,000**, stuck in "Processing" since Thursday.

### Wednesday: the UPI requests nobody could answer

In India, top-ups use **UPI collect**: ApexWealth sends a payment request to the customer's UPI app, the customer approves it with their PIN, and the money arrives. On Wednesday evening, during a bank's maintenance window, **1,870 collect requests worth ₹3,140,000 (₹31.4 lakh)** came back with no answer at all. Not success, not failure: a timeout.

The integration treated a timeout as a failure and told customers "Payment failed, please try again". Many did. Some of the original requests then **succeeded** late, so those customers paid twice. Others had genuinely failed, but their banks had debited them anyway and would auto-reverse days later. Customers saw money leave their bank and not arrive in the wallet.

### Week 6: the chargeback wave

Customers who were charged twice, or whose top-ups were stuck, did the obvious thing: they called their card issuer and disputed the charge. In week 6, **640 chargebacks worth $61,800** arrive in one week, each with an acquirer fee (illustrative: $15.00, so another $9,600). The acquirer's risk team emails **Vishwanath Kamat**, the CEO, to say ApexWealth's dispute ratio is now in the range that triggers network monitoring programmes, and asks for a remediation plan.

Worse, some of the disputed top-ups had already been **spent**. The customer topped up $100, sent $100 to a friend, then disputed the $100 card charge. ApexWealth loses the $100 *and* the fee.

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
    Thursday : Venkatesh reconciles three settlement files by hand
  section Week 6
    Monday : 640 chargebacks worth 61,800 dollars arrive
    Friday : Acquirer warns about the dispute ratio
```

*Every failure had the same root: the system treated a payment as one event with two outcomes, when it is several events with at least four.*

```mermaid
pie title Week 2 support tickets by cause
  "Charged twice for one top-up" : 1240
  "Top-up stuck in Processing" : 3960
  "UPI payment failed but money left my bank" : 1870
  "Other" : 430
```

### What the review found

You join in week 3 as the principal FinTech architect. Vishwanath asks you to run the review, and you open it by saying: "Nobody here was careless. We built a payments system out of the happy path, and the happy path is about 98% of traffic. This review is about the other 2%."

| # | Finding | What it caused |
|---|---|---|
| 1 | No idempotency keys on capture, refund or payout calls | 1,180 customers double-charged, $96,420 in duplicate captures |
| 2 | Timeouts treated as failures | Double charges on cards, double debits on UPI |
| 3 | No reconciliation of the acquirer settlement file | $412,000 of settled money invisible to wallets |
| 4 | No reconciliation against the bank statement | Nobody could prove the cash in the bank matched the ledger |
| 5 | Webhooks processed without signature checks or de-duplication | A replayed "capture succeeded" webhook credited one wallet twice in testing |
| 6 | Top-ups spendable before chargeback risk had passed | Funds disputed after being sent on |
| 7 | One "status" column with values `OK` and `FAILED` | No way to represent "authorised but not captured" or "unknown" |

Padmini adds the finance view: "Until we can tie our ledger to the settlement file and the bank statement every morning, we don't know what we owe customers. That's not a payments problem. That's a solvency question."

> **Mini-challenge:** someone in the review suggests a quick fix: raise the capture timeout from 10 seconds to 30, since the slow calls took 11 or 12. Would that have stopped the double charges?

<details><summary>Answer</summary>

It would have stopped *that Friday's* duplicates, and nothing else. A gateway can be slower than any number you pick, a connection can drop **after** the gateway has committed, and the capture job can crash between sending and reading the reply. Each of those leaves the same question, "did it happen?", and a retry without a key answers it by charging again. A longer timeout also ties up a worker for longer on every slow call. The real fix is two things together: an idempotency key, so the retry is harmless, and an "unknown" state, so nobody assumes failure.

</details>

The rest of this chapter is what you teach the team in weeks 3 and 4, and what they build.

## How the business actually works

### Four verbs: authorise, capture, clear, settle

**In plain English:** "the payment went through" hides four separate steps. First the customer's bank agrees to set money aside. Then you claim it. Then everyone's claims are totted up. Only then does money actually move between banks. Each step can fail, and each happens at a different time.

Think about checking into a hotel. At the front desk, they swipe your card and **put a hold** of $300 on it "for incidentals". Your available credit drops by $300, but nobody has been paid. That's **authorisation**.

When you check out, the bill is $240. The hotel tells the bank "take $240 of that hold". That's **capture**. The rest of the hold is released.

That evening, the hotel's bank sends all of the day's captures to the card network. The network works out, across millions of merchants and thousands of banks, how much each bank owes each other bank. That's **clearing**: agreeing the numbers.

The next day, the banks actually move the money, in net amounts, through the network's settlement banks. The hotel's bank pays the hotel, minus fees. That's **settlement**: moving the money.

Where the analogy breaks: the hotel sees the bill shrink from $300 to $240, so it captures less than it authorised. A wallet top-up is almost always captured in full. And a hotel can't capture a hold that has quietly expired after you've checked out; nor can ApexWealth, which is why the capture job runs within minutes, not days.

| Stage | Plain English | Money moves? | Who does it | Typical timing |
|---|---|---|---|---|
| Authorisation | "Is this card good for $100? Hold it." | No, a hold is placed | Issuer, via the network | Seconds |
| Capture | "I'm taking $100 of that hold." | No | Merchant, via gateway and acquirer | Seconds to days later |
| Clearing | "Here are all today's captures; who owes whom?" | No, numbers agreed | Network, between acquirers and issuers | Overnight, in batches |
| Settlement | "Pay the net amounts." | Yes, between banks | Network settlement banks, then acquirer to merchant | Next business day or two |
| Funding | "Acquirer pays the merchant's bank account." | Yes | Acquirer, often by ACH or wire | Per the acquirer contract |

Three things trip engineers up:

- **Authorisation is not money.** A hold expires if you don't capture it (how long depends on current network rules). Crediting a wallet at authorisation is lending.
- **Capture is not money either.** It's a promise, subject to fees, chargebacks and the acquirer's risk holds.
- **Settlement is net.** You get one bank credit for the day's total minus fees, refunds and chargebacks. Matching it back to 18,000 captures is reconciliation.

ApexWealth **authorises and captures separately** for top-ups, so fraud checks can run in between, and captures within minutes if they pass.

**A worked example: one $100.00 top-up, as three parties see it.** A customer in Ohio tops up at 10:02 on a Monday. The times are illustrative; the amounts use this chapter's fee table.

| When | Step | Customer's bank shows | ApexWealth's wallet shows | ApexWealth's bank account |
|---|---|---|---|---|
| Mon 10:02:00 | Authorised | $100.00 pending | Top-up started | Nothing |
| Mon 10:02:01 | Fraud checks pass, captured | $100.00 pending | $100.00 pending | Nothing |
| Mon 23:00 | Acquirer cut-off; capture goes into the day's batch | $100.00 pending | $100.00 pending | Nothing |
| Tue overnight | Cleared by the network | $100.00 posted | $100.00 pending | Nothing |
| Wed morning | Settled and funded | $100.00 posted | $100.00 pending, matched by recon | +$97.30, inside one net credit |
| After the risk window | Released | $100.00 posted | $100.00 available | $97.30 |

Notice the two columns that never agree until Wednesday. The customer's bank thinks the money left on Monday; ApexWealth's bank sees it two days later, $2.70 lighter. Every one of the week-2 tickets lived in that gap.

> **Boundary check:** the four verbs describe **card** payments, and mostly "dual-message" ones, where authorisation and clearing are separate messages. Some debit networks use single messages that authorise and clear in one go. Push rails such as FedNow and UPI have no separate capture at all: the payer's bank sends the money and it's final. Don't force a bank transfer through an auth/capture state machine it doesn't have.

**Edge cases and exceptions:**

- **The hold expires before you capture.** The capture may be declined, or accepted at a worse interchange rate. Capture within minutes for top-ups, and treat `AuthExpired` as a real end state, not an error.
- **Partial capture.** If you capture less than you authorised, release the remainder explicitly unless your processor documents that it does it for you; otherwise the customer sees a lingering hold.
- **Over-capture.** Capturing more than the authorisation is allowed only in narrow merchant categories, such as tips. A wallet never does it, and the state machine later in this chapter rejects it.
- **The 23:00 cut-off.** A capture at 23:04 lands in tomorrow's batch. That's a timing break in reconciliation, not a lost payment.

> **Mini-challenge:** a $100.00 top-up is authorised at 10:02, and at 10:02:01 the fraud check says "no". Nobody captures. What does the customer see for the next few days, and what should the system have done?

<details><summary>Answer</summary>

Without a void, the $100.00 hold sits on the customer's card until the issuer lets it lapse, which can take days. To the customer it looks exactly like being charged for nothing, and some will dispute it. The system should send a **void** (authorisation reversal) as soon as it decides not to capture, so the issuer releases the hold, usually within minutes or hours.

</details>

### Voids, refunds and reversals

**In plain English:** how you undo a card payment depends on how far it has travelled. Catch it before it's claimed, and you simply tear it up. Once it has been claimed and cleared, you can only send a new payment back the other way.

**The everyday analogy:** in a restaurant, if you spot a mistake on the bill before you pay, the waiter tears it up and prints a new one. Once you've paid and left, the restaurant can't un-pay you; it hands you cash from the till, a new transaction. If you go over the restaurant's head and complain to your bank, that's a chargeback.

Undoing a card payment depends on how far it has got:

| You want to undo it... | It's called | Effect on the customer | Cost to you |
|---|---|---|---|
| After authorisation, before capture | **Void** (authorisation reversal) | Hold released, often within minutes or hours, depending on the issuer | Usually little or nothing |
| After capture, before the clearing cut-off | **Void of the capture** (some processors allow it) | Never appears on the statement | Usually little or nothing |
| After clearing | **Refund** (a credit transaction) | Charge appears, then a separate credit days later | You usually keep paying the original fee (check your contract) |
| The customer's bank forces it | **Chargeback** | Customer gets money back; you must prove your case to recover it | Amount plus a dispute fee |

A **refund** is not a deletion. It is a new transaction flowing in the opposite direction, with its own clearing and settlement. That's exactly the "reversal, not edit" idea that [Chapter 2](#fin-ledger) builds the whole ledger on.

> **Boundary check:** a void releases the hold from your side, but **when** the customer sees the money again is the issuer's decision. Some issuers release in minutes, some wait for the hold to lapse. Tell customers "your bank will release the hold", never "you'll see it in five minutes". And a refund never returns the original fee in most contracts, so refunding a duplicate still costs you.

**Edge cases and exceptions:**

- **Refund to a closed or replaced card.** The issuer usually routes it to the new card, but sometimes it bounces back. Keep a fallback (a wallet credit or a bank transfer, per your policy) and a break type for it.
- **Refund after a chargeback has opened.** The customer can end up with the money twice. Once a dispute is open, stop refunds on that payment and handle it through the dispute.

> **Mini-challenge:** on day 40 a customer disputes a $100.00 top-up with their bank. On day 41, not knowing, a support agent clicks "Refund". What happens to the money, and how does this chapter's state machine stop it?

<details><summary>Answer</summary>

The chargeback has already taken $100.00 back from ApexWealth. The refund sends another $100.00, so the customer is paid twice and ApexWealth also pays the dispute fee. In the [state machine](#fin-payments/h-the-card-payment-state-machine), `Disputed` has no `RefundConfirmed` transition, so the refund is rejected as illegal. The support tool should check the payment's state before it offers the button at all.

</details>

### The four-party card model

**In plain English:** when a customer pays by card, their bank and your bank never talk directly. A card network sits between them and routes the messages, and a gateway sits between you and your bank. Knowing who's who tells you who can say no, who takes the fee and who you phone when it breaks.

**The everyday analogy:** an international letter. You hand it to your local post office (the acquirer), which passes it to the international sorting centre (the network), which delivers it to the recipient's post office (the issuer). The recipient's post office decides whether to accept it. Where the analogy breaks: the letter (the authorisation message) travels in a second, but the money doesn't travel with it. It follows days later, in bulk, by a different route.

A card payment involves four core parties, plus two intermediaries that every merchant meets:

| Party | Who they are | What they do | ApexWealth example |
|---|---|---|---|
| **Cardholder** | The person paying | Owns the card | A customer in Ohio topping up $100 |
| **Issuer** | The cardholder's bank | Approves or declines, bills the cardholder, carries their credit risk | The customer's bank |
| **Merchant** | The business being paid | Sells something, requests auth and capture | ApexWealth, selling wallet balance |
| **Acquirer** | The merchant's bank for cards | Connects the merchant to networks, pays the merchant, carries the merchant's risk | ApexWealth's acquiring bank |
| **Card network** | The scheme | Routes messages, sets the rules, runs clearing and settlement between issuers and acquirers | A card network (named here only as a category) |
| **Gateway / processor** | Technology between the merchant and acquirer | Takes the API call, tokenises the card, talks to the acquirer, sends webhooks | ApexWealth's payment provider |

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

*Messages travel the solid path in about a second. Money travels the dotted paths a day or more later.*

> **Boundary check:** not every card scheme has four parties. In a **three-party** scheme, the network itself issues the cards and signs up the merchants, so the issuer, network and acquirer are one company. The flows are similar, but fees and dispute rules come from one contract. Check which model each card brand you accept uses before you design fee or dispute reporting around it.

**Edge cases and exceptions:**

- **Stand-in processing.** If the issuer is down, the network may approve or decline on its behalf within limits the issuer has set. You get an approval that the issuer learns about later, so it can still be disputed.
- **Payment facilitators.** Many small merchants don't have their own acquirer contract; their gateway is the merchant of record and they are sub-merchants. Who answers for a chargeback then depends on that contract.

> **Mini-challenge:** the gateway returns "declined". Which party actually made that decision, and who can tell you why?

<details><summary>Answer</summary>

Almost always the **issuer**, or the network standing in for it. The gateway and acquirer only pass on the decline code. Only the cardholder can ask the issuer for the real reason, so the app should show a helpful message ("your bank declined this; try another method or contact them") rather than retrying the same card.

</details>

Here is the authorisation and capture for one $100 top-up, step by step:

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

*Two separate calls, two separate idempotency keys. If the capture call times out, the retry carries `cap-7f3a` again and the gateway returns the original result instead of capturing twice.*

And here is what happens overnight and the next morning:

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

*Clearing agrees the numbers; settlement moves the money. The settlement report is the only document that ties one bank credit back to thousands of captures.*

### Where the money goes: a $100 top-up, cent by cent

**In plain English:** card payments aren't free. Three groups take a slice of every one: the customer's bank, the card network and your payment provider. The slices are part percentage, part fixed fee.

**The everyday analogy:** selling a house through an agent. The buyer pays the full price; the agent, the solicitor and the land registry each take their cut; you receive what's left. Where the analogy breaks: you can't negotiate the biggest cut, interchange, at all. It's set by the network for the issuer.

When a customer tops up $100 by credit card, ApexWealth doesn't receive $100. The difference is the **merchant discount**: the total of everyone's fees. All the numbers below are **illustrative**. Real interchange depends on the card type, the network, the country, the merchant category, whether the card was present and many other factors, and it changes; check the current network rate tables and your acquirer contract.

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

*Interchange is the biggest slice of the fee, and it goes to the cardholder's bank, not your provider. That's why negotiating with your gateway moves only the smallest slice.*

Interchange pays for the issuer's credit risk, fraud losses and rewards, which is why **debit** is usually cheaper than credit (US debit interchange for large issuers is regulated; check the current rules).

The same $100 top-up across funding methods, illustrative:

| Funding method | Cost on $100.00 | Net received | Arrives | Can be clawed back? |
|---|---|---|---|---|
| Credit card | $2.70 | $97.30 | T+1 to T+2 | Yes, chargebacks for months |
| ACH debit (pull) | $0.25 | $99.75 | 1–3 business days | Yes, returns |
| FedNow or RTP credit (customer pushes) | $0.05 | $99.95 | Seconds | No, final |

And in India:

| Funding method | Illustrative cost on ₹10,000.00 | Net received | Notes |
|---|---|---|---|
| UPI (push from the customer's app) | ₹0.00 | ₹10,000.00 | UPI P2M is zero-MDR for most merchants under current government policy; check the current rules and your PSP contract |
| Domestic credit card, 1.80% MDR | ₹180.00 + 18% GST on the fee = ₹212.40 | ₹9,787.60 | GST rate on MDR shown as an example; check the current rules |

> **Aha!** For a wallet, card top-ups are expensive *and* reversible. That's why most wallets steer users to bank rails for large top-ups and cap card top-ups. Vishwanath's week-4 decision: card top-ups capped at $500 per day, with ACH and instant bank transfers promoted in the app.

If ApexWealth credits the full $100, it absorbs $2.70 as a processing expense; passing it on is a surcharge, governed by network and local rules. [Chapter 2](#fin-ledger) shows the journal entries.

> **Boundary check:** the table assumes **interchange-plus** pricing, where each slice is visible. On a **blended** price ("2.9% + $0.30, all in"), you see only the total, and you can't tell whether a fee change came from the issuer or the provider. Some acquirers also invoice fees monthly instead of netting them from each day's funding, which changes what the bank credit looks like. Know which you have before you build reconciliation.

**Edge cases and exceptions:**

- **Fixed fees punish small amounts.** The $0.10 and $0.30 fixed parts barely matter on $100, but they dominate a $10 top-up (see the mini-challenge).
- **Premium and corporate cards** carry higher interchange than standard consumer cards. A shift in your card mix moves your fee line without any contract change.

> **Mini-challenge:** using the same illustrative rates, what does a **$10.00** card top-up cost, as a percentage?

<details><summary>Answer</summary>

Interchange: 1.80% of $10.00 is $0.18, plus $0.10, so $0.28. Network: 0.14% is $0.014. Acquirer and gateway: 0.36% is $0.036, plus $0.30, so $0.336. Total $0.63, or **6.3%**, against 2.7% on $100. That's why many wallets set a minimum card top-up, and why fixed fees, not percentages, decide the cost of small payments.

</details>

### 3-D Secure: proving the cardholder is there

**In plain English:** online, a shop can't see your face or your card. 3-D Secure lets **your own bank** check it's really you, usually invisibly, sometimes by sending you a code or a banking-app prompt.

**The everyday analogy:** a hotel receptionist who doesn't recognise you rings the guest in room 412 to ask whether they're expecting a visitor. Most of the time she recognises your face and waves you through without calling (frictionless). Where the analogy breaks: the "receptionist" here is the card issuer, not ApexWealth, so ApexWealth can't decide who gets challenged. It can only send good data to make a frictionless approval more likely.

For online card payments, the merchant can't see the card or the person. **EMV 3-D Secure (3DS)** lets the **issuer** authenticate the cardholder during checkout, before authorisation. The latest **published** version is **EMV 3DS v2.3.1** (August 2022); **v2.4.0** is in draft (Draft 1 dated June 2026). Check EMVCo's specifications page for the current status before you name a version in a contract.

The gateway's **3DS Server** sends the issuer's **Access Control Server (ACS)** device and account data. Low risk means a silent **frictionless** approval; higher risk means a **challenge** (a one-time code or banking-app approval). Either way you get an **authentication value** and **ECI** to include in the authorisation.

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

*A frictionless flow takes a second and the customer never sees it. A challenge adds friction and costs conversions, which is why issuers prefer to avoid it.*

Why you care:

- **Liability shift.** For many fraud-related disputes, a successfully authenticated transaction moves fraud liability from the merchant to the issuer. The exact rules depend on the network, the region and the reason code, and they change; check the current network rules.
- **Regulation.** In the EU and UK, Strong Customer Authentication under PSD2 (still the law; PSD3 and the PSR aren't yet in force) makes 3DS the normal route for online card payments, with defined exemptions. In India, the RBI's **Authentication Mechanisms for Digital Payment Transactions Directions, 2025** (effective 1 April 2026) require two distinct factors for every domestic digital payment, one of them dynamic for card-not-present payments.

**A worked example, illustrative numbers.** Of 1,000 card top-ups on a Monday, 920 are approved frictionlessly and 80 are challenged. Of the 80, 68 pass and 12 customers give up. ApexWealth loses 12 top-ups to friction, but holds evidence on 988 that the real cardholder authenticated them. When fraud-reason disputes arrive on any of those 988, the liability usually shifts to the issuer, per current network rules.

> **Boundary check:** 3DS proves **who** paid, not that the payment was **right**. The liability shift covers fraud-type disputes ("I didn't make this payment"). It doesn't cover "charged twice", "never received" or "cancelled" disputes, which made up much of week 6. A successful challenge also expires: you can't reuse one authentication for a different amount.

**Edge cases and exceptions:**

- **The issuer's ACS is unavailable.** You may get an "attempted" result instead of a full authentication. Liability rules for attempts vary by network; record exactly what came back.
- **Recurring and merchant-initiated payments** (an automatic monthly top-up) can't challenge a customer who isn't there. Authenticate the first payment and reference it on later ones, as your gateway documents.
- **Exemptions** (low value, transaction risk analysis) in Europe skip the challenge, but usually hand fraud liability back to whoever asked for the exemption.

> **Mini-challenge:** a customer whose $100.00 top-up passed a 3DS challenge disputes it with reason "duplicate processing", because of the week-2 double capture. Does the 3DS result win the dispute?

<details><summary>Answer</summary>

No. The customer isn't claiming fraud; they're saying they were charged twice, and they were. 3DS proves they authorised **one** payment. The right move is a proactive refund of the duplicate before the dispute, which costs less than losing it.

</details>

### Network tokenisation: never hold the card number

**In plain English:** instead of keeping the customer's real card number, you keep a stand-in number that only works for your business, and only with a fresh one-time code. Steal it, and it's nearly useless elsewhere.

**The everyday analogy:** a hotel key card. It opens one room, for one stay, and reception can cancel and reissue it in seconds. The card number is the master key that opens every door. Where the analogy breaks: a stolen token can still be used at **your** checkout if an attacker controls a customer's account, so tokenisation protects card numbers, not accounts.

If you store the card number (the **PAN**), your systems are in **PCI DSS** scope. **Network tokenisation** replaces the PAN with a **payment token** from a **Token Service Provider** (TSP), run by the network or issuer. The token is **domain-restricted** (to one merchant or channel), is used with a fresh **cryptogram** per transaction, and **survives card reissue**.

| | Stored PAN (old way) | Gateway token | Network token |
|---|---|---|---|
| Who creates it | Nobody: you store the real number | Your gateway | The card network's TSP |
| Works with another gateway? | Yes, which is the risk | No, gateway-specific | Yes, if your new gateway supports network tokens |
| Updated on card reissue? | No | Sometimes, via account updater services | Yes, by the network |
| Your PCI scope | Full | Reduced | Reduced |
| India rules | Not allowed for merchants since 30 Sep 2022 | Allowed as an interface to CoFT | Card-on-file tokenisation (CoFT) |

In India, **only issuers and networks may store card data**; merchants had to purge it by **30 September 2022**. ApexWealth's week-4 rule: **no PAN ever touches its servers.** Hosted card fields, network tokens, and only the last four digits stored for display.

> **Boundary check:** tokens shrink PCI DSS scope; they don't remove it. The page that loads the hosted card fields is still in scope, including the payment-page script requirements 6.4.3 and 11.6.1. And not every issuer supports network tokens yet, so you'll run gateway tokens alongside them for some cards.

**Edge cases and exceptions:**

- **Token provisioning fails** for some issuers or card types. Fall back to the gateway's token and record which kind each saved card is.
- **Switching gateways.** Network tokens can move with you if the new gateway supports them; gateway tokens need a migration the old gateway must agree to. Ask about it before you sign, not when you leave.

> 🔗 **Deep dive:** the architecture of PCI scope reduction (hosted fields, tokenisation, segmentation) is in [PCI scope reduction: don't protect card numbers you never touch](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) in the Enterprise Architecture track, the threat-modelling approach is in [Chapter 6 of the Security track](#sec-threat-modeling), and the principal-level PCI scoping questions are in the [Security Tier 3 interview bank](#sec-interview-tier3). Card numbers turning up in logs, and the audit that finds them, are [Chapter 3](#fin-compliance)'s crisis.

### Bank rails: how money moves without a card

Cards ride on top of the banking system. Underneath, banks move money through **payment rails**: shared systems with rules, operators and settlement accounts, usually at the central bank. Two questions sort every rail:

1. **Gross or net?** A **gross** rail settles each payment individually, in full, as it happens. A **net** rail collects many payments and settles only the difference between what each bank owes and is owed, at set times. Net is cheaper on liquidity; gross removes the risk that a bank fails between payment and settlement.
2. **Push or pull?** In a **push** (credit transfer), the payer's bank sends money out. In a **pull** (direct debit), the payee asks for money from the payer's account under a mandate. Pulls can bounce; pushes can't, but pushes can be sent to the wrong person or to a fraudster.

An analogy: a net rail is a group of friends who keep a tab all week and settle up on Friday with one transfer each. A gross rail is paying cash for every round as you order it.
Where the analogy breaks: on a real net rail, the central bank or the rail operator stands behind Friday's settle-up with rules and collateral, so one friend skipping town doesn't leave everyone else short.

#### ACH: batches, windows and returns

The US **Automated Clearing House** network moves payroll, bill payments and account-to-account transfers in **batches**. The rules are set by **Nacha**; the Federal Reserve (FedACH) and a private operator run the clearing. ApexWealth uses ACH **debits** to pull top-ups from a customer's bank account, with the customer's authorisation.

**In plain English:** ACH is the slow, cheap, batch rail. You send a file of "please take $X from this account" requests, they're delivered overnight, and the money arrives a day or so later. But the customer's bank can still send it back days, or weeks, afterwards.

**The everyday analogy:** the office post tray that's collected at five o'clock. Whatever's in it goes out tonight; whatever misses it waits until tomorrow. And a letter can come back "return to sender" long after you've forgotten posting it.

ApexWealth's bank (the **ODFI**) sends a file of debit entries to the ACH operator before a submission window closes; the operator delivers them to each customer's bank (the **RDFI**) and settles the **net** amounts between banks on the settlement date. If the customer's bank can't post a debit, it sends a **return** with a reason code.

Returns are what make ACH dangerous for a wallet. The money looks settled, then comes back:

| Return code | Meaning | Typical window (check the current Nacha rules) | Wallet risk |
|---|---|---|---|
| R01 | Insufficient funds | About 2 banking days after settlement | Customer spent money they didn't have |
| R02 | Account closed | About 2 banking days | Often fraud or a stale account |
| R03 | No account, or unable to locate | About 2 banking days | Typo, or a fake account number |
| R10 | Customer says the debit wasn't authorised | Up to about 60 calendar days for consumer accounts | The long tail: account takeover or friendly fraud |

**Same Day ACH** adds several same-day settlement windows with a per-payment cap; check the current Nacha rules for the windows and the limit.

A worked example of the risk. A new customer pulls **$1,000** by ACH on Monday:

| Day | Event | Wallet balance shown | ApexWealth's exposure if funds were made available on settlement |
|---|---|---|---|
| Monday | Debit submitted in the evening window | $1,000 pending | $0 |
| Tuesday | Settlement date, cash arrives in ApexWealth's bank | $1,000 available (if released) | $0, cash in hand |
| Tuesday 14:00 | Customer sends $1,000 out by instant payment | $0 | $1,000 at risk |
| Wednesday | Customer's bank returns R01 | -$1,000 | **$1,000 lost**, cash pulled back |

ApexWealth's week-4 rule: ACH top-ups become **available in tiers**. Up to $250 at settlement for customers with good history, the rest after the short return window, and instant outbound payments of ACH-funded money are limited for new customers until the unauthorised-return risk has faded. [Chapter 3](#fin-compliance) sets those limits by risk score; [Chapter 2](#fin-ledger) shows how "pending", "held" and "available" are separate balances.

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

*Settlement isn't the end. For a pull payment, the return window is part of the payment's life.*

> **Boundary check:** "settled" on ACH means the banks have moved money, not that the money is yours to keep. Same Day ACH speeds up settlement; it doesn't shorten the return windows. Never let ACH-funded money leave by an instant rail before you've decided how much return risk you'll carry.

**Edge cases and exceptions:**

- **Notification of change (NOC).** The customer's bank accepts the debit but says "this account number has changed". Update the stored details before the next debit, or the next one may fail.
- **A return after the customer has gone.** The money was withdrawn and the account is empty. The wallet goes negative, and the loss becomes a collections problem. That's why availability is tiered.

> **Mini-challenge:** a customer with a good history pulls $1,000 by ACH on Monday, and it settles on Tuesday morning. Under the week-4 rule, how much can they send out by instant payment on Tuesday afternoon?

<details><summary>Answer</summary>

**$250**, the amount available at settlement for customers with good history. The remaining $750 becomes available after the short return window, which protects ApexWealth from the R01 loss in the table above. For a new customer, instant outbound payments of ACH-funded money are limited even further.

</details>

#### FedNow and instant credit transfers

The **FedNow Service**, run by the Federal Reserve Banks, went live on **20 July 2023**. It is an **instant, 24x7x365 credit transfer** rail: the payer's bank pushes money, the payee's bank confirms, and the funds are available in seconds. Settlement is **final and irrevocable**, in central bank money, one payment at a time.

**The everyday analogy:** handing someone cash across a counter. It's instant and it's done; if you handed it to the wrong person, you have to ask for it back, and they can say no.

The network limit started at $500,000, rose to $1 million in June 2025, and has been **$10 million since 12 November 2025**. **Institutions may set lower limits**, and most do for consumer accounts. FedNow speaks **ISO 20022** natively.

For ApexWealth, instant rails flip the risk:

- **Incoming** instant payments are perfect top-ups: final, cheap, available immediately. No chargebacks, no returns.
- **Outgoing** instant payments (wallet withdrawals) are final too. If a fraudster takes over an account and withdraws $5,000 by FedNow, there is no recall button. The controls must happen *before* sending: confirmation of the payee's name, velocity limits, new-payee cooling-off periods, device checks ([Chapter 3](#fin-compliance)).

> **Boundary check:** "final" means no clawback **by right**. The rail lets the sender's bank ask for a return, but the receiving bank and its customer don't have to agree, and a fraudster's mule account is usually empty by then. Plan as if every outbound instant payment is gone for good.

**Edge cases and exceptions:**

- **The receiving bank is offline.** An instant payment is rejected, not queued for later. Show the customer a clear failure and let them choose another rail.
- **Your bank's limit is lower than the network's.** The $10 million network limit is irrelevant if your partner bank caps consumer payments far lower. Read your own limits from configuration, not from this page.

#### RTGS: Fedwire and CHAPS

A **real-time gross settlement** (RTGS) system is the central bank's own ledger of bank balances. Each payment moves money from one bank's central bank account to another's, immediately and individually. It's where large, time-critical payments go: house purchases, interbank lending, securities settlement legs.

- **Fedwire Funds** is the US RTGS. It moved to **ISO 20022** in a single cutover on **14 July 2025**, replacing its old proprietary format. Some deferred items (hybrid postal address, investigation messages) were scheduled for the November 2026 release; check the current Fedwire release notes for what actually went live. Its operating hours are business-day hours, not 24/7; check the current schedule.
- **CHAPS** is the UK's RTGS-based high-value system, run by the Bank of England, on **ISO 20022 since 19 June 2023**. Rejection of unstructured addresses has been deferred to the November 2027 release.

ApexWealth touches Fedwire only for treasury: moving large balances between its safeguarding account and its operating account, and (in year 3) funding securities settlement.

#### SEPA Instant and Verification of Payee

In the euro area, **SEPA Instant Credit Transfer** sends euros between accounts in seconds, 24/7. The **Instant Payments Regulation (EU) 2024/886** made it mandatory, in phases:

| Requirement | Euro-area PSPs | Non-euro-area PSPs | Payment and e-money institutions |
|---|---|---|---|
| Receive instant payments | 9 Jan 2025 | 9 Jan 2027 | 9 Apr 2027 |
| Send instant payments | 9 Oct 2025 | 9 Jul 2027 | 9 Apr 2027 (euro area); 9 Jul 2027 (non-euro) |
| Instant no more expensive than standard | 9 Jan 2025 | 9 Jan 2027 | — |
| **Verification of Payee** | **9 Oct 2025** | 9 Jul 2027 | — |

**Verification of Payee (VoP)** checks the payee's name against the IBAN before the payer confirms (match, close match, no match), for instant and ordinary transfers. Push payments are final, so warning people they're paying the wrong name is the cheapest fraud control. The regulation also sets a ten-second execution target; check the current text.

#### UK Faster Payments

**Faster Payments**, operated by **Pay.UK**, runs 24/7/365 with a **£1 million** scheme transaction limit (since February 2022); individual banks set lower limits. The UK's name check before payment is **Confirmation of Payee**; check the current Pay.UK and PSR rules for who must offer it.

Since **7 October 2024**, victims of **authorised push payment (APP) scams** over Faster Payments must be reimbursed, up to **£85,000 per claim** (PSR policy statement PS24/7; the same cap applies to CHAPS). For a wallet, APP reimbursement is a direct P&L line, so outbound fraud controls pay for themselves.

#### UPI: India's real-time rail

**UPI** (Unified Payments Interface), run by **NPCI**, is the rail ApexWealth's Indian customers use for nearly everything. Its design is different from the rails above, and it's worth understanding properly.

The parties:

| Party | Role | ApexWealth example |
|---|---|---|
| Payer PSP | The app the payer uses (a bank's app or a third-party app) | The customer's UPI app |
| Remitter bank | The payer's bank, which debits the account | The customer's bank |
| **NPCI UPI switch** | Routes every request, enforces rules, keeps the central record of status | The switch |
| Payee PSP | The app or bank service of the person or merchant being paid | ApexWealth's PSP bank |
| Beneficiary bank | The payee's bank, which credits the account | ApexWealth's collection account bank |

People are addressed by a **UPI ID** (like `name@bank`), and every payment is authenticated in the payer's own app with a UPI PIN (or on-device biometrics, per NPCI's October 2025 circular as reported; check the current limits).

- **Push (pay):** the customer starts the payment, by QR code or an "intent" link that opens their UPI app with the amount filled in. The safer pattern.
- **Collect (pull):** ApexWealth requests money and the customer approves it. Collect was abused by fraudsters, so **NPCI stopped P2P collect from 1 October 2025** (per secondary sources). Merchant collect is a separate flow; check the current NPCI circulars.

UPI **confirms in seconds** to the customer, while banks settle through NPCI in **several net cycles a day**.

**The unknown-status problem.** With four or five hops, one slow bank can make a request **time out** with no final answer. The money may or may not have left the payer's account. That's what broke ApexWealth in week 2.

**The everyday analogy:** you hand a parcel to a courier, and the tracking page goes blank. The parcel isn't lost and it isn't delivered; it's somewhere you can't see. Sending a second parcel doesn't find the first one. Ringing the courier with the **same** tracking number does.

**A worked example: one ₹5,000.00 collect request, before and after.**

| Time | Week 2 design | Week 4 design |
|---|---|---|
| 21:40 | Request `UPI-88412` sent | Request `UPI-88412` sent |
| 21:41 | Timeout; app says "Payment failed, try again" | Timeout; state `Unknown`; app says "We're confirming your payment" |
| 21:42 | Customer approves a **new** request, `UPI-88530`; it succeeds | Status checks on `UPI-88412` return "pending" |
| 21:47 | `UPI-88412` succeeds late: customer has paid ₹10,000.00 for one top-up | Status check returns success; wallet credited ₹5,000.00 once |
| Next day | Ticket, refund, possibly a complaint to the bank | Nothing to do |

The rules for unknown status:

1. **A timeout is "unknown", not failure.** Tell the customer "We're confirming your payment", never "try again".
2. **Never re-initiate with a new transaction ID.** That's a second payment.
3. **Check the status of the original reference** with backoff until it's final (NPCI's API has a status check; shape only, check the current specification).
4. **Respect the RBI's turnaround times** for auto-reversing failed debits, which carry customer compensation if missed; check the current circular.
5. **Reconcile against the settlement report** each cycle.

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

*The fix for week 2 in one picture: a timeout starts a status-check loop on the same reference, never a new payment.*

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

*"Unknown" is a first-class state with only two ways out: success or failure, as reported by the switch. Customers never cause a transition out of it.*

> **Boundary check:** a status check tells you what the switch knows now; it isn't the last word on money. A small number of transactions stay pending for hours, and only the settlement report or the bank's reversal closes them. The resolver needs a deadline after which a person, not a loop, takes over.

**Edge cases and exceptions:**

- **Status-check rate limits.** NPCI has capped how often PSPs may call status-check APIs (reported in 2025 as a minimum wait before the first check and a few checks per window). The 30-second and 5-minute schedule here is illustrative; tune it to the current circular and your PSP's limits.
- **Debited, then failed.** The customer's bank debited the money but the switch reports failure. The bank must auto-reverse within the RBI's turnaround time; tell the customer that, and don't credit the wallet.

> **Mini-challenge:** while `UPI-88412` is `Unknown`, the customer taps "Top up ₹5,000" again. Should the app allow it?

<details><summary>Answer</summary>

It can, but only as a clearly **separate** top-up, after showing that ₹5,000.00 is already being confirmed ("Do you want to add another ₹5,000?"). Silently allowing it recreates week 2; blocking all top-ups for hours punishes the customer for the bank's slowness. The original reference is never re-sent as a new payment either way.

</details>

#### The rails side by side

| Rail | Push or pull | Speed to payee | Settlement | Final? | Hours | Limit (scheme) | Main wallet risk |
|---|---|---|---|---|---|---|---|
| Cards | Pull | Seconds to authorise; T+1–T+2 funding | Net, via the network | No, chargebacks for months | 24/7 | Card and issuer limits | Chargebacks, friendly fraud |
| ACH | Both | Same day to 2 days | Net, batches | No, returns | Business-day windows | Same Day ACH cap; check Nacha | Returns, especially R10 |
| FedNow | Push | Seconds | Gross, central bank money | Yes | 24x7x365 | $10M network; banks set lower | Fraudulent outbound payments |
| Fedwire Funds | Push | Seconds | Gross, central bank money | Yes | Business days | None practical | Operational errors on big sums |
| SEPA Instant | Push | Seconds | Per the scheme and clearing house | Yes | 24/7 | Per the scheme and PSP limits | APP fraud, mitigated by VoP |
| Faster Payments | Push | Seconds | Deferred net, with prefunding | Yes | 24/7 | £1M; banks set lower | APP fraud, reimbursed to £85,000 |
| UPI | Push (and merchant collect) | Seconds | Net, several cycles a day | Yes, once successful | 24/7 | Per NPCI and bank limits | Unknown status, mule accounts |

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

*For a wallet, the top half needs holds before money can leave. The bottom right needs checks before money leaves, because nothing can bring it back.*

> **Mini-challenge:** pick a rail for each: (a) Padmini moves $250,000 from the safeguarding account to the operating account at 15:00 on a Tuesday; (b) a US customer tops up $40 at 23:30 on a Sunday and wants to spend it now; (c) a customer in Pune tops up ₹2,000.

<details><summary>Answer</summary>

(a) **Fedwire**: a large, time-critical treasury move during business hours, settled gross in central bank money. (b) **FedNow or RTP**, pushed from the customer's bank: final and available at once, and no chargeback. A card would work too, but costs more and can be clawed back. (c) **UPI**, by intent or QR: zero merchant discount for most P2M payments under current policy, and confirmation in seconds.

</details>

### ISO 20022: the language of bank payments

For decades, banks spoke in short, cryptic, fixed-format messages (SWIFT MT messages, national formats). **ISO 20022** replaces them with structured XML messages that carry much richer data: full names and structured addresses, purpose codes, remittance details and end-to-end references. The migration is now largely done: Fedwire switched in July 2025, CHAPS in June 2023, and **SWIFT's MT/MX coexistence for cross-border payment instructions ended on 22 November 2025**. FedNow and SEPA Instant were ISO 20022 from day one. UPI uses NPCI's own XML API rather than ISO 20022.

**In plain English:** ISO 20022 is a shared vocabulary for bank payment messages, with a labelled box for every piece of information. Because the boxes are labelled, a reference you put in at one end comes out intact at the other.

**The everyday analogy:** the difference between a telegram ("PAY 2500 USD SMITH REF WDR5F") and a hospital admission form with a named box for every detail. The form takes longer to fill in, but nobody has to guess which word was the surname.

Message names follow a pattern: `area.number.variant.version`. The three areas you'll meet:

| Family | Plain English | Who talks to whom | Messages you'll see |
|---|---|---|---|
| **pain** (payment initiation) | "Bank, please pay these people" | Customer to bank | `pain.001` credit transfer initiation; `pain.002` status report; `pain.008` direct debit initiation; `pain.013` request to pay |
| **pacs** (payments clearing and settlement) | "Bank to bank: here's the payment" | Bank to bank, or bank to rail | `pacs.008` customer credit transfer; `pacs.009` bank-to-bank transfer; `pacs.002` status; `pacs.004` return |
| **camt** (cash management) | "Here's what happened on your account" | Bank to customer, and investigations | `camt.053` end-of-day statement; `camt.052` intraday report; `camt.054` debit or credit notification; `camt.056` cancellation request; `camt.029` resolution of investigation |

What matters for engineers is the **identifiers**, because they're what you reconcile on:

- **`MsgId`**: unique per message, set by the sender. Useful for de-duplication.
- **`EndToEndId`**: set by the original payer and carried **unchanged** to the payee. Put your own payment ID here and you can find it on the other side.
- **`UETR`**: a UUID that tracks the payment across every bank in a cross-border chain.
- **`RmtInf`**: remittance information, structured or free text. Where invoice numbers live.

A heavily trimmed `pacs.008`, to show the shape (shape only; real messages carry many more mandatory elements, and each rail publishes its own usage guidelines):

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

Note the amount: `2500.00` as a **decimal string with the currency's exponent**, never a float. Chapter 2 makes that a hard rule.

**A worked example: tracing one withdrawal.** A customer withdraws $2,500.00. ApexWealth sends the `pacs.008` above with `EndToEndId` `WDR-5f1c2b`. Next morning, the bank's `camt.053` statement lists a debit of 2500.00 USD carrying the same `EndToEndId`. The recon matcher pairs them on that key without looking at amounts or dates. If the payee's bank rejects it, a `pacs.004` return arrives carrying `WDR-5f1c2b` as the **original** end-to-end ID, and the resolver puts the money back in the wallet.

> **Boundary check:** ISO 20022 is a dictionary, not one format. Each rail publishes its own usage guidelines, with different mandatory fields and lengths. A message that's valid for one rail can be rejected by another, and data can still be truncated wherever a payment passes through an older system.

**Edge cases and exceptions:**

- **Field lengths.** `EndToEndId` is a short text field (35 characters in the common versions). A GUID with hyphens fits; a long composite key may not. Check each rail's guidelines.
- **Returns and recalls** reference the original message's IDs, not their own. Store your outbound IDs so you can find the payment a `pacs.004` or `camt.056` points at.

### Chargebacks: the customer's bank takes the money back

A **chargeback** is the card network's dispute process. The cardholder tells their issuer "I didn't make this payment" or "I didn't get what I paid for". The issuer can **take the money back from the acquirer**, who takes it from the merchant, before anyone has proved anything. Then the merchant can fight it.

**The everyday analogy:** a shop's returns desk is the refund. A chargeback is the customer going over the shop's head to their bank, which gives them the money back first and asks the shop for its side afterwards. The shop is guilty until it proves otherwise.

The stages (names vary by network): the issuer files a **chargeback** with a **reason code** and the amount is debited from the merchant with a fee; the merchant **represents** with evidence (3DS result, wallet activity); if the issuer still disagrees, **pre-arbitration and arbitration** follow, and the loser pays.

**Timelines are set by each network's current rules and change often.** As a baseline, **120 days** is the common window for the cardholder's bank to raise most disputes with both major networks, but the start date differs (the processing date, or the expected delivery or service date), some reasons allow up to **540 days**, some authorisation-related disputes have shorter windows, and acquirers usually give merchants **less than 30 days** to respond. Always say "per current network rules" in design documents.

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

*The window is long and uneven. Any money you made available on day 1 can be reclaimed months later.*

What one lost chargeback costs, using this chapter's illustrative numbers:

| Item | Amount |
|---|---|
| Top-up reversed | $100.00 |
| Original processing fees, not returned (illustrative) | $2.70 |
| Chargeback fee from the acquirer (illustrative) | $15.00 |
| **Total loss** if the wallet balance was already spent | **$117.70** |
| Loss if the funds were still held in the wallet | $17.70 (recover the $100 from the wallet) |

That last row is why **holds matter**. ApexWealth's week-4 rules:

- Card-funded balance can be **spent inside the wallet** quickly, but **withdrawn to a bank** only after a risk-based delay.
- Every top-up carries a **3DS result**; frictionless or challenged authentication is the strongest evidence in fraud disputes.
- **Clear statement descriptors** ("APEXWEALTH WALLET TOPUP") so customers recognise the charge.
- **Refund proactively.** When a duplicate charge is found, refund it before the customer disputes it. A refund costs the fee; a chargeback costs the fee, the dispute fee and a hit to your dispute ratio.

The fraud-scoring side of disputes (velocity rules, device fingerprints, friendly-fraud patterns) is in [Chapter 3](#fin-compliance).

> **Boundary check:** winning a dispute recovers the amount, rarely the fee, and every dispute counts towards your dispute ratio whether you win or not. Representment works for fraud claims with strong evidence; it rarely works when the customer really was charged twice. Prevention (refunding duplicates first) beats winning.

**Edge cases and exceptions:**

- **A dispute on a partly refunded payment.** The customer may dispute the full amount after receiving a partial refund. Respond with the refund as evidence; the state machine allows `PartiallyRefunded` to move to `Disputed` for this reason.
- **The acquirer's deadline is shorter than the network's.** Drive the ops queue from the acquirer's `respond_by` date, not from the network's.

> **Mini-challenge:** of the week-6 losses, which two week-4 rules would have helped most: the 3DS rule, the withdrawal delay, clear descriptors or proactive refunds?

<details><summary>Answer</summary>

**Proactive refunds**, because most week-6 disputes came from real double charges and stuck top-ups, where ApexWealth had no defence. And the **withdrawal delay**, because the expensive cases were top-ups already sent on, where ApexWealth lost the $100 as well as the fee. 3DS helps only with fraud claims; clear descriptors help at the margin.

</details>

### Reconciliation: proving the money actually moved

Reconciliation answers one question daily: **does what we think happened match what the outside world says happened?** It's ticking off your cheque book against the bank statement, by machine, for millions of rows.

**Three-way reconciliation** ties your **ledger**, the acquirer's (or NPCI's, or the ACH operator's) **settlement report**, and the **bank statement** (ideally a `camt.053`). Leg A matches ledger to report **line by line**. Leg B matches the report's **net total** to the bank credit. Only when both tie can Padmini say the ledger is right.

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
  BR --> OPS["Venkatesh's team<br/>investigate and resolve"]
  OPS -->|"adjusting entry"| L
```

*Leg A proves every transaction was settled as recorded. Leg B proves the settled money actually arrived.*

Match first on an **exact key** (the processor reference stored at capture), then on **attributes** (amount, currency, date, last four). Anything left is a **break**:

| Break type | Common cause | Usual resolution |
|---|---|---|
| **Timing** | Captured after the processor's cut-off | Auto-clears tomorrow |
| **Missing in file** | Capture timed out, never reached the processor | Re-capture with the same key, or reverse |
| **Missing in ledger** | Duplicate capture, or one you didn't record | Refund the duplicate, or post the entry |
| **Amount mismatch** | Partial capture, FX, or a rounding bug | Adjusting entry; fix the root cause |
| **Fee mismatch** | Wrong interchange category | Raise with the acquirer; book the actual fee |
| **Duplicate in file** | Processor resent a batch | Raise with the processor |
| **Status mismatch** | Refund failed silently | Re-send with its original key |
| **Bank leg** | Reserve held back, chargebacks netted | Match the acquirer's funding report |

A worked example: Venkatesh's recon for one day in week 5, after the fixes.

| Source | Count | Gross | Fees | Net |
|---|---|---|---|---|
| Ledger captures, day T | 18,415 | $1,236,840.00 | — | — |
| Acquirer settlement file, day T | 18,414 | $1,236,760.00 | $33,386.52 | $1,203,373.48 |
| Bank statement credit, T+1 | 1 credit | — | — | $1,203,373.48 |

Leg B ties to the cent: the file's net equals the bank credit. Leg A doesn't, so the breaks are:

| Break | Ledger side | File side | Count | Explanation |
|---|---|---|---|---|
| Exact matches | $1,236,400.00 | $1,236,400.00 | 18,410 | Matched on processor reference |
| Timing | $150.00 | — | 2 | Captured at 23:04 and 23:11, after the 23:00 cut-off |
| Amount mismatch | $100.00 | $90.00 | 1 | Partial capture of $90.00 recorded as $100.00 |
| Missing in file | $190.00 | — | 2 | Capture calls timed out and never reached the processor |
| Missing in ledger | — | $270.00 | 3 | Duplicate captures from a client retry without a key |
| **Total** | **$1,236,840.00** | **$1,236,760.00** | | Net difference **$80.00** |

Check the arithmetic: $150 + $100 + $190 − $90 − $270 = **$80.00**, exactly the gap between the two gross totals. A recon that explains every cent of the difference, by type, is a recon that works.

> **Watch out!** A recon that only compares **totals** will happily report "tied" when a $270 duplicate and a $270 missing capture cancel out. Always match **line by line** first, then compare totals.

Unresolved breaks sit in a **suspense account**, with an owner and an age, never written off silently. Padmini sees any break older than 5 business days, or over $10,000, the same day.

> **Boundary check:** reconciliation proves that two sets of records **agree**, not that either is right. If ApexWealth and the processor both record a capture the customer never authorised, recon ties perfectly. It's also retrospective: it tells you on Wednesday about Monday. Pair it with real-time controls; don't replace them.

**Edge cases and exceptions:**

- **Time zones.** The acquirer's day may end at 23:00 Eastern; your ledger's day may end at midnight UTC. Agree the cut-off in one zone, or every evening produces fake timing breaks.
- **Restated files.** A processor occasionally resends a corrected file. Store both, never overwrite, and reconcile against the latest with the earlier one kept for audit.

> **Mini-challenge:** one day's file nets to $9,730.00 and Leg A matches perfectly, but the bank credit is $9,615.00. Which leg breaks, and what is the most likely cause using this chapter's numbers?

<details><summary>Answer</summary>

**Leg B.** The difference is $115.00, exactly one $100.00 chargeback plus the illustrative $15.00 fee, netted from the day's funding. Match it against the acquirer's funding or dispute report, post the chargeback entries, and Leg B ties.

</details>

> 🔗 **Deep dive:** the general reconciliation pattern (comparing your system's state to an external source of truth and fixing drift) is in [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) in the Services track. This chapter is the payments-specific version.

### Idempotency keys: making "pay" safe to retry

The double charge in week 2 had one root cause: **a retry that the server couldn't tell apart from a new request**. An **idempotency key** fixes that. The client generates a unique key for each *intent* ("top up $100, attempt for order 7f3a") and sends it with every retry of that intent. The server stores the key with the result. If the same key comes back, the server returns the **stored result** instead of doing the work again.

The analogy is a lift button: pressing it five times calls one lift.

Where the analogy breaks: a lift button doesn't care if you meant a different floor. A payment key must notice that the second press asked for something different, which is why rule 2 stores a request hash.

Rules for payment APIs:

1. **One key per business intent**, created before the first attempt and reused on every retry, scoped to the customer and endpoint.
2. **Store a request hash.** The same key with a different amount is a client bug; reject it.
3. **First writer wins, atomically**, via a unique constraint. A concurrent duplicate gets "in progress" (409) or the stored response.
4. **Replay final outcomes only.** A decline is final; a 503 from your dependency isn't.
5. **Propagate downstream** with a deterministic key from your own IDs (`cap-{paymentId}`), kept longer than any retry can last.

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

*The gateway saw the same downstream key twice and captured once. That's the week-2 bug, fixed at both layers.*

> **Boundary check:** an idempotency key protects **one intent** from being repeated. It does nothing for two different intents: two taps on two devices create two keys and two payments, and only a funds check under a lock ([Chapter 2](#fin-ledger)) stops that double spend. Keys also expire; a retry after the retention window is a new payment.

**Edge cases and exceptions:**

- **The first attempt failed validation** (a 400). Don't store it as final; the client may fix the request and reuse the key.
- **Concurrent duplicates.** The second request arrives while the first is still running. Return 409 or "in progress" from the unique constraint; never run both.

> **Mini-challenge:** a client sends `k-7f3a` with $100.00, then `k-7f3a` again with $1,000.00. What should the API return?

<details><summary>Answer</summary>

An error, such as 422, saying the key was reused with a different request. The stored request hash doesn't match, so this is a client bug, not a retry. Replaying the $100.00 result would hide the bug; capturing $1,000.00 would be a new payment under an old key.

</details>

> 🔗 **Deep dive:** the full mechanics (storage, races, retention, the inbox pattern for consumers) are in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and the interview answer [Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). Message-level de-duplication is in [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **A payment is a state machine with an "unknown" state**, resolved by asking, never by guessing.
2. **Every money-moving call carries an idempotency key**, deterministic for internal retries.
3. **Never credit spendable balance on authorisation.**
4. **Availability follows reversibility.** Card and ACH money stays withdrawal-limited until clawback risk passes.
5. **Check outbound instant payments before sending**: fraud, sanctions, payee name.
6. **Webhooks are hints.** Verify, de-duplicate, apply through the state machine.
7. **The settlement file and bank statement are the truth.** Reconcile both legs daily.
8. **Refunds are new transactions** linked to the original, never edits.
9. **Amounts are integer minor units or exact decimal strings** with an ISO 4217 code. Never floats.
10. **No card number in your systems.**

### When to use which architecture

| Decision | Choose this | When | Avoid it when |
|---|---|---|---|
| Separate auth and capture | Auth now, capture after checks | Fraud checks need a moment; amount may change | Instant digital goods where a sale call is simpler |
| Card vs bank rail for top-ups | Bank rails (ACH, FedNow, UPI) | Large amounts, recurring top-ups | The customer needs instant funding and has no instant bank option |
| Webhooks vs polling | Webhooks for speed, plus a polling sweep for safety | Always both: webhooks get lost | Never rely on webhooks alone |
| PSP vs direct acquiring | A PSP or gateway | Year 1: speed, PCI scope reduction, many methods | Very high volume where interchange-plus pricing and routing control pay back |
| Status resolution | A dedicated resolver with backoff and a deadline | UPI, ACH, any rail with pending states | Asking the customer to "try again" |
| Recon engine | A batch matcher on files plus a streaming matcher for early warnings | Daily files plus intraday reports | Spreadsheets past week 1 |

### Regulatory and risk boundaries

This is not legal advice. Payment regulation is jurisdiction-specific and changes often; check the current rules with your compliance team (at ApexWealth, **Sudha Kelkar**).

- **PCI DSS v4.0.1** is the only active version. Its future-dated requirements (including 6.4.3 and 11.6.1 for payment page scripts) have been mandatory since 31 March 2025. The cheapest compliance is never handling card data.
- **India:** RBI card-on-file tokenisation (no merchant storage of card data since 30 September 2022); the RBI authentication directions (two factors, one dynamic for card-not-present, from 1 April 2026); NPCI's UPI rules, including the end of P2P collect and API rate caps; RBI turnaround times for failed transactions.
- **EU:** PSD2 remains the law; PSD3 and the PSR had not been published in the Official Journal as of December 2026. The Instant Payments Regulation's deadlines and Verification of Payee apply now in the euro area.
- **UK:** APP scam reimbursement up to £85,000 per claim on Faster Payments and CHAPS since 7 October 2024.
- **US:** electronic-transfer consumer protections, Nacha rules for ACH and state money-transmission licensing for wallets; check the current rules.
- **Card networks:** dispute timelines, monitoring thresholds and surcharging come from current network rules, not law.
- **Safeguarding customer money** (keeping customer funds separate and reconciled) is a licensing condition in most jurisdictions; [Chapter 2](#fin-ledger) and [Chapter 3](#fin-compliance) cover it.

The anti-pattern behind most of week 2 was a `status` column holding `OK` or `FAILED`. Every rule above replaces part of it.

> **Mini-challenge:** which hard rule does each break? (a) A wallet is credited as spendable when `authorization.approved` arrives. (b) A webhook moves a payment to `Settled`. (c) A UPI timeout shows "Payment failed".

<details><summary>Answer</summary>

(a) Rule 3, never credit on authorisation. (b) Rule 7, only the settlement file proves settlement (and rule 6, webhooks are hints). (c) Rule 1, a timeout is "unknown", resolved by asking.

</details>

## Data model and state machine

### The tables

**In plain English:** keep three things apart: what you were asked to do, what happened, and what outsiders say happened. Only then can you compare them.

The payment domain keeps **what was asked**, **what happened** and **what the outside world says**, in separate tables. Nothing is updated in place except the payment's current state, which is a projection of its events (the same idea [Chapter 2](#fin-ledger) applies to balances).

| Table | One row per | Rule |
|---|---|---|
| `payment` | Payment intent | `state` and `version` are a projection; `version` drives optimistic concurrency |
| `payment_event` | State change | Append-only; unique on `provider_event_id` |
| `idempotency_key` | Client intent | Unique on (`scope`, `idem_key`); stores `request_hash` and the response |
| `webhook_inbox` | Provider event | Primary key (`provider`, `event_id`) de-duplicates |
| `settlement_file` | File received | Raw file in immutable Blob Storage, with its SHA-256 |
| `settlement_line` | Line in a file | Parsed, never edited |
| `recon_break` | Unexplained difference | Typed, aged, linked to the ledger entry that resolved it |
| `dispute` | Chargeback | `respond_by` drives the ops queue |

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

*Events, files and breaks are append-only facts. Only `payment.state` and `recon_break.status` change, and both have an event trail.*

**Edge cases and exceptions:**

- **Providers that reuse event IDs** across environments or event types. Make the inbox key (`provider`, `event_id`) and, if needed, the event type, never the ID alone.
- **A projection that drifts.** If `payment.state` ever disagrees with its events, the events win: rebuild the state from `payment_event` with a controlled job, never by hand.

### The card payment state machine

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

*Two "unknown" states, one for each call that can time out. `Settled` is reached only by reconciliation, never by a webhook.*

> **Mini-challenge:** a `capture.succeeded` webhook arrives while the payment is still `Authorising`, because the authorise call's response is slow. Stale, illegal or early, and what should happen?

<details><summary>Answer</summary>

**Early.** `IsStale` returns false and the transition isn't legal yet, so the processor throws and Service Bus redelivers. Usually the authorisation lands first and the retry succeeds. Set enough delivery attempts (or defer the message) that an early event isn't dead-lettered while the payment is still catching up.

</details>

### How the lifecycle hits the ledger

Each state change that moves value posts a **balanced journal entry** ([Chapter 2](#fin-ledger) explains debits, credits and why the wallet is a liability). For a $100.00 card top-up with this chapter's illustrative $2.70 fee, absorbed by ApexWealth:

| Event | Debit | Credit | Amount |
|---|---|---|---|
| Authorised | (no entry; a memo hold only) | | |
| Captured | Card settlement receivable | Customer wallet: pending | $100.00 |
| Settled (file matched, bank credit arrived) | Bank: safeguarding USD | Card settlement receivable | $97.30 |
| | Card processing expense | Card settlement receivable | $2.70 |
| Funds released after the risk window | Customer wallet: pending | Customer wallet: available | $100.00 |
| Chargeback lost, wallet balance still held | Customer wallet: available | Bank: safeguarding USD | $100.00 |
| | Chargeback fee expense | Bank: safeguarding USD | $15.00 |

After settlement, the receivable is exactly zero: $100.00 in, $97.30 + $2.70 out. A non-zero receivable after settlement **is** a reconciliation break, which is why recon and the ledger share account names.

> **Mini-challenge:** after settlement, the card settlement receivable for one top-up shows a **$0.30 credit** balance. The bank credit was $97.60. What went wrong?

<details><summary>Answer</summary>

The fee was booked at the expected $2.70 instead of the actual $2.40 on the file: $97.60 + $2.70 = $100.30 credited against $100.00 debited. Book the **actual** fee from the settlement line, and ask the acquirer why the interchange category differed.

</details>

## C# and Azure implementation

The target is **.NET 10 (LTS)**. All amounts are `long` minor units with an ISO 4217 currency code; the full `Money` type is in [Chapter 2](#fin-ledger). Azure SDK and service property names are shape only; check the current docs.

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

*The API and the processor share one database, so state changes and outgoing messages commit together. Redis never holds money state.*

Two Service Bus details matter: **sessions** (session ID = payment ID) give FIFO per payment and must be enabled when the entity is created; **duplicate detection** on `MessageId` (default window 10 minutes, up to 7 days) catches repeat sends, but consumers must still be idempotent. Settlement files go to a Storage Account with a **locked** time-based retention policy, and webhook secrets live in Key Vault, read with a [managed identity](#sec-managed-identity).

### 1. The auth/capture state machine

A table of legal transitions, nothing else. Given a state and a trigger, the answer is always the same.

**In plain English:** the code is a lookup table. If a (state, trigger) pair isn't in it, the change is refused, whoever asks.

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

Three design choices matter:

- **Immutable record, `with` expressions.** `Apply` returns a new `Payment`; the caller persists it only if `Version` still matches what it read. That's the optimistic concurrency check the [concurrency page](#db-concurrency) explains.
- **Amount rules live next to the transitions.** A capture can't exceed the authorisation; refunds can't exceed captures. `checked` arithmetic turns overflow into an exception instead of a wrapped number.
- **`IsStale` separates "late" from "illegal".** A `capture.succeeded` webhook arriving after the payment is already `Settled` is late and harmless: log it and drop it. A `RefundConfirmed` on a `Declined` payment is illegal: dead-letter it and page someone.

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

`repo.SaveAsync` updates `payment` with `WHERE payment_id = @id AND version = @expected`, inserts the `payment_event` row and, for value-moving transitions, posts the ledger entries and an outbox message, all in one transaction. If the version check fails, someone else moved the payment first; reload and re-evaluate.

> **Mini-challenge:** the process crashes after the gateway captures but before `SaveAsync` runs. What state is the payment in, and what brings it back?

<details><summary>Answer</summary>

It's stuck in `Capturing`, and no resolution was scheduled, because only the timeout branch schedules one. Add a sweeper that picks up payments left in `Capturing` for more than a minute or so and calls `CaptureAsync` again. The same `cap-` key makes the gateway return the original result, and the payment moves to `Captured` once.

</details>

### 3. The webhook handler: verify, store, acknowledge

The endpoint does as little as possible: check signature and freshness, store the raw event in an inbox keyed by the provider's event ID, return 200. The HMAC scheme below is a common shape; use exactly what your provider documents. The threat model behind it is in [Mitigation T02: verifying the partner webhook](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook).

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

> **Boundary check:** the signature proves the event came from someone holding the secret, not that its contents are current. That's why the processor still runs every event through the state machine.

A duplicate delivery hits the inbox primary key and is a no-op. A relay sends unforwarded rows to Service Bus with `MessageId = event_id` and `SessionId = payment_id`: the outbox pattern pointed the other way ([the relay](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice)).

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

Note what the processor **doesn't** do: it never moves a payment to `Settled`. Only the recon matcher does that, because only the settlement file proves the money moved.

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

`MarkSuccessAsync` credits the wallet through a ledger posting whose idempotency key is the UPI transaction reference, so even if two resolver instances race, the customer is credited once. Escalated items are also cross-checked in the next NPCI settlement report.

### 5. The recon matcher

Exact match on the processor reference first, then classify every leftover. The final check proves that the breaks explain the whole difference between the two gross totals.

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

Run against the week-5 example, `Match` returns 18,410 matched pairs and 8 breaks (2 timing, 1 amount mismatch, 2 missing in file, 3 missing in ledger), and `FullyExplained` is true: 15,000 + (10,000 − 9,000) + 19,000 − 27,000 = 8,000 minor units, the **$80.00** gap. In production you'd run this per currency (a mixed-currency sum is meaningless), add a second attribute-matching pass for lines without a reference, and send matched lines on to the leg-B check against the `camt.053` bank credit.

> **Try this yourself:** write a unit test that feeds `Match` a ledger and file where a $270 duplicate and a $270 missing capture cancel out. A totals-only recon reports zero difference. Assert that this matcher still returns two breaks.

### Production checklist

- [ ] Every payment has an explicit state machine with `AuthUnknown` and `CaptureUnknown` states, and illegal transitions throw.
- [ ] Every money-moving API takes an `Idempotency-Key`; keys are unique on (scope, key), store a request hash and replay the stored response.
- [ ] Every downstream call to a gateway, bank or PSP carries a deterministic key derived from your own IDs.
- [ ] Timeouts become "unknown" and start a resolver with backoff and an escalation deadline; nothing asks customers to "try again".
- [ ] Webhooks: raw-body HMAC verification, a timestamp tolerance, two secrets during rotation, an inbox keyed by provider event ID, fast 2xx, asynchronous processing.
- [ ] Out-of-order and stale events are recognised and logged, not applied.
- [ ] `Settled` is set only by reconciliation against the settlement file.
- [ ] Daily three-way recon (ledger, settlement file, bank statement), line by line, per currency, with typed and aged breaks and a suspense account.
- [ ] Raw settlement files and statements are stored in immutable Blob Storage with a locked retention policy, with their SHA-256 recorded.
- [ ] Availability rules by funding source: card and ACH funds withdrawal-limited until clawback risk falls; instant push credits available at once.
- [ ] Outbound instant payments pass name, velocity and sanctions checks before sending.
- [ ] No PAN anywhere: hosted fields, network tokens, log-scrubbing tests in CI.
- [ ] Alerts on unknown-state counts, break ageing and dispute ratio (deeper monitoring is in the [Observability and SRE track](#sre-story)).

## War stories

> **War story:** *The ledger that didn't match the bank.* In 2024 a banking-as-a-service middleware firm went bankrupt, and its ledger of end-customer balances didn't reconcile with its partner banks' records. The trustee's early estimate was an **$85 million** shortfall; the CFPB's 2025 stipulated judgment cites a **$60–90 million** gap. Customers' money was frozen for months. **Lesson:** a ledger not reconciled daily against the bank's records is an opinion, not a record. (Source: CFPB, listed below.)

> **War story:** *The webhook that beat the API response.* A payments team created its payment row only after the gateway's authorise call returned. Under load, the `authorization.approved` webhook sometimes arrived first, found no row, and was dropped with a 404 until the provider gave up. Thousands of holds expired unused. **Lesson:** create the payment row before calling the provider, and store every webhook in an inbox even when it can't be applied yet.

> **War story:** *The refund that ran twice.* A support tool's "Refund" button called the refund API without an idempotency key. An agent double-clicked during a slow response. Two refunds settled, and the second wasn't noticed until recon flagged a refunded total greater than the captured total. **Lesson:** idempotency belongs on refunds and payouts as much as on charges, and the state machine should reject a refund that would exceed the captured amount, as `ApplyRefund` does above.

## Interview corner

These are short versions. The full answers, with diagrams and Chief Risk Officer follow-ups, are in the [Tier 1](#fin-interview-tier1), [Tier 2](#fin-interview-tier2) and [Tier 3](#fin-interview-tier3) interview banks.

**Q1. What's the difference between authorisation, capture, clearing and settlement?**

Authorisation approves and holds funds; capture claims some or all of the hold; neither moves money. Clearing agrees the day's net positions between acquirers and issuers; settlement moves the net funds, and the acquirer pays the merchant net of fees. Voids cancel before clearing; refunds are new transactions after it. I model these as states, with "unknown" states for timeouts, and mark a payment settled only when recon matches it to the settlement file.

**Q2. A capture call to the gateway times out. What does your system do?**

It treats the outcome as unknown, not failed. The payment moves to `CaptureUnknown`, and a resolver retries the capture with the **same** deterministic idempotency key (`cap-{paymentId}`), so the gateway either performs it once or returns the original result. The client gets a 202 with the payment ID. If the resolver can't get an answer before a deadline, it escalates, and the next settlement file decides. Retrying with a new request is how ApexWealth double-charged 1,180 customers.

**Q3. Where does the fee on a $100 card payment go?**

Using illustrative numbers: about $1.90 of interchange to the issuer, $0.14 of network fees, and $0.66 to the acquirer and gateway, so the merchant nets $97.30. Interchange is the largest share and depends on card type, region and channel, so negotiating with your gateway only moves the smallest slice. For a wallet, that's why card top-ups are capped and bank rails are encouraged.

**Q4. How do you reconcile card payments?**

Three-way: ledger to settlement file line by line, then the file's net to the bank credit, per currency. Leftovers become typed, aged breaks in a suspense account, and the breaks must explain the entire gross difference, because errors can cancel out.

## Check your understanding

**1. A top-up is authorised and captured. Has any money moved?**

<details><summary>Answer</summary>

No. Money moves at settlement, a day or two later, net of fees.

</details>

**2. What happens if a UPI timeout is treated as a failure and the customer retries?**

<details><summary>Answer</summary>

The original can succeed late, so the customer pays twice. Treat it as unknown and check the original reference.

</details>

**3. A customer who changed device an hour ago asks to withdraw $5,000 by FedNow. Why must the checks run before sending?**

<details><summary>Answer</summary>

FedNow is final: there's no recall by right. New device plus a large withdrawal should trigger a cooling-off or step-up before the payment leaves.

</details>

**4. Leg B ties and Leg A shows a $270 duplicate and a $270 missing capture. Is the day reconciled?**

<details><summary>Answer</summary>

No. Two breaks cancel in the totals; both need resolving.

</details>

**5. Which proves a payment settled: the webhook, the API response or the settlement file?**

<details><summary>Answer</summary>

The settlement file, matched line by line and tied to the bank credit.

</details>

## Key takeaways

1. **"Paid" is four stages.** Authorisation and capture are promises; clearing agrees the numbers; settlement moves the money.
2. **Every external call can end in "unknown".** Model it as a state and resolve it by asking, with the same reference and the same idempotency key.
3. **Idempotency keys at both layers**: from client to you, and from you to every provider.
4. **Webhooks are hints.** Verify, store in an inbox, acknowledge fast, apply through a state machine, and tolerate duplicates and disorder.
5. **Reversibility decides availability.** Cards and ACH can claw money back for weeks or months; instant rails can't send it back at all.
6. **Reconcile daily, line by line, three ways.** The settlement file and the bank statement are the truth; your ledger is a claim until they agree.
7. **Never touch card numbers.** Hosted fields and network tokens keep PCI DSS v4.0.1 scope small.

## Sources

This chapter is not legal, tax or investment advice. Rules and limits change; check the current versions.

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
