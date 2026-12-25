---
title: Chapter 9 · Pre-trade risk, post-trade settlement and market protections
track: Finance Domain
date: 2026-12-02
summary: How a broker stops bad orders before they leave (the SEC Market Access Rule, fat-finger collars, buying power and margin, the intraday margin rules that replaced the pattern day trader rule, marketable limits, locates and kill switches, all within microseconds), how LULD bands, circuit breakers and auctions protect the market, and how a trade becomes settled ownership through allocation, affirmation, CCP clearing, custody, DvP and T+1, with fails and reconciliation, in .NET 10 and Azure.
---

"Stop it!" says the desk head, and points at a number that keeps going up. The trader is already clicking. But there is no button for this.

After this page, you can put the right checks in front of an order. And you can follow a trade until the shares and the cash have really changed hands.

## Learning objectives

After reading this page, you'll be able to:

- Explain the pre-trade checks and the order they run in
- Describe how price limits, halts and auctions affect your orders
- Follow a trade from the trade date to settlement
- Design states for halted and unknown orders
- Keep buying power correct when many requests arrive at once

## In short

A trade has two dangerous moments. The first is the **microsecond before the order leaves your company**. Once it reaches a market, it can fill, and a fill is a duty you cannot take back.

The second is the **day after the trade**, when shares and cash must really change hands. Between them, the market has its own safety belts. These can stop trading in one stock, or in everything, while your order is half done.

This chapter covers all three:

1. **Pre-trade risk** (checks before an order is sent). In the US, **SEC Rule 15c3-5 (the Market Access Rule)** says this. A broker with market access must have credit limits set in advance, blocks on wrong orders and regulatory checks. These must be under its "direct and exclusive control". In practice this means:
   - price and size **collars** (limits around normal values);
   - reserving **buying power** (holding the money for an order);
   - **margin** (borrowing from the broker) and short-sale **locates**;
   - **kill switches** (buttons that stop orders);
   - turning **market orders into marketable limit orders**.
   All of this takes only a few microseconds.
2. **Market protections.** **Limit Up-Limit Down (LULD)** bands (price limits) stop a stock trading outside a band. They pause it for 5 minutes if the price stays at the band for 15 seconds. **Market-wide circuit breakers** stop all trading at falls of 7%, 13% and 20%. **Auctions** restart trading at one fair price.
3. **Post-trade** (after the trade). A fill becomes a **trade**. Details are added to it. It is **allocated** (split between accounts), **confirmed** and **affirmed** (agreed by both sides). It is **cleared** through a central counterparty (CCP, a company that stands between buyer and seller and adds up what each owes). Then it is **settled** delivery-versus-payment (DvP: shares move only if money moves). The US has settled on **T+1** (one business day after the trade) since 28 May 2024. The EU and UK move to T+1 on **11 October 2027**. India uses T+1, with T+0 as an option. When settlement does not happen, you have a **fail**, and fails cost money.

The engineering ideas that connect it all:

- **Checks run in order and stop at the first failure.** Cheap, strict checks run first. The one check that changes data, the reservation, runs last.
- **Reserve money for the worst price you allow, not for the last price you saw.**
- **Only the market can end an order.** A timer on your own system never releases money.
- **Settlement is a state machine with deadlines** (a fixed set of steps), and every deadline has an owner.

> 🔗 **Deep dive:** this chapter assumes you know the OMS, EMS and FIX from [Chapter 7](#fin-trading-anatomy) and the crossing engine from [Chapter 8](#fin-matching-engine). Settlement records build on [Chapter 2](#fin-ledger). The people are on the [story page](#fin-story) and the formulas are in the [cheat sheet](#fin-cheatsheet).

## Words you need

| Word | Simple meaning |
|---|---|
| Fill | A trade that completes all or part of an order |
| Collar | A limit around a normal price or size; outside it, the order stops |
| Fat finger | A typing mistake, such as an extra zero |
| Buying power | Money you can still spend after your open orders are counted |
| Reservation | Money held for an order until the market finishes it |
| Margin | Buying with money borrowed from the broker |
| Halt / pause | Trading in a stock is stopped for a time |
| Kill switch | A control that stops and cancels orders |
| Notional | Price × quantity: the total value of an order |
| ADV | Average daily volume: shares traded on a normal day |
| Allocation | Splitting one large trade between client accounts |
| Affirmation | The buyer's side agrees that the trade details are right |
| CCP | Central counterparty: stands between buyer and seller |
| Settlement | Shares and cash really change hands |
| Fail | Settlement does not happen on the due date |

## The financial crisis

One Thursday brings four surprises. At each one, stop and ask: which check was missing here?

### Year 3, month 6, Thursday 10:12: one sticky toggle

It is 10:36. The desk head stands behind a junior trader's chair. He points at a number on the EMS screen that keeps going up: 90,000 shares, 94,000, 99,000.

"Stop it," he says. The trader is already clicking.

"Where's the button for all of it?" asks the desk head.

"There isn't one," says the trader. "There's only this list."

It is a list of child orders (small pieces) at three venues, and each must be cancelled by hand.

It will take eleven and a half minutes. To see how a 1,000-share order got this far, go back twenty-four minutes.

ApexWealth & Trade has been trading for six months. Retail customers trade US and Indian shares from the app. Anita's asset management desk sends fund trades through the same platform as **block** orders (large orders split between accounts afterwards).

At 10:12:04, a junior execution trader on Anita's desk enters a normal order. It is for the **Apex Balanced Growth Fund**: buy **1,000** shares of **Lumora Health (LUMORA)**, last traded at **$50.00**. The new order screen has a switch for the quantity unit, **Shares** or **Thousands**, because the same screen also books bonds.

The switch remembers its last setting, and his last order was a bond. He types `1,000`. The order that leaves is for **1,000,000 shares**.

It is a VWAP algorithm order (software buys it in pieces, aiming at the average price of the day).

What the platform checked:

| Check | What happened |
|---|---|
| Buying power | Skipped: institutional accounts settle DvP through a custodian (a bank that holds their assets) |
| Per-client credit threshold (limit) | Set to $250,000,000 "for now" when the client joined; the $50,000,000 order passed |
| Size, value and daily volume collars | None. About 2,400,000 LUMORA shares trade each day, so this was 41.7% of a day |

The trader did exactly what the screen allowed him to do.

### 10:30:00.000: Lumora Health gaps 18% in 50 milliseconds

At 10:30, Lumora publishes results with a surprise medical trial result. So far the algorithm has bought 86,400 shares at an average of $50.08. Within **50 milliseconds** the best offer jumps from $50.02 to **$59.03**, up 18%. Phone alerts go out, and **1,840 retail market buy orders** arrive in three seconds.

Follow one of them. A retail customer, a school teacher, has **$10,000.00** of settled cash. She taps "Buy 190 LUMORA at market". The OMS reserves 190 × $50.02 = **$9,503.80** (using the last offer) and sends the order.

```mermaid
sequenceDiagram
  participant C as Customer app
  participant O as ApexWealth OMS
  participant B as Executing broker
  participant X as Primary listing exchange
  C->>O: Buy 190 LUMORA, market
  O->>O: reserve 190 x 50.02 = 9,503.80
  O->>B: NewOrderSingle, OrdType 1 Market
  B->>X: route
  X-->>B: 60 filled at 54.97 avg
  B-->>O: ExecutionReport, ExecType F, CumQty 60
  Note over X: best bid hits the 55.00 upper band, Limit State
  X->>X: 15 seconds pass, 5-minute trading pause
  O->>O: 30-second timeout, marks order Done, releases 6,205.60
  C->>O: Buy 6,600 of another stock, approved
  X-->>B: reopening auction at 58.40
  B-->>O: ExecutionReport, ExecType F, 130 at 58.40
  O->>O: fill arrives on an order it thinks is finished
```

*A market order has no worst price, so the reserved amount was a guess. Then a local timer released even that guess.*

### 10:30:15: the pause in the middle of an order

LUMORA is a Tier 2 stock in the LULD plan (the group of smaller stocks). Its band is 10% above and below a $50.00 reference price. So trades can happen only between **$45.00 and $55.00**.

Her order got 60 shares at an average of $54.97. The other 130 waited at the band. At 10:30:00.180, LUMORA entered a **Limit State** (the price is stuck at the band). 15 seconds later the listing exchange declared a **5-minute trading pause**.

ApexWealth's OMS had never seen a pause in the middle of an order. Its 30-second "no response" timer ran out. It marked the order **Done** and released the unused reservation.

Her app showed $6,701.80 free, and she spent $6,600.00 on another stock. At 10:35:40, LUMORA reopened through an auction at **$58.40**. The executing broker filled the other 130 shares, as its rules said it would.

| Item | Amount |
|---|---|
| Settled cash at 10:30 | $10,000.00 |
| 60 shares at $54.97 | −$3,298.20 |
| Second purchase during the pause | −$6,600.00 |
| 130 shares at $58.40 in the auction | −$7,592.00 |
| **Cash after the reopen** | **−$7,490.20** |

By the close of the day, **312 retail accounts** were below zero, by **$412,600** in total. The brokerage must collect these debts or accept the loss. Seema, the CFO, writes the number on the whiteboard.

> **Mini-challenge:** suppose ApexWealth had fixed only the timeout bug. The OMS keeps the reservation through the pause, but still reserves market orders at the last offer. Is the school teacher safe?

<details><summary>Answer</summary>

No. Her free buying power during the pause is $10,000.00 − $9,503.80 = $496.20, so the $6,600.00 purchase is rejected. But the reservation still holds only $6,205.60 for the other 130 shares, and they fill at $58.40 for $7,592.00.

Her cash ends at $10,000.00 − $3,298.20 − $7,592.00 = **−$890.20**. Keeping the reservation stops the second spend. Only a worst price on the order stops the first one from spending too much. The design needs both.

</details>

After the pause, the wrong-size algorithm was "behind" its VWAP plan. So it caught up, buying 151,600 more shares at an average of $58.71 between 10:35:40 and 10:47:10. A desk head saw it at 10:36.

But to stop one parent order (the large order), someone had to cancel child orders by hand in the EMS. It took **11 minutes 30 seconds**. In total the order bought **238,000 shares for $13,227,348.00**.

The fund wanted 1,000. The other 237,000 went to ApexWealth's error account. LUMORA closed at $57.10, a **gain** on paper of about $355,000.

Prakash, the Chief Risk Officer, will not call it good news: "We held $13 million of a stock nobody wanted. There was also $50 million of unchecked buying behind it. The direction of the price was luck." At 13:00 the clearing firm made an **intraday margin call of $4.2 million** (it asked for more money the same day).

The reason was that so much was in one stock.

### 21:00: the affirmations that never came

To settle well on T+1, US institutional trades must be **allocated, confirmed and affirmed on the trade date**. The industry measures affirmation at **9 p.m. ET**.

Anita's desk spent the evening sorting out the fat-finger block. So allocations for **47 other blocks** went out at 22:40. On Friday morning, Pankaj's operations team finds **19 settlement fails** worth **$31.6 million**.

"But our 47 blocks were right," says Anita. "Right shares, right price."

"They were," says Pankaj. "Only nobody had agreed to them by nine."

```mermaid
pie title The 19 settlement fails on T+1, by root cause
  "Allocation or affirmation after the cut-off" : 11
  "Standing settlement instructions mismatched" : 3
  "Securities on loan, recall too late" : 2
  "Cash leg not funded, FX not done" : 2
  "Error-account trade booked to the wrong account" : 1
```

*Eleven of the nineteen fails came from one evening of late paperwork. Most fails are a process problem.*

```mermaid
timeline
  title Year 3, month 6, the LUMORA Thursday and Friday
  section Thursday, trade date
    10.12.04 : Fat-finger VWAP order for 1,000,000 LUMORA accepted
    10.30.00.000 : Results published, offer jumps 18% in 50 ms
    10.30.00.180 : LUMORA enters a LULD Limit State at 55.00
    10.30.15 : Five-minute pause, OMS marks orders Done
    10.35.40 : Reopening auction at 58.40, orphan fills arrive
    10.47.10 : Runaway algorithm cancelled by hand
    13.00 : Clearing firm calls 4.2 million of intraday margin
    16.00 : Close, 312 accounts negative by 412,600 dollars
    22.40 : 47 block allocations sent after the 21.00 measure
  section Friday, T+1
    08.00 : 19 settlement fails worth 31.6 million found
    11.00 : Blameless review opens
```

*Four failures in one day. Each one was a missing state, a missing limit or a missing deadline.*

### What the incident review found

Prakash opens the review before anyone else can speak: "The trader typed what the screen asked for. The customer spent money the app said she had. Operations did the most urgent thing first. The system let every one of them down, so we're fixing the system."

You have been ApexWealth's principal architect since the first week of year 1. Rekha, head of compliance, sets the question for the quarter: "Which controls would we show the SEC as our Rule 15c3-5 controls? And which of them fired yesterday?" The answer is one.

It was a credit limit set 10 times higher than it should have been, since the fund's whole daily limit should have been $25 million. The findings:

1. **No controls for wrong orders:** no size, value or volume collars.
2. **Credit limits that did not limit,** with no end date on "temporary" values.
3. **Market orders reserved at the last price,** so an 18% jump made reservations 18% wrong.
4. **Local timeouts ended orders** and released money. Only the market can do that.
5. **No order state for halts:** the OMS ignored LULD and halt status.
6. **No kill switch** for a parent order, an account or a strategy.
7. **Allocation was a button pressed at the end of the day,** and nobody watched the 21:00 measure.
8. **Fails were found, not predicted,** from the depository's (central record keeper's) morning report.

The goal you write on the whiteboard:
- **every order has a worst price and a worst size before it leaves;**
- **only the market can finish an order;**
- **every settlement duty has a clock, and every clock has an owner.**

## How the business actually works

A trade needs protection three times: before the order leaves, inside the market, and on the way to settlement.

### Part A: pre-trade risk

#### Why a broker checks orders at all: the Market Access Rule

**In plain English:** a broker is responsible for every order it sends to a market. So it must check each one before it goes, with controls that it owns.

**Everyday example:** a broker is like a car rental company that lends its insurance to every driver. An order that reaches an exchange through a broker is the **broker's** duty. If the customer cannot pay, the broker must.

Before 2010, some brokers gave clients "unfiltered" access. Orders went to exchanges under the broker's name with very few checks. The SEC's answer was **Rule 15c3-5**, adopted in November 2010 (Release 34-63241). Most of it took effect on **14 July 2011**. A broker-dealer with market access must have controls that include:

