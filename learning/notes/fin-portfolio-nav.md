---
title: Chapter 5 · Portfolio accounting, NAV and performance
track: Finance Domain
date: 2026-12-02
summary: How a fund keeps positions, cash and tax lots straight, strikes a NAV at the valuation point with the right prices, FX and accruals, enforces cut-off times and forward pricing, protects investors with swing pricing and NAV-error remediation, and reports performance with time-weighted and money-weighted returns, worked through the late, wrong NAV and the +12% vs +7% confusion at ApexWealth & Trade.
---

## In short

A fund is a **shared pot**. Thousands of people put money in, a manager buys securities with it, and each investor owns **units** of the pot. Once a day, at a fixed moment called the **valuation point**, the fund values everything it owns, subtracts everything it owes, and divides by the number of units. That number is the **net asset value per unit (NAV)**. Every investor who buys or sells that day trades at that one price.

Three ideas carry the whole chapter:

1. **A NAV is a photograph, not a video.** Every input (prices, FX rates, accruals, units) must come from the same instant: the valuation point. A price from 16:00, an FX rate from the next morning and an accrual that never ran do not make one photograph. They make a collage, and a collage is a wrong NAV.
2. **The price you get is the next price, not the last one.** Orders received before the cut-off get today's NAV. Orders after it get tomorrow's. This is **forward pricing**. It exists so nobody can buy at a stale price after news breaks.
3. **"How did I do?" has two honest answers.** The **time-weighted return (TWR)** measures the manager: it removes the effect of when you added or withdrew money. The **money-weighted return (MWR, IRR)** measures *your* experience, including your timing. They can differ by five percentage points on the same fund over the same period, and both are correct.

Under all three sits **portfolio accounting**: trade-date and settled positions, cash promised but not yet received, and **tax lots** recording which shares were bought when, for how much. A partial sale must split a lot, not close it.

Key facts to anchor on:

- **NAV per unit = (market value of assets − liabilities, including accrued fees) / units outstanding**, struck at the valuation point. This is industry convention, not a quote from one rulebook.
- In India, the applicable NAV for a purchase depends on when the money is **realised** before the cut-off: **3:00 p.m.** for most schemes, **1:30 p.m.** for liquid and overnight funds (check whether the SEBI (Mutual Funds) Regulations, 2026 changed them).
- **GIPS 2020** requires **time-weighted returns** for composites and pooled funds; money-weighted returns only in narrow cases.
- **US lot relief:** specific identification if identified to the broker, otherwise FIFO. **UK:** same day, then the next 30 days, then the **section 104 pool** at average cost.

This chapter is not investment, tax or legal advice. Tax rules vary by country and change often; every tax example here is illustrative.