- **Financial controls:** credit or capital limits set in advance, for each customer and for the firm. They **block orders before entry** if the orders would break a limit. Controls also **prevent wrong orders**, such as orders outside price or size limits, or duplicates.
- **Regulatory controls:** checks for regulatory rules before the order, and access only for approved people and systems.
- **Direct and exclusive control:** the broker controls the checks itself. It does not simply trust a client's or vendor's system.

For example, a client may promise that its own software checks every order. The broker must still check. The firm must also review its controls regularly; check the rule text for the review and certification duties. A June 2026 SEC proposal would also change 15c3-5, according to one law firm's summary, so check the current rules.

The case that made the rule famous is **Knight Capital, 1 August 2012**. In 45 minutes its router sent more than 4 million orders while trying to fill 212 customer orders. It traded more than 397 million shares and lost more than $460 million.

In October 2013, the SEC brought its first Market Access Rule case, against this firm, with a $12 million fine.

ApexWealth sends most orders through **executing brokers**, which run their own 15c3-5 controls. It also runs an **internal crossing engine**. Which firm must run which control is a legal question for Rekha's team.

Her rule is simple. ApexWealth runs the full set itself, as the first and fastest layer. It treats the brokers' checks as a second safety net.

> **Boundary check:** the rule says **which** controls must exist, not the numbers in them. A credit limit of $250,000,000 for a client who really needs $25,000,000 has "a pre-set limit" but does not protect anything. Also, an executing broker's controls do not remove ApexWealth's own duties for orders it sends or matches internally.

**Edge cases and exceptions:**

- **Limit changes during the day.** Raising a limit at 14:00 is a change to a control. It needs an approver, a reason and an end time, all recorded before the new value starts.
- **The internal crossing engine.** Orders that never leave ApexWealth still need the wrong-order checks. A fat-finger internal match harms the customer on the other side.

> **Interview tip:** for "what does 15c3-5 require?", give the three parts: limits that block before entry, blocks on wrong orders, and regulatory checks. Add the phrase "direct and exclusive control". Then turn it into design: checks inside your own process, before the order leaves, that the firm owns and can change in seconds.

#### Fat-finger collars: price, size and notional

A **fat-finger** error is a typing mistake, such as an extra zero or the wrong unit. The protection is a **collar**: a band around "normal". An order outside the band is rejected or held for approval.

**Everyday example:** a bank cashier knows that a customer usually takes out ₹5,000. When the slip says ₹50,00,000, she politely asks "Are you sure?" Usually it is a writing mistake. But a cashier has a minute to ask.

The risk engine has only microseconds. So "are you sure?" becomes a clear reject, or a hold for a named approver.

**Price collars** compare a limit price with a reference price: the best offer for a buy, the best bid for a sell. ApexWealth's illustrative bands:

| Reference price | Retail collar | Institutional collar |
|---|---|---|
| Below $1.00 | 20% | 15% |
| $1.00 to $10.00 | 10% | 7% |
| Above $10.00 | 5% | 3% |

A buy limit of $90.00 when the offer is $50.02 is almost certainly a typing mistake, and it is rejected.

"The same 3% for a sleepy stock and a wild one?" asks Nisha, the quant (a maths specialist). "The band should depend on how much each stock usually moves."

"Fine," you say. "But calculate it away from the hot path (the fast order route). An order must only read one simple number."

Collars on **size**, **notional** (price × quantity) and **volume** (a percentage of average daily volume, ADV) would each have stopped the fat finger:

| Collar (illustrative institutional values) | Limit | Fat-finger order | Verdict |
|---|---|---|---|
| Max shares per order | 100,000 | 1,000,000 | Reject |
| Max notional per order | $5,000,000 | $50,000,000 | Reject |
| Max % of ADV | 10%, so 240,000 | 41.7% | Reject |
| Unusual for this client | 20 × the 90-day median of $48,000 = $960,000 | $50,000,000 | Hold for approval |
| Per-client daily credit threshold | $25,000,000 | $50,000,000 | Reject |

You need several collars because each one misses different things. A size collar ignores price. A notional collar catches a correct quantity at a wrong price.

An ADV collar catches an order that is small in dollars but very large for a thinly traded stock. **Duplicate checks** (same account, symbol, side, quantity and price within a second) usually hold the order, not reject it, and they never block cancels. For example, a customer's thumb taps Buy twice, and only a person can say if both were meant.