> 🔗 **Deep dive:** the security master that feeds prices, identifiers and corporate actions into this chapter is [Chapter 4](#fin-security-master), including the clean and dirty bond prices that the NAV uses. The double-entry ledger underneath every unit and every cent is [Chapter 2](#fin-ledger). What the fund then does with its target weights, drift and risk is [Chapter 6](#fin-rebalancing-risk).

## The financial crisis

### Year 2, month 5, Thursday 16:00: the valuation point

Friday, 10:30. Padmini Chitnis has a coffee in one hand and the fund administrator's email open on her second screen. It is two lines long. "Our shadow NAV for Thursday: **10.7000**. Your published NAV: **10.7598**. Please advise."

The 10.7598 has been live on the app, the website and three distribution platforms for fifty minutes. Dealing is open. Every subscription placed this morning is being priced off a number that is six cents too high, and nobody on the NAV team can yet say why.

"Freeze dealing," Padmini says, before anyone has explained anything. Then she turns to you. "And then tell me how a pipeline that ran green all night produced that."

ApexWealth & Trade launched the **Apex Balanced Growth Fund** at the start of year 2. It is a US-domiciled, USD-denominated open-ended fund. It holds US equities, Indian equities bought in rupees, a sleeve of corporate notes and some cash. The robo-advisor places customers into it, and customers in the app can also buy it directly. Its units launched at **$10.00**.

Smita Chandran runs the fund. Padmini Chitnis, as CFO and financial controller, owns the NAV process: she signs off the daily price before it goes to the platforms, the website and the app. The fund's prospectus sets the valuation point and the dealing cut-off at **16:00 US Eastern time**, the close of the US market, and promises a published NAV by **18:00**.

On Thursday of week 2, month 5 (day 120 since launch), three things went wrong at once, and none of them looked like a failure from the inside.

### Friday 09:40: a NAV that is late and wrong

```mermaid
timeline
  title Year 2, month 5, the late and wrong NAV, times in US Eastern
  section Thursday
    16.00 : Valuation point and dealing cut-off
    16.05 : FX vendor snapshot for INR fails to arrive
    16.20 : Lumora Health LUMORA reports earnings after the close
    16.20 to 20.00 : The app keeps accepting orders for today
    18.00 : NAV deadline passes, the FX step is still retrying
  section Friday
    09.00 : FX step falls back to the live rate, USD INR 85.70
    09.25 : NAV of 10.7598 strikes, fee accrual missing, no check fails
    09.40 : NAV published to platforms, app and website
    10.30 : The independent administrator's shadow NAV says 10.7000
    11.15 : Padmini declares a NAV error and freezes dealing for the fund
```

*Each step did what its code said. The FX job retried, then fell back. The accrual job had failed silently weeks earlier. The cut-off check compared dates in the wrong time zone. Nothing in the pipeline compared the inputs to the valuation point.*

The review, led by Padmini with Venkatesh Gowda from operations, found three separate faults:

1. **The FX snapshot was taken at the wrong time.** The fund's valuation policy says to convert rupee holdings at the 16:00 ET fix. The vendor file for that fix did not arrive. The job retried for 17 hours, then fell back to "latest available", which at 09:00 on Friday was **85.70 rupees per dollar** instead of the 16:00 Thursday fix of **87.00**. A stronger rupee made the fund's ₹1,218,000,000 of Indian equities look like $14,212,368.73 instead of $14,000,000.00: an overstatement of **$212,368.73**.
2. **An accrual was missed.** The management fee (0.75% a year, about $880 a day) is a liability that grows every day until it is paid. When the fund moved to a new custody system on day 90, the fee-accrual job's input path changed and it began exiting with "no rows" and a success code. For about a month the fund carried no fee liability. On Thursday the missing liability was **$26,750**, so the NAV was overstated by that amount too.
3. **The cut-off was ignored.** The app's dealing rule was written as "an order placed on the trade date gets that date's NAV". The trade date was computed in **UTC**. 16:00 ET is 20:00 UTC, so orders placed between 16:00 and 20:00 ET still looked like "Thursday". After Lumora Health's earnings beat at 16:20, the app accepted **$1,500,000** of new subscriptions at Thursday's price for a fund that held LUMORA and would obviously open higher.

| Item | Correct | Published | Difference |
|---|---|---|---|
| Indian equities, ₹1,218,000,000 | at 87.00 = $14,000,000.00 | at 85.70 = $14,212,368.73 | +$212,368.73 |
| Accrued management fee (liability) | $26,750.00 | $0.00 | +$26,750.00 |
| Net assets | $42,800,000.00 | $43,039,118.73 | +$239,118.73 |
| Units outstanding | 4,000,000 | 4,000,000 | 0 |
| **NAV per unit** | **$10.7000** | **$10.7598** | **+$0.0598 (+0.56%)** |

*An error of 0.56% looks small. On a $42.8M fund it moved $239,118.73 of value between investors who traded that day and investors who did not.*

```mermaid
pie title Where the 239,118.73 dollar NAV overstatement came from
  "FX snapshot at 09.00 Friday instead of 16.00 Thursday" : 212368.73
  "Missing management fee accrual, about a month" : 26750
```

*Nine-tenths of the error came from one timestamp.*

> **Mini-challenge:** suppose the FX job had fallen back to Friday's rate but the fee accrual had been present. Would the NAV still have breached the fund's 0.50% error threshold?

<details><summary>Answer</summary>

No, but only by a whisker. Net assets would have been $42,800,000.00 + $212,368.73 = $43,012,368.73, a NAV of $10.7531: 0.496% above $10.7000, just under 0.50%. The missing accrual (about 0.06% on its own, which is why it hid for a month) is what pushed the error over the line. Two sub-threshold faults made one material one, and the policy cares about the total.

</details>

### The +12% vs +7% storm

The same Friday, a second fire started in customer support. The fund's factsheet, published on the website, said **"+7.0% since launch"**. The app's portfolio screen told thousands of customers **"Your return: +12.1%"**. Both numbers were about the same fund over the same 120 days.

Customers assumed one was a lie. A personal-finance blogger posted screenshots side by side under the headline "Which number is the real one?". Support received **3,800 tickets** in two days. Sudha Kelkar, head of compliance, asked the question that mattered most: "Is the factsheet misleading, or is the app?"

Neither was. The NAV per unit had gone from $10.00 at launch to $9.50 on day 60 (a market dip) and then to $10.70 on day 120. Anyone who held one unit from launch to day 120 made **+7.0%**. That's the fund's **time-weighted return**. But on day 60 the app had sent a push notification: "Markets dipped. A good moment to top up?" About a third of customers did. A typical one had put in $10,000 at launch and another $7,600 at the low. Their money was largest exactly when the fund did best, so their personal **money-weighted return** was about **+12.1%**.

The problem was not the maths. It was that two correct numbers were shown with the same label, "return", and no explanation. You will work through the exact numbers in [TWR vs MWR](#fin-portfolio-nav/h-twr-vs-mwr-the-12-and-the-7).

### The tax lots that did not add up

The third problem surfaced a week later, when Venkatesh ran the first ever check that **the sum of each customer's open tax lots equals their position**. It failed for 6,400 accounts.

The cause was a partial sale. A typical case: a customer bought 100 shares of Harbour Grid Energy (HGRIDE), a fictional company like every security in this track, at $20.00, then another 100 at $25.00, then 50 at $22.00. Then the robo sold 120 shares at $28.00. Under FIFO, that sale should use all of the first lot (100 shares) and **20 shares of the second lot**, leaving 80 shares of the second lot open with a cost of $2,000.

The lot module closed **the whole second lot**. It reported:

| | Should be (FIFO) | System reported |
|---|---|---|
| Shares relieved | 100 at $20 + 20 at $25 | 100 at $20 + 100 at $25 |
| Cost relieved | $2,500 | $4,500 |
| Proceeds | $3,360 | $3,360 |
| Realised gain | **+$860** | **−$1,140** |
| Open lots afterwards | 80 at $25 + 50 at $22 = 130 shares, cost $3,100 | 50 at $22 = 50 shares, cost $1,100 |
| Position | 130 shares | 130 shares |

*The position was right and the lots were wrong. Nobody compared them.*

The code that did this was written early in year 2 by a contractor, against a test suite in which every sale happened to sell whole lots. Nothing in the type system or the tests could have caught it. The fix in this chapter splits the lot and conserves cost to the cent.

### What the review found

Padmini wrote the findings on one page for Vishwanath Kamat, the CEO, and Damodar Pai, the Chief Risk Officer. Jobs ran "when the data arrives" rather than "for this valuation point". The accrual job reported success while producing nothing. The cut-off, a legal promise to investors, was a date comparison in UTC. The administrator's shadow NAV arrived after publication, so it could detect but never prevent. And nobody had ever compared lots with positions.

```mermaid
flowchart LR
  Crisis["Late and wrong NAV<br/>plus confusing returns"] --> A["Inputs not tied<br/>to the valuation point"]
  Crisis --> B["Accrual job fails<br/>silently"]
  Crisis --> C["Cut-off computed<br/>in UTC"]
  Crisis --> D["Shadow NAV checked<br/>after publishing"]
  Crisis --> E["TWR and MWR both<br/>labelled return"]
  Crisis --> F["Lots never reconciled<br/>to positions"]
  A --> Fix1["Freeze inputs per<br/>valuation point"]
  B --> Fix2["Required accrual list,<br/>fail closed"]
  C --> Fix3["Stamp every order<br/>with a dealing date"]
  D --> Fix4["Tolerance check<br/>before publish"]
  E --> Fix5["Two named measures,<br/>explained in the app"]
  F --> Fix6["Daily lots vs<br/>positions check"]
```

*Six causes, six controls. None of them needed new technology; all of them needed the domain's rules written into the code.*

The rest of this chapter teaches the rules first, in everyday language with real numbers, then turns each into a table, a state machine and C#.

## How the business actually works

### A fund is a shared pot: units, NAV and the valuation point

**In plain English:** a fund pools many people's money, buys things with it, and keeps score in units. The NAV is the price of one unit, worked out once a day so that joiners and leavers are treated alike.

**The everyday analogy:** picture a community kitchen fund. Forty neighbours each put in money, a cook buys ingredients, and each neighbour gets a numbered token for every $10 they put in. Later, a new neighbour wants to join. How many tokens should $100 buy? You can't just say "ten", because the pot may now be worth more or less than it was. You count everything in the pot, subtract the unpaid grocery bill, and divide by the tokens already out. If the pot is worth $440 and there are 40 tokens, each token is worth $11.00, and $100 buys 9.0909 tokens.

That is a NAV, and those tokens are **units** (in the US, often called **shares** of the fund). The rule that keeps it fair is simple: **everyone who joins or leaves on the same day pays or receives the same price per unit, and that price must reflect the pot at one agreed moment.**

| Term | Plain English | Apex Balanced Growth Fund, day 120 |
|---|---|---|
| Gross assets | Everything the fund owns, at market value | $42,925,000.00 |
| Liabilities | Everything it owes: unpaid fees, redemptions due, purchases not yet paid for | $125,000.00 |
| Net assets | Assets minus liabilities | $42,800,000.00 |
| Units outstanding | Tokens in issue | 4,000,000 |
| NAV per unit | Net assets ÷ units | $10.7000 |
| Valuation point | The instant the photograph is taken | 16:00 US Eastern |
| Dealing cut-off | Last moment an order can get this NAV | 16:00 US Eastern |

**A worked example: why a fair joiner changes nothing.** On Thursday an investor subscribes $10,700.00 at the correct NAV of $10.7000 and receives 1,000 units. Net assets rise to $42,810,700.00 and units to 4,001,000. Divide again: $10.7000. The NAV per unit is unchanged, which is exactly the point. Dealing at the right price never moves value between investors. Dealing at the **wrong** price always does: at the published $10.7598 the same investor would have received only 994.44 units, quietly handing $59.47 to everyone else. That's the whole NAV error section in miniature.

> **Boundary check:** the NAV is the dealing price only for open-ended funds that trade with the fund itself, once a day. An exchange-traded fund publishes a NAV but investors trade its shares on an exchange all day at a market price that can sit above or below it. A closed-end fund's shares can trade at a large discount to NAV for years. Don't let "NAV" quietly mean "price" in your data model.

**Edge cases and exceptions:**

- **Several share classes, one pot.** A retail class and an institutional class with different fees share the same holdings but accrue different fee liabilities, so each class has its own net assets, units and NAV. Allocate class-specific accruals per class; never divide the whole fund by total units.
- **Distributions.** When a fund pays a dividend, the NAV per unit drops by the amount paid on the ex-date. A chart that shows the drop as a loss is wrong; performance must add the distribution back (TWR does).
- **Unit precision.** Units are usually held to three, four or six decimal places. The rounding of units issued is a policy decision; any residue stays in the fund, so write the rule down and apply it once.

### Positions: trade date, settlement date and cash

**In plain English:** you own a share's ups and downs from the moment the trade is agreed, even though the shares and cash swap hands a day later. The books have to show both facts at once.

**The everyday analogy:** buying a house in England. Contracts are exchanged on Monday and you're committed: if the house burns down on Tuesday, it's your problem. Completion, when the money moves and you get the keys, is Friday. Trade date is exchange; settlement date is completion. Where the analogy breaks: a fund's "completion" is one business day away and happens thousands of times a day, so the gap is carried in receivable and payable accounts, not in a solicitor's file.

When the fund buys 1,000 shares on Monday, it owns them on Monday in the economic sense: it is exposed to their price from that moment. But the shares and the cash only change hands on the **settlement date**: **T+1** in the US since 28 May 2024, and T+1 in India too. So a position has two views:

| View | Question it answers | Used for |
|---|---|---|
| **Trade-date position** | What am I exposed to right now? | NAV, risk, performance, compliance limits |
| **Settlement-date position** | What does the custodian actually hold? | Cash forecasting, settlement fails, reconciliation with the custodian |

The gap between them is carried as **receivables and payables**. Here is one purchase of 1,000 HGRIDE shares at $24.10:

| Moment | HGRIDE shares (trade date) | HGRIDE shares (settled) | Cash (settled) | Payable for securities bought |
|---|---|---|---|---|
| Monday 11:00, trade executed | 1,000 | 0 | $1,000,000.00 | $24,100.00 |
| Monday 16:00, NAV struck | 1,000 | 0 | $1,000,000.00 | $24,100.00 |
| Tuesday, settlement | 1,000 | 1,000 | $975,900.00 | $0.00 |

On Monday's NAV the fund counts the shares **and** the payable. If it counted the shares but forgot the payable, it would overstate the NAV by $24,100. If it counted neither, its exposure would be wrong for a day. Fund accounting is trade-date accounting: the economic event is booked when it happens, and the settlement simply moves an amount from "payable" to "paid".

```mermaid
sequenceDiagram
  participant PM as Portfolio manager
  participant OMS as Order management system
  participant BRK as Broker
  participant ACC as Fund accounting
  participant CUS as Custodian
  PM->>OMS: buy 1,000 HGRIDE
  OMS->>BRK: order
  BRK-->>OMS: filled 1,000 at 24.10 on T
  OMS->>ACC: trade booked on T, position plus 1,000, payable 24,100
  ACC->>ACC: T NAV includes HGRIDE and the payable
  BRK->>CUS: settlement instruction for T+1
  CUS-->>ACC: T+1 settled, cash minus 24,100, shares received
  ACC->>ACC: payable cleared, settled position matches custodian
  ACC->>CUS: daily reconciliation of positions and cash
```

*Trade date drives value; settlement date drives cash. Both must reconcile, every day.*

The same split applies to the fund's own units. When an investor subscribes $10,700 on Thursday, the fund books 1,000 new units and a **subscription receivable** on Thursday, and the cash arrives on settlement. The ledger entries live in [Chapter 2](#fin-ledger); here the point is that **units outstanding on the NAV must include today's accepted dealing, at today's price**, but nothing received after the cut-off.

> **Watch out!** The most common position bug in a young fund mixes views: trade-date equities with settled cash, or the reverse. The NAV is then wrong by exactly the value of unsettled trades. The rule that prevents it: *the NAV uses trade-date positions plus receivables and payables for everything.*

> **Boundary check:** trade-date accounting tells you what the fund is exposed to; it doesn't promise the trade will settle. A failed settlement leaves the position and the payable open, not reversed, and the fund still carries the price risk. Only a trade **cancelled** with the broker comes out of the trade-date view, and that is a new booking with its own audit trail, never a deletion.

**Edge cases and exceptions:**

- **Trade booked after the NAV is struck.** A late-reported Monday trade that misses Monday's run makes Monday's NAV wrong. Treat it as a NAV error candidate: re-strike, size it against the threshold, and record it.
- **Different settlement cycles in one fund.** US and Indian equities settle T+1, but the FX trade that buys rupees for an Indian purchase typically settles on a different cycle, and markets have different holidays. Keep the settlement date per trade, not per fund.
- **Partial settlement.** The custodian may deliver 600 of 1,000 shares. The settled view shows 600; the trade-date view still shows 1,000; the payable shrinks pro rata. Reconcile both against the custodian, every day.

> **Mini-challenge:** on Monday the fund **sells** 1,000 HGRIDE at $24.10, settling Tuesday. An engineer builds Monday's NAV from the custodian's settled positions plus the trade-date cash ledger. Is the NAV too high, too low or right?

<details><summary>Answer</summary>

Too high, by $24,100. The settled view still shows the 1,000 shares (the custodian won't deliver them until Tuesday), and the cash view already includes the $24,100 receivable from the sale. The fund counts the same value twice. Use trade-date positions **and** trade-date cash, or settled positions **and** settled cash; never a mix. The NAV rule picks the first.

</details>

### Tax lots: which shares did you sell?

**In plain English:** every time you buy, you start a new pile with its own price tag and date. When you sell some, you have to say which pile the shares came from, because that decides your taxable gain.

**The everyday analogy:** a fridge with three cartons of milk bought on different days. FIFO drinks the oldest first; LIFO the newest; specific identification lets you pick any carton, as long as you say which **before** you pour. Where the analogy breaks: with milk, the cartons are physically different. Shares are identical, so the "carton" exists only as a record, and if the record is wrong nobody can look in the fridge to check.

A **tax lot** is one purchase: a date, a quantity and a total cost. If you buy the same share three times at three prices, you have three lots. When you sell part of your holding, the question "how much did I gain?" depends on **which lots you are deemed to have sold**. That choice is the **lot relief method**.

Four terms: **cost basis** is what you paid for the shares you still hold; **realised gain** is proceeds minus the cost of the lots sold, usually what tax is charged on; **unrealised gain** is market value minus cost basis, a paper gain; and the **holding period** of each lot often decides the tax rate, so lot dates matter as much as prices.

Here is the sequence you will use throughout, one customer holding Harbour Grid Energy (HGRIDE):

| Event | Date | Shares | Price | Amount | Lot |
|---|---|---|---|---|---|
| Buy | month 1 | 100 | $20.00 | $2,000.00 | L1 |
| Buy | month 3 | 100 | $25.00 | $2,500.00 | L2 |
| Buy | month 6 | 50 | $22.00 | $1,100.00 | L3 |
| Sell | month 8 | 120 | $28.00 | $3,360.00 | S1 |
| Sell | month 11 | 60 | $24.00 | $1,440.00 | S2 |
| Price at month 12 | | 70 held | $26.00 | $1,820.00 | |

Total paid: 250 shares for $5,600.00, an average of $22.40.

**FIFO (first in, first out).** The oldest shares go first.

| Sale | Lots relieved | Cost | Proceeds | Gain |
|---|---|---|---|---|
| S1, 120 shares | 100 of L1 + 20 of L2 | $2,000 + $500 = $2,500 | $3,360 | **+$860** |
| S2, 60 shares | 60 of L2 | $1,500 | $1,440 | **−$60** |
| Left | 20 of L2 + 50 of L3 | basis $500 + $1,100 = $1,600 | value $1,820 | unrealised **+$220** |

**LIFO (last in, first out).** The newest shares go first.

| Sale | Lots relieved | Cost | Proceeds | Gain |
|---|---|---|---|---|
| S1, 120 shares | 50 of L3 + 70 of L2 | $1,100 + $1,750 = $2,850 | $3,360 | **+$510** |
| S2, 60 shares | 30 of L2 + 30 of L1 | $750 + $600 = $1,350 | $1,440 | **+$90** |
| Left | 70 of L1 | basis $1,400 | value $1,820 | unrealised **+$420** |

**Specific identification, highest cost first (HIFO).** You choose, at the time of each sale, which lots to sell. A common tax-aware choice is the most expensive lots first, which realises the smallest gain now.

| Sale | Lots relieved | Cost | Proceeds | Gain |
|---|---|---|---|---|
| S1, 120 shares | 100 of L2 + 20 of L3 | $2,500 + $440 = $2,940 | $3,360 | **+$420** |
| S2, 60 shares | 30 of L3 + 30 of L1 | $660 + $600 = $1,260 | $1,440 | **+$180** |
| Left | 70 of L1 | basis $1,400 | value $1,820 | unrealised **+$420** |

**Average cost.** All shares are pooled at one average cost, $22.40.

| Sale | Shares × average | Cost | Proceeds | Gain |
|---|---|---|---|---|
| S1, 120 shares | 120 × $22.40 | $2,688 | $3,360 | **+$672** |
| S2, 60 shares | 60 × $22.40 | $1,344 | $1,440 | **+$96** |
| Left | 70 × $22.40 | basis $1,568 | value $1,820 | unrealised **+$252** |

Now the summary, which is the most important table in this section:

| Method | Realised S1 | Realised S2 | Total realised | Unrealised | **Realised + unrealised** |
|---|---|---|---|---|---|
| FIFO | +$860 | −$60 | +$800 | +$220 | **+$1,020** |
| LIFO | +$510 | +$90 | +$600 | +$420 | **+$1,020** |
| HIFO (specific ID) | +$420 | +$180 | +$600 | +$420 | **+$1,020** |
| Average cost | +$672 | +$96 | +$768 | +$252 | **+$1,020** |

> **Aha!** Every method gives the same lifetime total: $6,620 of proceeds and market value minus $5,600 paid is $1,020. The method never creates or destroys gain. It moves gain between "realised this year" and "unrealised, later". That's why tax-aware investors care, and why your lot engine must conserve cost exactly: any method that does not add up to $1,020 is a bug, which makes this a perfect property-based test.

```mermaid
quadrantChart
  title Lot relief methods, tax deferral vs operational effort
  x-axis Low operational effort --> High operational effort
  y-axis Little tax deferral --> Most tax deferral
  quadrant-1 Powerful but demanding
  quadrant-2 Ideal if allowed
  quadrant-3 Simple defaults
  quadrant-4 Effort for little gain
  FIFO: [0.2, 0.25]
  Average cost: [0.15, 0.4]
  LIFO: [0.45, 0.55]
  HIFO specific ID: [0.8, 0.85]
  Specific ID by hand: [0.9, 0.6]
```

*Specific identification gives the most control, but only if the lot instruction is recorded at the time of the trade. Positions are illustrative.*

**How countries differ (examples only, not tax advice).**

| | United States | United Kingdom | India |
|---|---|---|---|
| Default for shares | FIFO, if lots are not adequately identified | Statutory matching: same day, then acquisitions in the **next 30 days**, then the **section 104 pool** | FIFO is generally applied for shares held in demat form (check the current rules) |
| Can the investor choose lots? | Yes, **specific identification**, if lots are identified to the broker at the time of sale | No, for ordinary shares; the order is fixed by statute | Generally no (check the current rules) |
| Average cost | Only for mutual fund shares and dividend-reinvestment plan shares | Effectively yes: the section 104 pool holds every share at the same average cost | Not as a general method (check the current rules) |
| Holding period | Matters for rates | Not by lot, since the pool merges them | Matters for rates; thresholds change with budgets |

The US and UK rows come from IRS Publication 550 and HMRC's capital gains manual; the India row is hedged on purpose. Rates and thresholds change most years in all three countries, so they belong in configuration with an effective date and an owner in tax, never in code as constants.

A UK investor with no same-day or 30-day matches gets the average-cost numbers from the section 104 pool. If they bought HGRIDE again within 30 days after S2, S2 would match that new purchase first, which matters for tax-loss harvesting in [Chapter 6](#fin-rebalancing-risk).

> **Watch out!** "LIFO" for US securities is not a separate legal method. Brokers offer it as a standing instruction that applies **specific identification** automatically. Your system must record, at the moment of the sale, which lots were chosen. A lot choice made after the trade is not specific identification, and it's an audit finding waiting to happen.

The bug in the crisis was not about which method to use. It was about **partial lots**. A correct engine, for S1 under FIFO, splits L2 into two pieces:

| Piece | Shares | Cost | Status |
|---|---|---|---|
| L2 relieved by S1 | 20 | $2,500 × 20 / 100 = $500 | closed, with S1 |
| L2 remaining | 80 | $2,500 − $500 = $2,000 | open, keeps the month 3 date |

The remaining piece keeps the **original acquisition date** and takes its cost as **total minus relieved**. On a lot of 3 shares bought for $100.00, selling 1 relieves $33.33 and leaves $66.67; rounding both pieces independently would lose a cent forever. And two sales of the same holding must never relieve the same lot concurrently: serialise lot relief per account, or use optimistic concurrency on the lot row, as in the [Databases track](#db-concurrency).

> **Boundary check:** the lot method changes **when** gain is taxed, never **how much** gain there is over a lifetime, and only within the rules of the investor's tax regime. Lots also live at the investor's level: a customer holding Apex fund units has lots of **fund units**, while the fund's own holdings have lots inside the fund. Don't mix the two books.

**Edge cases and exceptions:**

- **Transfers in with unknown cost.** A customer moves shares from another broker and the cost basis doesn't arrive. Create the lot with the acquisition date and a "basis unknown" flag; never default the cost to zero, which would overstate every future gain.
- **Corporate actions.** A split multiplies quantity and keeps total cost and dates; a spin-off divides cost between two securities by a published ratio. Both must pass the same conservation test (see [Chapter 4](#fin-security-master/h-corporate-actions-when-the-company-changes-the-pieces)).
- **Fractional shares.** Robo accounts hold 0.4371 of a share. Splitting a fractional lot uses the same remainder rule; quantities need enough decimal places that a full sell-down reaches exactly zero.
- **Inherited or gifted shares** can take a different basis or holding period from the giver's lot, depending on the country. That rule belongs in tax configuration (check the current rules).

> **Mini-challenge:** in the buggy system, after S1 the open lots held 50 shares but the position held 130. In month 11 the robo sold S2, 60 shares. What should a well-built engine have done?

<details><summary>Answer</summary>

Refused. The lots cover only 50 shares, so a 60-share sale can't be relieved. The engine in this chapter throws "exceeds holding", which pages a human. A forgiving engine that relieves 50 and ignores the rest would have issued a tax statement for 50 shares on a 60-share sale and pushed the break further downstream. The first loud failure was the cheapest moment to find the S1 bug, two months before Venkatesh's check did.

</details>

### The NAV pipeline, step by step

Striking a NAV is a pipeline with a deadline. At ApexWealth it now runs as one **valuation run** per fund per valuation point, and every input is tagged with that run.

**In plain English:** collect every number the fund needs for one moment in time, freeze them, check them, and only then calculate. If a number is missing or from the wrong moment, stop.

**The everyday analogy:** a school class photograph. The photographer counts heads, checks nobody is missing, then takes one picture on one click. You can't Photoshop in the child who was off sick with yesterday's haircut and call it the class of Thursday. Where the analogy breaks: a photographer can retake the shot. A published NAV has already been dealt on, so a retake is a regulated correction.

```mermaid
gantt
  title Apex Balanced Growth Fund, one valuation day, US Eastern
  dateFormat HH:mm
  axisFormat %H:%M
  section Dealing
  Orders accepted for today        :a1, 09:30, 390m
  Cut-off and freeze dealing       :milestone, m1, 16:00, 0m
  section Inputs
  Indian closing prices captured   :b1, 06:00, 30m
  US closing prices captured       :b2, 16:00, 20m
  FX fix captured at 16.00         :b3, 16:00, 10m
  Accruals run through today       :b4, 16:10, 20m
  Corporate actions applied        :b5, 16:10, 20m
  section Strike
  Calculate NAV                    :c1, 16:30, 15m
  Tolerance and four-eyes checks   :c2, 16:45, 45m
  Shadow NAV comparison            :c3, 16:45, 60m
  Approve and publish              :milestone, m2, 17:45, 0m
  section Deadline
  Publish by 18.00                 :milestone, m3, 18:00, 0m
```

*The deadline is 18:00 but the controls finish by 17:45. Slack in the schedule is a control, not waste.*

> **Boundary check:** a valuation run guarantees that inputs are **consistent**, not that they are **right**. If the vendor's closing price is itself wrong, the run will faithfully freeze the wrong number. That's why the tolerance check against yesterday and the shadow NAV still sit after the strike. And the run is only as fair as the prices: for a holding that didn't trade, or whose market closed hours earlier on big news, a "closing price" can be stale, which is where **fair value pricing** comes in.

**Edge cases and exceptions:**

- **A foreign market holiday.** On an Indian holiday the latest close is yesterday's. The run must accept it **because the calendar says the market was shut**, and record that it did, not because "latest available" was allowed.
- **A suspended or illiquid security.** No close at all. The valuation committee sets a fair value, which arrives as an approved manual input with a reason.
- **US early-close days.** The market shuts at 13:00 on some days before holidays, so the fund's prospectus decides whether the valuation point moves too. The schedule must read the calendar, not assume 16:00.

#### 1. Prices at the valuation point

Each holding is priced at its **official closing price for the valuation date**, from the security master's approved source ([Chapter 4](#fin-security-master)). Indian equities close at 15:30 India time, which is early morning in New York, so their closing price is already known at 16:00 ET. US equities close at 16:00 ET. For each holding the pipeline checks one thing first: is this price for **today**, in that market's own calendar?

For bonds the price is quoted **clean**, as a percentage of face value, and the NAV uses the **dirty** value: clean price plus **accrued interest**, the coupon earned since the last payment but not yet paid. Each of the fund's four corporate notes has $2,000,000 face, a 5.00% coupon and a 30/360 day count, and 90 days have passed since the last coupon:

| Step | Calculation | Per note | Four notes |
|---|---|---|---|
| Clean value | $2,000,000 × 98.50% | $1,970,000.00 | $7,880,000.00 |
| Accrued interest | $2,000,000 × 5.00% × 90 / 360 | $25,000.00 | $100,000.00 |
| **Dirty value used in NAV** | clean + accrued | **$1,995,000.00** | **$7,980,000.00** |

**Edge cases and exceptions:** day counts differ by instrument. US corporate bonds commonly use 30/360; government bonds and many non-US bonds use actual/actual or actual/365. Using the wrong one on the four notes over 90 days moves accrued interest by a few hundred dollars per note, which is small but persistent. Store the convention on the security record ([Chapter 4](#fin-security-master)), never in the calculator. On the **ex-coupon** date the accrued interest resets towards zero; a run that holds yesterday's accrual overstates the bond by a whole coupon period.

#### 2. The FX snapshot

The fund's base currency is USD, so every rupee value must be converted. The rate must come from the **same moment** as the prices. Many funds use a published fix at a set time; whichever you choose, the valuation policy names it, and the pipeline must refuse anything else. Apex's policy is the 16:00 ET fix (illustrative; check your fund's valuation policy). The rate is quoted as rupees per dollar, so you **divide**:

| Holding | Shares | Close (₹) | Value (₹) | ÷ 87.00 | USD |
|---|---|---|---|---|---|
| Sitara Foods (XSITF) | 240,000 | 1,450.00 | 348,000,000 | | $4,000,000.00 |
| Kaveri Cement (XKAVC) | 160,000 | 2,175.00 | 348,000,000 | | $4,000,000.00 |
| 18 other Indian holdings | | | 522,000,000 | | $6,000,000.00 |
| **Indian equities** | | | **₹1,218,000,000** | | **$14,000,000.00** |

At 85.70 the same rupees are $14,212,368.73. The difference, $212,368.73, is pure timing. Nothing about the companies changed between Thursday 16:00 and Friday 09:00; only the clock did.

> **Mini-challenge:** Thursday is a public holiday in India; the NSE is shut, but New York is open. What price does the NAV calculator in this chapter see for Sitara Foods, and what does it do?

<details><summary>Answer</summary>

It sees Wednesday's close, dated Wednesday, so `PriceDate != ValuationDate` and the run **blocks**. That's the right default, but the fund needs a policy for it: when the security master's calendar says the market was closed, the latest close is the valid price for today, recorded as "market closed". Add that rule to the price check, driven by the calendar, and the run passes for the right reason. The FX rate still has to be Thursday's 16:00 fix: the currency market was open.

</details>

> **Interview tip:** when asked "how would you design a NAV pipeline?", start with the valuation point, not the services. Say: "Every input carries the valuation point it belongs to, and the calculation refuses any input that doesn't match." Then talk about queues and databases. Interviewers in asset management listen for that sentence.

#### 3. Accruals and expenses

An **accrual** is income earned or a cost incurred that hasn't been paid yet. The fund books it every day so that each day's NAV carries its fair share. Without accruals, the NAV would jump on the day a fee is paid, and investors who left the day before would have escaped their share of the cost.

| Accrual | Type | Daily amount | Accrued so far | Effect on NAV |
|---|---|---|---|---|
| Bond interest, 4 notes | Asset | $8,000,000 × 5.00% / 360 = $1,111.11 | $100,000.00 (in the dirty value) | raises |
| Management fee, 0.75% a year | Liability | about $42.8M × 0.75% / 365 = $879.45 | $26,750.00 | lowers |
| Custody and administration | Liability | small | $3,250.00 | lowers |
| Dividends declared, not yet paid | Asset | on ex-date | $12,500.00 | raises |

The daily fee journal is an ordinary double entry: debit **management fee expense** $879.45, credit **management fee payable** $879.45. When the fee is paid at month end, debit the payable and credit cash.

**A worked example: what "no rows, success" looked like.** On day 90 the custody move changed the accrual job's input path. On day 91 it read zero holdings, computed zero fee, wrote zero rows and exited with code 0. The scheduler showed a green tick for 30 days. The fix is a **required accruals list** per fund: management fee, custody and administration, bond interest. A run with no row for a required code blocks, and so does a row whose amount is more than, say, 20% (illustrative) away from yesterday's without an explanation.

> **Boundary check:** daily accrual spreads a cost fairly over the investors present each day; it doesn't make the estimate right. Some costs, such as an audit fee, are accrued on a budget and trued up when the invoice arrives. A large true-up is a NAV jump that needs a note, and a reason the accrual budget should be reviewed quarterly.

#### 4. NAV per unit and rounding

Now the full photograph for day 120:

| Line | USD |
|---|---|
| NorthPeak Industries (NPKIND), 60,000 × $62.40 | 3,744,000.00 |
| Lumora Health (LUMORA), 30,000 × $118.75 | 3,562,500.00 |
| Harbour Grid Energy (HGRIDE), 150,000 × $24.10 | 3,615,000.00 |
| 31 other US holdings | 4,871,000.00 |
| Indian equities, ₹1,218,000,000 at 87.00 | 14,000,000.00 |
| Corporate notes, dirty value | 7,980,000.00 |
| Cash | 5,140,000.00 |
| Dividends receivable | 12,500.00 |
| **Gross assets** | **42,925,000.00** |
| Accrued management fee | (26,750.00) |
| Accrued custody and administration | (3,250.00) |
| Redemptions payable | (95,000.00) |
| **Net assets** | **42,800,000.00** |
| Units outstanding | 4,000,000 |
| **NAV per unit** | **10.7000** |

```mermaid
pie title Apex Balanced Growth Fund gross assets on day 120
  "US equities" : 15792500
  "Indian equities" : 14000000
  "Corporate notes" : 7980000
  "Cash and receivables" : 5152500
```

*About a third of the fund sits in rupees. That is why the FX timestamp mattered so much.*

**Rounding.** Keep every line at full `decimal` precision, round the fund total to cents once, and round the per-unit figure once, to the number of places and with the rounding mode the fund's documents specify. Apex publishes four decimal places, rounding half away from zero (illustrative; many US funds publish two places, so check your fund's documents). Rounding each line first and summing later is how small, persistent breaks appear, which is the lesson of the $14,000 in [Chapter 2](#fin-ledger).

**Edge cases and exceptions:**

- **The half-way case.** $42,800,000.00 ÷ 4,000,000 is exactly $10.7000, but a NAV of exactly $10.70005 is half-way: half away from zero gives $10.7001, banker's rounding gives $10.7000. Across 4,000,000 units the two modes differ by $400 of dealing value. Use the documented mode, and test the half-way case explicitly.
- **A share class with no units yet.** On launch day a new class has zero units, so "net assets ÷ units" is undefined. The class launches at its initial price ($10.00 for Apex); the calculator must not divide by zero or publish 0.

### Cut-off times and forward pricing

**In plain English:** an order placed today is priced at a NAV that hasn't been calculated yet. That blind spot is deliberate: it stops anyone using news the fund's price doesn't yet reflect.

**The everyday analogy:** imagine a bakery that fixes tonight's bread price at 20:00 but takes orders at that price until 22:00. If flour doubles at 21:00, late customers get a price everyone knows is too low, and the bakery's other customers pay for it. Funds remove that game with **forward pricing**: an order is executed at the **next** NAV calculated **after** the order is received. An order at 15:59 gets today's 16:00 NAV. An order at 16:01 gets tomorrow's. Nobody can know the price they will get when they place the order, so nobody can exploit news that arrives after the valuation point. In the US this is the rule for mutual funds under the Investment Company Act's forward-pricing rule (Rule 22c-1); deliberately accepting orders after the cut-off at today's price is **late trading**, which regulators treat severely (check the current rules).

```mermaid
sequenceDiagram
  participant Cust as Customer app
  participant API as Dealing API
  participant Clock as Dealing calendar
  participant Book as Order book for the fund
  participant Nav as Valuation run
  Cust->>API: subscribe 1,500,000 dollars at 16.25 ET Thursday
  API->>Clock: which dealing date owns 16.25 ET Thursday
  Clock-->>API: Friday, because the cut-off was 16.00 ET
  API->>Book: order stamped dealing date Friday, received 16.25 ET
  API-->>Cust: accepted, you will get Friday's price, published by 18.00 Friday
  Nav->>Book: freeze Thursday orders at 16.00 ET
  Book-->>Nav: Thursday orders only, this order excluded
  Nav->>Nav: strike Friday NAV
  Nav->>Book: price Friday orders at 10.7856
```

*The dealing date is decided once, at receipt, by a calendar that knows the fund's time zone and holidays. Every later step just reads the stamp.*

What the UTC bug cost, worked through:

| | Accepted at Thursday's price (bug) | Correct: Friday's price |
|---|---|---|
| Money in | $1,500,000.00 | $1,500,000.00 |
| NAV used | $10.7000 | $10.7856 |
| Units issued | 140,186.9159 | 139,074.3213 |
| Value of those units at Friday's NAV | $1,512,000.00 | $1,500,000.00 |
| **Transferred from existing investors** | **$12,000.00** | $0.00 |

*The late buyers gained $12,000 from news they could see and the fund's other investors could not act on. ApexWealth paid the fund that $12,000.*

**India works the same way, with one more rule.** For the Indian scheme that runs the same strategy, SEBI's rules set the cut-off at 3:00 p.m. for most schemes and 1:30 p.m. for liquid and overnight funds, and for purchases the applicable NAV depends on when the money is **realised** in the scheme's account, not when the customer pressed "buy":

| Customer action | Money credited to scheme | Applicable NAV (non-liquid scheme) |
|---|---|---|
| Buys ₹5,00,000 at 14:10 by UPI | 14:12 same day | Same day |
| Buys ₹5,00,000 at 14:40 by bank transfer | 15:20 same day | Next business day |
| Buys ₹5,00,000 at 16:30 | Next morning | Next business day |
| Redeems units at 14:55 | n/a | Same day (redemption cut-off 3:00 p.m.) |

Indian amounts are often written in lakh and crore: ₹5,00,000 is five lakh, ₹1,00,00,000 is one crore. Your formatting code needs to know that too. The cut-off times come from SEBI's rules as they stood before the 2026 Regulations; check whether they changed.

> **Boundary check:** forward pricing stops investors from trading on news after the valuation point. It doesn't stop them trading on news that arrived **before** it but isn't in the price yet: an Indian close is twelve hours old at 16:00 New York time. That gap is what fair value pricing closes. And the cut-off protects only orders that reach the fund's own clock; an intermediary that collects orders until 15:59 and forwards them at 16:30 must prove when it received each one.

**Edge cases and exceptions:**

- **Retries across the cut-off.** The app sends an order at 15:59:58, the request times out, and the retry lands at 16:00:03. If the retry carries the same idempotency key, the stored receipt stamp from the first attempt wins and the order stays on Thursday. Without a key, you get two orders on two dealing dates.
- **Device clocks.** The phone's clock says 15:59; the server's says 16:00:01. The server's receipt stamp from one authoritative clock decides. Never trust a timestamp the client sent.
- **Daylight saving.** New York moves between UTC−5 and UTC−4. A cut-off stored as "21:00 UTC" is wrong for half the year; store "16:00, America/New_York" and convert per date.

> **Mini-challenge:** on the crisis Thursday, a customer pressed "buy" at 15:57, but the request sat in a mobile retry queue in a tunnel and reached the dealing API at 16:12. Thursday's or Friday's NAV?

<details><summary>Answer</summary>

Friday's. The rule is receipt by the fund (or its authorised agent) before the cut-off; pressing a button on a phone isn't receipt. The app should say so plainly: "Orders received after 16:00 ET get the next day's price", and show the dealing date on the confirmation. If ApexWealth wanted taps at 15:57 to count, the app would have to be the fund's agent with a tamper-evident receipt stamp at the device, which is a legal and audit decision, not a UX tweak.

</details>

> **Try this yourself:** write a property test for your dealing calendar. For every minute of a year in New York time, assert that an order at 15:59:59 maps to the same day and at 16:00:00 maps to the next dealing day, including across daylight-saving changes and market holidays. The UTC bug above would fail on the first Thursday.

### Swing pricing and dilution

**In plain English:** when lots of money leaves or arrives, the fund has to trade, and trading costs money. Swing pricing makes the people causing those trades pay that cost instead of everyone else.

**The everyday analogy:** a shared taxi home from a wedding. If one guest asks for a 20-minute detour, the fair thing is that they pay for the extra miles, not the guests who wanted to go straight home. Where the analogy breaks: the taxi meter is exact; the fund's trading cost is an **estimate** set in advance, and on a stressed day the real cost can be several times larger.

When a big investor leaves a fund, the fund must sell securities to pay them. Selling costs money: the bid-ask spread, commissions, taxes and market impact. Without protection, those costs are paid by the fund, which means by **the investors who stayed**. That transfer is called **dilution**.

**Swing pricing** moves the NAV a little in the direction of the day's net flow, so the people causing the trading pay for it:

- On a day of large **net redemptions**, the NAV swings **down** by a swing factor. Redeemers receive slightly less.
- On a day of large **net subscriptions**, the NAV swings **up**. New investors pay slightly more, covering the cost of buying.
- Below a **swing threshold**, the NAV is not adjusted at all ("partial swing"). Swinging every day regardless is "full swing".

A week after the crisis, on a day with $3,000,000 of net redemptions:

| Step | Value |
|---|---|
| Unswung NAV per unit | $10.7000 |
| Net redemptions | $3,000,000 |
| As a share of net assets ($42,800,000) | 7.01% |
| Swing threshold (illustrative policy) | 2.00% |
| Threshold breached? | Yes |
| Swing factor: estimated spread, commission, taxes and impact (illustrative) | 0.30% |
| **Swung NAV** | $10.7000 × (1 − 0.0030) = **$10.6679** |
| Units redeemed | $3,000,000 / $10.70 = 280,373.83 |
| Cost borne by redeemers | 280,373.83 × $0.0321 = **$9,000.00** |
| Cost borne by remaining investors | **$0** (without swing: $9,000, about 0.02% of what remains) |

```mermaid
flowchart TB
  Start["Dealing closed<br/>for the day"] --> Net["Net flow = subscriptions<br/>minus redemptions"]
  Net --> Pct["Net flow as a share<br/>of net assets"]
  Pct --> Q{"Above the<br/>swing threshold?"}
  Q -->|"no"| Same["Publish the<br/>unswung NAV"]
  Q -->|"yes, net in"| Up["Swing up by<br/>the swing factor"]
  Q -->|"yes, net out"| Down["Swing down by<br/>the swing factor"]
  Up --> Log["Record threshold, factor,<br/>direction and approver"]
  Down --> Log
  Same --> Log
  Log --> Pub["Publish NAV and<br/>price all dealing at it"]
```

*The swing decision is part of the NAV run and goes into the same audit record. Factors are reviewed by a pricing committee, not tuned by engineers.*

> **Boundary check:** partial swing protects remaining investors only above the threshold. Below it, they still absorb the cost, and a large investor who knows the threshold can split a redemption across days to stay under it. Swing pricing also doesn't help when the fund can't sell at all; that's a liquidity problem, handled with tools such as redemption gates where the rules allow them.

**Edge cases and exceptions:**

- **Flows on both sides.** $5,000,000 in and $4,600,000 out is a net $400,000. Only the net flow drives the swing, because the fund can match much of the buying and selling internally.
- **Orders that arrive after the swing decision.** Late, but valid, orders from an intermediary can change the net flow after the NAV was swung. Decide the swing from the frozen order book only, and treat material late changes as a NAV error candidate.
- **Fund of funds.** If the Apex fund invests in another swinging fund, it pays that fund's swing too. Don't double-count it in your own factor.

> **Mini-challenge:** the next Tuesday, net redemptions are $800,000. Using the same policy (2.00% threshold, 0.30% factor), what NAV is published, and who pays the trading cost?

<details><summary>Answer</summary>

$800,000 is 1.87% of $42,800,000, below the threshold, so the **unswung** $10.7000 is published. The estimated $2,400 of trading cost (0.30% × $800,000) is borne by the investors who stayed. That's the trade-off of partial swing: less noise in the price, at the cost of small dilution on ordinary days.

</details>

Two cautions. The swung price feeds reported **performance**, adding noise that firms usually disclose. And rules differ widely: swing pricing is common for European and UK funds; the SEC has permitted it for certain US open-end funds, with limited take-up; SEBI has a framework for some Indian debt schemes. Alternatives include dual pricing, anti-dilution levies and redemption fees. Check the current rules for your fund's domicile.

### NAV errors: thresholds and remediation

**In plain English:** when a published price turns out wrong, you work out who gained and who lost by it, and, if the error was big enough, you put them right.

**The everyday analogy:** a restaurant discovers that last night's till added 6% to every bill. Customers who paid are owed a refund; customers who only booked a table are owed nothing. A threshold is the restaurant saying "we'll refund anything over a few pence, and fix the till either way".

A NAV will occasionally be wrong. What matters is what you do next. Most fund policies, and many regulators, set a **materiality threshold**: if the error in the NAV per unit is below it, you fix the books going forward; if it's at or above it, you must also **compensate** investors who traded at the wrong price, and usually report the error to the fund's board, trustee or depositary, and sometimes the regulator. Thresholds of around **0.5% for equity funds** are common, with lower ones for bond and money market funds, but the numbers vary by regime and fund; the table below is illustrative, so check your fund's policy and the current rules.

| Fund type (illustrative policy) | Threshold |
|---|---|
| Equity and balanced | 0.50% |
| Bond | 0.25% |
| Money market | 0.10% or lower |

Apex's error was 0.56%, above its 0.50% threshold. Remediation, worked through for Thursday's dealing:

| Who traded | What happened | Correct | Fix |
|---|---|---|---|
| Subscribers, $2,151,960.00 | Got 200,000.00 units at $10.7598 | Should have got 201,117.76 units at $10.70 | Issue **1,117.76** extra units (worth $11,960.00) |
| Redeemers, 50,000 units | Paid $537,990.00 at $10.7598 | Should have got $535,000.00 | Fund overpaid **$2,990.00**; ApexWealth reimburses the fund rather than reclaiming from customers |
| Late subscribers, $1,500,000.00 | Priced at Thursday instead of Friday | See cut-off table | ApexWealth pays the fund **$12,000.00** |
| Holders who did not trade | Unaffected once the above is done | | Nothing to do |

```mermaid
flowchart TB
  Detect["Error detected:<br/>shadow NAV, recon or complaint"] --> Freeze["Freeze dealing<br/>if still open"]
  Freeze --> Recalc["Recalculate every<br/>affected NAV"]
  Recalc --> Size{"Error at or above<br/>threshold on any day?"}
  Size -->|"no"| Book["Correct the books<br/>going forward, record it"]
  Size -->|"yes"| Impact["Compute impact per<br/>transaction and per day"]
  Impact --> Comp["Compensate investors<br/>or the fund"]
  Comp --> Notify["Notify board, trustee<br/>or depositary, regulator if required"]
  Book --> Root["Root cause and<br/>control fix"]
  Notify --> Root
```

*A NAV error is a regulated incident with a known shape. Write the runbook before you need it.*

> **Boundary check:** below the threshold doesn't mean "fine". It means the policy doesn't require compensation, but the books are still corrected and the cause still fixed. Above it, compensation goes to the people harmed, even those who have since closed their accounts, which is why remediation needs the original dealing records and the customers' payment details, not just today's balances.

One subtle point: the fee-accrual error had been growing by about $880 a day for 30 days. On day 91 it was 0.002%; on day 120, on its own, 0.06%. Each of those NAVs was wrong, but each was below the threshold, so policy required books to be corrected and the cause fixed, not compensation. That's why thresholds need a companion control: **a daily check that would have caught the error on day 91**, when it was cheap.

**Edge cases and exceptions:**

- **Errors spanning many days.** Each day's NAV is sized against the threshold on its own. Thirty sub-threshold days don't add up to one material one, but the policy may require cumulative review; check it.
- **Errors in units, not assets.** A missed subscription in units outstanding makes the NAV wrong too. The recalculation must replay dealing as well as valuation.
- **De minimis payments.** Many policies don't pay amounts below a small per-investor minimum, but still compensate the fund with them. The minimum is policy, not code.
- **Errors that flip direction.** A NAV first too high, then too low after a wrong correction, creates two sets of winners and losers. Supersede, recalculate from frozen inputs, and pay once from the final numbers.

> **Mini-challenge:** if the FX snapshot had been right and the missing fee accrual had gone unnoticed for nine months instead of one, would the fund have crossed the 0.50% threshold?

<details><summary>Answer</summary>

Yes, near the end. At about $879.45 a day, 270 days is $237,451.50, or 0.55% of $42.8M. The error would have crossed 0.50% about 244 days in (0.50% of $42.8M is $214,000). From that day on, every dealing day would need compensation. A silent daily accrual failure is a cheap bug on day 1 and a regulated incident by month 8.

</details>

### TWR vs MWR: the +12% and the +7%

Two questions, two measures:

**In plain English:** one number grades the fund manager; the other tells you what happened to your own money. They differ whenever you add or take out money at good or bad moments.

**The everyday analogy:** a train from Mumbai to Pune. The train's average speed is the manager's skill: it is the same whoever is on board. Your own average speed depends on where you boarded. Board for the fast run after the ghats and you average more than the train did over the whole trip; board for the slow climb up the ghats and you average less. Where the analogy breaks: passengers don't slow a train, but big flows into or out of a fund can move it, through trading costs (see swing pricing above).

- **"How good is the manager?"** The manager doesn't control when you add or withdraw money, so the measure must ignore it. That's the **time-weighted return (TWR)**.
- **"How did my money do?"** Your timing is part of your experience. That's the **money-weighted return (MWR)**, usually computed as an **internal rate of return (IRR)**.

**The fund's view, TWR.** Split the period at every external cash flow, compute each sub-period's return, and chain them:

| Sub-period | Start NAV per unit | End NAV per unit | Return |
|---|---|---|---|
| Day 0 to day 60 | $10.00 | $9.50 | −5.00% |
| Day 60 to day 120 | $9.50 | $10.70 | +12.63% |
| **Chained** | | | (0.95 × 1.126316) − 1 = **+7.00%** |

For a fund, the NAV per unit already does this work: $10.70 / $10.00 − 1 = 7.00%. That's why the factsheet's number is the TWR.

**The customer's view, MWR.** The typical top-up customer:

| Day | Action | Units | NAV | Account value |
|---|---|---|---|---|
| 0 | Invests $10,000 | +1,000 | $10.00 | $10,000.00 |
| 60 | Value before top-up | 1,000 | $9.50 | $9,500.00 |
| 60 | Tops up $7,600 | +800 | $9.50 | $17,100.00 |
| 120 | Value | 1,800 | $10.70 | **$19,260.00** |

Money in: $17,600. Money now: $19,260. Gain: **$1,660**.

Three ways to turn that gain into a percentage:

| Measure | Calculation | Result |
|---|---|---|
| Simple return on money in | $1,660 / $17,600 | 9.43% |
| **Modified Dietz** (MWR approximation) | $1,660 / ($10,000 + $7,600 × 60/120) = $1,660 / $13,800 | **12.03%** |
| **IRR over the period** | solve $10,000 × (1+r) + $7,600 × (1+r)^0.5 = $19,260 | **12.12%** |
| TWR of the same account | (9,500 / 10,000) × (19,260 / 17,100) − 1 | **7.00%** |

The **simple return** is wrong because it treats the $7,600 as if it had been invested for the whole 120 days. **Modified Dietz** weights each flow by the fraction of the period it was invested (here, half). The **IRR** is the exact rate that makes the money in and the money out balance. Both say "about 12%". The customer really did earn about 12% on their money, because they put more in just before the good half. The **fund** really did return 7%.

> **Aha!** TWR answers a question about the manager; MWR answers a question about the investor. Neither is "the real return". The crisis was a labelling failure, not a calculation failure. The app now shows "Your money-weighted return" with a one-line explanation, and the fund's TWR beside it, labelled "Fund return".

One more trap: **annualising**. The XIRR convention returns an annual rate. For 120 days, that annual rate is **41.6%**, which is the 12.12% compounded over a year. Showing "+41.6%" for a four-month holding would be absurd, and GIPS says not to annualise periods shorter than a year. Return the period figure for short periods.

```mermaid
flowchart TB
  Q["Who is asking<br/>about the return?"] --> Mgr{"Judging the<br/>manager?"}
  Mgr -->|"yes"| TWR["Fund return: TWR<br/>factsheet, composites"]
  Mgr -->|"no, my money"| MWR["Your return: MWR<br/>app portfolio screen"]
  TWR --> Len{"Period under<br/>one year?"}
  MWR --> Len
  Len -->|"yes"| Per["Show the period figure,<br/>never annualise"]
  Len -->|"no"| Ann["Annualised figure<br/>with the period stated"]
```

*Two labelled answers and one rule about annualising, applied the same way on every screen.*

> **Boundary check:** TWR needs a valuation at every external cash flow, which a daily-priced fund gets for free and a privately held portfolio may not. Modified Dietz is a fair approximation only when flows are small relative to the portfolio; a flow that doubles the account mid-period can put it a percentage point or more away from the true IRR. And an IRR can be undefined or not unique when the flows change sign more than once.

**Edge cases and exceptions:**

- **No flows at all.** A customer who invested once and never touched it has TWR equal to MWR. If your engine shows them different numbers, it has a bug.
- **An account that starts at zero.** The first sub-period's return is undefined until money arrives; start the TWR chain at the first flow, not at account opening.
- **Fees.** Show both returns **net** of fees in the app, and say so. The factsheet may show gross and net; mixing them across screens recreates the +12% vs +7% storm with different numbers.

> **Mini-challenge:** a second customer invested $10,000 on day 0 and **withdrew** $4,750 on day 60 (500 units at $9.50). What are their TWR and their period MWR, roughly? Which is higher, and why?
>
> <details><summary>Answer</summary>
>
> TWR is still 7.00%: the fund did the same thing. They kept 500 units worth $5,350 on day 120. Money in $10,000, money out $4,750 + $5,350 = $10,100, so a gain of $100. Modified Dietz: $100 / ($10,000 − $4,750 × 0.5) = $100 / $7,625 = about 1.3%. Their MWR is far **below** the TWR because they took money out at the low, just before the good half.
>
> </details>

### GIPS in outline

**In plain English:** GIPS is a voluntary rulebook that stops investment firms showing only their best results to win new clients.

**The everyday analogy:** a cricket club that wants to advertise its batting record must publish every innings, not just the centuries, and must group them fairly: Twenty20 with Twenty20, Tests with Tests. Where the analogy breaks: GIPS is opt-in. A firm that doesn't claim compliance isn't bound by it, though advertising rules may still catch cherry-picking.

The **Global Investment Performance Standards (GIPS)**, run by CFA Institute, are a voluntary standard for how investment firms **present** performance to prospective clients. They exist because firms used to show their best accounts and quietly drop their worst. GIPS forces a firm to group all its discretionary portfolios into **composites** by strategy and to present them consistently.

```mermaid
mindmap
  root((GIPS 2020 for firms))
    Firm wide
      Claim compliance for the whole firm
      No partial compliance
      Verification is optional
    Composites
      Every discretionary portfolio in at least one
      Defined by strategy
      No cherry picking
    Returns
      TWR for composites and pooled funds
      MWR only with control of cash flows
      Gross and net of fees
      No annualising under one year
    Valuation
      Value at large external cash flows
      Consistent sources
    Presentation
      Benchmark shown
      Dispersion and risk
      Required disclosures
```

*GIPS governs what a firm shows prospects. It does not govern the personal return a customer sees in their own app, which is why showing MWR there is fine.*

The rules that touch your systems most:

| GIPS idea | What it means for your code |
|---|---|
| TWR required for composites and pooled funds | Store daily valuations and external flows so returns can be chain-linked |
| MWR only if the firm controls external cash flows and the fund is closed-end, fixed-life, fixed-commitment or significantly illiquid | An open-ended retail fund like Apex's shows TWR |
| Valuation around external cash flows tightened in the 2020 edition | Value portfolios on the day of each external flow; daily valuation makes this automatic (check the standard for the exact wording) |
| Gross and net of fees | Keep fee accruals as separate ledger lines so both can be computed |

For an engineer, the point is that **returns are a governed calculation with inputs, versions and an audit trail**, not a widget.

> **Boundary check:** GIPS governs how a firm presents composite and pooled-fund performance to prospective clients. It doesn't decide the tax or regulatory reporting for individual accounts, and claiming compliance is firm-wide: one team can't comply while another doesn't.

**Edge cases and exceptions:**

- **Closed accounts stay in history.** A portfolio that leaves a composite keeps its past returns in the composite; deleting it to improve the record is exactly what the standard forbids. Your returns store must keep terminated portfolios.
- **Restated returns.** A NAV error correction changes historical returns. Store each published return with its version and the inputs it used, so you can show what was presented and why it changed.

> **Mini-challenge:** marketing wants a banner: "Our robo portfolios returned up to +18% this year." The +18% is the single best customer account. What's wrong, and what would you show instead?

<details><summary>Answer</summary>

"Up to" a best account is cherry-picking: it's the best MWR of thousands, driven by that customer's timing. For prospects, show the composite's TWR for the strategy, net of fees, with the benchmark and the period. If ApexWealth claims GIPS compliance, the banner would also breach the standard; advertising rules may catch it regardless (check the current rules with compliance).

</details>

### Benchmarks and tracking error

**In plain English:** a benchmark is the cheap alternative. Tracking error measures how differently the fund behaves from it, week to week.

**The everyday analogy:** a runner with a pacer at a marathon. Active return is how far ahead of the pacer you finish. Tracking error is how much the gap wobbles along the way: steady at 20 metres is low tracking error, swinging from 200 metres ahead to 100 behind is high, even if you finish level. Where the analogy breaks: the pacer's line is fixed. A benchmark has its own rules (rebalancing, dividends, FX timing) that the fund must mirror before the gap means anything.

A **benchmark** is the "what if you'd just bought the market?" yardstick. The Apex Balanced Growth Fund uses a blend, rebalanced monthly: **45% S&P 500, 20% NIFTY 50 (in USD) and 35% a broad US investment-grade bond index** (illustrative). The difference between the fund's return and the benchmark's is the **active return**. How much that difference wobbles is the **tracking error**: the standard deviation of active returns, annualised.

Eight weeks after the crisis, Ambika Sawant, the quant and risk analyst, put this in the monthly pack:

| Week | Fund | Benchmark | Active |
|---|---|---|---|
| 1 | +0.62% | +0.47% | +0.15% |
| 2 | −0.41% | −0.31% | −0.10% |
| 3 | +0.95% | +0.73% | +0.22% |
| 4 | +0.18% | +0.23% | −0.05% |
| 5 | +1.10% | +0.80% | +0.30% |
| 6 | −0.72% | −0.54% | −0.18% |
| 7 | +0.44% | +0.36% | +0.08% |
| 8 | +0.53% | +0.41% | +0.12% |

| Statistic | Calculation | Value |
|---|---|---|
| Mean weekly active return | average of the active column | +0.0675% |
| Standard deviation of weekly active returns | sample standard deviation | 0.1648% |
| **Tracking error, annualised** | 0.1648% × √52 | **1.19%** |
| Annualised active return | 0.0675% × 52 | 3.51% |
| Information ratio | 3.51% / 1.19% | 2.95 |

Ambika's note under the table mattered more than the table: "Eight weeks is far too short to judge skill; an information ratio near 3 over eight weeks is noise." Tracking error is a **risk** measure, and [Chapter 6](#fin-rebalancing-risk) builds the rest of the family: volatility, beta, Sharpe, drawdown and VaR.

> **Watch out!** A benchmark must be computed the way the fund is: same currency conversion time, same rebalancing rule, same dividend treatment. Comparing a fund struck at 16:00 ET to an index converted at a London fix creates "active return" that is really a clock difference.

> **Boundary check:** tracking error is a backward-looking standard deviation. It assumes the past wobble describes the future, it treats a +0.30% week and a −0.30% week as equally "risky", and it needs a long sample: annualising eight weeks of data multiplies noise by √52. Read it as a description, not a forecast.

**Edge cases and exceptions:**

- **Price index vs total return index.** A benchmark that excludes dividends makes a dividend-paying fund look 1–2% a year better than it is. Use the total return version, net of the same withholding taxes the fund suffers.
- **Missing or holiday weeks.** If NIFTY 50 is shut for a holiday week, the benchmark blend still moves through its US parts. Compute both series on the same calendar, or the active return is partly a holiday artefact.
- **Benchmark changes.** When a fund changes benchmark, chain the old and new histories at the switch date and disclose it; never restate the old period with the new index.

> **Mini-challenge:** in a different eight weeks, the fund beats the benchmark by exactly +0.10% every single week. What are the tracking error and the information ratio, and should Ambika be impressed?

<details><summary>Answer</summary>

Tracking error is 0%, because the active return never varies, so the information ratio is undefined (division by zero). Be suspicious, not impressed: perfectly steady outperformance usually means a constant like a fee, a dividend or an FX timing difference is being counted on one side and not the other. Check the benchmark is computed the way the fund is before believing it.

</details>

## Boundaries, compliance and anti-patterns

### Hard domain rules

These are the rules the NAV, lot and performance systems must enforce in code, not in a wiki.

1. **One valuation point per NAV, and every input carries it.** Prices, FX, accruals, corporate actions and dealing all belong to a named valuation run. An input from another moment is rejected, not "used as best available" without an explicit, logged, approved override.
2. **Fail closed on missing inputs.** A missing price, FX rate or required accrual blocks publication. "Zero rows, success" is a failure for any job whose output is required.
3. **Trade-date positions plus receivables and payables.** The NAV uses the economic position. Settled positions are for cash and custodian reconciliation.
4. **Dealing date is stamped at receipt by the fund's calendar,** in the fund's time zone, with holidays and daylight saving. No later step recomputes it.
5. **Forward pricing, always.** No order is priced at a NAV struck before the order arrived.
6. **Money is `decimal`. Round once, at the edge.** Lines keep full precision; fund totals round to cents; NAV per unit rounds once with the documented mode and places.
7. **Published NAVs are append-only.** A correction is a new record that supersedes the old one, with a reason, not an UPDATE.
8. **Lots conserve cost.** A partial sale splits a lot; the relieved piece plus the remaining piece equals the original cost to the cent, and the remaining piece keeps its acquisition date.
9. **Lot instructions are recorded at trade time.** Specific identification chosen after the trade is not specific identification.
10. **Lots reconcile to positions daily.** For every account and instrument, the sum of open lot quantities equals the position.
11. **Two named return measures.** TWR for the fund and for marketing; MWR for "your return". Never the bare word "return".
12. **Tax parameters are configuration with an effective date,** owned by tax, not constants owned by engineering.

### When to use which architecture

| Decision | Option A | Option B | Choose A when | Choose B when |
|---|---|---|---|---|
| Who strikes the NAV | In-house fund accounting | Outsourced fund administrator | You run many funds, need intraday views, and can staff a controls team | You have one or two funds; you still need a **shadow NAV** in-house to check them |
| Shadow NAV timing | Before publication, as a gate | After publication, as detection | Always, if the administrator can deliver in time | Only as a stopgap while you fix timing |
| NAV calculation style | Scheduled batch per valuation point | Streaming, continuously updated | The official NAV: a deterministic, replayable batch over frozen inputs | Intraday indicative values for dashboards, never for dealing |
| Lot store | Relational tables with relief rows | Event-sourced lot events | Most firms: a lot table plus an append-only relief table is clear and queryable | You need to replay lot history under a changed method or corrected trade; see [event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) |

### Regulatory and risk boundaries

This is a map, not legal advice. Check the current rules for every jurisdiction you operate in.

| Area | What applies | What it means for the system |
|---|---|---|
| Forward pricing, US | The Investment Company Act's forward-pricing rule for mutual funds (Rule 22c-1); late trading is prohibited | Cut-off enforced at receipt; order timestamps are evidence and must be tamper-evident |
| UCITS NAV publication | Issue and redemption prices published each time units are dealt in, and at least twice a month (authorities may allow monthly); valuation rules from national law or fund rules | Publication is a regulated output; keep what was published, when and where |
| India mutual fund cut-offs | Purchases get the NAV of the day funds are realised before the cut-off (3:00 p.m.; 1:30 p.m. for liquid and overnight); redemptions cut off at 3:00 p.m.; SEBI (Mutual Funds) Regulations, 2026 apply from 1 April 2026 | Track the time money is credited, not the time the button was pressed; check whether 2026 changes moved the times |
| NAV error policy | Materiality thresholds and compensation rules set by fund policy and, in many regimes, by the regulator or depositary | Recalculation, per-transaction impact and compensation must be automated and auditable |
| Performance presentation | GIPS (voluntary, for firms that claim compliance); advertising rules for investment advisers in the US and financial promotion rules in the UK | Returns engine versioned and reproducible; every published figure traceable to inputs |
| Cost-basis reporting | Brokers report cost basis to tax authorities and customers in several regimes, for example the US | Lot data is a regulated record; method elections and lot instructions need audit trails |
| Record keeping | Broker-dealer and adviser record-retention rules, for example SEC 17a-4(f) for electronic records | Store published NAVs, dealing records and lot reliefs in WORM storage; Azure immutable Blob Storage has an external assessment for SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d), and the policy must be **locked** |

> **Mini-challenge:** a product manager asks for the streaming intraday NAV on the dashboard to be used for dealing, "because it's more up to date". Which hard domain rules does that break?

<details><summary>Answer</summary>

Rule 1 (one valuation point per NAV: a streaming value mixes moments by design), rule 2 (it can't fail closed on a missing input, because it never stops), and rule 5 (forward pricing: the customer would see the price before dealing at it). Intraday indicative values are fine for information, clearly labelled. Dealing stays on the frozen, checked, once-a-day NAV.

</details>

**Anti-patterns to name in design reviews:** "latest available" inputs (a hidden timestamp mismatch), the success-with-nothing job, UTC dates for dealing decisions, UPDATE on a published NAV, lots treated as a cache of positions, and returns computed in the UI.

## Data model and state machine

### Tables

```mermaid
erDiagram
  FUND ||--o{ SHARE_CLASS : has
  FUND ||--o{ VALUATION_RUN : values
  VALUATION_RUN ||--o{ PRICE_INPUT : freezes
  VALUATION_RUN ||--o{ FX_INPUT : freezes
  VALUATION_RUN ||--o{ ACCRUAL_ENTRY : freezes
  VALUATION_RUN ||--o{ NAV_RECORD : produces
  NAV_RECORD ||--o| NAV_RECORD : supersedes
  SHARE_CLASS ||--o{ DEALING_ORDER : receives
  DEALING_ORDER }o--|| VALUATION_RUN : priced_by
  ACCOUNT ||--o{ DEALING_ORDER : places
  ACCOUNT ||--o{ TAX_LOT : holds
  TAX_LOT ||--o{ LOT_RELIEF : relieved_by
  DISPOSAL ||--o{ LOT_RELIEF : uses
  ACCOUNT ||--o{ EXTERNAL_FLOW : records
  FUND {
    string fund_id PK
    string base_currency
    string valuation_tz
    time valuation_time
    time dealing_cutoff
    string nav_rounding_mode
    int nav_decimals
  }
  VALUATION_RUN {
    string run_id PK
    string fund_id FK
    date valuation_date
    datetime valuation_point_utc
    string state
    string inputs_hash
  }
  FX_INPUT {
    string run_id FK
    string currency
    decimal per_base
    datetime snapshot_utc
    string source
  }
  NAV_RECORD {
    string nav_id PK
    string run_id FK
    string share_class_id FK
    decimal net_assets
    decimal units_outstanding
    decimal nav_per_unit
    decimal swing_factor
    string supersedes_nav_id
    string reason
  }
  DEALING_ORDER {
    string order_id PK
    string idempotency_key
    string account_id FK
    string side
    decimal amount
    datetime received_utc
    date dealing_date
    string run_id FK
  }
  TAX_LOT {
    string lot_id PK
    string account_id FK
    string instrument_id
    date acquired
    decimal quantity_open
    decimal cost_open
  }
  LOT_RELIEF {
    string relief_id PK
    string lot_id FK
    string disposal_id FK
    decimal quantity
    decimal cost
    decimal proceeds
    string method
  }
```

*`VALUATION_RUN` is the spine: every input and every NAV hangs off one run, so "which FX rate went into Thursday's NAV?" is a single join.*

**In plain English:** each NAV row points at the run that produced it, and each run points at the exact inputs it froze. Nothing is overwritten, so yesterday's answer is still there to be explained.

The two tables that matter most, in Azure SQL:

```sql
-- Published NAVs: append-only ledger table. A correction inserts a new row with supersedes_nav_id set.
CREATE TABLE fund.nav_record
(
    nav_id            UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    run_id            VARCHAR(40)      NOT NULL,
    share_class_id    VARCHAR(20)      NOT NULL,
    valuation_date    DATE             NOT NULL,
    net_assets        DECIMAL(19,2)    NOT NULL,
    units_outstanding DECIMAL(24,6)    NOT NULL CHECK (units_outstanding > 0),
    nav_per_unit      DECIMAL(19,6)    NOT NULL,
    swing_factor      DECIMAL(9,6)     NOT NULL DEFAULT 0,
    supersedes_nav_id UNIQUEIDENTIFIER NULL,
    reason            NVARCHAR(400)    NULL,
    approved_by       NVARCHAR(100)    NOT NULL,
    published_utc     DATETIME2(3)     NOT NULL
)
WITH (LEDGER = ON (APPEND_ONLY = ON));

-- Lot relief rows are facts too: never updated, only reversed by a new row.
CREATE TABLE lots.lot_relief
(
    relief_id    UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    lot_id       VARCHAR(40)      NOT NULL,
    disposal_id  VARCHAR(40)      NOT NULL,
    account_id   VARCHAR(40)      NOT NULL,
    acquired     DATE             NOT NULL,
    disposed     DATE             NOT NULL,
    quantity     DECIMAL(24,6)    NOT NULL CHECK (quantity > 0),
    cost         DECIMAL(19,2)    NOT NULL,
    proceeds     DECIMAL(19,2)    NOT NULL,
    method       VARCHAR(20)      NOT NULL,
    CONSTRAINT uq_relief UNIQUE (disposal_id, lot_id)       -- replaying a disposal cannot double-relieve
)
WITH (LEDGER = ON (APPEND_ONLY = ON));

-- The daily control the crisis lacked.
SELECT p.account_id, p.instrument_id, p.quantity AS position_qty, ISNULL(SUM(l.quantity_open), 0) AS lot_qty
FROM   positions.trade_date_position AS p
LEFT JOIN lots.tax_lot AS l
       ON l.account_id = p.account_id AND l.instrument_id = p.instrument_id
GROUP BY p.account_id, p.instrument_id, p.quantity
HAVING p.quantity <> ISNULL(SUM(l.quantity_open), 0);
```

Azure SQL ledger tables come in two kinds: **updatable** (UPDATE and DELETE allowed, history kept) and **append-only** (INSERT only). Their digests can be stored automatically in immutable Blob Storage or in Azure confidential ledger, and verification fails on any tampering. The exact DDL options are shape only; check the current docs. For ledger design in general, and why balances are derived rather than stored, see [Chapter 2](#fin-ledger).

### Ledger entries around a NAV

| Event | Debit | Credit | Amount |
|---|---|---|---|
| Daily management fee accrual | Management fee expense | Management fee payable | $879.45 |
| Bond interest accrual, four notes | Interest receivable | Interest income | $1,111.11 |
| Subscription accepted for Thursday, 1,000 units at $10.70 | Subscription receivable | Capital: units issued | $10,700.00 |
| Subscription cash settles | Cash | Subscription receivable | $10,700.00 |
| Redemption accepted, 50,000 units at $10.70 | Capital: units redeemed | Redemptions payable | $535,000.00 |
| NAV error compensation to the fund | Receivable from manager | Capital: compensation | $2,990.00 |

Each entry carries the valuation run id, so the sum of entries for a run reproduces that run's net assets.

> **Mini-challenge:** after the crisis, the corrected Thursday NAV of $10.7000 is published. Which rows are written, and which existing rows are changed?

<details><summary>Answer</summary>

Written: a new `NAV_RECORD` with `nav_per_unit` 10.7000, `supersedes_nav_id` pointing at the 10.7598 row and a reason; new FX and accrual input rows on a new run for the same valuation point; compensating ledger entries for the subscribers, redeemers and late orders. Changed: nothing. The 10.7598 row stays exactly as published, because it **was** published and dealt on. The ledger table's append-only setting makes "nothing" enforceable rather than a promise.

</details>

### The valuation run state machine

```mermaid
stateDiagram-v2
  [*] --> Scheduled
  Scheduled --> DealingFrozen: cut-off reached
  DealingFrozen --> CollectingInputs: freeze order book
  CollectingInputs --> InputsFrozen: all prices, FX and accruals present for this point
  CollectingInputs --> Blocked: missing or mismatched input
  Blocked --> CollectingInputs: input corrected or override approved
  InputsFrozen --> Calculated: strike NAV
  Calculated --> Checked: tolerance and shadow NAV within limits
  Calculated --> Blocked: tolerance breach
  Checked --> Approved: four eyes sign-off
  Approved --> Published: distribute and price dealing
  Published --> Superseded: correction published
  Published --> [*]
  Superseded --> [*]
```

*There is no transition from `CollectingInputs` straight to `Calculated`. "Latest available" no longer has a path through the machine.*

**Edge cases and exceptions:**

- **Blocked at 17:55.** The run is blocked five minutes before the 18:00 promise. The choice is publish late or publish wrong, and fail-closed means late: notify platforms that the NAV is delayed, keep dealing frozen at the cut-off, and record the breach of the publication target. A late NAV is an apology; a wrong one is compensation.
- **An override is still a transition.** Moving from `Blocked` back to `CollectingInputs` with an approved alternative source writes who approved it, which source and why. If overrides become daily, the policy is wrong (see the war story below).

Transition rules that the code enforces:

| From | To | Guard | Side effects |
|---|---|---|---|
| Scheduled | DealingFrozen | clock ≥ cut-off in the fund's time zone | Order intake stamps new orders with the next dealing date |
| CollectingInputs | InputsFrozen | every holding has a price dated today; every currency has an FX snapshot within tolerance of the fix; every required accrual has a row for today | Inputs hash written to the run |
| Calculated | Checked | movement vs yesterday within tolerance or explained; shadow NAV difference below tolerance | None |
| Checked | Approved | approver ≠ preparer | Approval recorded with identity |
| Approved | Published | none | NAV row inserted in the ledger table; event sent through the outbox |
| Published | Superseded | correction approved | New NAV row with `supersedes_nav_id`; remediation job started |

### The dealing order state machine

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> Stamped: dealing date assigned by calendar
  Stamped --> AwaitingFunds: purchase, money not yet realised
  AwaitingFunds --> Stamped: funds realised, dealing date re-stamped if after cut-off
  Stamped --> Priced: valuation run published
  Priced --> Settled: cash and units exchanged
  Priced --> Remediated: NAV superseded, impact computed
  Remediated --> Settled
  Received --> Rejected: validation failed
  Settled --> [*]
  Rejected --> [*]
```

*The `AwaitingFunds` loop is the India rule made explicit: a purchase takes the NAV of the day its money is realised before the cut-off.*

## C# and Azure implementation

### The shape on Azure

The NAV is a **batch over frozen inputs**, triggered by the clock and gated by checks. Prices and FX arrive as events; dealing orders arrive as commands; the NAV run is a job that reads only what was frozen for its valuation point.

```mermaid
flowchart LR
  subgraph ingest["Inputs, tagged with the valuation point"]
    Feeds["Price and FX vendors"] --> EH["Event Hubs"]
    App["Customer app"] --> API["Dealing API on<br/>Azure Container Apps"]
    API --> SB["Service Bus"]
  end
  subgraph run["Valuation run"]
    Job["NAV job on<br/>Azure Container Apps"]
    SQL["Azure SQL Database"]
  end
  subgraph keep["Evidence"]
    Blob["Storage Account"]
    ACL["Azure confidential ledger"]
  end
  EH --> SQL
  SB --> SQL
  Job --> SQL
  SQL --> Blob
  SQL --> ACL
  Job --> KV["Key Vault"]
  Job --> Mon["Azure Monitor"]
  Ent["Microsoft Entra ID"] --> Job
```

*Event Hubs carries the price and FX stream; Service Bus carries dealing orders with duplicate detection; Azure SQL Database holds frozen inputs and append-only NAV and lot-relief ledger tables, with digests in immutable Blob Storage or Azure confidential ledger. Every service authenticates with a managed identity.*

Choices, and why:

| Concern | Choice | Why |
|---|---|---|
| Price and FX stream | Event Hubs, partitioned by instrument or currency | Ordered within a partition; consumer groups let the NAV job and the risk engine read independently; Capture archives raw ticks |
| Dealing orders | Service Bus with duplicate detection on the idempotency key | Duplicate detection works on the send side within a window (10 minutes by default, up to 7 days); consumers still deduplicate, see [the rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) |
| Frozen inputs, NAV, lots | Azure SQL Database with ledger tables | Relational joins for "which inputs made this NAV"; append-only ledger tables for published NAVs and reliefs |
| Publishing a NAV to platforms | Transactional outbox from the same database | The NAV row and the "NAV published" message commit together, see [the insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) |
| Evidence | Immutable Blob Storage with a **locked** time-based policy; digests to Azure confidential ledger | WORM retention for regulators; tamper evidence for auditors |
| Identity and secrets | Managed identities; Key Vault only for vendor API keys | See [Chapter 4 of the Security track](#sec-managed-identity) |

Exact resource properties, SKUs and API versions are shape only; check the current docs.

### 1. The dealing calendar: decide the dealing date once

The fix for the UTC bug is twenty lines. Store the instant in UTC; decide the business date in the fund's zone.

```csharp
namespace Apex.Funds.Dealing;

public sealed class DealingCalendar(TimeZoneInfo fundZone, TimeOnly cutOff, IReadOnlySet<DateOnly> holidays)
{
    // Decided once, at receipt. Instants are stored in UTC; business dates are decided in the fund's zone.
    public DateOnly DealingDateFor(DateTimeOffset received)
    {
        DateTime local = TimeZoneInfo.ConvertTime(received, fundZone).DateTime;
        var date = DateOnly.FromDateTime(local);
        bool beforeCutOff = TimeOnly.FromDateTime(local) < cutOff;
        return IsDealingDay(date) && beforeCutOff ? date : NextDealingDay(date);
    }

    public bool IsDealingDay(DateOnly d) =>
        d.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday) && !holidays.Contains(d);

    public DateOnly NextDealingDay(DateOnly d)
    {
        do d = d.AddDays(1); while (!IsDealingDay(d));
        return d;
    }
}
```

Why not trust the server clock for ordering two orders a millisecond apart? You don't need to: dealing is by date, not by sequence, and clock skew of a few milliseconds can't move an order across a cut-off unless it arrives at the boundary, where the receipt stamp from one authoritative clock decides (see [clocks](#sd-coordination/h-clocks)). A Thursday order at 20:25 UTC is 16:25 New York daylight time, so it maps to Friday. One at 19:59:59 UTC maps to Thursday. A Friday order after the cut-off maps to Monday. The calendar's holiday list comes from the security master's market calendars, not from a hard-coded list.

**Edge cases and exceptions:**

- **Early-close days.** The class takes one `cutOff` for every date. On days when the prospectus moves the cut-off earlier, it needs a per-date cut-off from the calendar too; otherwise orders at 14:00 on a 13:00 day get the wrong date.
- **Time zone identifiers.** Use the IANA ID `America/New_York`; .NET 6 and later resolve IANA IDs on Linux and on recent Windows versions, but check that your container image ships time zone data, or `FindSystemTimeZoneById` throws at start-up.
- **Holiday lists that end.** A calendar loaded only until 31 December silently treats every day of next year as a dealing day. Alert when the loaded calendar has fewer than, say, 90 days left (illustrative).

### 2. The lot-matching engine

Immutable records, deterministic ordering, partial-lot splitting that conserves cost, and replay safety by disposal id.

```csharp
namespace Apex.Portfolio.Lots;

public enum ReliefMethod { Fifo, Lifo, HighestCostFirst, SpecificId, AverageCost }

// One purchase. Quantity can be fractional (robo accounts), cost is in the account currency.
public sealed record Lot(string LotId, DateOnly Acquired, decimal Quantity, decimal TotalCost)
{
    public decimal UnitCost => Quantity == 0m ? 0m : TotalCost / Quantity;
}

// One sale. SpecificLots is used only by ReliefMethod.SpecificId: lot id -> quantity.
public sealed record Disposal(
    string DisposalId,
    DateOnly Date,
    decimal Quantity,
    decimal Proceeds,
    IReadOnlyDictionary<string, decimal>? SpecificLots = null);

// The audit row: which part of which lot paid for which part of which sale.
public sealed record LotRelief(
    string DisposalId, string LotId, DateOnly Acquired, DateOnly Disposed,
    decimal Quantity, decimal Cost, decimal Proceeds)
{
    public decimal RealisedGain => Proceeds - Cost;
}

public sealed record LotBook(
    IReadOnlyList<Lot> OpenLots,
    IReadOnlyList<LotRelief> Reliefs,
    IReadOnlySet<string> AppliedDisposals)
{
    public static LotBook Empty { get; } = new([], [], new HashSet<string>());
    public decimal Quantity => OpenLots.Sum(l => l.Quantity);
    public decimal CostBasis => OpenLots.Sum(l => l.TotalCost);
    public decimal Realised => Reliefs.Sum(r => r.RealisedGain);
    public decimal Unrealised(decimal price) => Math.Round(Quantity * price, 2) - CostBasis;

    public LotBook Buy(Lot lot) =>
        OpenLots.Any(l => l.LotId == lot.LotId)
            ? this                                    // idempotent: replayed buy is a no-op
            : this with { OpenLots = [.. OpenLots, lot] };
}

public static class LotMatcher
{
    private const int MoneyDp = 2;

    public static LotBook Sell(LotBook book, Disposal sale, ReliefMethod method)
    {
        if (book.AppliedDisposals.Contains(sale.DisposalId)) return book;   // replay-safe
        if (sale.Quantity <= 0m) throw new ArgumentException("Quantity must be positive.");
        if (sale.Quantity > book.Quantity)
            throw new InvalidOperationException(
                $"Sale {sale.DisposalId} of {sale.Quantity} exceeds holding {book.Quantity}.");

        IReadOnlyList<Lot> lots = method == ReliefMethod.AverageCost ? Pool(book.OpenLots) : book.OpenLots;
        var plan = Plan(lots, sale, method);                 // (lot, quantity) pairs, in relief order

        var reliefs = new List<LotRelief>();
        var remaining = lots.ToDictionary(l => l.LotId);
        decimal proceedsLeft = sale.Proceeds;
        decimal qtyLeft = sale.Quantity;

        foreach (var (lot, qty) in plan)
        {
            var current = remaining[lot.LotId];
            bool wholeLot = qty == current.Quantity;
            // Cost and proceeds are split pro rata. The last slice takes the remainder,
            // so no cent is created or lost by rounding.
            decimal cost = wholeLot ? current.TotalCost
                : Math.Round(current.TotalCost * qty / current.Quantity, MoneyDp, MidpointRounding.ToEven);
            qtyLeft -= qty;
            decimal proceeds = qtyLeft == 0m ? proceedsLeft
                : Math.Round(sale.Proceeds * qty / sale.Quantity, MoneyDp, MidpointRounding.ToEven);
            proceedsLeft -= proceeds;

            reliefs.Add(new LotRelief(sale.DisposalId, lot.LotId, lot.Acquired, sale.Date, qty, cost, proceeds));

            if (wholeLot) remaining.Remove(lot.LotId);
            else remaining[lot.LotId] = current with
            {
                Quantity = current.Quantity - qty,
                TotalCost = current.TotalCost - cost          // the partial lot keeps its own date
            };
        }

        var applied = new HashSet<string>(book.AppliedDisposals) { sale.DisposalId };
        var open = lots.Where(l => remaining.ContainsKey(l.LotId)).Select(l => remaining[l.LotId]).ToList();
        return new LotBook(open, [.. book.Reliefs, .. reliefs], applied);
    }

    private static List<(Lot Lot, decimal Qty)> Plan(IReadOnlyList<Lot> lots, Disposal sale, ReliefMethod method)
    {
        if (method == ReliefMethod.SpecificId)
        {
            var chosen = sale.SpecificLots
                ?? throw new InvalidOperationException("Specific identification needs lot instructions at trade time.");
            if (chosen.Values.Sum() != sale.Quantity)
                throw new InvalidOperationException("Specific lots do not add up to the sale quantity.");
            return chosen.Select(c =>
            {
                var lot = lots.Single(l => l.LotId == c.Key);
                if (c.Value > lot.Quantity) throw new InvalidOperationException($"Lot {lot.LotId} is too small.");
                return (lot, c.Value);
            }).ToList();
        }

        // Ties are broken by lot id so the order is deterministic on every replay.
        IEnumerable<Lot> ordered = method switch
        {
            ReliefMethod.Fifo => lots.OrderBy(l => l.Acquired).ThenBy(l => l.LotId, StringComparer.Ordinal),
            ReliefMethod.Lifo => lots.OrderByDescending(l => l.Acquired).ThenBy(l => l.LotId, StringComparer.Ordinal),
            ReliefMethod.HighestCostFirst => lots.OrderByDescending(l => l.UnitCost).ThenBy(l => l.LotId, StringComparer.Ordinal),
            ReliefMethod.AverageCost => lots,
            _ => throw new ArgumentOutOfRangeException(nameof(method))
        };

        var plan = new List<(Lot, decimal)>();
        decimal need = sale.Quantity;
        foreach (var lot in ordered)
        {
            if (need == 0m) break;
            decimal take = Math.Min(need, lot.Quantity);
            plan.Add((lot, take));
            need -= take;
        }
        return plan;
    }

    // Average cost (US mutual fund shares) and the UK section 104 pool both collapse lots into one.
    private static IReadOnlyList<Lot> Pool(IReadOnlyList<Lot> lots) =>
        lots.Count <= 1 ? lots :
        [new Lot("POOL", lots.Min(l => l.Acquired), lots.Sum(l => l.Quantity), lots.Sum(l => l.TotalCost))];
}
```

Running the HGRIDE sequence through it reproduces the tables above exactly: FIFO realises +$860 then −$60 and leaves basis $1,600; LIFO +$510 then +$90, basis $1,400; highest cost first +$420 then +$180, basis $1,400; average cost +$672 then +$96, basis $1,568. Replaying `S2` a second time is a no-op.

> **Mini-challenge:** a lot of 3 shares cost $100.00. The customer sells 1 share, then another 1, then the last 1. What cost does each sale relieve under this engine?

<details><summary>Answer</summary>

$33.33, then $33.34, then $33.33. The first sale relieves round(100.00 × 1 / 3) = $33.33, leaving 2 shares at $66.67. The second relieves round(66.67 × 1 / 2) = round(33.335) = $33.34 under banker's rounding (to even), leaving 1 share at $33.33. The third is a whole lot, so it relieves the remaining $33.33 exactly. Total relieved: $100.00 to the cent. The mode decides where the odd cent lands, never whether it survives.

</details>

Notes for production: US average cost still tracks holding periods lot by lot, so keep the original lots beside the pool. UK matching looks *forward* 30 days, so a UK gain is provisional until the window closes. US wash-sale adjustments add a disallowed loss to the replacement lot's basis ([Chapter 6](#fin-rebalancing-risk)). Corporate actions restate lots: a 10-for-1 split multiplies quantity by 10 and keeps cost and dates ([Chapter 4](#fin-security-master)), and the same conservation test applies.

### 3. The NAV calculator

The calculator is a pure function of frozen inputs. It refuses to call a NAV publishable if any input belongs to another moment or any required accrual is missing.

```csharp
namespace Apex.Funds.Nav;

public enum PriceBasis { PerShare, PercentOfPar }

public sealed record Holding(
    string InstrumentId,
    string Currency,          // ISO 4217
    decimal Quantity,         // shares, or face amount for bonds
    decimal Price,            // local currency; clean price in % of par for bonds
    PriceBasis Basis,
    DateOnly PriceDate,       // the market's own business date of the official close
    decimal AccruedInterestLocal = 0m,
    DateOnly? AccruedThrough = null);

// Units of currency per 1 unit of the fund's base currency, for example INR per USD.
public sealed record FxRate(string Currency, decimal PerBase, DateTimeOffset SnapshotAt, string Source);

public sealed record Accrual(string Code, decimal Amount, DateOnly AccruedThrough, bool IsLiability);

public sealed record NavPolicy(
    string BaseCurrency,
    TimeSpan FxSnapshotTolerance,   // how far the FX snapshot may sit from the fund's fix time
    int PerUnitDecimals,
    MidpointRounding PerUnitRounding);

public sealed record NavInputs(
    string FundId,
    DateOnly ValuationDate,
    DateTimeOffset FxFixTime,       // set by the valuation policy, not by when the job happens to run
    IReadOnlyList<Holding> Holdings,
    IReadOnlyList<FxRate> Fx,
    decimal Cash,
    decimal Receivables,
    decimal Payables,
    IReadOnlyList<Accrual> Accruals,
    IReadOnlyList<string> RequiredAccrualCodes,
    decimal UnitsOutstanding);

public sealed record NavLine(string InstrumentId, decimal LocalValue, decimal FxPerBase, decimal BaseValue);

public sealed record NavResult(
    string FundId,
    DateOnly ValuationDate,
    IReadOnlyList<NavLine> Lines,
    decimal GrossAssets,
    decimal Liabilities,
    decimal NetAssets,
    decimal NavPerUnit,
    IReadOnlyList<string> Breaks)
{
    public bool Publishable => Breaks.Count == 0;
}

public static class NavCalculator
{
    public static NavResult Strike(NavInputs n, NavPolicy p)
    {
        var breaks = new List<string>();
        var fx = n.Fx.ToDictionary(f => f.Currency, StringComparer.Ordinal);

        foreach (var f in n.Fx)
            if ((f.SnapshotAt - n.FxFixTime).Duration() > p.FxSnapshotTolerance)
                breaks.Add($"FX {f.Currency} snapshot {f.SnapshotAt:O} is outside the fix window {n.FxFixTime:O}.");

        var lines = new List<NavLine>();
        foreach (var h in n.Holdings)
        {
            if (h.PriceDate != n.ValuationDate)
                breaks.Add($"{h.InstrumentId}: price dated {h.PriceDate}, valuation date {n.ValuationDate}.");
            if (h.Basis == PriceBasis.PercentOfPar && h.AccruedThrough != n.ValuationDate)
                breaks.Add($"{h.InstrumentId}: accrued interest not run through {n.ValuationDate}.");

            decimal local = h.Basis switch
            {
                PriceBasis.PerShare => h.Quantity * h.Price,
                PriceBasis.PercentOfPar => h.Quantity * h.Price / 100m + h.AccruedInterestLocal, // dirty value
                _ => throw new ArgumentOutOfRangeException(nameof(h))
            };

            decimal rate = 1m;
            if (h.Currency != p.BaseCurrency)
            {
                if (!fx.TryGetValue(h.Currency, out var r)) { breaks.Add($"No FX rate for {h.Currency}."); continue; }
                rate = r.PerBase;
            }
            // Keep full precision per line; round once at the fund level.
            lines.Add(new NavLine(h.InstrumentId, local, rate, local / rate));
        }

        foreach (var code in n.RequiredAccrualCodes)
            if (!n.Accruals.Any(a => a.Code == code && a.AccruedThrough == n.ValuationDate))
                breaks.Add($"Accrual {code} missing for {n.ValuationDate}.");

        decimal accruedLiabilities = n.Accruals.Where(a => a.IsLiability).Sum(a => a.Amount);
        decimal accruedAssets = n.Accruals.Where(a => !a.IsLiability).Sum(a => a.Amount);

        decimal gross = Math.Round(lines.Sum(l => l.BaseValue) + n.Cash + n.Receivables + accruedAssets, 2);
        decimal liabilities = Math.Round(n.Payables + accruedLiabilities, 2);
        decimal net = gross - liabilities;

        if (n.UnitsOutstanding <= 0m) breaks.Add("Units outstanding must be positive.");
        decimal perUnit = n.UnitsOutstanding > 0m
            ? Math.Round(net / n.UnitsOutstanding, p.PerUnitDecimals, p.PerUnitRounding)
            : 0m;

        return new NavResult(n.FundId, n.ValuationDate, lines, gross, liabilities, net, perUnit, breaks);
    }

    // Error as a fraction of the correct NAV per unit, used against the fund's materiality threshold.
    public static decimal ErrorFraction(decimal published, decimal correct) =>
        correct == 0m ? 0m : (published - correct) / correct;
}
```

Run it twice. With the 16:00 fix at 87.00 and both accruals present, it returns net assets of $42,800,000.00 and a NAV of $10.7000, publishable. With the Friday 09:00 rate of 85.70 and the fee accrual missing, it returns $43,039,118.73 and $10.7598, **not publishable**, with two breaks:

```text
FX INR snapshot 2026-05-29T09:00:00.0000000-04:00
  is outside the fix window
  2026-05-28T16:00:00.0000000-04:00.
Accrual MGMT_FEE missing for 28/05/2026.
```

*The output is wrapped to fit. The valuation Thursday is 28 May 2026; the date format follows the server's culture, which is one more reason to log dates in ISO format.*

`ErrorFraction(10.7598m, 10.7000m)` is 0.559%, above the 0.50% threshold. In the crisis, those two lines would have stopped the run at `CollectingInputs` at 16:10 on Thursday instead of publishing at 09:40 on Friday.

Design points: **divide, don't multiply,** for a rate quoted as rupees per dollar, and store the quote convention with the rate, because an inverted rate is a classic 100% error; the **FX tolerance is a policy value** (five minutes here), not an engineering choice; and there are **no silent fallbacks**: if the fix is missing, a human approves an alternative source and the run records the override.

**Edge cases and exceptions:**

- **A required accrual present but zero.** The check accepts a zero-amount fee row, which is how "no rows, success" comes back in a new shape. Add a reasonableness test against yesterday's amount.
- **Duplicate FX rows.** `ToDictionary` throws if the run holds two INR rates. That is the right outcome: two candidate rates for one valuation point is a data problem, not something to resolve by taking the first.
- **Rounding mode in policy.** `MidpointRounding.AwayFromZero` matches "half away from zero" in Apex's documents; the default `ToEven` doesn't. Pass the mode from the fund's policy, as the record does, and test the half-way case.

### 4. Returns: TWR, Modified Dietz and IRR

```csharp
namespace Apex.Performance;

// A valuation of the account taken immediately BEFORE an external flow on that date.
// Flow is positive for money in (deposit, subscription) and negative for money out.
public sealed record ValuationPoint(DateOnly Date, decimal ValueBeforeFlow, decimal ExternalFlow);

public sealed record CashFlow(DateOnly Date, decimal Amount); // investor's view: negative = paid in

public static class Returns
{
    // Time-weighted return: chain-link the sub-period returns between external flows.
    // The size and timing of the investor's deposits cancel out; only the manager's decisions remain.
    public static decimal TimeWeighted(IReadOnlyList<ValuationPoint> points)
    {
        if (points.Count < 2) throw new ArgumentException("Need a start and an end valuation.");
        decimal growth = 1m;
        for (int i = 1; i < points.Count; i++)
        {
            decimal start = points[i - 1].ValueBeforeFlow + points[i - 1].ExternalFlow; // value just after the flow
            if (start <= 0m) throw new InvalidOperationException($"Non-positive start value on {points[i - 1].Date}.");
            growth *= points[i].ValueBeforeFlow / start;
        }
        return growth - 1m;
    }

    // Modified Dietz: a money-weighted approximation with no iteration, using day weights.
    // Flows here are from the ACCOUNT's view (positive = money in), the opposite sign to Irr below.
    public static decimal ModifiedDietz(decimal beginValue, decimal endValue,
        DateOnly start, DateOnly end, IReadOnlyList<CashFlow> depositsAndWithdrawals)
    {
        decimal days = end.DayNumber - start.DayNumber;
        decimal net = depositsAndWithdrawals.Sum(f => f.Amount);
        decimal weighted = depositsAndWithdrawals.Sum(f => f.Amount * (end.DayNumber - f.Date.DayNumber) / days);
        return (endValue - beginValue - net) / (beginValue + weighted);
    }

    // Money-weighted return (IRR, the XIRR convention: annual rate, actual/365).
    // Rates are a measurement, not money, so the solver runs in double; inputs stay decimal.
    public static double Irr(IReadOnlyList<CashFlow> flows, double low = -0.99, double high = 10.0)
    {
        var t0 = flows.Min(f => f.Date).DayNumber;
        double Npv(double r) => flows.Sum(f => (double)f.Amount / Math.Pow(1 + r, (f.Date.DayNumber - t0) / 365.0));

        double fLow = Npv(low), fHigh = Npv(high);
        if (Math.Sign(fLow) == Math.Sign(fHigh))
            throw new InvalidOperationException("No sign change: IRR is undefined or not unique for these flows.");

        for (int i = 0; i < 200; i++)                          // bisection: slow, but it cannot diverge
        {
            double mid = (low + high) / 2, fMid = Npv(mid);
            if (Math.Abs(fMid) < 1e-9 || high - low < 1e-12) return mid;
            if (Math.Sign(fMid) == Math.Sign(fLow)) { low = mid; fLow = fMid; } else high = mid;
        }
        return (low + high) / 2;
    }

    // GIPS-style presentation: do not annualise a period shorter than a year.
    public static double ToPeriodReturn(double annualRate, int days) => Math.Pow(1 + annualRate, days / 365.0) - 1;
}
```

With the top-up customer's numbers (day 0: $10,000 in; day 60: value $9,500 before a $7,600 top-up; day 120: $19,260):

| Call | Result |
|---|---|
| `TimeWeighted` | 7.00% |
| `ModifiedDietz` | 12.03% |
| `Irr` (annual, XIRR convention) | 41.64% |
| `ToPeriodReturn(irr, 120)` | 12.12% |

Why `double` inside the IRR solver? Because a return is a **measurement**, not money: nobody is paid 12.1244770%. Inputs and outputs that touch money stay `decimal`; the root-finder uses `Math.Pow`, which `decimal` lacks. Bisection is used instead of Newton-Raphson because it can't diverge; when flows change sign more than once, an IRR may not be unique, and the code says so rather than returning a confident wrong number.

> **Watch out!** `ModifiedDietz` takes deposits as positive (the account's view) and `Irr` takes them as negative (the investor's view). Both are standard conventions, and both use `CashFlow`. Pass the investor-view list to `ModifiedDietz` by mistake and the top-up customer's 12.03% becomes a nonsense figure of about 272%. In production, give the two conventions different types so the compiler catches the swap.

### Production checklist

- [ ] Every input row carries a valuation run id; the NAV job reads only frozen inputs for its run.
- [ ] FX snapshots are checked against the policy fix time with a tolerance; fallbacks need a recorded human approval.
- [ ] A required-accruals list exists per fund; a missing accrual blocks the run.
- [ ] "Zero rows" is treated as failure for every job whose output is required.
- [ ] Dealing dates are stamped at receipt by a calendar in the fund's time zone, with holidays and daylight saving, and property-tested.
- [ ] Forward pricing is enforced: no order priced at a NAV struck before it was received.
- [ ] Published NAVs live in an append-only ledger table; corrections supersede, never update.
- [ ] Shadow NAV comparison runs before publication, with a tolerance.
- [ ] Four-eyes approval: preparer and approver are different identities.
- [ ] Swing decisions (threshold, factor, direction, approver) are stored with the NAV.
- [ ] A NAV error runbook exists: recalculate, size, compensate, notify, root-cause, with the threshold per fund in configuration.
- [ ] Lots split on partial sales, conserve cost to the cent, keep acquisition dates, and are replay-safe by disposal id.
- [ ] Lot instructions for specific identification are captured at trade time.
- [ ] Lots reconcile to positions every day; breaks page operations.
- [ ] Returns are computed by a versioned service; the app shows "your money-weighted return" and "fund time-weighted return", each with a one-line explanation.
- [ ] Short-period returns are never annualised in customer or marketing views.
- [ ] Published NAVs, dealing records and lot reliefs are retained in locked WORM storage.
- [ ] Run duration, input arrival times and blocked runs are alerted on before the 18:00 deadline (dashboards and alerting are covered in the [Observability and SRE track](#sre-story)).

## War stories

> **War story:** *The fix that arrived at 16:00:04.* After the crisis, the FX tolerance was set to zero seconds. The next day the vendor's 16:00 fix arrived stamped 16:00:04 and the run blocked. Padmini approved an override, then another; by Friday overrides were routine, which is worse than no control. **Lesson:** a tolerance is a policy value agreed with the valuation committee. Five minutes, written in the policy, ended the overrides.

> **War story:** *The lot that sold twice.* Before the replay guard existed, a retry after a database timeout applied the same partial sale twice in a sister system. The position was still right, because positions were derived from trades, but the lots now showed 60 fewer shares and a realised gain that appeared on two tax statements. The daily lots-vs-positions check found it the next morning. **Lesson:** every financial write needs an idempotency key, and the uniqueness constraint `(disposal_id, lot_id)` in the database is the backstop when the application forgets.

> **War story:** *A public example of timing abuse.* In 2003 US regulators uncovered widespread **late trading** and **market timing** in mutual funds: some intermediaries had placed orders after the 16:00 cut-off at that day's price, and some funds had let favoured clients rapidly trade in and out of funds holding overseas securities with stale prices. The resulting enforcement actions led to tighter rules on order receipt times and wider use of **fair value pricing** for foreign holdings (see the SEC's materials on late trading and market timing). **Lesson:** a cut-off is not a convenience. It is the boundary between a fair fund and a transfer of wealth to whoever sees the news first, and the timestamp on every order is evidence.

## Interview corner

**Q1. Walk me through how a fund's NAV per unit is calculated, and where it goes wrong.**

At the valuation point, value holdings at the day's official close, convert at the FX fix for the same moment, add receivables and accrued income, subtract liabilities including accrued fees, and divide by units outstanding including today's dealing. It goes wrong when inputs come from different moments, accruals silently stop, position views are mixed, or rounding happens per line. I tag every input with the valuation run and block the run if any input doesn't belong to it. More in [Interview bank · Tier 1](#fin-interview-tier1).

**Q2. A customer's app says +12% and the factsheet says +7% for the same fund and period. Which is right?**

Both. The factsheet shows the **time-weighted return**, which chains the sub-period returns and removes the effect of the investor's deposits, so it measures the manager. The app shows the customer's **money-weighted return**, which is their IRR and includes their timing. A customer who topped up $7,600 at the low on day 60 after investing $10,000 at launch earned about 12% on their money while the fund returned 7%. The fix is labelling, not maths: "fund return" and "your return", each explained. GIPS requires TWR for composites and pooled funds.

**Q3. Design the lot-relief engine for a robo-advisor operating in the US and the UK.**

Lots are immutable purchases; reliefs are append-only rows linking a slice of a lot to a slice of a sale, with the remainder kept on the open piece so cost is conserved to the cent. The method is configuration per account and jurisdiction: US specific identification at trade time with FIFO default; UK same day, 30 days forward, then the section 104 pool, with gains provisional for 30 days. Disposals are idempotent by id, lots reconcile to positions daily, and a property test checks that realised plus unrealised is the same under every method. This is a Tier 2 favourite; see [Interview bank · Tier 2](#fin-interview-tier2).

**Q4. A NAV was published 0.56% too high. What happens next?**

Freeze dealing if open, recalculate the affected NAVs, and compare the error with the fund's materiality threshold (often around 0.5% for equity funds; check the policy and rules). Above it: compute impact per transaction, give subscribers the extra units they should have received, reimburse the fund for overpaid redemptions rather than chasing customers, notify the board, trustee or depositary and regulator as required, then fix the root cause. Publish the correction as a new NAV record that supersedes the old one. Below threshold: correct going forward and record why.

## Check your understanding

1. **Recall:** what four kinds of input must all belong to the same valuation point for a NAV to be valid?

<details><summary>Answer</summary>

Prices, FX rates, accruals (and corporate actions applied to holdings), and the dealing that sets units outstanding. Any one from another moment turns the photograph into a collage.

</details>

2. **What happens if** a customer's order reaches the dealing API at 16:00:00.000 ET exactly?

<details><summary>Answer</summary>

It gets the next dealing day's NAV. The calendar's rule is "before the cut-off", so 16:00:00.000 is not before 16:00. Write the boundary into a property test so nobody "fixes" it to `<=`.

</details>

3. **Which would you choose:** the administrator can deliver its shadow NAV at 17:30 or at 09:00 the next day for half the fee. The NAV is published at 18:00.

<details><summary>Answer</summary>

17:30. A shadow NAV that arrives after publication can only detect an error that customers have already dealt on; one that arrives before can prevent it. The crisis was the 09:00 option in action.

</details>

4. **What happens if** the lot engine relieves 120 shares from the right lots but rounds the remaining piece's cost independently?

<details><summary>Answer</summary>

Cost leaks a cent at a time. Over thousands of partial sales, realised plus unrealised no longer equals the lifetime gain, and the property test fails. The remaining piece must be "total minus relieved", never its own rounded figure.

</details>

5. **Recall:** why can both +7% and +12% be honest for the same fund and period?

<details><summary>Answer</summary>

+7% is the time-weighted return, which removes the effect of the investor's flows and grades the manager. +12% is that customer's money-weighted return, which includes their well-timed top-up at the low. Different questions, different answers.

</details>

6. **Which would you choose:** a 0.30% swing factor on a 2% threshold, or no swing pricing and a redemption fee?

<details><summary>Answer</summary>

It depends on the domicile's rules and the fund's documents, so it's a policy decision for the board. Engineering's job is that either choice is recorded per dealing day with its inputs and approver. A redemption fee is visible and charged only to redeemers; swing pricing is automatic but adds noise to the published NAV and performance.

</details>

## Key takeaways

1. **A NAV is one photograph.** Every input must belong to the same valuation point; the run blocks on anything else.
2. **Fail closed.** Missing prices, FX or required accruals stop publication; "zero rows, success" is a failure.
3. **Forward pricing is a legal promise.** Stamp the dealing date at receipt, in the fund's time zone; never price an order at a NAV struck before it arrived.
4. **Lots conserve cost.** Split partial lots, keep acquisition dates, record lot instructions at trade time, and reconcile lots to positions daily. Every method gives the same lifetime gain; only the timing differs.
5. **Swing pricing and error remediation protect the investors who stay.** Both are policies with thresholds, approvals and audit trails.
6. **TWR measures the manager; MWR measures the investor.** Show both, name both, and don't annualise short periods.
7. **Published numbers are append-only evidence.** Ledger tables, WORM storage and an outbox make "what did we publish, from what inputs?" a query, not an investigation.

## Sources

- IRS: [Publication 550, Investment Income and Expenses](https://www.irs.gov/publications/p550) (lot identification, FIFO default, average basis, wash sales).
- HMRC Capital Gains Manual: [CG51560](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560), [CG51555](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51555) and [CG51575](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51575); HMRC [HS284 Shares and Capital Gains Tax](https://www.gov.uk/government/publications/shares-and-capital-gains-tax-hs284-self-assessment-helpsheet/hs284-shares-and-capital-gains-tax-2024).
- UCITS Directive 2009/65/EC, [chapter IX, section 2](https://www.legislation.gov.uk/eudr/2009/65/chapter/IX/section/2/adopted) and the [consolidated text on EUR-Lex](https://eur-lex.europa.eu/eli/dir/2009/65/2026-04-16/eng).
- SEBI: [FAQ on mutual funds, including cut-off timings](https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727242783639.pdf); AMFI: [applicable NAV rule from 1 February 2021](https://www.amfiindia.com/Themes/Theme1/downloads/NewRuleonApplicableNAVeffectivefromFebruary12021.pdf).
- CFA Institute: [GIPS Standards for Firms, 2020](https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf) and the [GIPS Standards Handbook for Firms](https://www.gipsstandards.org/wp-content/uploads/2021/04/gips-standards-handbook-firms.pdf).
- SEC: [T+1 settlement FAQ](https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq); the Investment Company Act forward-pricing rule (Rule 22c-1) and the SEC's 2003–2004 materials on late trading and market timing (check the current text on sec.gov).
- Microsoft Learn: [Ledger overview for Azure SQL](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview) and [automatic digest storage](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-how-to-enable-automatic-digest-storage).
- Microsoft Learn: [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview) and [SEC 17a-4 compliance offering](https://learn.microsoft.com/en-us/compliance/regulatory/offering-sec-docs).
- Microsoft Learn: [Azure confidential ledger overview](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview), [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) and [Event Hubs overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about).
- Microsoft Learn: [Floating-point numeric types in C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types) (`decimal` precision and range).
- Books, in general terms: Carl Bacon, *Practical Portfolio Performance Measurement and Attribution*; Larry Harris, *Trading and Exchanges*.