> **Watch out!** A collar needs a **fresh** reference price. A collar based on a price that is 4 seconds old (the [Chapter 7](#fin-trading-anatomy) problem) protects the wrong number. When market data is old, reject orders that need a reference price.

> **Boundary check:** collars catch one big mistake. They do not catch many small ones, or a slow algorithm that keeps going. A limit per order says nothing about an order cut into small pieces, or ten orders typed one after another. That is why the credit limit counts the whole day's total, and why algorithms need their own limits for the parent order. Also, a fixed band in a fast market rejects honest orders. Publish band changes; do not hide them.

**Edge cases and exceptions:**

- **No reference price.** Before the market opens, during a pause or in an auction, there may be no live price. Use the last trade or the auction's expected price if your policy allows it. Otherwise reject.
- **Units.** The switch in this story is the classic case: bonds are counted in thousands of face value, shares in single units. Show the calculated total value on the screen before the trader sends, and put a collar on the total value. The total value does not depend on the switch.
- **Cancel-replace** (changing an order). A change that raises quantity or price is a new order for risk checks, so run all the checks again. A cancel is never blocked.

> **Mini-challenge:** the size collar rejects the trader. So he enters the same buy as ten orders of 100,000 LUMORA, each with a $50.00 limit. Which collars in the table stop him, and when?

<details><summary>Answer</summary>

The collars for single orders do not stop him. 100,000 shares is not above the 100,000 limit. $5,000,000 is not above $5,000,000. 100,000 is under 10% of ADV. "Unusual for this client" ($5,000,000 against $960,000) holds **each** order for approval.

The $25,000,000 daily credit limit rejects the sixth. That is why you need limits on the running total as well as on each order. It is also why held orders go to a person who can see all ten.

</details>

#### Buying power: what a customer can spend right now

**In plain English:** buying power is the money you can still spend after every order already placed is paid for at its worst price.

**Buying power** is the cash balance minus everything already promised. For a **cash account** (no borrowing):

> buying power = settled cash + unsettled sale proceeds usable for purchases − reservations for open buys − pending withdrawals − fee buffer

The school teacher's order, before and after the fix:

| Line | Old design | New design |
|---|---|---|
| Order | Buy 190 LUMORA at market | Buy 190 LUMORA, marketable limit $52.52 |
| Reservation price | Last offer, $50.02 | Limit price, $52.52 |
| Reservation, with a $5.00 fee buffer in the new design | $9,503.80 | $9,983.80 |
| Remaining buying power | $496.20 | $16.20 |
| Worst possible debit | Unbounded | $9,983.80 |

With the new design, the worst case is known before the order leaves. If LUMORA jumps to $59, the order fills only up to $52.52, or waits as a limit order that she can cancel. Her balance cannot go below zero.

> **Aha!** Buying power is a **reservation system**, like airline seats. The seat is held from the time of booking. It is released only when the airline confirms that you boarded (a fill) or cancelled (the venue's cancel). It is never released because your own timer ran out.

Cash accounts have one more detail. Buying with money from a sale that has not settled, and then selling the new shares before paying for them, can break Regulation T. This is called a "good faith" or "free-riding" violation.

T+1 makes the time window shorter but does not remove the rule. Check the current rules before you code it.

> **Boundary check:** buying power is only reliable if one place writes it. If the app, the withdrawal service and the risk engine each subtract from their own copy, two of them can spend the same dollar. For example, with 500 dollars in the account, the app lets her buy for 500, and the withdrawal service pays out the same 500. It also cannot protect you from money that does not really exist. An ACH (US bank transfer) deposit that you allow before it settles can be returned days later.

**Edge cases and exceptions:**

- **Unsettled deposits.** Letting a customer trade with an ACH deposit before it settles is a decision to lend. If the deposit is returned, the account goes below zero, as in the story. Limit the usable amount and record it.
- **Phone and tablet at once.** Two orders for the same account in the same microsecond are handled one after the other by the account's single owning thread. So only one can take the last dollars. The same two orders through two services with a shared cache give the $500 double spend from [Chapter 2](#fin-ledger) again.
- **Fees that depend on the fill.** Regulatory fees on sales are a share of the money received. The fee buffer must cover the worst case at the limit price, not the usual case.

#### Margin accounts, with numbers

**In plain English:** margin means borrowing from the broker to buy more, with the shares as security. If the shares fall far enough, the broker asks for more money, or sells them.

**Everyday example:** a home loan with an extra rule. The bank lends against the house. If house prices fall far enough, it asks you to pay more **this week**, or it sells the house.

But house prices move month by month. A stock can jump 18% in 50 milliseconds, straight past the point where a margin call could have been made in time.

A **margin account** lets the customer borrow from the broker against their shares. In the US, **initial margin** (the part of a purchase that the customer pays) has long been 50% under Regulation T. FINRA Rule 4210 sets a **maintenance** minimum (the least you must keep later, 25% for most long positions).

Brokers raise it with their own "house" level. ApexWealth uses 30%. Check the current rules for the exact figures.

A margin customer pays in **$20,000.00**:

| Step | Calculation | Result |
|---|---|---|
| Buying power at 50% initial margin | $20,000.00 ÷ 0.50 | $40,000.00 |
| Buys 600 LUMORA at $50.00 | 600 × $50.00 | $30,000.00 position |
| Loan from the broker | $30,000.00 − $20,000.00 | $10,000.00 |
| Equity | $30,000.00 − $10,000.00 | $20,000.00, 66.7% of the position |
| Remaining buying power | ($20,000.00 − $30,000.00 × 0.50) ÷ 0.50 | $10,000.00 |

A **margin call** (a demand for more money) comes when equity (the customer's own part) falls to 30% of the position. So (V − $10,000) ÷ V = 0.30, so V = **$14,285.71**, or **$23.81 a share**.

That is a 52% fall. After an 18% fall to $41.00, equity is still 59.3%. The margin call is not the danger here.

The danger is a margin order reserved at the last price. In a price jump it can push the account past its initial margin. That breaks a regulation and can also lose money.

In India, SEBI's upfront margin rules require brokers to collect margin before or at the time of the trade. The exchanges set parts of the margin, and these change often; check the current SEBI rules. The result is the same: the margin check runs before the order leaves.

> **Mini-challenge:** the margin customer spends the other $10,000.00 of buying power on 200 more LUMORA at $50.00. At what price does the 30% house maintenance call come now?

<details><summary>Answer</summary>

She holds 800 shares worth $40,000.00 with a $20,000.00 loan. The call comes when (V − $20,000) ÷ V = 0.30, so V = $28,571.43, or **$35.71 a share**. That is a 28.6% fall, not 52%.

Using all the buying power almost halves the safety margin. That is why brokers raise house margin for large positions in one stock that moves a lot, such as LUMORA after results.

</details>

#### Intraday margin replaces the pattern day trader rule

Most material about US day trading describes the **pattern day trader (PDT)** rule: four day trades in five business days, then at least **$25,000** of equity. That rule no longer exists. On **14 April 2026** the SEC approved FINRA's change to **Rule 4210** (SR-FINRA-2025-017).

It replaces the day-trading margin rules with **intraday margin standards** (margin checked during the day). It removes the PDT definition, the four-in-five test and the $25,000 minimum. It took effect on **4 June 2026**, and firms may move to it in steps until **20 October 2027** (FINRA Regulatory Notice 26-10). Check the rule text for how to calculate it.

For a system, the old rule was a **counting** problem: count trades every night and set a flag. It saw four tiny day trades, but not a single huge one. The new rule is an **exposure** (amount at risk) problem. Margin applies to the positions a customer opens and closes during the day.

So you must calculate it on every fill and check it on every order. ApexWealth runs both models side by side until it switches over. It logs where they disagree, so Rekha's team can see the effect on customers.

> **Watch out!** People and blog posts that learned from old material still say the $25,000 rule is current. For any margin rule you learned before 2026, say "check the current rules".

> **Boundary check:** during the change-over, both models are allowed, and they can disagree for the same customer. Running them together shows you where. It does not tell you which one to apply. Rekha decides that for each rule set and date. The decision is stored in configuration with a start date, not as a code branch.

#### Market orders become marketable limit orders

**Everyday example:** an online auction where you set a maximum bid. You win at the current price if it stays under your maximum. If the price goes higher, you do not win, and you never pay more than you said.

In the auction, you chose the maximum yourself. Here the platform chooses it for the customer. So it must tell her about the collar and let her set her own.

A **marketable limit order** is a limit order priced to trade immediately at the current price, with a highest price (for a buy). If you turn every market order into one, every order has a **worst price**:

> buy limit = best offer × (1 + collar), rounded **down** to the tick; sell limit = best bid × (1 − collar), rounded **up**

For LUMORA at 10:30:00.040, with a 5% collar and a $0.01 tick: $50.02 × 1.05 = $52.521, rounded down to **$52.52**. The order goes out as a Day limit at $52.52. The reservation is 190 × $52.52 + $5.00 = **$9,983.80**.

If you rounded a buy limit up, she could pay a cent more than she was told. And you would reserve a cent less than the worst case. So always round towards safety.

In a calm market, the order fills at the best price available, well below the limit. In a price jump, it fills up to $52.52 and then waits. The app says clearly: "Your order is waiting at $52.52 because the price moved more than 5%." If she raises the limit, all the checks run again.

Tell customers about the collar and let them set their own limit. Best execution duties (FINRA Rule 5310) still apply. A collar protects against prices with no limit.

It is not permission to fill at a worse price.

> **Boundary check:** a marketable limit limits the price, not the result. In a price jump the customer may get nothing and miss a move she wanted. That is the cost of never spending too much. It also does not help an order already waiting at the venue. After it is sent, only a cancel changes it.

**Edge cases and exceptions:**

- **Stocks under one dollar** trade in steps of $0.0001. So the tick size must come from the symbol, never from a fixed $0.01.
- **A collar beyond the band.** If the offer plus 5% is above the upper LULD band, the limit is set to the band. An order priced outside the band could not trade anyway.
- **Overnight and extended sessions** usually accept only limit orders. So this conversion is the only way a "market" button can work there.

> **Mini-challenge:** a customer sells 100 LUMORA "at market" when the best bid is $49.99, with a 5% collar and a $0.01 tick. What limit does the conversion code send?

<details><summary>Answer</summary>

$47.50. In ticks: 499,900 × 9,500 ÷ 10,000 = 474,905. That is above the lower LULD band of 450,000, so it is kept.

The remainder for a 100-tick step is 5, so the code rounds **up** to 475,000 ticks. If you rounded a sell limit down, she could receive a cent less than the worst price she was shown.

</details>

#### Short sales and locates

**Everyday example:** you borrow a friend's concert ticket and sell it, and promise to buy one and give it back before the show. The locate is checking that your friend really has a spare ticket before you sell it.

Your friend can ask for the ticket back early, and a share lender can do the same. Such a recall (taking the shares back) caused two of the fails in the story.

A **short sale** sells borrowed shares. If you cannot borrow them, you cannot deliver them, and the trade fails. Under US **Regulation SHO**, before a broker accepts a short sale, it must have done one of these (this is the **locate**):
- borrowed the security;
- arranged to borrow it; or
- have good reasons to believe it can be borrowed in time.

Reg SHO also has rules for closing fails, and a price test after a large fall during the day. India allows short selling by retail customers in the cash market only in limited ways, and the clearing corporation enforces delivery. The details and exceptions matter, so check the current rules.

For the system, a locate is a lookup in an **easy-to-borrow (ETB) list**, or in a **locate inventory** (shares set aside) from the stock-loan desk. There are two traps:
- **Marking:** selling 100 shares when you hold 60 means 60 are a long sale and 40 are short, so you need a locate for 40.
- **Consumption:** two orders cannot use the same located shares.

So locates keep state, like buying power, and are reserved at the end of the checks.

**Edge cases and exceptions:**

- **Hard-to-borrow lists change during the day.** A locate given at 09:00 can be removed at 11:00. Orders already accepted keep it; new orders do not. Put a timestamp on each locate and end it at the end of the day.
- **Partial short fills.** A 100-share short that fills 40 uses up 40 of the locate. A cancel returns the other 60 to the inventory, but only after the venue confirms the cancel.

#### Kill switches

**Everyday example:** the red emergency stop button at the bottom of every escalator. Any trained person can press it. It stops the stairs without asking why, and nobody has to find the engineer first.

But an escalator stops immediately. Orders already waiting at an exchange keep working until each venue confirms its cancel. So "stopped" becomes true only after a few milliseconds up to a second.

A **kill switch** stops trading for a chosen part of the business, immediately, without anyone needing to understand the code. Knight Capital's 45 minutes and ApexWealth's 11 minutes 30 seconds both show what happens without one. ApexWealth's design has six levels, each with named people who may press it:
- parent order or algorithm;
- account;
- strategy;
- symbol;
- FIX session or route;
- the whole firm.

The rules:

1. **Kill means block new orders and cancel open ones. It never flattens** (sells off what you hold). Closing positions is a trading decision.
2. **It is check number one.** It is a flag in memory, read in nanoseconds, in the risk engine, the router and the crossing engine.
3. **Safe to press again (idempotent), working everywhere in under a second, and recorded** in a log that can only be added to.
4. **Tested every week** in production on a test account. A switch that nobody presses will not work.
5. **Automatic triggers** too: limits on message rate, fill rate and losses can press it before a person notices.

> **Boundary check:** a kill switch stops new risk. It does not remove risk you already have. Positions stay. Fills already on the way still arrive. Their reservations must stay until each order is confirmed dead. The 237,000 shares in the error account needed a trading decision afterwards, not a bigger switch.

> **Mini-challenge:** the desk head presses the parent-order kill switch at 10:36:00 and does not cancel by hand. Child orders for 3,000 shares are waiting at two venues. What should the platform show at 10:36:01?

<details><summary>Answer</summary>

"Kill requested: new child orders blocked; cancels sent for 3,000 shares; awaiting venue confirmations." Until the venues confirm, some of those 3,000 shares may still fill. So the order stays in `PendingCancel`, its reservation is kept, and any fill is recorded as normal.

If it showed "Stopped" at 10:36:00.001, it would repeat the mistake from the story: a local action declaring an order finished.

</details>

#### Where each check sits, and the latency budget

Controls are in layers. The app warns. The risk engine decides. Every later layer is a second safety net.

```mermaid
flowchart LR
  App["Customer app<br/>soft warnings only"] --> GW["Order gateway<br/>auth, schema, throttle"]
  GW --> Risk["Pre-trade risk engine<br/>hard checks, in-process"]
  Risk --> OMS["OMS<br/>order state, journal"]
  OMS --> Cross["Internal crossing engine<br/>fractional and odd lots"]
  OMS --> SOR["EMS and smart router<br/>venue rules, halt state"]
  SOR --> Brk["Executing broker<br/>its own 15c3-5 controls"]
  Brk --> Venue["Exchange<br/>LULD, price bands"]
  Kill["Kill switch flags"] --> Risk
  Kill --> Cross
  Kill --> SOR
  Halt["Halt and LULD feed"] --> Risk
  Halt --> Cross
  Halt --> SOR
```

*The kill switch and halt state come from one source and reach every part that can trade.*

This is ApexWealth's illustrative time budget for an institutional order, from arriving at the gateway to leaving on the network. It assumes a tuned .NET 10 service with its own processor cores. These are targets, not promises:

| Stage | p50 target | p99 target |
|---|---|---|
| Gateway: parse FIX, session, throttle | 8 µs | 20 µs |
| Risk: all stateless checks | 1.5 µs | 4 µs |
| Risk: buying-power and locate reservation | 0.5 µs | 2 µs |
| OMS: order ID and state transition | 1 µs | 3 µs |
| Journal write to local NVMe, batched | 10 µs | 40 µs |
| Router: venue selection and encoding | 6 µs | 15 µs |
| **Total** | **about 27 µs** | **about 84 µs** |

The risk checks are this fast for these reasons:
- their data (limits, positions, prices, halt flags, ETB list) is in memory in the same process;
- each check is a few whole-number comparisons and creates no new objects;
- each account is owned by one thread, so the reservation needs no lock.

A retail order from a phone already has tens of milliseconds of network delay. But the engine still has to work in microseconds. With 1,840 orders in three seconds, a slow engine builds a queue. In a fast market, a queue means the reference prices are old.

> **Boundary check:** these are p99 targets on dedicated cores, not promises. One garbage collection, one log line built on the hot path or one busy neighbour on the same host can turn 84 µs into milliseconds. Measure p99 and p99.9 while replaying the LUMORA burst, not the average on a quiet day.

```mermaid
quadrantChart
  title Pre-trade checks, latency cost vs loss prevented
  x-axis Cheap to run --> Expensive to run
  y-axis Prevents small losses --> Prevents large losses
  quadrant-1 Run late, keep fast
  quadrant-2 Run first, always
  quadrant-3 Run early, cheap hygiene
  quadrant-4 Move off the hot path
  Kill switch flag: [0.05, 0.95]
  Halt and LULD state: [0.1, 0.8]
  Size and notional collar: [0.12, 0.9]
  Price collar: [0.18, 0.85]
  Restricted list: [0.2, 0.5]
  Message rate throttle: [0.08, 0.4]
  Duplicate order check: [0.35, 0.45]
  Credit threshold: [0.4, 0.9]
  Buying power reservation: [0.55, 0.95]
  Locate reservation: [0.6, 0.6]
  Best execution review: [0.9, 0.3]
```

*Cheap and strict checks first. Checks that change data last. Anything slow, such as a best execution review, stays off the hot path.*

### Before you press a drastic stop button

**In plain English:** some actions stop harm and also stop the business, such as blocking an emergency account. When the signs are unclear, ask what one missing fact would settle it, and how fast you can get it.

**The everyday example:** a smoke alarm sounds while your neighbour is cooking. You knock first, but you don't wait an hour.

Think through these questions, in order:

1. **What breaks if I press now,** and can it be undone quickly?
2. **What can happen while I wait?** An attacker with wide rights can do a lot in minutes.
3. **Who can tell me the missing fact?** Use the duty list, not a chat message that may be read tomorrow.
4. **How long will I wait?** Set the limit before you call. When it ends without a good answer, act.
5. **Is there a smaller step?** For example, end one session or pause one kind of action.

For example, an emergency admin account signs in at night. You phone the on-duty manager and give it ten minutes. A clear reason that you can check means you watch closely. No answer means you block the account.

**When not to wait at all:** if data is leaving or money is moving right now, stop it first and explain afterwards.

**The mistake people make:** they pick a side by character. The careful one presses at once, and the polite one waits until morning. A time limit, agreed in advance, helps both.

### Part B: market protections

#### LULD: the speed bumps on every stock

**In plain English:** every US stock has a price range around its recent average. Trades cannot happen outside it. If the price stays at the edge for 15 seconds, the stock pauses for five minutes.

**Limit Up-Limit Down (LULD)** puts a moving band around every US-listed stock. Think of the side barriers on a mountain road. You can drive anywhere between them. If you stay against one for long enough, everyone stops for five minutes to check the map. The LULD Plan says:

- **Reference price:** the average price of valid trades over the last 5 minutes. The securities information processors (SIPs, which publish combined market data) calculate it. It changes only when it moves at least 1%.
- **Bands:**
  - Tier 1 (S&P 500, Russell 1000, some ETPs) above $3.00 gets **5%**.
  - Tier 2 above $3.00 gets **10%**.
  - Both get **20%** from $0.75 to $3.00.
  - Below $0.75, the band is the smaller of **$0.15 or 75%**.
  - Bands **double** in the last 25 minutes of normal trading, for Tier 1 and for Tier 2 stocks below $3.00.
- **Limit State:** the national best bid reaches the upper band, or the best offer reaches the lower band. Trades can still happen at the band or inside it.
- **Trading pause:** if the Limit State does not end within **15 seconds**, the primary listing exchange declares a **5-minute pause**. Trading starts again through its reopening auction.
- **Overnight:** changes to the plan add **20% overnight bands** for both tiers, fixed from 9 p.m. to 4 a.m. ET, for 23/5 trading. US 23/5 trading started on Sunday 6 December 2026. The SIPs now run from 9:00 p.m. ET Sunday to 8:00 p.m. ET Friday, with a one-hour break each night for maintenance. Each exchange needs its own approval to trade overnight, so check which venues do.

LUMORA on the Thursday:

| Item | Value |
|---|---|
| Tier and band | Tier 2, above $3.00, so 10% |
| Reference, lower and upper band | $50.00, $45.00, $55.00 |
| Limit State | 10:30:00.180, best bid at $55.00 |
| Pause | 10:30:15.180 |
| Reopened | 10:35:40 at $58.40, after an extended auction |
| New bands | $52.56 to $64.24 |

> **Mini-challenge:** a Tier 1 stock with a reference price of $200.00 is trading at 15:40 ET. What are its LULD bands?

<details><summary>Answer</summary>

$180.00 to $220.00. Tier 1 above $3.00 gets 5%, but bands double in the last 25 minutes of regular trading (from 15:35), so 10%. A collar or crossing engine that caches the band at 15:30 rejects valid orders, or allows invalid ones, for the last 25 minutes.

</details>

So "LUMORA gapped 18% in 50 ms" means the **quotes** (offered prices) moved 18%. The **trades** could not follow, because LULD held them at $55.00 until the pause. Then the auction found one fair price. The protection worked. ApexWealth just did not know it was happening.

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> LimitState: NBB at upper band or NBO at lower band
  LimitState --> Normal: back inside the band within 15 seconds
  LimitState --> Paused: 15 seconds without clearing
  Paused --> ReopeningAuction: 5 minutes elapse
  ReopeningAuction --> Normal: auction prints, new reference and bands
  ReopeningAuction --> ReopeningAuction: imbalance, auction extended
  Normal --> Halted: regulatory or news halt
  Halted --> ReopeningAuction: halt lifted
```

*The risk engine, OMS, router and crossing engine need this state for each symbol, from the same feed, at the same moment.*

> **Boundary check:** LULD protects **market** prices, not your customers' balances. It held LUMORA's trades at $55.00. It did not stop a reopening at $58.40, and it did not tell the OMS anything. It also does not work the same way in every session: the market open and close have their own rules, and the overnight bands are fixed.

**Edge cases and exceptions:**

- **The reference price is late.** It changes only on a 1% move. So in a fast but steady rise, the band moves in steps. Read the bands from the feed; never calculate them yourself.
- **Touching the band and coming back.** If the best bid touches the band and falls back within 14 seconds, there is no pause. Order state must treat "almost paused" as normal.

| Component | Limit State | Paused or halted |
|---|---|---|
| Risk engine | Cap buy limits at the upper band | Reject new orders by policy; never release reservations |
| OMS | Keep orders working | Mark orders paused; no timeouts |
| Router | Price inside the band | Hold or send to the auction, per the broker's rules |
| Crossing engine | Cross only inside the band | Stop crossing the symbol |
| Customer app | "Price limit reached" | "Trading paused in LUMORA, your order is waiting" |

#### Market-wide circuit breakers

**Everyday example:** LULD is a smoke alarm in one room. A market-wide circuit breaker is the fire alarm that empties the whole building. After a Level 1 or 2 halt, everyone comes back after 15 minutes.

And unlike a fire alarm, it cannot ring twice for the same level that day.

LULD protects one stock. **Market-wide circuit breakers** protect the whole US market. They compare with the **previous day's S&P 500 close**:

| Level | Fall | Effect |
|---|---|---|
| 1 | 7% | 15-minute halt if triggered after 9:30 a.m. and before 3:25 p.m. ET; no halt at or after 3:25 p.m. |
| 2 | 13% | 15-minute halt, same window |
| 3 | 20% | Halt for the rest of the day, at any time |

Level 1 and Level 2 can each happen only once a day. With a previous close of 6,000, the trigger points are 5,580, 5,220 and 4,800. How trading restarts after a Level 3 halt under 23/5 trading, which started on 6 December 2026, was the subject of 2026 filings by exchanges.

Check whether they have been approved, and check the current rules.

```mermaid
flowchart TB
  Start["S and P 500 falls vs prior close"] --> L3{"Down 20% or more?"}
  L3 -->|"yes"| Halt3["Level 3<br/>halt for the rest of the day"]
  L3 -->|"no"| L2{"Down 13% or more,<br/>Level 2 not yet used?"}
  L2 -->|"yes"| T2{"Before 3.25 p.m. ET?"}
  T2 -->|"yes"| Halt2["Level 2<br/>15-minute halt"]
  T2 -->|"no"| Cont["Trading continues"]
  L2 -->|"no"| L1{"Down 7% or more,<br/>Level 1 not yet used?"}
  L1 -->|"yes"| T1{"Before 3.25 p.m. ET?"}
  T1 -->|"yes"| Halt1["Level 1<br/>15-minute halt"]
  T1 -->|"no"| Cont
  L1 -->|"no"| Cont
```

*A market-wide halt is a halt on every symbol at once. If you handle one pause correctly, you can handle this, as long as you can process thousands of state changes at once.*

> **Mini-challenge:** with a previous close of 6,000, the S&P 500 falls to 5,550 (−7.5%) at 15:30 ET, then to 4,790 at 15:50. What happens?

<details><summary>Answer</summary>

No halt at 15:30, because Level 1 cannot halt at or after 15:25. At 15:50 the fall passes 20% (the 4,800 trigger), so Level 3 halts trading for the rest of the day. Your systems must treat "no halt" and "halted until tomorrow" as two very different states for every open order.

</details>

> **War story:** on 6 May 2010, in the Flash Crash, a fund company's automatic programme was selling 75,000 E-mini futures contracts (about $4.1 billion). It traded 9% of the market volume and ignored price and time. High-frequency traders then stopped offering to buy. The CME's Stop Logic paused the E-mini for 5 seconds at 2:45:28 p.m. and the market recovered. The joint CFTC-SEC staff report led to circuit breakers for single stocks and later to LULD. A sell programme with a size but no price limit is the institutional version of a retail market order.

#### Volatility auctions and reopening

An **auction** collects orders for a short time without matching them. Then it finds the one price at which the most shares can trade. **Everyday example:** a shop collects everyone's offers for five minutes at the start of a sale, instead of opening the doors to a crowd that pushes.

Opening and closing auctions run every day. **Volatility auctions** run when a price moves too far, too fast.

- **US:** the primary listing exchange runs a reopening auction after a LULD pause or a halt. It can make the auction longer when there is a big imbalance (many more buyers than sellers, or the opposite).
- **EU and UK venues** often use **volatility interruptions**: a trade outside a set range stops normal trading and starts a short auction. Each venue sets ranges and lengths for each instrument.
- **India** uses fixed **price bands** for each stock (the price cannot leave the band that day; there is no auction). It also uses **market-wide circuit breakers based on an index**, at levels different from the US.

Check each venue's rulebook for the numbers. For your systems, an auction is a different **matching phase** with different valid order types. So the router must know the phase. The app must explain why "buy now" became "your order joins the reopening auction".

> **Boundary check:** an auction finds one fair price for the orders in it. It does not promise that the price is close to the last trade. LUMORA reopened at $58.40, $3.40 above the band. A market order with no price, joining an auction, is the riskiest order there is. So the marketable limit rule matters most here.

### Part C: post-trade

The execution report with **ExecType F (Trade)** marks the moment of the trade. Everything after it turns that message into legal ownership, on the right account, with the right cash, on the right day.

#### Trade capture and enrichment


**In plain English:** a fill says "you bought this, at this price". Before it can settle, the trade needs IDs, dates, fees, accounts and delivery instructions.
A FIX fill has symbol, side, quantity, price and execution ID. Settlement needs more, so **enrichment** (adding details) adds it:

| Field | Source |
|---|---|
| ISIN, CUSIP, settlement currency | Security master ([Chapter 4](#fin-security-master)) |
| Trade and settlement date | Venue clock plus the market's holiday calendar |
| Commission and fees | Fee schedule per account and venue |
| Clearing route | Net settlement at the CCP, or trade-for-trade |
| Standing settlement instructions (SSIs) | The client's custodian and depository accounts |
| Account, or block awaiting allocation | The OMS order |

Trade records are **immutable** (never changed). A correction is a new record that points to the original (or a FIX ExecType G TradeCorrect or H TradeCancel). The **execution ID** is the idempotency key (the value used to spot repeats), because resends and drop copies deliver the same fill twice ([Chapter 7](#fin-trading-anatomy)).

Settlement dates hide quiet bugs. T+1 means one **business day** in the calendar of the settlement market. So a Friday trade settles on Monday, or Tuesday after a holiday.

An Indian customer's US trade settles on the US calendar, while the rupees move on Indian banking days.

**Edge cases and exceptions:**

- **A trade cancelled after settlement instructions were sent.** A venue can cancel a clearly wrong trade later the same day. The TradeCancel must go through allocation and settlement and cancel the instructions already made. The customer's position and cash must reverse too.
- **Missing reference data.** A fill for a security that is new to the security master cannot be enriched. Put it aside with an alert. Never settle it with empty fields.

#### Allocation, affirmation and confirmation

**Everyday example:** at a group dinner, everyone agrees **before ordering** to split the bill equally. Splitting it afterwards, when you have seen who ordered the expensive dish, invites tricks. The restaurant does not care how you split.

A broker's regulators do care, and so does every client in the block.

Retail trades are booked to one account when the order is placed. Institutional trades usually are not. Anita's desk sends one **block** for many accounts, which is cheaper and fairer, and splits it afterwards.

- **Allocation:** the fund manager tells the broker how to split the block.
- **Confirmation:** the broker sends the details of each allocated trade to the manager and the custodian.
- **Affirmation:** the manager or custodian agrees that the details are right. Then the trade can go into automatic settlement.

The SEC release that moved the US to T+1 also added **Rule 15c6-2**. It requires allocation, confirmation and affirmation on the same day. Check the rule text for exactly what a broker must have in place.

DTCC (the US central clearing and depository group) measures the share of trades **affirmed by 9 p.m. ET on the trade date**. It was **94.80%** in its April 2026 figures, up from 88.39% in May 2024.

Here is a block that went right that Thursday: 30,000 shares of the fictional company **Corvane Logistics (CRVNLG)**. It filled in three parts: 12,000 at $24.10, 10,000 at $24.16 and 8,000 at $24.22. The total was $724,560.00, an average of **$24.152**.

Every account gets the average price, so no account gets the cheapest fill for itself:

| Account | Shares | Value at $24.152 |
|---|---|---|
| Apex Balanced Growth Fund | 18,000 | $434,736.00 |
| Model portfolio, growth | 7,500 | $181,140.00 |
| Model portfolio, income | 4,500 | $108,684.00 |
| **Total** | **30,000** | **$724,560.00** |

When the average does not divide neatly, a written policy says how to round prices and where leftover fractions go. The planned split must be recorded **before** the order is sent. Choosing the split after seeing the prices could favour one client over another.

**Edge cases and exceptions:**

- **Average prices that do not divide.** $24.152 is exact here; most averages are not. Round the price to the decimals in the policy. Put the leftover cents where the policy says, for example on the largest account.
- **Partial fills.** If the block only partly fills, each account gets its fair share (pro rata) of what filled, using the split recorded before the order.
- **The error account.** Shares bought by mistake belong to the firm, not to a client. Allocating them to a client account, even for a short time, caused one of the 19 fails.

> **Mini-challenge:** suppose the CRVNLG block had filled only the first two fills, 22,000 shares, by the close. How are they allocated?

<details><summary>Answer</summary>

Split in proportion to the planned 18,000 / 7,500 / 4,500: 13,200 to the fund, 5,500 to growth and 3,300 to income. All get the average of the fills, ($289,200.00 + $241,600.00) ÷ 22,000 = $24.12727…, rounded by the written policy. Nobody keeps the cheaper first fill for themselves.

</details>

```mermaid
sequenceDiagram
  participant PM as Anita's desk, investment manager
  participant BD as ApexWealth broker-dealer
  participant M as Institutional matching service
  participant CU as Fund custodian
  participant D as DTC, depository
  PM->>BD: block order, buy 30,000 CRVNLG, allocation intent recorded
  BD-->>PM: fills, average 24.152
  PM->>M: allocation, 18,000 fund, 7,500 growth, 4,500 income
  BD->>M: confirmations per account
  M->>M: match allocation against confirmation
  M-->>CU: matched confirmation for the fund account
  CU->>M: affirm, SSIs agree
  Note over PM,CU: target all affirmed before 21.00 ET on T
  M->>D: affirmed trades eligible for automated settlement
  D-->>CU: settlement on T+1, shares against cash
```

*Three messages have to meet each other, and T+1 gives them one evening.*

#### Clearing through a CCP: novation, netting and margin

**In plain English:** a clearing house stands in the middle of every trade. So each firm owes money only to it, not to a hundred other firms, and only the net amount has to move.

**Clearing** is working out who owes what to whom, and making sure they can pay. In US shares, a **central counterparty (CCP)**, NSCC (part of DTCC), does it. In India, the exchanges' clearing corporations do it. A CCP does three things.

**Novation.** When A buys from B, the CCP becomes the buyer for B and the seller for A. So neither side has to worry whether the other can pay. It is like one trusted agent who guarantees both sides of every house sale in the country.

**Netting** (adding buys and sells together). Every trade is now with the CCP, so each member's trades in one stock become **one** net amount. Take ApexWealth's LUMORA trades on the Thursday, as an illustration.

Total buys were 400,000 shares ($22,000,000.00). Total sells were 360,000 ($19,620,000.00). The net is: **receive 40,000 shares and pay $2,380,000.00**.

Only 40,000 shares move instead of 760,000, which is 95% fewer.

```mermaid
flowchart LR
  subgraph before["Bilateral, before novation"]
    A1["ApexWealth"] -->|"buys 100"| B1["Broker B"]
    A1 -->|"sells 60"| C1["Broker C"]
    B1 -->|"buys 40"| C1
  end
  subgraph after["Through a CCP, after novation and netting"]
    B2["Broker B<br/>net deliver 60"] --> CCP["CCP<br/>buyer to every seller,<br/>seller to every buyer"]
    CCP --> A2["ApexWealth<br/>net receive 40"]
    CCP --> C2["Broker C<br/>net receive 20"]
  end
```

*Risk against three different firms becomes risk against one firm with a lot of capital. Many share movements become one per member for each security.*

**Margin.** A CCP collects **margin** (money held as protection, called clearing fund deposits at NSCC). The amount depends on each member's risk from unsettled trades. It asks for more **during the day** when risk jumps.

The CPMI-IOSCO **Principles for Financial Market Infrastructures** (world rules for clearing and settlement bodies) require enough money to cover the failure of the largest member (**Cover 1**). CCPs that matter to the system in several countries, or have more complex risk, need enough for the two largest (**Cover 2**).

On 27 January 2021, during the GameStop price swings, NSCC made intraday margin calls of **$6.9 billion** to 36 clearing members. ApexWealth's $4.2 million call worked in the same way, at a smaller size.

"But those shares are worth more than we paid," says Rajesh.

"On paper," says Seema. "The margin call wants cash, and it wants it today."

So holding a lot of one stock that moves a lot is a **liquidity** (available cash) problem.

> **Boundary check:** the CCP guarantees its **members**. ApexWealth's customers are protected by ApexWealth (or its clearing firm), not directly by the CCP. The guarantee is paid for with margin that can rise with only a few hours' notice. So a firm with plenty of capital can still be short of cash that day.

**Edge cases and exceptions:**

- **Netting across settlement dates does not happen.** A buy on Thursday and a sell on Friday of the same stock settle as two separate duties. Forecasts must net by settlement date, not trade date.
- **Trades outside the CCP.** Some trades settle one by one, directly between two firms. They carry the risk of the other side failing, which the CCP would have taken. So they need their own limits.

#### Custody and DvP settlement

**Everyday example:** you sell a car at a dealer's desk. The keys and the money cross the same counter at the same moment, and neither one leaves alone. In the market, the desk is a computer that does millions of swaps each night.

It cannot swap if either side is missing. So one late cash payment can stop a chain of other deliveries.

**Custody** means keeping assets safe. Shares are records at a **central securities depository (CSD)** (the central record keeper): DTC in the US, and two depositories in India. Brokers and custodians hold accounts there. Customers' holdings are in the brokers' and custodians' own books below that. Custodians also handle corporate actions and income.

**Settlement** is when ownership and cash change hands. The rule that makes it safe is **delivery versus payment (DvP)**: securities move only if cash moves, at the same moment, in the same system. Without it, one side could deliver and never be paid.

That is **principal risk** (losing the full value of the trade). The BIS (Bank for International Settlements) describes three classic DvP models:
- gross for both sides (each trade settled alone);
- gross securities with net cash;
- net for both.

NSCC's continuous net settlement is close to the last one for members' share duties. Affirmed institutional trades settle one by one at DTC. Check DTCC's documentation for current cycles.

> **Boundary check:** DvP removes **principal** risk (delivering without being paid). It does not remove **replacement-cost** risk. If the other side fails before settlement, you still have to buy or sell again at today's price. For example, you agreed on 50 dollars a share, the seller fails, and today's price is 57. Your money is safe, but the same share now costs you 7 dollars more.

#### T+1 market by market

```mermaid
timeline
  title Settlement cycles for cash equities
  2023 : India completes T+1 for all stocks, 27 January
  2024 : India optional T+0 beta starts, 28 March
       : Canada and Mexico move to T+1, 27 May
       : US moves to T+1, compliance date 28 May
  2025 : India widens optional T+0 to the top 500 stocks from 31 January
       : EU adopts Regulation 2025/2075, in force 3 November
  2027 : EU and UK target T+1 on 11 October
```

*The US, Canada, Mexico and India use T+1. Europe follows in October 2027. No major market requires T+0.*

| Market | Today | What's changing |
|---|---|---|
| US | T+1 since **28 May 2024** (amended Rule 15c6-1) | 23/5 trading, live since 6 December 2026 at the venues approved for it; tick-size and access-fee rules (612 and 610(c)) due November 2027 |
| EU | T+2 | **T+1 from 11 October 2027** under Regulation (EU) 2025/2075, amending CSDR; settlement-discipline rules (Delegated Regulation (EU) 2026/1536) phase in, so check the dates |
| UK | T+2 | **T+1 targeted for 11 October 2027**; HM Treasury published a draft instrument in November 2025, and the final one hadn't been laid as of early December 2026, so check |
| India | T+1 for all stocks since 27 January 2023 | **Optional T+0** for the top 500 stocks alongside T+1, from 31 January 2025; some later deadlines were extended, so check SEBI's circulars |

In rupees: a customer in Pune buys 50 shares of the fictional **Narmada Cement Works (XNRMCW)** at ₹2,340.50 on a Tuesday. The consideration is ₹117,025.00, plus illustrative charges and taxes of ₹142.00 (check the current schedule), and the broker collects the full ₹117,167.00 upfront.

On T+1, Wednesday, funds are paid in and the shares are credited to her depository account. XNRMCW may be on the eligible list. If both she and the broker opt in, T+0 settles the same day.

US T+1 causes a problem for foreign investors. Someone in India or Europe who buys US shares must have dollars ready on T, often after their own currency market (FX) has closed. Two of ApexWealth's 19 fails were exactly this.

> **Mini-challenge:** an Indian customer buys US shares on a Friday, and the Monday is a US holiday. When do they settle, and when must the dollars be ready?

<details><summary>Answer</summary>

Tuesday, the next US business day, because T+1 counts business days in the calendar of the settlement market. The dollars must be at ApexWealth's US settlement bank in time for Tuesday's run. So the rupee-to-dollar exchange must happen on Indian banking days that fit that.

Two calendars, one deadline: calculate it from both, never by adding one day.

</details>

#### The T+1 settlement day

```mermaid
gantt
  title US T+1 settlement day for ApexWealth, illustrative ET times
  dateFormat YYYY-MM-DD HH:mm
  axisFormat %H:%M
  section Trade date T
  Regular trading session :t1, 2027-01-07 09:30, 390m
  Trade capture and enrichment, continuous :t2, 2027-01-07 09:30, 420m
  Allocations from the asset management desk :crit, t3, 2027-01-07 16:00, 180m
  Confirmations and affirmations :crit, t4, 2027-01-07 16:15, 285m
  Affirmation measured at 21.00 :milestone, m1, 2027-01-07 21:00, 0m
  CCP netting and settlement projections :t5, 2027-01-07 19:00, 240m
  Treasury funding plan for T+1 :t6, 2027-01-07 20:00, 120m
  section Settlement date T+1
  Overnight settlement processing at the depository :t7, 2027-01-07 23:30, 420m
  FX and cash funding for foreign clients :t8, 2027-01-08 06:00, 180m
  Daytime settlement and fail detection :crit, t9, 2027-01-08 08:00, 420m
  Fail management and buy-in decisions :t10, 2027-01-08 10:00, 360m
  Three-way reconciliation :t11, 2027-01-08 15:00, 180m
```

*Times are illustrative; check the schedules of DTCC and your clearing firm. Under T+1, the most urgent work happens in the evening of the trade date.*

Under T+2 there was a whole business day for allocations and affirmations. Under T+1 there are about five evening hours between the market close and the affirmation measure. Every manual step in those hours can cause a fail.

#### Settlement fails: causes, penalties and buy-ins

**Everyday example:** a house sale reaches the final day, but the seller's own purchase has failed, so they cannot move out. Nobody is a thief. One link in a chain broke, and every buyer behind them waits.

A late house sale has no daily fine in most countries. In the EU, a failed settlement does.

A **fail** is a settlement that does not happen on the planned date because shares or cash were not delivered. A small rate of fails is normal. In DTCC's April 2026 figures the **NSCC fail rate was 2.14%** (2.00% before T+1) and the **DTC rate was 3.01%** (2.83% before).

The usual causes at ApexWealth, roughly from most to least common:

1. **Allocation and affirmation that are late or do not match.**
2. **Wrong standing settlement instructions** after a custodian account changed.
3. **Shares not available:** a short sale without a good locate, a recall of loaned shares that was too late. Or a chain where you can deliver only after someone else delivers to you.
4. **Cash not available:** the money or the currency exchange was not arranged.
5. **Corporate actions** between trade and settlement ([Chapter 4](#fin-security-master) has the share split example).
6. **System outages:** a batch job or file that did not arrive.

The cost of a fail depends on the market.
- **EU:** CSDR (the EU rules for depositories) makes depositories charge the failing firm a daily **cash penalty**. It is a rate times the value of the failed instruction, paid to the receiver. The rates differ by asset type, and the penalty rules are changing with T+1, so check the current Delegated Regulation. CSDR's **mandatory buy-in** rule has been changed into a last resort; check its status.
- **US:** Reg SHO requires some failed deliveries to be closed out, and NSCC's rules let the receiving member start a **buy-in**.
- **India:** the clearing corporation **auctions** (buys in the market) the undelivered shares, and the seller who failed pays.

Check the current rules for every deadline.

In a **buy-in**, the receiver buys the shares in the market and charges the failing side the difference. Say 1,000 LUMORA were sold at $50.00, failed and were bought in at $57.10. The cost is 1,000 × $7.10 = **$7,100.00** plus other costs. Fails in a rising share are expensive.

> **Boundary check:** in a **falling** share, the receiver has little reason to buy in. So a fail costs the failing side almost nothing, and that is why cash penalties exist. A low fail rate also does not mean low risk. One fail in the wrong share on the wrong day can cost more than a month of small ones.

**Edge cases and exceptions:**

- **Chains.** Your delivery to B depends on A delivering to you. Partial settlement (delivering part), where the rules allow it, lets the chain move what it can.
- **Corporate actions on open trades.** A share split between trade and settlement changes the quantity due. The instruction must be restated, or it fails for a reason that nobody looks for.

```mermaid
flowchart TB
  Detect["Pending instruction<br/>at a cut-off"] --> Classify{"Cause known?"}
  Classify -->|"SSI or data error"| Fix["Correct and resubmit<br/>same day"]
  Classify -->|"securities short"| Short{"Can we borrow<br/>or recall in time?"}
  Short -->|"yes"| Borrow["Borrow, deliver,<br/>partial settle if allowed"]
  Short -->|"no"| Comms["Tell counterparty,<br/>agree a new date"]
  Classify -->|"cash short"| Fund["Treasury funds,<br/>FX same day"]
  Classify -->|"counterparty failing"| Chase["Chase, then claim<br/>or initiate buy-in"]
  Comms --> Age["Age the fail daily<br/>penalties accrue"]
  Age --> BuyIn{"Close-out deadline<br/>reached?"}
  BuyIn -->|"yes"| Close["Buy-in or close-out<br/>cost to the failing side"]
  BuyIn -->|"no"| Age
  Fix --> RCA["Root cause logged<br/>in the fails register"]
  Close --> RCA
```

*Pankaj's process for fails: every fail gets a cause, an owner, an age and a cost. Every cause goes into a weekly list of fixes.*

#### Reconciliation: Pankaj's three-way match

**Everyday example:** three people saw the same event. If ApexWealth, the clearing firm and the depository all tell the same story, it happened. If one disagrees, you do not vote; you find out why.

But three people can also remember wrongly in the same way. Three systems fed from one wrong file will agree and all be wrong. So at least one side must come from outside ApexWealth's own data.

**Reconciliation** (comparing records) proves every morning that three sets of books agree:
- what **ApexWealth** thinks happened;
- what the **clearing firm or CCP** says;
- what the **depository, custodian and bank** say ApexWealth holds.

It is Seema's ledger reconciliation from [Chapter 2](#fin-ledger), extended to positions.

| Reconciliation | ApexWealth side | External side | Typical break |
|---|---|---|---|
| **Trade** | Trade store, by execution ID | Clearing firm's trade report | Fill booked twice; orphan fill after a timeout |
| **Position** | Positions per account and security | Depository and custodian statements | Split not applied; error-account shares on a customer |
| **Cash** | Cash ledger per account and settlement bank | Bank statement and CCP money report | Margin call funded but not booked |

Every **break** (difference) gets a type, owner, age and value. Breaks older than a day go into Prakash's weekly risk report. Breaks over $100,000, or three days old, go to him the same day.

The LUMORA Thursday produced 412 trade breaks. Almost all were orphan fills (fills for orders the system thought were finished). The fix was not "reconcile harder".

It was the order state machine that stops orphan fills from happening. Reconciliation is the safety net, not the main act.

**Edge cases and exceptions:**

- **Timing breaks.** A trade is recorded at 19:59 by ApexWealth and appears in the clearing firm's file the next day. This break clears by itself. Sort breaks by type, so that timing noise does not hide the real ones.
- **Breaks that add up to zero.** +100 shares in one account and −100 in another for the same security is a booking mistake, not a match. Reconcile each account, not only the total.

> 🔗 **Deep dive:** [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) is in the Services track. It explains reconciliation as the safety net behind idempotency and sagas (long processes made of several steps).

### One deadline, shared out between the steps

**In plain English:** when a chain of jobs must finish by a fixed time, the deadline is one budget that all the steps share. Give each step its own target, and you see trouble while you can still act.

**The everyday example:** to catch an 09:00 train you don't just "hurry". You plan when to be up, dressed and out of the door.

To build the budget:

1. Write down every step from the trigger to the cutoff, including waits for outside parties.
2. Measure how long each takes on a busy day, not an average day.
3. Give each step a latest finish time, and keep some spare for one retry.
4. Alert when a step misses its own time, not only when the last one does.
5. Remove the waiting. A night batch starts only when everything has arrived. Processing each item as it arrives spreads the work over the day.

This is an example budget, with times for illustration.

| Step | Must finish by |
|---|---|
| Trades captured and enriched | 18:00 |
| Allocations received and matched | 19:00 |
| Exceptions repaired | 20:00 |
| Instructions sent | 20:30 |
| Spare before the cutoff | 30 minutes |

If matching runs late at 19:00, there is still time to add people or capacity. Without step targets, you'd learn it at 20:45.

**When a batch is still right:** some totals only make sense at the end of the day. Keep those small, and feed them work that is already checked.

**The mistake people make:** they make the slow batch run faster, but leave it starting late. One late file still moves the whole night.

### Market surveillance: spotting abuse after the trade

Pre-trade checks ask whether one order is safe. **Market surveillance** asks a different question: does a pattern of orders and trades look like cheating? Brokers and venues (places where orders trade) are expected to watch for this. In the EU, Article 16 of the Market Abuse Regulation requires systems to detect and report it. This isn't legal advice.

**The everyday example:** a shop's door alarm stops one stolen coat. The manager who reviews a month of refunds notices that one person returns items that were never sold.

These are three patterns that systems commonly look for:

| Pattern | What it looks like in the data |
|---|---|
| Wash trade | The same real owner is on both sides, so nothing really changes hands |
| Spoofing or layering | Large orders that move the apparent demand, cancelled once a trade happens on the other side |
| Marking the close | Trading bunched in the last moments, pushing the closing price |

It works in steps:

1. Keep **every** order event, not only fills: new, change, cancel and reject, with exact times.
2. Join accounts that belong to the same person or group.
3. Run rules over windows of time, such as cancels compared with fills per account.
4. Open an alert with the order book as it looked then.
5. A trained reviewer decides, and writes down why, even when closing it.
6. Compliance sends a report to the regulator where the rules require one.

For example, ApexWealth's crossing engine sees one customer's two accounts buy and sell the same share within seconds. The rule raises an alert, and a reviewer checks whether both accounts have the same owner. The case is for illustration.

**Build it** as a separate consumer of the order event stream. It must never slow the order path. **Buy it** when you trade on many venues, because vendors already have many tested rules. **Don't** block customers automatically on one weak signal.

The mistake people make is to store only trades. Spoofing lives in the orders that never traded, so you can't see it or prove it later. The second mistake is tuning rules until the alert queue is comfortable. Every change to a limit needs a reason, a test on past data and an approval.

## Boundaries, compliance and anti-patterns

These are the rules that protect money and keep you legal.

> [!IMPORTANT]
> Only the market ends an order. After a pause or a timeout, keep the customer's money reserved until you know the result.

### Hard domain rules

"Thirty seconds without an answer," says Rajesh. "Isn't that order finished?"

"No," says Prakash. "It only means that we don't know. And while we don't know, the customer's money stays where it is."

1. **Every order has a worst price and a worst size before it leaves.** Market orders become marketable limits with a collar, and the reservation uses the limit price.
2. **Only the market ends an order.** Filled, cancelled, expired and rejected states come from execution reports (ExecType F, 4, C, 8), never from a local timer. A timeout moves an order to `StatusUnknown`, keeps the reservation and asks for the order's status.
3. **Reserve before sending. Release only on a final report.** A fill turns reserved buying power into a debit. A confirmed cancel releases the rest.
4. **Checks without state run first. Checks that change state run last.** A rejected order must never leave a reservation behind.
5. **The kill switch is check number one** and is read from memory.
6. **Halt and LULD state is shared.** The risk engine, OMS, router and crossing engine read the same state for each symbol from the same feed.
7. **Execution ID is the idempotency key for fills, and instruction ID for settlement events.** Duplicates are expected and do no harm.
8. **Trades are never changed.** Corrections are new records that point to the old one.
9. **Money is `decimal` at the edges and whole cents (integer minor units) on the hot path.** Prices are whole numbers of ticks. A tick is 1/10,000 of a dollar for US shares, so prices below one cent fit. Never use `double` ([Chapter 2](#fin-ledger) has the $14,000 reason).
10. **Every settlement duty has a deadline and an owner.** These are ApexWealth's internal targets. Allocation by 19:00, affirmation by 21:00 ET on T and funding plan by 22:00. Fails sorted by 10:00 on T+1.

### When to use which architecture

| Need | Use | Not |
|---|---|---|
| Microsecond pre-trade checks | In-process risk engine, one thread per account shard, all data in memory | A call to Redis, SQL or another service per order |
| Buying power shared with the app and other services | Single-writer engine as truth, projected to Azure Managed Redis for reads | Redis as the only copy, with read-modify-write from many services |
| Ordered per-account post-trade work | Service Bus **sessions** with the account ID as session ID | A plain queue with competing consumers |
| High-volume trade and market-data streams | Event Hubs, partitioned by account or symbol | Service Bus for millions of ticks per second |
| Durable trade and settlement records | Azure SQL Database with append-only ledger tables | Mutable rows with `UPDATE status` and no history |
| Regulatory record retention | Immutable Blob Storage with a **locked** time-based retention policy | Ordinary blobs with a "please don't delete" note |
| Tamper-evident audit of limit changes and kill-switch presses | Azure confidential ledger, or ledger tables with digests | Application logs |
| Settlement workflow over hours and days | A deterministic state machine per instruction, driven by events | A nightly batch that "fixes up" statuses |

> **How to choose:** put anything on the order path that must take microseconds into one process, with no network step. Put anything that takes seconds to days (allocation, affirmation, settlement, fails) on durable messaging (messages that are not lost), in order for each account. Never let the slow tools into the fast path. Never let the fast path's memory be the only record.

### Regulatory and risk boundaries

- **US Market Access Rule (15c3-5):** credit and capital limits, blocks on wrong orders and regulatory checks, before the order, under the firm's direct and exclusive control. Limit changes must be controlled, recorded and reviewed.
- **Margin:** Regulation T for initial margin. FINRA Rule 4210 for maintenance and, from 4 June 2026, intraday margin standards in place of the pattern day trader rule. Firms may move in steps until 20 October 2027.
- **Short sales:** Regulation SHO locates, marking, close-outs and the price test. Check the current rules.
- **Market protections:** the LULD Plan and circuit breaker rules add to your collars. They do not replace them.
- **Settlement:** SEC Rules 15c6-1 (T+1) and 15c6-2 (same-day allocation, confirmation and affirmation). EU CSDR, changed for T+1 from 11 October 2027, with its penalties for settlement failures. The UK's planned T+1 on the same date. SEBI's T+1 and optional T+0.
- **Records:** broker-dealer records must be kept in an approved form that cannot be rewritten. Azure immutable Blob Storage with a locked policy has been assessed against SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d).
- **Best execution:** FINRA Rule 5310 in the US, MiFID II Article 27 in the EU. Collars protect customers. They must never be used to give them a worse fill.
- **India:** SEBI's rules on upfront margin and broker risk controls, plus exchange checks. Check the current circulars.

This is a map, not legal advice. Rekha's team decides what the rules mean, and every limit in this chapter is illustrative.

> **Mini-challenge:** at 14:00 a salesperson asks to raise a client's credit limit from $25,000,000 to $250,000,000 "just for today". What does the platform need before it accepts the change?

<details><summary>Answer</summary>

It needs an approver who is not the person asking, a reason, and a `ValidTo` (end time) at today's market close. All are written to the append-only audit log before the new value starts. Rule 15c3-5 does not forbid the change.

It requires the firm to control it. The limit in the story was the same request with no end date, three months earlier.

</details>

The bad practices (anti-patterns) that the review named:

| Anti-pattern | Why it hurts | Fix |
|---|---|---|
| "Temporary" limits | They become permanent | Limits with an expiry date and an owner |
| Kill switch as a runbook | Takes minutes; Knight Capital had 45 | One call, all scopes, tested weekly |
| Buying power read from a cache, then written back | Two orders read the same balance and both spend it | Single writer per account, or an atomic reserve |
| Allocation as an end-of-day button | T+1 leaves an evening, not a day | Allocation intent before the order; allocations streamed as fills arrive |

## Data model and state machine

Every order, every trade and every cent needs a record that nobody can change quietly.

### Tables

These are the main tables, in Azure SQL Database. Money is `decimal(19,4)`. Prices on the hot path are `bigint` ticks, and prices are stored in both forms.

```sql
CREATE TABLE risk.RiskLimit (
    LimitId          bigint IDENTITY PRIMARY KEY,
    Scope            varchar(16)   NOT NULL,  -- FIRM, ACCOUNT, STRATEGY, SYMBOL
    ScopeKey         varchar(64)   NOT NULL,
    LimitType        varchar(32)   NOT NULL,  -- MAX_QTY, MAX_NOTIONAL, MAX_ADV_PCT, PRICE_COLLAR_BPS, DAILY_GROSS
    Value            decimal(19,4) NOT NULL,
    ValidFrom        datetime2(6)  NOT NULL,
    ValidTo          datetime2(6)  NOT NULL,   -- every limit expires
    ApprovedBy       varchar(64)   NOT NULL,
    Reason           nvarchar(400) NOT NULL
);

CREATE TABLE risk.BuyingPowerReservation (
    ReservationId    uniqueidentifier PRIMARY KEY,
    AccountId        varchar(32)   NOT NULL,
    ClOrdId          varchar(64)   NOT NULL UNIQUE,
    ReservedMinor    bigint        NOT NULL,   -- cents
    ConsumedMinor    bigint        NOT NULL DEFAULT 0,
    ReleasedMinor    bigint        NOT NULL DEFAULT 0,
    Status           varchar(16)   NOT NULL,   -- OPEN, CLOSED
    CreatedAt        datetime2(6)  NOT NULL
);

CREATE TABLE trade.Execution (               -- append-only ledger table
    ExecId           varchar(64)   NOT NULL PRIMARY KEY,  -- idempotency key
    ClOrdId          varchar(64)   NOT NULL,
    AccountOrBlockId varchar(32)   NOT NULL,
    Isin             char(12)      NOT NULL,
    Side             char(1)       NOT NULL,
    Qty              bigint        NOT NULL,
    PriceTicks       bigint        NOT NULL,   -- 1/10,000 dollar
    Price            decimal(19,4) NOT NULL,
    TradeDate        date          NOT NULL,
    SettleDate       date          NOT NULL,
    ExecType         char(1)       NOT NULL,   -- F, G, H
    RefExecId        varchar(64)   NULL,
    ReceivedAt       datetime2(6)  NOT NULL
) WITH (LEDGER = ON (APPEND_ONLY = ON));

CREATE TABLE settle.SettlementInstruction (
    InstructionId    varchar(64)   NOT NULL PRIMARY KEY,
    AllocationId     varchar(64)   NOT NULL,
    AccountId        varchar(32)   NOT NULL,
    Isin             char(12)      NOT NULL,
    Qty              bigint        NOT NULL,
    CashAmount       decimal(19,4) NOT NULL,
    Currency         char(3)       NOT NULL,
    IntendedSettle   date          NOT NULL,
    State            varchar(24)   NOT NULL,
    Version          int           NOT NULL,   -- optimistic concurrency
    UpdatedAt        datetime2(6)  NOT NULL
);
```

`settle.SettlementEvent` is an append-only ledger table (rows can be added, never changed). Its key is `EventId`, the idempotency key for settlement events. The `Version` column on the instruction handles two workers changing it at once (optimistic concurrency).

The [concurrency chapter](#db-concurrency) of the Databases track explains this. The settlement state is built from the append-only events, so it can always be rebuilt.

> **Mini-challenge:** at the end of a day, how would Pankaj use these tables to prove that no reservation was released without a fill or a cancel?

<details><summary>Answer</summary>

For every `CLOSED` reservation, `ReservedMinor` must equal `ConsumedMinor + ReleasedMinor`. The consumed amount must match the executions for that `ClOrdId`. The release must come after a final execution report (Filled, Canceled, Expired or Rejected). A release with no final report behind it is exactly the 10:30:15 bug, and now a query can find it.

</details>

```mermaid
erDiagram
  ACCOUNT ||--o{ ORDER : places
  ACCOUNT ||--o{ BUYING_POWER_RESERVATION : holds
  ORDER ||--|| BUYING_POWER_RESERVATION : reserves
  ORDER ||--o{ EXECUTION : "filled by"
  ORDER ||--o{ RISK_CHECK_RESULT : "checked by"
  RISK_LIMIT ||--o{ RISK_CHECK_RESULT : applies
  BLOCK ||--o{ EXECUTION : aggregates
  BLOCK ||--o{ ALLOCATION : "split into"
  ALLOCATION ||--|| CONFIRMATION : confirmed
  CONFIRMATION ||--o| AFFIRMATION : affirmed
  ALLOCATION ||--|| SETTLEMENT_INSTRUCTION : generates
  SETTLEMENT_INSTRUCTION ||--o{ SETTLEMENT_EVENT : "history of"
  SETTLEMENT_INSTRUCTION ||--o| FAIL_CASE : "may become"
  FAIL_CASE ||--o{ RECON_BREAK : "explains"
  KILL_SWITCH_EVENT }o--|| ACCOUNT : "may target"
```

*Orders reserve money. Executions use it. Allocations create instructions. Instructions collect events. Fails explain breaks.*

### Ledger entries for a buy, from trade date to settlement

Take the school teacher's corrected order on a normal day. It fills 190 LUMORA at an average of $50.31. That is $9,558.90, with no commission and a $0.02 regulatory fee (illustrative).

ApexWealth uses **trade-date accounting** for positions (they are recorded on the trade date). It keeps money that is promised separate from money that has settled.

| When | Debit | Credit | Amount |
|---|---|---|---|
| Order accepted | Customer cash: reserved | Customer cash: available | $9,983.80 |
| Fill, trade date | Customer cash: pending settlement | Customer cash: reserved | $9,558.92 |
| Fill, trade date | Customer cash: available | Customer cash: reserved | $424.88 (release) |
| Fill, trade date | Due from CCP: 190 LUMORA (where the shares are) | Customer position: 190 LUMORA (who owns them) | 190 shares |
| Settlement, T+1 | Customer cash: pending settlement | Payable to CCP | $9,558.92 |
| Settlement, T+1 | Payable to CCP | Settlement bank | $9,558.92 |
| Settlement, T+1 | Depository account: 190 LUMORA (where the shares are) | Due from CCP: 190 LUMORA | 190 shares, now settled |

Each row balances in its own unit, dollars or shares. The share rows follow the usual stock-record rule: one side says who owns the shares, the other says where they are. The **reservation shows in the ledger**.

"Why did you hold $9,983.80 when my shares cost less?" the teacher may ask.

"Because nobody knew the price yet," support can say. "So we held the worst case. When the order was filled, you got the other $424.88 back."

So Seema can see promised but unsettled money at any moment. A reconciliation can also prove that no reservation was released without a matching fill or cancel.

### The order state machine, with halts and unknowns

```mermaid
stateDiagram-v2
  [*] --> RiskChecking
  RiskChecking --> Rejected: any check fails, nothing reserved
  RiskChecking --> PendingNew: all checks pass, reservation made
  PendingNew --> New: ExecType 0
  PendingNew --> Rejected: ExecType 8, reservation released
  New --> PartiallyFilled: ExecType F
  PartiallyFilled --> PartiallyFilled: ExecType F
  New --> Filled: ExecType F, leaves 0
  PartiallyFilled --> Filled: ExecType F, leaves 0
  New --> Paused: halt or LULD pause
  PartiallyFilled --> Paused: halt or LULD pause
  Paused --> PartiallyFilled: reopening fill
  Paused --> New: trading resumes, no fill
  New --> StatusUnknown: local timeout, reservation kept
  PartiallyFilled --> StatusUnknown: local timeout, reservation kept
  Paused --> StatusUnknown: local timeout, reservation kept
  StatusUnknown --> PartiallyFilled: status reply or late fill
  StatusUnknown --> Canceled: venue confirms cancel
  New --> PendingCancel: cancel requested
  PartiallyFilled --> PendingCancel: cancel requested
  PendingCancel --> Canceled: ExecType 4, remainder released
  PendingCancel --> Filled: fill raced the cancel
  Filled --> [*]
  Canceled --> [*]
  Rejected --> [*]
```

*Every arrow that releases money is started by a message from the market. The two new states, Paused and StatusUnknown, are the ones that were missing on the LUMORA Thursday.*

`Paused` is an ApexWealth state, not a FIX OrdStatus. In the FIX messages, the order is still New or PartiallyFilled. `StatusUnknown` sends a FIX order status request (MsgType H in FIX 4.4; check the other side's specification).

"And if the venue doesn't answer that either?" asks Seema.

"Then trading support picks up the phone," says Vikram. "And the money waits as long as we do."

Note that the replace flow uses ExecType 5 (Replaced) on the execution report; OrdStatus 5 is deprecated (no longer used).

### The settlement instruction state machine

```mermaid
stateDiagram-v2
  [*] --> Created: allocation accepted
  Created --> Confirmed: confirmation sent
  Confirmed --> Affirmed: custodian affirms
  Confirmed --> Unaffirmed: 21.00 ET on T passes
  Unaffirmed --> Affirmed: late affirmation, manual path
  Affirmed --> Instructed: sent to depository
  Instructed --> Matched: counterparty instruction matches
  Matched --> Settled: DvP completes on intended date
  Matched --> PartiallySettled: partial delivery
  PartiallySettled --> Settled: remainder delivered
  Matched --> Failed: not settled by end of intended date
  Instructed --> Failed: unmatched at end of intended date
  Failed --> Settled: late settlement
  Failed --> BoughtIn: close-out deadline, buy-in executed
  BoughtIn --> Closed: costs claimed
  Settled --> Closed: reconciled
  Created --> Cancelled: trade cancelled
  Confirmed --> Cancelled: trade cancelled
  Closed --> [*]
  Cancelled --> [*]
```

*Each state has a deadline. `Unaffirmed` at 21:00 is the early warning. `Failed` at the end of T+1 is the cost.*

"Nothing has failed yet, so why are you calling me?" asks Anita.

"Because it's nine, and nobody has affirmed this trade," says Pankaj. "Tonight we can still save it. Tomorrow I can only count what it costs."

**Edge cases and exceptions:**

- **Events out of order.** A `Settled` event can arrive before `Matched` if two feeds race. Keeping order per account (sessions) helps. For feeds you do not control, put the early event aside and process it again when the state catches up.
- **A fail that lasts.** The state machine has no step for age: a `Failed` instruction stays failed while penalties grow. Counting age is the job of the fails register, based on the calendar, not of the state machine.

## C# and Azure implementation

Now you see the design as code on Azure. The examples check risk fast, track buying power and follow settlement to the end.

The code targets **.NET 10 (LTS)**. On the hot path, money is whole cents and prices are whole ticks of $0.0001. `decimal` appears only at the edges. Azure API examples show the general shape only; check the current docs.

### 1. The pre-trade risk pipeline: ordered, short-circuiting, allocation-free

The pipeline is a list of checks built once at start-up. Each check reads an `OrderWork` struct (by reference) and returns a reject code. The first code that is not zero stops the run.

No check creates objects, throws errors, builds text or makes a network call. Each account group runs on one thread, so the final reservation needs no lock.

```csharp
public enum Side : byte { Buy = 1, Sell = 2, SellShort = 5 }      // FIX tag 54 values

public enum RejectCode : byte
{
    None, KillSwitch, SymbolHalted, StaleReference, PriceCollar, MaxQty,
    MaxNotional, MaxAdvPct, Duplicate, CreditThreshold, NoLocate, InsufficientBuyingPower
}

public readonly record struct OrderRequest(
    ulong ClOrdIdHash, int AccountIx, int SymbolIx, Side Side,
    long Qty, long LimitTicks, bool IsMarket);

public struct OrderWork                    // scratch on the stack
{
    public OrderRequest Req;
    public long LimitTicks;                 // set by conversion for market orders
    public long NotionalMinor;              // cents, rounded up
    public long ReserveMinor;
}

public interface IRiskCheck
{
    RejectCode Check(ref OrderWork w, RiskContext ctx);
}

public sealed class RiskPipeline(IRiskCheck[] checks)
{
    public RejectCode Run(ref OrderWork w, RiskContext ctx)
    {
        var c = checks;                     // array, not List<T>: no enumerator
        for (int i = 0; i < c.Length; i++)
        {
            var code = c[i].Check(ref w, ctx);
            if (code != RejectCode.None) return code;   // short-circuit
        }
        return RejectCode.None;
    }

    public static RiskPipeline CreateDefault() => new(
    [
        new KillSwitchCheck(),              // 1. absolute, cheapest
        new HaltCheck(),                    // 2. LULD pause or regulatory halt
        new FreshReferenceCheck(),          // 3. no collar against a stale quote
        new MarketToLimitConversion(),      // 4. every order gets a worst price
        new PriceCollarCheck(),             // 5.
        new SizeCheck(),                    // 6. shares, notional, % of ADV
        new DuplicateCheck(),               // 7.
        new CreditThresholdCheck(),         // 8. 15c3-5 per-client threshold
        new LocateCheck(),                  // 9. availability only
        new ReservationStep(),              // 10. the only check that changes state
    ]);
}
```

`RiskContext` holds arrays of `SymbolState` (prices, tick size, ADV, LULD bands, halt state) and `AccountBook`, looked up by number, plus the kill-switch flags. All are loaded at start-up and updated by their own threads. Here are four of the checks:

```csharp
public sealed class KillSwitchCheck : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx) =>
        ctx.Kill.IsBlocked(w.Req.AccountIx, w.Req.SymbolIx) ? RejectCode.KillSwitch : RejectCode.None;
}

public sealed class MarketToLimitConversion : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        if (!w.Req.IsMarket) { w.LimitTicks = w.Req.LimitTicks; return RejectCode.None; }
        var s = ctx.Symbols[w.Req.SymbolIx];
        long bps = ctx.Accounts[w.Req.AccountIx].Limits.PriceCollarBps(s.AskTicks);  // 500 = 5%

        if (w.Req.Side == Side.Buy)
        {
            long raw = s.AskTicks * (10_000 + bps) / 10_000;       // 500,200 -> 525,210
            long capped = Math.Min(raw, s.LuldUpperTicks);          // never above the band
            w.LimitTicks = capped - capped % s.TickSizeTicks;       // round DOWN: 525,200
        }
        else
        {
            long floored = Math.Max(s.BidTicks * (10_000 - bps) / 10_000, s.LuldLowerTicks);
            long rem = floored % s.TickSizeTicks;
            w.LimitTicks = rem == 0 ? floored : floored + s.TickSizeTicks - rem;  // round UP
        }
        return RejectCode.None;
    }
}

public sealed class SizeCheck : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        var lim = ctx.Accounts[w.Req.AccountIx].Limits;
        if (w.Req.Qty > lim.MaxQty) return RejectCode.MaxQty;

        w.NotionalMinor = (w.Req.Qty * w.LimitTicks + 99) / 100;   // ticks to cents, round up
        if (w.NotionalMinor > lim.MaxNotionalMinor) return RejectCode.MaxNotional;

        if (w.Req.Qty * 10_000 > ctx.Symbols[w.Req.SymbolIx].AdvShares * lim.MaxAdvBps)
            return RejectCode.MaxAdvPct;
        return RejectCode.None;
    }
}

public sealed class ReservationStep : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        var book = ctx.Accounts[w.Req.AccountIx];
        if (w.Req.Side == Side.Sell) return RejectCode.None;       // long sale: position checked earlier
        if (w.Req.Side == Side.SellShort)
            return book.TryReserveLocate(w.Req.SymbolIx, w.Req.Qty) ? RejectCode.None : RejectCode.NoLocate;

        w.ReserveMinor = w.NotionalMinor + book.Limits.FeeBufferMinor;
        return book.TryReserve(w.Req.ClOrdIdHash, w.ReserveMinor)
            ? RejectCode.None : RejectCode.InsufficientBuyingPower;
    }
}
```

LUMORA's ask is 500,200 ticks ($50.02), the collar is 500 basis points (5%) and the tick is 100 ticks ($0.01). The market buy becomes a limit of 525,200 ticks ($52.52). The total value is 190 × 525,200 ÷ 100 = 997,880 cents.

With a $5.00 buffer, the reservation is **$9,983.80**, as in the example. The fat-finger order stops at `SizeCheck` with `MaxQty`, before any state changes.

**Edge cases and exceptions:**

- **Long sales.** `ReservationStep` lets a plain sell pass because the "position was checked earlier". Make sure an earlier check really does this, including **marking**. For example, a sell of 100 when you hold 60 is 60 long and 40 short, and needs a locate for 40.
- **Overflow** (a number too big for its type). `Qty * LimitTicks` in `long` is safe for any real order. But a fat finger of 10^12 shares at a high price can overflow. `MaxQty` runs before the multiplication, which is one more reason for the check order.

> **Try this yourself:** measure `RiskPipeline.Run` with BenchmarkDotNet and `[MemoryDiagnoser]`. "Allocated" must show "-". If it does not, look for boxing (a value wrapped as an object), a `params` array, LINQ or a closure.

### 2. The buying-power calculator

`AccountBook` is owned by its group's (shard's) thread. It holds whole cents and shows `decimal` only at the edges.

```csharp
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

public sealed class AccountBook(AccountLimits limits, bool isMargin, int symbolCount)
{
    public AccountLimits Limits { get; } = limits;
    public long SettledCash, UsableUnsettledProceeds, OpenBuyReservations, PendingWithdrawals;
    public long LongMarketValue, MarginLoan;                        // margin accounts

    private readonly Dictionary<ulong, long> _reservations = new(capacity: 256);
    private readonly long[] _locates = new long[symbolCount];

    public long BuyingPowerMinor()
    {
        if (!isMargin)
            return SettledCash + UsableUnsettledProceeds - OpenBuyReservations - PendingWithdrawals;

        long equity = SettledCash + LongMarketValue - MarginLoan - PendingWithdrawals;
        long required = (LongMarketValue + OpenBuyReservations) * Limits.InitialMarginBps / 10_000;
        long excess = equity - required;
        return excess <= 0 ? 0 : excess * 10_000 / Limits.InitialMarginBps;
    }

    public decimal BuyingPower => BuyingPowerMinor() / 100m;      // edge only

    public bool TryReserve(ulong clOrdIdHash, long amountMinor)
    {
        if (_reservations.ContainsKey(clOrdIdHash)) return true;   // idempotent retry
        if (amountMinor > BuyingPowerMinor()) return false;
        _reservations[clOrdIdHash] = amountMinor;
        OpenBuyReservations += amountMinor;
        return true;
    }

    // A fill turns reserved money into a debit. It never releases the remainder.
    public void OnFill(ulong clOrdIdHash, long fillCostMinor)
    {
        ref long held = ref CollectionsMarshal.GetValueRefOrNullRef(_reservations, clOrdIdHash);
        if (!Unsafe.IsNullRef(ref held))
        {
            long consumed = Math.Min(held, fillCostMinor);
            held -= consumed;
            OpenBuyReservations -= consumed;
        }                                   // else: orphan fill, still booked, and alerted
        SettledCash -= fillCostMinor;       // margin accounts also move LongMarketValue and MarginLoan
    }

    // Only a terminal execution report (Filled, Canceled, Expired, Rejected) calls this.
    public void OnTerminal(ulong clOrdIdHash)
    {
        if (_reservations.Remove(clOrdIdHash, out long remaining))
            OpenBuyReservations -= remaining;
    }

    public bool TryReserveLocate(int symbolIx, long qty)
    {
        if (_locates[symbolIx] < qty) return false;
        _locates[symbolIx] -= qty;
        return true;
    }
}
```

Check it against the margin example. After the purchase:
- `SettledCash` is $0.00 (the deposit and the loan both paid for the shares);
- `LongMarketValue` is $30,000.00 and `MarginLoan` is $10,000.00;
- equity is $20,000.00, the requirement is $15,000.00 and the excess is $5,000.00;
- buying power is $5,000.00 ÷ 0.50 = **$10,000.00**.

Make this a unit test with exact whole numbers. The intraday margin rules will change the margin part of the code. So keep it behind an interface, with one version for each rule set, and run both during the change-over.

**Edge cases and exceptions:**

- **Fills larger than the reservation.** `OnFill` uses at most the amount held, but still takes the full fill from cash. So an orphan or late fill can make cash negative. That is correct record keeping. The alert, not the code, is the control.
- **Idempotent fills.** `OnFill` itself is not safe to repeat. A duplicate execution report must be stopped earlier, using the execution ID. If not, the customer is charged twice.

### 3. The settlement state machine

Each state change is a pure function (same input, same output, no side effects). Events are idempotent by `EventId`. The instruction row uses optimistic concurrency on `Version`.

```csharp
public enum SettlementState
{
    Created, Confirmed, Unaffirmed, Affirmed, Instructed, Matched,
    PartiallySettled, Settled, Failed, BoughtIn, Closed, Cancelled
}

public enum SettlementEventType
{
    ConfirmationSent, Affirmed, AffirmationDeadlinePassed, Instructed, Matched,
    PartialDelivery, Settled, EndOfIntendedDate, BuyInExecuted, Reconciled, TradeCancelled
}

public sealed record SettlementEvent(string EventId, string InstructionId,
    SettlementEventType Type, long QtyDelivered, DateTimeOffset OccurredAt);

public sealed record SettlementInstruction(string InstructionId, long Qty, long QtySettled,
    SettlementState State, int Version)
{
    public static SettlementState? Next(SettlementState s, SettlementEventType e) => (s, e) switch
    {
        (SettlementState.Created, SettlementEventType.ConfirmationSent) => SettlementState.Confirmed,
        (SettlementState.Confirmed, SettlementEventType.Affirmed) => SettlementState.Affirmed,
        (SettlementState.Confirmed, SettlementEventType.AffirmationDeadlinePassed) => SettlementState.Unaffirmed,
        (SettlementState.Unaffirmed, SettlementEventType.Affirmed) => SettlementState.Affirmed,
        (SettlementState.Affirmed, SettlementEventType.Instructed) => SettlementState.Instructed,
        (SettlementState.Instructed, SettlementEventType.Matched) => SettlementState.Matched,
        (SettlementState.Matched, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Matched, SettlementEventType.PartialDelivery) => SettlementState.PartiallySettled,
        (SettlementState.PartiallySettled, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Instructed or SettlementState.Matched or SettlementState.PartiallySettled,
            SettlementEventType.EndOfIntendedDate) => SettlementState.Failed,
        (SettlementState.Failed, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Failed, SettlementEventType.BuyInExecuted) => SettlementState.BoughtIn,
        (SettlementState.Settled or SettlementState.BoughtIn, SettlementEventType.Reconciled) => SettlementState.Closed,
        (SettlementState.Created or SettlementState.Confirmed, SettlementEventType.TradeCancelled)
            => SettlementState.Cancelled,
        _ => null                           // invalid: park the event and alert operations
    };

    public SettlementInstruction Apply(SettlementEvent e) =>
        Next(State, e.Type) is { } next
            ? this with
            {
                State = next,
                QtySettled = e.Type is SettlementEventType.PartialDelivery or SettlementEventType.Settled
                    ? Math.Min(Qty, QtySettled + e.QtyDelivered) : QtySettled,
                Version = Version + 1
            }
            : throw new InvalidSettlementTransitionException(State, e.Type);
}
```

The handler saves the event, the new state and an outbox row (a message to send later) in one transaction. A repeated event hits the `SettlementEvent` primary key and does nothing. If two writers race, one fails the `Version` check. The message is then delivered again and retried with a new read.

```csharp
public async Task HandleAsync(SettlementEvent e, CancellationToken ct)
{
    await using var tx = await _db.BeginTransactionAsync(ct);
    if (!await _events.TryInsertAsync(e, tx, ct)) { await tx.RollbackAsync(ct); return; }  // seen before

    var current = await _instructions.GetAsync(e.InstructionId, tx, ct);
    if (SettlementInstruction.Next(current.State, e.Type) is null)
    {
        // Invalid transition: park it in the same transaction, alert, and complete
        // the message, so one bad event can't block the account's session.
        await _parked.AddAsync(e, reason: $"{current.State} + {e.Type}", tx, ct);
        await tx.CommitAsync(ct);
        _alerts.InvalidTransition(e, current.State);
        return;
    }
    var next = current.Apply(e);
    if (await _instructions.UpdateAsync(next, expectedVersion: current.Version, tx, ct) == 0)
        throw new ConcurrencyRetryException(e.InstructionId);

    await _outbox.AddAsync(new SettlementStateChanged(next.InstructionId, next.State), tx, ct);
    await tx.CommitAsync(ct);
}
```

With the outbox, the fails dashboard never shows a state that the database does not have. The Messaging track's [outbox chapter](#messaging-outbox) explains the pattern.

**Edge cases and exceptions:**
- `Apply` still throws an error on a change that is not allowed, as a last protection. That is why the handler checks `Next` first.
- If `Apply` threw, the transaction would roll back and the message would be delivered again.
- On a session that handles one message at a time, that bad (poison) message would block every later event for the account. This would last until it was moved to the dead-letter queue (a queue for failed messages).
- Putting it aside in the same transaction as the event row keeps the duplicate check working. If the put-aside event is delivered again, it still does nothing.

### 4. Service Bus sessions per account

Post-trade work for one account must happen in order: a fill before its cancel, an allocation before its confirmation. **Service Bus sessions** deliver messages with the same `SessionId` in order to one receiver at a time.

That receiver holds an exclusive lock on the session. Sessions must be turned on when the queue or topic is created. They are not available on the Basic tier.

They hold up to 256 KB of state on Standard and 100 MB on Premium.

```csharp
// shape only: check Azure.Messaging.ServiceBus for current option names
var processor = client.CreateSessionProcessor("post-trade", new ServiceBusSessionProcessorOptions
{
    MaxConcurrentSessions = 64,
    MaxConcurrentCallsPerSession = 1,        // strict order within an account
    AutoCompleteMessages = false
});

processor.ProcessMessageAsync += async args =>
{
    var evt = args.Message.Body.ToObjectFromJson<SettlementEvent>()!;
    await handler.HandleAsync(evt, args.CancellationToken);    // idempotent by EventId
    await args.CompleteMessageAsync(args.Message, args.CancellationToken);
};

await sender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
{
    SessionId = accountId,                   // one account, one ordered stream
    MessageId = evt.EventId                  // duplicate detection on send
}, ct);
```

Duplicate detection on `MessageId` works only on the sending side (a 10-minute window by default, up to 7 days). So the consumer must still be idempotent. On a rebalancing day, Anita's fund is a very large account that can overload one session.

Split its work by block, where order matters only inside a block. The Messaging track covers [sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) and [the whale customer problem](#messaging-delivery/h-the-whale-customer-problem). The System Design track covers [single writer per key](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions).

Service Bus is for work that takes milliseconds to days, never for the microsecond order path.

> **Boundary check:** sessions keep order **within** an account and spread accounts across receivers. They do not make a slow handler fast. One account with a burst of 10,000 events (Anita's fund on a rebalance day) is processed one event at a time, whatever `MaxConcurrentSessions` says.

### 5. Azure Managed Redis for buying power, with care for consistency

The app, the withdrawal service and the support screen all want to read buying power. But they cannot call into the engine's thread, and they must not query the SQL ledger on every screen refresh.

**Azure Managed Redis** holds a **projection** (a copy made for reading). It has been generally available since May 2025, is clustered and zone-redundant by default, and replaces Azure Cache for Redis, which is being retired. The rules:

1. **Redis never approves a reservation.** It copies data to its replica with a delay, so a failover can lose writes it already confirmed. A balance kept only in Redis can be spent twice. The engine is the single writer, and the SQL ledger is the record.
2. **Writes have versions.** The engine publishes `(balance, version)`. Redis accepts it only if the version is newer. So late or repeated updates cannot move a balance backwards.
3. **One account, one hash slot,** using a hash tag such as `bp:{acct-1042}`.
4. **Readers only show the number. Anyone who wants to spend must ask the engine.**
5. **After a failover, rebuild** the data from the engine and ledger. Show "updating", not a number that may be wrong.

```csharp
// set-if-newer, atomic on the shard that owns the key (shape only)
const string SetIfNewer = """
    local v = tonumber(redis.call('HGET', KEYS[1], 'ver') or '-1')
    if tonumber(ARGV[2]) > v then
      redis.call('HSET', KEYS[1], 'bp', ARGV[1], 'ver', ARGV[2])
      return 1
    end
    return 0
    """;

public Task<RedisResult> PublishAsync(string accountId, long buyingPowerMinor, long version) =>
    _redis.ScriptEvaluateAsync(SetIfNewer,
        keys: [ (RedisKey)$"bp:{{{accountId}}}" ],
        values: [ buyingPowerMinor, version ]);
```

> 🔗 **Deep dive:** [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it) explains why a cache is only as correct as your design makes it. The Databases track has a [concurrency chapter](#db-concurrency). It explains lost updates and optimistic concurrency, which the settlement handler depends on.

### 6. The platform on Azure

Microsoft publishes no official reference design for trading platforms, so this is ApexWealth's own design.

```mermaid
flowchart LR
  subgraph hot["Microsecond path, dedicated cores"]
    GW["FIX and API gateway"] --> RE["Risk engine and OMS<br/>on Azure Kubernetes Service<br/>pinned node pool"]
    RE --> RT["Router to brokers<br/>and crossing engine"]
  end
  RE --> EH["Event Hubs<br/>executions and drop copy"]
  RE --> AMR["Azure Managed Redis<br/>buying power projection"]
  EH --> SB["Service Bus<br/>sessions per account"]
  SB --> PT["Post-trade workers<br/>allocation and settlement"]
  PT --> SQL["Azure SQL Database<br/>ledger tables"]
  SQL --> ST["Storage Account<br/>immutable, locked retention"]
  RE --> ACL["Azure confidential ledger<br/>limit changes and kill switch"]
  KV["Key Vault<br/>FIX session secrets"] --> GW
  PT --> MON["Azure Monitor"]
```

*Two speeds in one platform. Nothing inside the fast box waits for anything outside it.*

- **Where to run the risk engine:** a pinned AKS node pool or dedicated VMs both work. Measure p99 under load, because uneven delays (jitter) hurt more than the average.
- **Records:** ledger tables make it possible to see if history was changed, with digests (fingerprints) stored in immutable Blob Storage or Azure confidential ledger. Immutable Blob Storage needs a **locked** time-based policy to meet SEC 17a-4(f).
- **Identity and recovery:** services use managed identities (Azure logins with no password to store) to reach Key Vault and data ([Security track](#sec-managed-identity)). The engine's memory state must be able to be rebuilt from its journal in another zone ([Azure BCDR](#az-bcdr)).

> **Why AKS for the risk engine, and not Container Apps?** The engine needs its own processor cores, because uneven delays hurt more than the average. In AKS, you can give it a special node pool. Container Apps gives no access to the Kubernetes API, so you can't set this yourself. For the post-trade workers, that's no problem, and there's no cluster to upgrade. **I'd change when** a check may take milliseconds, not microseconds. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

### Production checklist

- [ ] Market orders become marketable limits, rounded towards safety and limited to the LULD band.
- [ ] Size, value, ADV and "unusual for this client" collars on every account type, including institutional.
- [ ] Every credit limit has an owner, a reason and an **end date**. Changes go to an append-only audit log.
- [ ] The checks run cheap ones first and state-changing ones last, create no objects, and keep p99 within budget.
- [ ] Kill switches at six levels, one call each, tested every week in production.
- [ ] One halt and LULD feed serves the risk engine, OMS, router, crossing engine and app.
- [ ] No local timeout ends an order. `StatusUnknown` keeps the reservation and asks for the status.
- [ ] The intraday margin model runs side by side with the old one, and the switch happens before 20 October 2027.
- [ ] The allocation plan is recorded before block orders. An alert fires at 19:00 for unallocated blocks, and a forecast-fail report at 21:00 ET.
- [ ] The settlement state machine is pure, events are idempotent, and rows use optimistic concurrency.
- [ ] Trade, position and cash reconciliations run every morning, with age tracking and escalation.
- [ ] EU settlement rules (penalties, buy-ins) are designed for 11 October 2027, against the current rules.
- [ ] Redis is a versioned read copy, rebuilt after failover.

## War stories

Three safety steps that looked fine on paper. Which of them could happen in your company?

> **War story:** *The Redis failover that created money.* A retail broker (not ApexWealth) kept buying power only in a cache. Three services read the value, changed it and wrote it back. During a failover, the new main copy was a few hundred milliseconds behind. Customers who had just bought saw their old balance and bought again. The brokerage spent a week collecting negative balances. **Lesson:** a cache can show a balance. Only a single writer with a saved journal can spend one.

> **War story:** *The SSI that changed on a Friday.* A custodian moved a fund client to a new depository account and announced it by email. The broker updated its SSI table on Tuesday. Every trade for that fund failed for three days. The fails looked like the other side's fault until someone read the rejection codes. **Lesson:** SSIs are reference data with an owner and a change process, just like the security master.

> **War story:** *The kill switch nobody had pressed.* A trading firm had a kill switch. It was documented, but it had never been used in production. On the day it mattered, it blocked new orders but did not cancel waiting ones. The cancel code called a venue adapter that had been renamed. **Lesson:** test the switch every week, from end to end, on a real session, and check that the open orders are gone afterwards.

## Interview corner

These questions describe hard situations. Explain what protects the customer first, and then what protects the company.

**Q1. "Your retail trading platform routes a customer's Market Order right as a major earnings surprise hits, causing the stock price to gap up 18% in 50 milliseconds. How do pre-trade buying-power collars and order state transitions protect both the customer and your brokerage from negative account balances?"**

Turn the market order into a marketable limit at the offer plus a collar (5% here). Round it down to the tick and keep it within the LULD band. Reserve buying power at that limit plus a fee buffer.

Then the worst charge is known before the order is sent: $9,983.80 for 190 LUMORA against $10,000.00 of cash. In a price jump the order fills up to $52.52 or waits; it cannot spend too much.

For order state, only execution reports from the market can end an order. A LULD pause moves it to a paused state, and a timeout moves it to `StatusUnknown`. Both keep the reservation, so the customer cannot spend money that a reopening fill will need. [Tier 3](#fin-interview-tier3) has the full answer and follow-up questions.

**Q2. What does SEC Rule 15c3-5 require, and how would you implement it?**

It requires credit and capital limits, set in advance. These block orders before entry. It also requires controls on wrong orders (price, size and duplicates), and regulatory checks before the order.

All must be under the broker's direct and exclusive control, with regular review. In software: an ordered set of checks inside the process, in front of every route. It also needs limits that are recorded and that expire, and kill switches at several levels. More in [Tier 3](#fin-interview-tier3).

**Q3. What happens between a fill and settlement for an institutional block?**

Capture and enrich the fill. Allocate at the average price. Confirm each allocation and get affirmation on the trade date.

Clear through the CCP with novation and netting. Then settle DvP on T+1. Each fail gets a cause, owner, age and cost, and reconciliation proves that the books agree. The basics are in [Tier 1](#fin-interview-tier1) and [Tier 2](#fin-interview-tier2).

**Q4. Is the pattern day trader rule still current?**

No. On 14 April 2026 the SEC approved FINRA's change to Rule 4210. It replaces the day-trading margin rules (the $25,000 minimum and the four-in-five test). Intraday margin standards apply from 4 June 2026, with time to move until 20 October 2027. Systems change from counting trades to measuring the risk held during the day.

## Check your understanding

1. **Recall:** what are the three kinds of control Rule 15c3-5 requires, and under whose control?

<details><summary>Answer</summary>

Financial controls (credit and capital limits set in advance that block before entry, and blocks on wrong orders), regulatory checks before the order, and access controls. All are under the broker's direct and exclusive control.

</details>

2. **What happens if** a local 30-second timer marks an order Done during a LULD pause?

<details><summary>Answer</summary>

The reservation is released and the money can be spent. Then the reopening fill arrives on an order the OMS thinks is finished. This is an orphan fill, and the balance may go negative. A timeout should move the order to `StatusUnknown` and keep the reservation.

</details>

3. **Which would you choose:** reserve buying power at the last offer and add 10% headroom? Or convert to a marketable limit at the offer plus 5% and reserve at the limit?

<details><summary>Answer</summary>

The marketable limit. Extra room on a market order is still a guess, and an 18% jump is more than 10%. With a limit, the reservation equals the worst possible charge.

</details>

4. **Recall:** at what S&P 500 falls do market-wide circuit breakers trigger, and when do Levels 1 and 2 not halt trading?

<details><summary>Answer</summary>

7%, 13% and 20% below the previous close. Levels 1 and 2 do not halt at or after 3:25 p.m. ET. Level 3 halts for the rest of the day at any time.

</details>

5. **What happens if** block allocations go out at 22:40 under T+1?

<details><summary>Answer</summary>

They miss the 9 p.m. ET affirmation measure. So confirmations and affirmations happen late or by hand, and some trades fail on T+1. Eleven of ApexWealth's nineteen fails came from that one evening.

</details>

6. **Which would you choose** as the source of truth for buying power: Azure Managed Redis, or the single-writer engine with a SQL ledger?

<details><summary>Answer</summary>

The engine and ledger. Redis copies data with a delay and can lose confirmed writes during a failover. So it may show a balance, but it must never approve spending it.

</details>

## Key takeaways

1. **Give every order a worst price and a worst size** before it leaves.
2. **15c3-5 is a software requirement:** limits that block before entry, controls on wrong orders and regulatory checks, under your direct and exclusive control.
3. **Put the checks in order:** kill switch first, reservations last, no new objects, microseconds from end to end.
4. **Only the market ends an order.** Pauses and timeouts are states that keep reservations.
5. **LULD, circuit breakers and auctions protect the market, not your customers' balances.** Your systems must understand them.
6. **The pattern day trader rule is gone.** Intraday margin applies from 4 June 2026, and firms must comply by 20 October 2027.
7. **Under T+1, the most urgent work is in the evening of the trade date.**
8. **CCPs net, guarantee and ask for margin during the day.** So holding too much of one stock is a cash risk.
9. **Fails cost money and have causes.** Track each one, and reconcile trades, positions and cash every day.

## Next steps

- [Chapter 8 · Order types, limit order books and matching engine internals](#fin-matching-engine)
- [Interview bank · Tier 3, matching engines, risk latency, reconciliation and settlement failures](#fin-interview-tier3)

## Sources

- SEC: [Rule 15c3-5, Release 34-63241](https://www.sec.gov/files/rules/final/2010/34-63241.pdf) and [17 CFR 240.15c3-5](https://www.law.cornell.edu/cfr/text/17/240.15c3-5)
- SEC: [Knight Capital press release 2013-222](https://www.sec.gov/newsroom/press-releases/2013-222) and [order 34-70694](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf)
- SEC: [T+1 FAQ](https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq), [Release 34-96930](https://www.sec.gov/rules/final/2023/34-96930.pdf) and the [compliance guide for Rules 15c6-1 and 15c6-2](https://www.sec.gov/investment/settlement-cycle-small-entity-compliance-guide-15c6-1-15c6-2-204-2)
- FINRA: [Regulatory Notice 26-10](https://www.finra.org/rules-guidance/notices/26-10) and [Rule 5310](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310)
- LULD Plan: [luldplan.com](https://www.luldplan.com/), the [2024 annual report](https://cdn.luldplan.com/reports/LULD-2024-Annual-Report.pdf) and the [overnight amendment](https://cdn.luldplan.com/plan-amendments/LULD_Overnight_Amendment_Final.pdf)
- NYSE: [market-wide circuit breakers FAQ](https://www.nyse.com/publicdocs/nyse/NYSE_MWCB_FAQ.pdf)
- CFTC and SEC staff: [report on the market events of 6 May 2010](https://www.sec.gov/news/studies/2010/marketevents-report.pdf)
- SEC staff: [equity and options market structure conditions in early 2021](https://www.sec.gov/files/staff-report-equity-options-market-struction-conditions-early-2021.pdf)
- DTCC: [equity trade volume insights](https://www.dtcc.com/equity-trade-volume-insights) and [comments on T+1 progress](https://www.dtcc.com/press-releases/2024/dtcc-comments-on-industrys-t1-progress)
- EU: [Regulation (EU) 2025/2075](https://eur-lex.europa.eu/eli/reg/2025/2075/oj/eng) and [Delegated Regulation (EU) 2026/1536](https://eur-lex.europa.eu/eli/reg_del/2026/1536/oj/eng)
- UK: [HM Treasury, accelerated settlement T+1](https://www.gov.uk/government/publications/accelerated-settlement-t1) and [FCA, about T+1](https://www.fca.org.uk/markets/about-t1-settlement)
- SEBI: [optional T+0 enhancement, December 2024](https://www.sebi.gov.in/legal/circulars/dec-2024/enhancement-in-the-scope-of-optional-t-0-rolling-settlement-cycle-in-addition-to-the-existing-t-1-settlement-cycle-in-equity-cash-markets_89443.html) and [NSE, T+0 settlement](https://www.nseindia.com/products-services/t0-settlement-cycle)
- CPMI-IOSCO: [Principles for Financial Market Infrastructures](https://www.bis.org/cpmi/info_pfmi.htm)
- FIX Trading Community: [FIX Latest](https://fixtrading.org/packages/fix-latest-orchestra-repository/)
- Microsoft Learn: [Service Bus sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions), [duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection), [Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about), [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq), [ledger overview](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview), [immutable Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview) and [Azure confidential ledger](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview)
- Books, in general terms: Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners*, and standard texts on clearing, settlement and custody.
- EU: [Regulation (EU) No 596/2014 on market abuse](https://eur-lex.europa.eu/eli/reg/2014/596/oj/eng), Articles 12 and 16; ESMA: [Report on suspicious transaction and order reports](https://www.esma.europa.eu/sites/default/files/2024-07/ESMA74-1103241886-992_Report_on_STORs_2024.pdf)
