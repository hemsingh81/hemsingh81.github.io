---
title: Chapter 5 · Portfolio accounting, NAV and performance
track: Finance Domain
date: 2026-12-02
summary: How a fund keeps positions, cash and tax lots straight, strikes a NAV at the valuation point with the right prices, FX and accruals, enforces cut-off times and forward pricing, protects investors with swing pricing and NAV-error remediation, and reports performance with time-weighted and money-weighted returns, worked through the late, wrong NAV and the +12% vs +7% confusion at ApexWealth & Trade.
---

The price of a fund has been live for fifty minutes, and people are buying at it. All night, no job reported an error. Then an email of two lines arrives.

After this page, you can calculate the price of one fund unit, and explain two returns that don't agree. You can also say what must happen when a published number is wrong.

## Learning objectives

After reading this page, you'll be able to:

- Explain NAV, units and the valuation point
- Calculate cost with tax lots when a customer sells only some shares
- Explain forward pricing, cut-off times and swing pricing
- Compare time-weighted and money-weighted returns
- Design a valuation run that stops when an input is missing

## In short

A fund is a **shared pot** of money. Thousands of people put money in. A manager buys securities (shares, bonds and so on) with it. Each investor owns **units** (equal slices) of the pot.

Once a day, at a fixed moment called the **valuation point**, the fund does this:

- values everything it owns;
- subtracts everything it owes;
- divides by the number of units.

The result is the **net asset value per unit (NAV)**. Every investor who buys or sells that day trades at that one price.

Three ideas explain the whole chapter:

1. **A NAV is a photo, not a video.** Every input (prices, FX exchange rates, accruals, units) must come from the same moment: the valuation point. Suppose you use a price from 16:00, an FX rate from the next morning and a cost that was never added. That is not one photo. It is a mix of pieces, and the NAV is wrong.
2. **You get the next price, not the last one.** Orders received before the cut-off (deadline) get today's NAV. Orders after it get tomorrow's. This is **forward pricing**. It stops people buying at an old price after news comes out.
3. **"How did I do?" has two honest answers.** The **time-weighted return (TWR)** measures the manager. It removes the effect of when you added or took out money. The **money-weighted return (MWR, IRR)** measures *your* experience, including your timing. They can differ by five percentage points on the same fund over the same period, and both are correct.

All three depend on **portfolio accounting**. This covers:

- positions (what you hold), both by trade date and after settlement;
- cash promised but not yet received;
- **tax lots**, which record which shares were bought when and for how much.

Selling part of a lot must split the lot, not close it.

Key facts to remember:

- **NAV per unit = (market value of assets − liabilities, including accrued fees) / units outstanding**, struck (calculated and fixed) at the valuation point. Liabilities are what the fund owes. This is industry practice, not a quote from one rulebook.
- In India, the NAV for a purchase depends on when the money is **realised** (received) before the cut-off. The cut-off is **3:00 p.m.** for most schemes and **1:30 p.m.** for liquid and overnight funds. Check whether the SEBI (Mutual Funds) Regulations, 2026 changed them.
- **GIPS 2020** (global rules for reporting performance) requires **time-weighted returns** for composites (groups of similar portfolios) and pooled funds. It allows money-weighted returns only in narrow cases.
- **US lot relief** (choosing which lot is sold): specific identification if you tell the broker which one, otherwise FIFO (first in, first out). **UK:** shares bought the same day, then those bought in the next 30 days, then the **section 104 pool** at average cost.

This chapter is not investment, tax or legal advice. Tax rules differ by country and change often. Every tax example here is illustrative.

> 🔗 **Deep dive:**
>
> - The security master that supplies prices, identifiers and corporate actions is [Chapter 4](#fin-security-master), including the clean and dirty bond prices that the NAV uses.
> - The double-entry ledger under every unit and every cent is [Chapter 2](#fin-ledger).
> - What the fund then does with target weights, drift and risk is in [Chapter 6](#fin-rebalancing-risk).

## Words you need

| Word | Simple meaning |
|---|---|
| Fund | A shared pot of money from many investors |
| Unit | One slice of the fund |
| NAV | Net asset value: the price of one unit |
| Valuation point | The one moment when everything is valued |
| Cut-off | The last time an order can get today's NAV |
| Accrual | A cost or income added day by day before cash moves |
| Liability | Money the fund owes |
| FX rate | The rate to change one currency into another |
| Settlement | The day shares and cash really change hands |
| Tax lot | One purchase, with its date and cost |
| Realised gain | Profit fixed by selling |
| Shadow NAV | A second NAV calculated separately to check the first |
| Swing pricing | Moving the price so traders pay their own costs |
| TWR | Return that ignores your deposit timing |
| MWR | Return that includes your deposit timing |

## The financial crisis

Read it as Seema does on that Friday morning: with one short email, and no alert.

### Year 2, month 5, Thursday 16:00: the valuation point

Friday, 10:30. Seema holds a coffee in one hand. The fund administrator's email is open on her second screen. The administrator is the outside firm that keeps the fund's books. The email is two lines long. "Our shadow NAV for Thursday: **10.7000**. Your published NAV: **10.7598**. Please advise."

The 10.7598 has been live for fifty minutes on the app, the website and three distribution platforms (sites that sell the fund). Dealing (buying and selling units) is open. Every purchase placed this morning uses a price six cents too high. Nobody on the NAV team can yet say why.

"Freeze dealing," Seema says, before anyone has explained anything. Then she turns to you. "And then tell me how a pipeline with no errors all night produced that."

ApexWealth & Trade launched the **Apex Balanced Growth Fund** at the start of year 2. It is a US fund in US dollars. It is open-ended (units are created and cancelled as people buy and sell).

It holds US shares, Indian shares bought in rupees, a group of company notes (bonds) and some cash. The robo-advisor puts customers into it. Customers can also buy it directly in the app. Units started at **$10.00**.

Anita runs the fund. Seema is CFO and financial controller. She owns the NAV process: she approves the daily price before it goes to the platforms, website and app.

The prospectus (the fund's official document) sets the valuation point and dealing cut-off at **16:00 US Eastern time**, when the US market closes. It promises a published NAV by **18:00**.

On Thursday of week 2, month 5 (day 120 since launch), three things went wrong at once. None of them looked like a failure from inside the system.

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
    10.30 : The independent administrator's shadow NAV says 10.7000, Seema freezes dealing
    11.15 : Seema declares a NAV error for the fund
```

*Each step did what its code said. The FX job retried, then used a fallback (backup) rate. The accrual job had failed silently weeks earlier. The cut-off check compared dates in the wrong time zone. Nothing in the pipeline compared the inputs with the valuation point.*

Seema led the review, with Pankaj from operations. They found three separate faults:

1. **The FX snapshot was taken at the wrong time.**
   - The valuation policy says to convert rupee holdings at the 16:00 ET fix (the official rate at that time).
   - The vendor file for that rate did not arrive.
   - The job retried for 17 hours, then used "latest available". At 09:00 on Friday that was **85.70 rupees per dollar**, not the 16:00 Thursday rate of **87.00**.
   - A stronger rupee made the fund's ₹1,218,000,000 of Indian shares look like $14,212,368.73 instead of $14,000,000.00. That is **$212,368.73** too high.
2. **An accrual (a cost added daily) was missed.**
   - The management fee (0.75% a year, about $880 a day) is a debt that grows every day until it is paid.
   - On day 90 the fund moved to a new custody system (the system that holds its assets). The fee job's input path changed.
   - The job then found "no rows", ended and reported success.
   - For about a month the fund recorded no fee debt. On Thursday the missing amount was **$26,750**, so the NAV was too high by that much too.
3. **The cut-off was ignored.**
   - The app's rule was "an order placed on the trade date gets that date's NAV".
   - The code worked out the trade date in **UTC** (world standard time). 16:00 ET is 20:00 UTC. So orders between 16:00 and 20:00 ET still looked like "Thursday".
   - At 16:20 Lumora Health reported profits better than expected. After that, the app accepted **$1,500,000** of new purchases at Thursday's price. The fund held LUMORA and would clearly open higher.

| Item | Correct | Published | Difference |
|---|---|---|---|
| Indian equities, ₹1,218,000,000 | at 87.00 = $14,000,000.00 | at 85.70 = $14,212,368.73 | +$212,368.73 |
| Accrued management fee (liability) | $26,750.00 | $0.00 | +$26,750.00 |
| Net assets | $42,800,000.00 | $43,039,118.73 | +$239,118.73 |
| Units outstanding | 4,000,000 | 4,000,000 | 0 |
| **NAV per unit** | **$10.7000** | **$10.7598** | **+$0.0598 (+0.56%)** |

*An error of 0.56% looks small. On a $42.8M fund it moved $239,118.73 of value between investors who traded that day and those who did not.*

```mermaid
pie title Where the 239,118.73 dollar NAV overstatement came from
  "FX snapshot at 09.00 Friday instead of 16.00 Thursday" : 212368.73
  "Missing management fee accrual, about a month" : 26750
```

*Nine tenths of the error came from one timestamp.*

> **Mini-challenge:** suppose the FX job had used Friday's rate but the fee cost had been recorded. Would the NAV still have passed the fund's 0.50% error limit?

<details><summary>Answer</summary>

No, but only just. Net assets would have been $42,800,000.00 + $212,368.73 = $43,012,368.73. That is a NAV of $10.7531, which is 0.496% above $10.7000, just under 0.50%.

The missing fee (about 0.06% on its own, so it stayed hidden for a month) pushed the error over the limit. Two small faults made one serious one, and the policy looks at the total.

</details>

### The +12% vs +7% storm

The same Friday, a second problem started in customer support. The fund's factsheet (summary page) on the website said **"+7.0% since launch"**. The app's portfolio screen told thousands of customers **"Your return: +12.1%"**. Both numbers were about the same fund over the same 120 days.

Customers thought one was a lie. A personal finance blogger put screenshots side by side under the title "Which number is the real one?". Support got **3,800 tickets** in two days. Rekha, head of compliance, asked the most important question: "Is the factsheet misleading, or is the app?"

Neither was.

- The NAV per unit went from $10.00 at launch to $9.50 on day 60 (the market fell) and then to $10.70 on day 120.
- Anyone who held one unit from launch to day 120 made **+7.0%**. That is the fund's **time-weighted return**.
- On day 60 the app had sent a message: "Markets dipped. A good moment to top up?" About a third of customers did.
- A typical one put in $10,000 at launch and another $7,600 at the low point.
- So their money was largest exactly when the fund did best. Their own **money-weighted return** was about **+12.1%**.

The maths was fine. The problem was that two correct numbers had the same label, "return", with no explanation. You will work through the exact numbers in [TWR vs MWR](#fin-portfolio-nav/h-twr-vs-mwr-the-12-and-the-7).

### The tax lots that did not add up

The third problem appeared a week later. Pankaj ran, for the first time, a check that **the sum of each customer's open tax lots equals their position**. It failed for 6,400 accounts.

The cause was a partial sale. A typical case uses shares of Harbour Grid Energy (HGRIDE), a made-up company like every security in this track:

- a customer bought 100 shares at $20.00;
- then another 100 at $25.00;
- then 50 at $22.00;
- then the robo sold 120 shares at $28.00.

Under FIFO, the sale should use all of the first lot (100 shares) and **20 shares of the second lot**. That leaves 80 shares of the second lot open, with a cost of $2,000.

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

"How long has it been like this?" Seema asks.

"Since early in year 2," Pankaj says. "And every test was green."

The tests only had sales that sold whole lots. So neither the types nor the tests could catch it. The fix in this chapter splits the lot and keeps the cost exact to the cent.

### What the review found

Seema wrote the findings on one page for Rajesh, the CEO, and Prakash, the Chief Risk Officer:

- jobs ran "when the data arrives", not "for this valuation point";
- the accrual job reported success while it produced nothing;
- the cut-off, a legal promise to investors, was a date comparison in UTC;
- the administrator's shadow NAV arrived after publication, so it could find errors but never stop them;
- nobody had ever compared lots with positions.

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

*Six causes, six controls. None needed new technology. All needed the business rules written into the code.*

## How the business actually works

It starts with forty neighbours and one kitchen, and it ends with a price that thousands of people trade at. On the way you meet the **tax lot**: a record of shares bought at one time and price.

### A fund is a shared pot: units, NAV and the valuation point

**In plain English:** a fund collects many people's money, buys things with it, and counts each share in units. The NAV is the price of one unit. It is worked out once a day so that people joining and leaving are treated the same.

**The everyday example:** a community kitchen fund.

- Forty neighbours each put in money. A cook buys food. Each neighbour gets a numbered token for every $10 they put in.
- Later a new neighbour wants to join. How many tokens should $100 buy?
- You cannot just say "ten", because the pot may now be worth more or less.
- You count everything in the pot, subtract the unpaid food bill, and divide by the tokens already given out.
- If the pot is worth $440 and there are 40 tokens, each token is worth $11.00, and $100 buys 9.0909 tokens.

That is a NAV, and the tokens are **units** (in the US often called **shares** of the fund). One simple rule keeps it fair. **Everyone who joins or leaves on the same day pays or receives the same price per unit. That price must show the pot at one agreed moment.**

| Term | Plain English | Apex Balanced Growth Fund, day 120 |
|---|---|---|
| Gross assets | Everything the fund owns, at market value | $42,925,000.00 |
| Liabilities | Everything it owes: unpaid fees, redemptions due, purchases not yet paid for | $125,000.00 |
| Net assets | Assets minus liabilities | $42,800,000.00 |
| Units outstanding | Tokens in issue | 4,000,000 |
| NAV per unit | Net assets ÷ units | $10.7000 |
| Valuation point | The instant the photograph is taken | 16:00 US Eastern |
| Dealing cut-off | Last moment an order can get this NAV | 16:00 US Eastern |

**A worked example: why a fair new investor changes nothing.** On Thursday an investor buys $10,700.00 at the correct NAV of $10.7000 and gets 1,000 units. Net assets rise to $42,810,700.00 and units to 4,001,000. Divide again: $10.7000. The NAV per unit is the same, which is the point.

Trading at the right price never moves value between investors. Trading at the **wrong** price always does. At the published $10.7598, the same investor would have got only 994.44 units. That quietly gives $59.47 to everyone else. This is the whole NAV error section in a small example.

> **Boundary check:** the NAV is the trading price only for open-ended funds that trade with the fund itself, once a day. An exchange-traded fund publishes a NAV, but investors trade its shares on an exchange all day at a market price that can be above or below it. A closed-end fund (fixed number of shares) can trade far below NAV for years. Do not let "NAV" quietly mean "price" in your data model.

**Edge cases and exceptions:**

- **Several share classes, one pot.** A retail class and an institutional class with different fees share the same holdings. They build up different fee debts. So each class has its own net assets, units and NAV. Add class costs to each class. Never divide the whole fund by total units. For example, two classes both start at 10.00. After a year of different fees, one of them is worth a little less, and one shared price would be wrong for both.
- **Distributions.** When a fund pays a dividend, the NAV per unit drops by that amount on the ex-date. A chart that shows the drop as a loss is wrong. Performance must add the payment back (TWR does).
- **Unit precision.** Units are usually kept to three, four or six decimal places. How you round issued units is a policy choice. Any leftover stays in the fund, so write the rule down and apply it once.

### Positions: trade date, settlement date and cash

**In plain English:** you gain or lose on a share from the moment the trade is agreed, even though shares and cash move a day later. The books must show both facts at once.

**The everyday example:** buying a house in England. Contracts are exchanged on Monday, and you are committed. If the house burns down on Tuesday, it is your problem.

Completion, when the money moves and you get the keys, is Friday. Trade date is the exchange of contracts. Settlement date is completion.

But a fund's "completion" is one business day away, and it happens thousands of times a day. So the gap is tracked in receivable and payable accounts (money owed to you and by you), not in a lawyer's file.

When the fund buys 1,000 shares on Monday, it owns them economically from Monday. Their price changes affect it from that moment. But shares and cash only change hands on the **settlement date**: **T+1** (one day after trading) in the US since 28 May 2024, and T+1 in India too. So a position has two views:

| View | Question it answers | Used for |
|---|---|---|
| **Trade-date position** | What am I exposed to right now? | NAV, risk, performance, compliance limits |
| **Settlement-date position** | What does the custodian actually hold? | Cash forecasting, settlement fails, reconciliation with the custodian |

The gap between them is kept as **receivables and payables**. Here is one purchase of 1,000 HGRIDE shares at $24.10:

| Moment | HGRIDE shares (trade date) | HGRIDE shares (settled) | Cash (settled) | Payable for securities bought |
|---|---|---|---|---|
| Monday 11:00, trade executed | 1,000 | 0 | $1,000,000.00 | $24,100.00 |
| Monday 16:00, NAV struck | 1,000 | 0 | $1,000,000.00 | $24,100.00 |
| Tuesday, settlement | 1,000 | 1,000 | $975,900.00 | $0.00 |

"No cash has moved on Monday," Anita says. "So do the 1,000 shares count in Monday's NAV?"

"They do, and so does the money that we still owe," Pankaj says. "Count the shares and forget the debt, and the fund looks $24,100 too rich. Forget both, and your holdings are wrong for a day."

Fund accounting is trade-date accounting. The event is recorded when it happens. Settlement only moves an amount from "payable" to "paid".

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

*Trade date decides value; settlement date decides cash. Both must match the records every day.*

The same split applies to the fund's own units. An investor buys $10,700 of units on Thursday. That day, the fund records 1,000 new units and a **subscription receivable** (money still to come in).

The cash arrives on settlement. The ledger entries are in [Chapter 2](#fin-ledger). The point here: **units outstanding on the NAV must include today's accepted orders, at today's price**, but nothing received after the cut-off.

> **Watch out!** The most common position bug in a new fund mixes the two views: trade-date shares with settled cash, or the reverse. The NAV is then wrong by exactly the value of unsettled trades. The rule that stops it: *the NAV uses trade-date positions plus receivables and payables for everything.*

> **Boundary check:** trade-date accounting tells you what the fund is exposed to. It does not promise the trade will settle. A failed settlement leaves the position and the payable open, not undone, and the fund still carries the price risk. Only a trade **cancelled** with the broker leaves the trade-date view. That is a new entry with its own audit trail, never a deletion.

**Edge cases and exceptions:**

- **Trade recorded after the NAV is struck.** A Monday trade reported late misses Monday's run, so Monday's NAV is wrong. Treat it as a possible NAV error: calculate again, compare with the limit, and record it.
- **Different settlement times in one fund.** US and Indian shares settle T+1. The FX trade that buys rupees for an Indian purchase usually settles on a different cycle, and markets have different holidays. Keep the settlement date for each trade, not one for the fund.
- **Partial settlement.** The custodian may deliver 600 of 1,000 shares. The settled view shows 600. The trade-date view still shows 1,000. The payable gets smaller in proportion. Compare both with the custodian every day.

> **Mini-challenge:** on Monday the fund **sells** 1,000 HGRIDE at $24.10, settling Tuesday. An engineer builds Monday's NAV from the custodian's settled positions plus the trade-date cash records. Is the NAV too high, too low or right?

<details><summary>Answer</summary>

Too high, by $24,100. The settled view still shows the 1,000 shares (the custodian will not deliver them until Tuesday). The cash view already includes the $24,100 to be received from the sale.

So the fund counts the same value twice. Use trade-date positions **and** trade-date cash, or settled positions **and** settled cash. Never mix them. The NAV rule uses the first.

</details>

### Tax lots: which shares did you sell?

**In plain English:** every time you buy, you start a new pile with its own price and date. When you sell some, you must say which pile the shares came from, because that decides your taxable gain.

**The everyday example:** a fridge with three cartons of milk bought on different days. FIFO drinks the oldest first; LIFO the newest. Specific identification lets you pick any carton, if you say which **before** you pour.

But milk cartons are really different objects. Shares are identical, so the "carton" exists only as a record. If the record is wrong, nobody can look in the fridge to check.

A **tax lot** is one purchase: a date, a quantity and a total cost. If you buy one share three times at three prices, you have three lots. When you sell part, "how much did I gain?" depends on **which lots you are treated as having sold**. That choice is the **lot relief method**.

Four terms:

- **cost basis** is what you paid for the shares you still hold;
- **realised gain** is sale money minus the cost of the lots sold, and tax is usually charged on it;
- **unrealised gain** is market value minus cost basis, a gain only on paper;
- the **holding period** (how long you held it) of each lot often decides the tax rate, so lot dates matter as much as prices.

Here is the example used throughout: one customer holding Harbour Grid Energy (HGRIDE).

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

**Specific identification, highest cost first (HIFO).** At each sale, you choose which lots to sell. A common tax-saving choice is the most expensive lots first, which gives the smallest gain now.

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

Now all four together. Read the last column first:

| Method | Realised S1 | Realised S2 | Total realised | Unrealised | **Realised + unrealised** |
|---|---|---|---|---|---|
| FIFO | +$860 | −$60 | +$800 | +$220 | **+$1,020** |
| LIFO | +$510 | +$90 | +$600 | +$420 | **+$1,020** |
| HIFO (specific ID) | +$420 | +$180 | +$600 | +$420 | **+$1,020** |
| Average cost | +$672 | +$96 | +$768 | +$252 | **+$1,020** |

> **Aha!** Every method gives the same total over the whole life: $6,620 of sale money and market value minus $5,600 paid is $1,020. The method never creates or removes gain. It moves gain between "realised this year" and "unrealised, later". That is why tax-aware investors care. It is also why your lot engine must keep cost exactly. Any method that does not add up to $1,020 is a bug, which makes a perfect property-based test (a test of a rule that must always hold).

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

*Specific identification gives the most control, but only if the lot choice is recorded at the time of the trade. Positions are illustrative.*

**How countries differ (examples only, not tax advice).**

| | United States | United Kingdom | India |
|---|---|---|---|
| Default for shares | FIFO, if lots are not adequately identified | Statutory matching: same day, then acquisitions in the **next 30 days**, then the **section 104 pool** | FIFO is generally applied for shares held in demat form (check the current rules) |
| Can the investor choose lots? | Yes, **specific identification**, if lots are identified to the broker at the time of sale | No, for ordinary shares; the order is fixed by statute | Generally no (check the current rules) |
| Average cost | Only for mutual fund shares and dividend-reinvestment plan shares | Effectively yes: the section 104 pool holds every share at the same average cost | Not as a general method (check the current rules) |
| Holding period | Matters for rates | Not by lot, since the pool merges them | Matters for rates; thresholds change with budgets |

The US and UK rows come from IRS Publication 550 (US tax office) and HMRC's (UK tax office) capital gains manual. The India row is hedged on purpose. Rates and limits change most years in all three countries.

So keep them in settings, with a start date and an owner in the tax team. Never write them into code as fixed values.

A UK investor with no same-day or 30-day matches gets the average-cost numbers from the section 104 pool. If they bought HGRIDE again within 30 days after S2, S2 would match that new purchase first. That matters for tax-loss harvesting (selling at a loss to reduce tax) in [Chapter 6](#fin-rebalancing-risk).

> **Watch out!** "LIFO" for US securities is not a separate legal method. Brokers offer it as a standing instruction that applies **specific identification** automatically. Your system must record which lots were chosen at the moment of the sale. A choice made after the trade is not specific identification, and an auditor will report it.

The bug in the crisis was not about which method to use. It was about **partial lots** (selling only part of a lot). For S1 under FIFO, a correct engine splits L2 into two pieces:

| Piece | Shares | Cost | Status |
|---|---|---|---|
| L2 relieved by S1 | 20 | $2,500 × 20 / 100 = $500 | closed, with S1 |
| L2 remaining | 80 | $2,500 − $500 = $2,000 | open, keeps the month 3 date |

The remaining piece keeps the **original purchase date**. Its cost is **total minus the cost sold**. Take a lot of 3 shares bought for $100.00.

Selling 1 takes $33.33 and leaves $66.67. Rounding both pieces separately would lose a cent for ever. Also, two sales of the same holding must never use the same lot at the same time.

Do lot changes one at a time per account, or use optimistic concurrency (detect clashes when saving) on the lot row, as in the [Databases track](#db-concurrency).

> **Boundary check:** the lot method changes **when** gain is taxed, never **how much** gain there is over a lifetime, and only within the investor's tax rules. Lots also belong to the investor's level. A customer holding Apex fund units has lots of **fund units**. The fund's own shares have lots inside the fund. Do not mix the two sets of books.

**Edge cases and exceptions:**

- **Transfers in with unknown cost.** A customer moves shares from another broker, and the cost basis does not arrive. Create the lot with the purchase date and a "basis unknown" flag. Never set the cost to zero, which would make every future gain too high.
- **Corporate actions.** A split multiplies quantity and keeps total cost and dates. A spin-off divides cost between two securities by a published ratio. Both must pass the same test that nothing is lost (see [Chapter 4](#fin-security-master/h-corporate-actions-when-the-company-changes-the-pieces)).
- **Fractional shares.** Robo accounts hold 0.4371 of a share. Splitting a part-share lot uses the same remainder rule. Quantities need enough decimal places that selling everything reaches exactly zero.
- **Inherited or gifted shares** can have a different basis or holding period from the giver's lot, depending on the country. Put that rule in tax settings (check the current rules).

> **Mini-challenge:** in the buggy system, after S1 the open lots held 50 shares but the position held 130. In month 11 the robo sold S2, 60 shares. What should a well-built engine have done?

<details><summary>Answer</summary>

Refused the sale. The lots cover only 50 shares, so a 60-share sale cannot be done. The engine in this chapter raises the error "exceeds holding", which alerts a person.

Think of a forgiving engine that sold 50 and ignored the rest. It would have issued a tax statement for 50 shares on a 60-share sale. It would have passed the problem further on. That first loud error was the cheapest moment to find the S1 bug. It came two months before Pankaj's check did.

</details>

### The NAV pipeline, step by step

Calculating a NAV is a pipeline (a chain of steps) with a deadline. At ApexWealth it now runs as one **valuation run** for each fund and valuation point. Every input is tagged with that run.

**In plain English:** collect every number the fund needs for one moment, freeze them, check them, and only then calculate. If a number is missing or from the wrong moment, stop.

**The everyday example:** a school class photo. The photographer counts heads, checks nobody is missing, then takes one picture with one click. You cannot add the child who was ill using yesterday's picture and call it Thursday's class.

A photographer can take the photo again. But a published NAV has already been traded on, so doing it again is a regulated correction.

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

*The deadline is 18:00, but the checks finish by 17:45. Spare time in the plan is a control, not waste.*

> **Boundary check:** a valuation run makes sure inputs are **consistent**, not that they are **right**. If the vendor's closing price is wrong, the run will freeze the wrong number. For example, Sitara Foods arrives at 1,540 rupees instead of 1,450, with the right time on it. The run takes it without a complaint. That is why the check against yesterday and the shadow NAV still come after the calculation. The run is also only as fair as the prices. A holding may not have traded, or its market may have closed hours before big news. Then the "closing price" can be out of date. That is where **fair value pricing** (estimating a fair current price) comes in.

**Edge cases and exceptions:**

- **A foreign market holiday.** On an Indian holiday the latest close is yesterday's. The run must accept it **because the calendar says the market was closed**, and record that. It must not accept it just because "latest available" was allowed.
- **A suspended or rarely traded security.** There is no close at all. The valuation committee sets a fair value. It comes in as an approved manual input with a reason.
- **US early-close days.** Before some holidays, the market closes at 13:00. The fund's prospectus decides if the valuation point moves too. The schedule must read the calendar, not assume 16:00.

#### 1. Prices at the valuation point

Each holding is priced at its **official closing price for the valuation date**, from the security master's approved source ([Chapter 4](#fin-security-master)). Indian shares close at 15:30 India time, which is early morning in New York.

So their price is already known at 16:00 ET. US shares close at 16:00 ET. For each holding, the pipeline checks one thing first: is this price for **today**, on that market's own calendar?

Bond prices are quoted **clean** (without interest), as a percentage of face value. The NAV uses the **dirty** value: clean price plus **accrued interest**, the coupon earned since the last payment but not yet paid.

The fund has four company notes. Each has $2,000,000 face value, a 5.00% coupon and a 30/360 day count. 90 days have passed since the last coupon:

| Step | Calculation | Per note | Four notes |
|---|---|---|---|
| Clean value | $2,000,000 × 98.50% | $1,970,000.00 | $7,880,000.00 |
| Accrued interest | $2,000,000 × 5.00% × 90 / 360 | $25,000.00 | $100,000.00 |
| **Dirty value used in NAV** | clean + accrued | **$1,995,000.00** | **$7,980,000.00** |

**Edge cases and exceptions:** day counts differ between instruments. US company bonds often use 30/360. Government bonds and many non-US bonds use actual/actual or actual/365. The wrong one on the four notes over 90 days moves interest by a few hundred dollars per note. That is small but it repeats. Store the rule on the security record ([Chapter 4](#fin-security-master)), never in the calculator. On the **ex-coupon** date, the accrued interest drops back towards zero. A run that keeps yesterday's accrual overstates the bond by a whole coupon period.

#### 2. The FX snapshot

The fund's base currency is USD, so every rupee value must be converted. The rate must come from the **same moment** as the prices. Many funds use a published fix at a set time.

Whichever you choose, the valuation policy names it, and the pipeline must refuse anything else. Apex's policy is the 16:00 ET fix (illustrative; check your fund's valuation policy). The rate is quoted as rupees per dollar, so you **divide**:

| Holding | Shares | Close (₹) | Value (₹) | ÷ 87.00 | USD |
|---|---|---|---|---|---|
| Sitara Foods (XSITF) | 240,000 | 1,450.00 | 348,000,000 | | $4,000,000.00 |
| Kaveri Cement (XKAVC) | 160,000 | 2,175.00 | 348,000,000 | | $4,000,000.00 |
| 18 other Indian holdings | | | 522,000,000 | | $6,000,000.00 |
| **Indian equities** | | | **₹1,218,000,000** | | **$14,000,000.00** |

At 85.70 the same rupees are $14,212,368.73. The difference, $212,368.73, comes only from timing. Nothing about the companies changed between Thursday 16:00 and Friday 09:00. Only the clock changed.

> **Mini-challenge:** Thursday is a public holiday in India. The NSE (India's stock exchange) is closed, but New York is open. What price does the NAV calculator in this chapter see for Sitara Foods, and what does it do?

<details><summary>Answer</summary>

It sees Wednesday's close, dated Wednesday. So `PriceDate != ValuationDate`, and the run **blocks**. That is the right default, but the fund needs a policy.

When the security master's calendar says the market was closed, the latest close is the valid price for today, recorded as "market closed". Add that rule to the price check, using the calendar, and the run passes for the right reason.

The FX rate must still be Thursday's 16:00 fix, because the currency market was open.

</details>

> **Interview tip:** you may be asked "how would you design a NAV pipeline?". Start with the valuation point, not the services. Say: "Every input carries the valuation point it belongs to, and the calculation refuses any input that doesn't match." Then talk about queues and databases. Asset management interviewers listen for that sentence.

#### 3. Accruals and expenses

An **accrual** is income earned or a cost incurred but not yet paid. The fund records it every day, so each day's NAV carries its fair share. Without accruals, the NAV would jump on the day a fee is paid. Investors who left the day before would avoid their share of the cost. For example, somebody who sells on day 29 would pay nothing of a fee that is paid on day 30.

| Accrual | Type | Daily amount | Accrued so far | Effect on NAV |
|---|---|---|---|---|
| Bond interest, 4 notes | Asset | $8,000,000 × 5.00% / 360 = $1,111.11 | $100,000.00 (in the dirty value) | raises |
| Management fee, 0.75% a year | Liability | about $42.8M × 0.75% / 365 = $879.45 | $26,750.00 | lowers |
| Custody and administration | Liability | small | $3,250.00 | lowers |
| Dividends declared, not yet paid | Asset | on ex-date | $12,500.00 | raises |

The daily fee entry is a normal double entry: debit **management fee expense** $879.45, credit **management fee payable** $879.45. When the fee is paid at month end, debit the payable and credit cash.

**A worked example: what "no rows, success" looked like.**

- On day 90 the custody move changed the accrual job's input path.
- On day 91 the job read zero holdings, calculated zero fee, wrote zero rows and ended with code 0 (success).
- The scheduler showed a green tick for 30 days.

The fix is a **required accruals list** for each fund: management fee, custody and administration, bond interest. A run with no row for a required item stops. So does a row whose amount differs from yesterday's by more than, say, 20% (illustrative) with no explanation.

> **Boundary check:** daily accrual shares a cost fairly over the investors present each day. It does not make the estimate correct. Some costs, such as an audit fee, are recorded from a budget and corrected when the bill arrives. A large correction is a NAV jump that needs a note. It is also a reason to review the budget every three months.

#### 4. NAV per unit and rounding

Now the full photo for day 120:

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

*About a third of the fund is in rupees. That is why the FX timestamp mattered so much.*

**Rounding.** Keep every line at full `decimal` precision. Round the fund total to cents once. Round the per-unit figure once, to the number of places and with the rounding rule the fund's documents state.

Apex publishes four decimal places, rounding half away from zero (illustrative; many US funds publish two places, so check your fund's documents). If you round each line first and add later, small differences keep appearing. For example, three lines of 0.004 dollars make 0.012, and that's one cent. Round each line first, and you have nothing.

That is the lesson of the $14,000 in [Chapter 2](#fin-ledger).

**Edge cases and exceptions:**

- **The half-way case.** $42,800,000.00 ÷ 4,000,000 is exactly $10.7000. But a NAV of exactly $10.70005 is half-way. Half away from zero gives $10.7001. Banker's rounding (round to even) gives $10.7000. Across 4,000,000 units the two rules differ by $400 of trading value. Use the documented rule, and test the half-way case.
- **A share class with no units yet.** On launch day a new class has zero units, so "net assets ÷ units" cannot be calculated. The class starts at its first price ($10.00 for Apex). The calculator must not divide by zero or publish 0.

### Cut-off times and forward pricing

**In plain English:** an order placed today is priced at a NAV that has not been calculated yet. This is on purpose. It stops anyone using news that the fund's price does not show yet.

**The everyday example:** a bakery fixes tonight's bread price at 20:00 but takes orders at that price until 22:00. If flour doubles at 21:00, late customers get a price everyone knows is too low. The bakery's other customers pay for it.

Funds remove this trick with **forward pricing**: an order gets the **next** NAV calculated **after** the order arrives.

- An order at 15:59 gets today's 16:00 NAV.
- An order at 16:01 gets tomorrow's.

Nobody knows their price when they order, so nobody can use news that arrives after the valuation point. In the US, mutual funds follow this under the forward-pricing rule (Rule 22c-1) of the Investment Company Act.

Knowingly accepting orders after the cut-off at today's price is **late trading**, and regulators treat it very seriously (check the current rules).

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

*The dealing date is decided once, when the order arrives, using a calendar that knows the fund's time zone and holidays. Every later step just reads it.*

What the UTC bug cost, step by step:

| | Accepted at Thursday's price (bug) | Correct: Friday's price |
|---|---|---|
| Money in | $1,500,000.00 | $1,500,000.00 |
| NAV used | $10.7000 | $10.7856 |
| Units issued | 140,186.9159 | 139,074.3213 |
| Value of those units at Friday's NAV | $1,512,000.00 | $1,500,000.00 |
| **Transferred from existing investors** | **$12,000.00** | $0.00 |

*The late buyers gained $12,000 from news they could see, while the fund's other investors could not act on it. ApexWealth paid the fund that $12,000.*

**India works the same way, with one more rule.** For the Indian scheme with the same strategy, SEBI's rules set the cut-off at 3:00 p.m. for most schemes and 1:30 p.m. for liquid and overnight funds.

For purchases, the NAV depends on when the money is **realised** in the scheme's account, not when the customer pressed "buy":

| Customer action | Money credited to scheme | Applicable NAV (non-liquid scheme) |
|---|---|---|
| Buys ₹5,00,000 at 14:10 by UPI | 14:12 same day | Same day |
| Buys ₹5,00,000 at 14:40 by bank transfer | 15:20 same day | Next business day |
| Buys ₹5,00,000 at 16:30 | Next morning | Next business day |
| Redeems units at 14:55 | n/a | Same day (redemption cut-off 3:00 p.m.) |

Indian amounts are often written in lakh and crore: ₹5,00,000 is five lakh, and ₹1,00,00,000 is one crore. Your number formatting code needs to know that too. These cut-off times are from SEBI's rules before the 2026 Regulations. Check whether they changed.

> **Boundary check:** forward pricing stops investors trading on news after the valuation point. It does not stop trading on news that came **before** it but is not in the price yet. An Indian close is twelve hours old at 16:00 New York time. Fair value pricing closes that gap. The cut-off also only protects orders that reach the fund's own clock. A middle firm that collects orders until 15:59 and sends them at 16:30 must prove when it received each one.

**Edge cases and exceptions:**

- **Retries across the cut-off.** The app sends an order at 15:59:58. It times out, and the retry arrives at 16:00:03. If the retry has the same idempotency key, the receipt time saved for the first try wins, and the order stays on Thursday. Without a key, you get two orders on two dealing dates.
- **Device clocks.** The phone's clock says 15:59; the server's says 16:00:01. The receipt time from the server's one trusted clock decides. Never trust a time sent by the client.
- **Daylight saving.** New York changes between UTC−5 and UTC−4. A cut-off stored as "21:00 UTC" is wrong for half the year. Store "16:00, America/New_York" and convert for each date.

> **Mini-challenge:** on the crisis Thursday, a customer pressed "buy" at 15:57. The request waited in the phone's retry queue in a tunnel and reached the dealing API at 16:12. Thursday's or Friday's NAV?

<details><summary>Answer</summary>

Friday's. The rule is that the fund (or its approved agent) receives the order before the cut-off. Pressing a button on a phone is not receiving.

The app should say this clearly: "Orders received after 16:00 ET get the next day's price", and show the dealing date on the confirmation. Say ApexWealth wanted taps at 15:57 to count. Then the app would need to be the fund's agent, with a receipt time on the device that shows any tampering.

That is a legal and audit decision, not a small design change.

</details>

> **Try this yourself:** write a property test for your dealing calendar. For every minute of a year in New York time, check two things. An order at 15:59:59 gets the same day. An order at 16:00:00 gets the next dealing day. Include daylight-saving changes and market holidays. The UTC bug above would fail on the first Thursday.

### Swing pricing and dilution

**In plain English:** when a lot of money leaves or arrives, the fund has to trade, and trading costs money. Swing pricing makes the people who cause the trades pay that cost, not everyone else.

**The everyday example:** friends share a taxi home from a wedding. If one asks for a 20-minute detour, it is fair that they pay for the extra miles, not the others. The taxi meter is exact.

But the fund's trading cost is an **estimate** set in advance. On a bad market day the real cost can be several times bigger.

When a big investor leaves a fund, the fund must sell securities to pay them. Selling costs money: the bid-ask spread (gap between buying and selling price), commissions, taxes and market impact (your own sale pushing the price).

Without protection, the fund pays these costs. That means **the investors who stayed** pay. This is called **dilution**.

**Swing pricing** moves the NAV a little in the direction of the day's net flow (money in minus money out). So the people causing the trading pay for it:

- On a day of large **net redemptions** (more money out), the NAV moves **down** by a swing factor. Sellers get slightly less.
- On a day of large **net subscriptions** (more money in), the NAV moves **up**. New investors pay slightly more, which covers the cost of buying.
- Below a **swing threshold** (a size limit), the NAV is not changed ("partial swing"). Changing it every day is "full swing".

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

*The swing decision is part of the NAV run and goes into the same audit record. A pricing committee reviews the factors. Engineers do not tune them.*

> **Boundary check:** partial swing protects remaining investors only above the threshold. Below it, they still pay the cost. A large investor who knows the threshold can split a withdrawal over days to stay under it. For example, 1.6 million dollars on one day is 3.74% of this fund. Half of it on each of two days is only 1.87%. Swing pricing also does not help when the fund cannot sell at all. That is a liquidity problem, handled with tools such as redemption gates (limits on withdrawals) where the rules allow.

**Edge cases and exceptions:**

- **Flows in both directions.** $5,000,000 in and $4,600,000 out is a net $400,000. Only the net flow drives the swing, because the fund can match much of the buying and selling itself.
- **Orders that arrive after the swing decision.** Late but valid orders from a middle firm can change the net flow after the NAV moved. Decide the swing from the frozen order list only. Treat large late changes as a possible NAV error.
- **Fund of funds.** If the Apex fund invests in another fund that swings, it pays that fund's swing too. Do not count it again in your own factor.

> **Mini-challenge:** the next Tuesday, net redemptions are $800,000. Using the same policy (2.00% threshold, 0.30% factor), what NAV is published, and who pays the trading cost?

<details><summary>Answer</summary>

$800,000 is 1.87% of $42,800,000, below the threshold, so the **unswung** $10.7000 is published. The investors who stayed pay the estimated $2,400 of trading cost (0.30% × $800,000). That is the trade-off of partial swing: a price that moves less, but a small dilution on normal days.

</details>

Two warnings.

- The swung price goes into reported **performance**, which adds noise that firms usually mention.
- Rules differ a lot. Swing pricing is common for European and UK funds. The SEC (US regulator) has allowed it for some US open-end funds, but few use it. SEBI has a framework for some Indian debt schemes.

Other options include dual pricing (separate buy and sell prices), anti-dilution levies (extra charges) and redemption fees. Check the current rules for your fund's home country.

### NAV errors: thresholds and remediation

**In plain English:** when a published price turns out to be wrong, you work out who gained and lost because of it. If the error was big enough, you put them right.

**The everyday example:** a restaurant finds that last night's till added 6% to every bill. Customers who paid are owed money back. Customers who only booked a table are owed nothing. A threshold is the restaurant saying "we'll refund anything over a few pence, and fix the till either way".

A NAV will sometimes be wrong. What matters is what you do next. Most fund policies, and many regulators, set a **materiality threshold** (the size at which an error counts).

- Below it, you correct the books from now on.
- At or above it, you must also **compensate** investors who traded at the wrong price. You usually report the error to the fund's board, trustee or depositary (the bodies that watch over the fund), and sometimes the regulator.

Thresholds of about **0.5% for share funds** are common, with lower ones for bond and money market funds. The numbers vary by country and fund. These ones are illustrative, so check your fund's policy and the current rules.

| Fund type (illustrative policy) | Threshold |
|---|---|
| Equity and balanced | 0.50% |
| Bond | 0.25% |
| Money market | 0.10% or lower |

Apex's error was 0.56%, above its 0.50% threshold. Here is the fix (remediation) for Thursday's trades:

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

*A NAV error is a regulated incident with a known shape. Write the runbook (step-by-step guide) before you need it.*

> **Boundary check:** below the threshold does not mean "fine". It means the policy does not require compensation. The books are still corrected and the cause still fixed. Above it, you compensate the people harmed, even if they have closed their accounts. So remediation needs the original trade records and the customers' payment details, not only today's balances.

One small but important point. The fee error grew by about $880 a day for 30 days. On day 91 it was 0.002%.

On day 120, on its own, it was 0.06%. Each of those NAVs was wrong, but each was below the threshold. So policy required correcting the books and the cause, not paying compensation.

That is why thresholds need a second control: **a daily check that would have caught the error on day 91**, when it was cheap.

**Edge cases and exceptions:**

- **Errors over many days.** Each day's NAV is compared with the threshold on its own. Thirty days under the threshold do not add up to one serious error. But the policy may require a review of the total; check it.
- **Errors in units, not assets.** A missed purchase in the units outstanding makes the NAV wrong too. The new calculation must replay the orders as well as the valuation.
- **Very small payments.** Many policies do not pay amounts below a small minimum per investor, but still give that money to the fund. The minimum is policy, not code.
- **Errors that change direction.** A NAV first too high, then too low after a wrong fix, creates two sets of winners and losers. Replace it, calculate again from frozen inputs, and pay once from the final numbers.

> **Mini-challenge:** say the FX rate had been right, and the missing fee accrual stayed unnoticed for nine months instead of one. Would the fund have crossed the 0.50% threshold?

<details><summary>Answer</summary>

Yes, near the end. At about $879.45 a day, 270 days is $237,451.50, or 0.55% of $42.8M. The error would have passed 0.50% after about 244 days (0.50% of $42.8M is $214,000).

From then on, every dealing day would need compensation. A silent daily accrual failure is a cheap bug on day 1 and a regulated incident by month 8.

</details>

### TWR vs MWR: the +12% and the +7%

Two questions, two measures:

**In plain English:** one number grades the fund manager. The other tells you what happened to your own money. They differ when you add or take out money at good or bad moments.

**The everyday example:** a train from Mumbai to Pune. The train's average speed is the manager's skill. It is the same whoever is on board.

Your own average speed depends on where you got on. Get on for the fast part after the ghats (mountain section), and you average more than the train did over the whole trip. Get on for the slow climb up the ghats, and you average less.

Passengers do not slow a train. But big money moving in or out of a fund can affect it, through trading costs (see swing pricing above).

- **"How good is the manager?"** The manager does not control when you add or take out money, so the measure must ignore it. That is the **time-weighted return (TWR)**.
- **"How did my money do?"** Your timing is part of your experience. That is the **money-weighted return (MWR)**, usually calculated as an **internal rate of return (IRR)**.

**The fund's view, TWR.** Split the period at every money movement in or out. Calculate each part's return, and multiply them together (chain them):

| Sub-period | Start NAV per unit | End NAV per unit | Return |
|---|---|---|---|
| Day 0 to day 60 | $10.00 | $9.50 | −5.00% |
| Day 60 to day 120 | $9.50 | $10.70 | +12.63% |
| **Chained** | | | (0.95 × 1.126316) − 1 = **+7.00%** |

For a fund, the NAV per unit already does this work: $10.70 / $10.00 − 1 = 7.00%. That is why the factsheet shows the TWR.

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

- The **simple return** is wrong, because it treats the $7,600 as if it had been invested for all 120 days.
- **Modified Dietz** counts each payment by the part of the period it was invested (here, half).
- The **IRR** is the exact rate that makes money in and money out balance.

The last two say "about 12%". The customer really did earn about 12% on their money, because they added more just before the good half. The **fund** really did return 7%.

> **Aha!** TWR answers a question about the manager. MWR answers a question about the investor. Neither is "the real return". The crisis was a labelling failure, not a calculation failure. The app now shows "Your money-weighted return" with a one-line explanation, and the fund's TWR beside it, labelled "Fund return".

One more trap: **annualising** (turning a return into a yearly rate). The XIRR function returns a yearly rate. For 120 days, that yearly rate is **41.6%**: the 12.12% compounded over a year.

Showing "+41.6%" for four months would be silly, and GIPS says not to annualise periods shorter than a year. Show the period figure for short periods.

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

*Two labelled answers and one rule about yearly rates, applied the same way on every screen.*

> **Boundary check:** TWR needs a valuation at every money movement in or out. A daily-priced fund has this for free; a privately held portfolio may not. Modified Dietz is a fair estimate only when movements are small compared with the portfolio. A movement that doubles the account halfway can put it a percentage point or more away from the true IRR. An IRR may also have no answer, or more than one, when money changes direction more than once.

**Edge cases and exceptions:**

- **No money movements.** A customer who invested once and never touched it has TWR equal to MWR. If your system shows two different numbers, it has a bug.
- **An account that starts at zero.** The first part's return cannot be calculated until money arrives. Start the TWR chain at the first payment, not when the account opened.
- **Fees.** Show both returns **net** of fees (after fees) in the app, and say so. The factsheet may show gross (before fees) and net. Mixing them across screens creates the +12% vs +7% problem again with new numbers.

> **Mini-challenge:** a second customer invested $10,000 on day 0 and **took out** $4,750 on day 60 (500 units at $9.50). What are their TWR and their period MWR, roughly? Which is higher, and why?
>
> <details><summary>Answer</summary>
>
> TWR is still 7.00%, because the fund did the same thing. They kept 500 units worth $5,350 on day 120. Money in was $10,000. Money out was $4,750 + $5,350 = $10,100, so the gain is $100. Modified Dietz: $100 / ($10,000 − $4,750 × 0.5) = $100 / $7,625 = about 1.3%. Their MWR is far **below** the TWR, because they took money out at the low, just before the good half.
>
> </details>

### GIPS in outline

**In plain English:** GIPS is a voluntary rulebook. It stops investment firms from showing only their best results to win new clients.

**The everyday example:** a cricket club that advertises its batting record must show every innings, not only the big scores. It must group them fairly: short matches with short matches, long with long. But GIPS is a choice.

A firm that does not claim it follows GIPS is not bound by it, though advertising rules may still catch picking only the best.

The **Global Investment Performance Standards (GIPS)**, run by CFA Institute, are a voluntary standard for how investment firms **show** performance to possible clients. They exist because firms used to show their best accounts and quietly drop their worst.

GIPS makes a firm group all the portfolios it manages with its own judgement (discretionary) into **composites** by strategy, and show them the same way.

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

*GIPS controls what a firm shows to possible clients. It does not control the personal return a customer sees in their own app. So showing MWR there is fine.*

The rules that affect your systems most:

| GIPS idea | What it means for your code |
|---|---|
| TWR required for composites and pooled funds | Store daily valuations and money movements so returns can be chain-linked |
| MWR only if the firm controls external cash flows and the fund is closed-end, fixed-life, fixed-commitment or significantly illiquid (hard to sell) | An open-ended retail fund like Apex's shows TWR |
| Valuation around external cash flows tightened in the 2020 edition | Value portfolios on the day of each money movement; daily valuation does this automatically (check the standard for the exact wording) |
| Gross and net of fees | Keep fee accruals as separate ledger lines so you can calculate both |

"It's one number on a screen," a product manager says. "Why does it need a version?"

"Because one day somebody asks me how we got it," Rekha says.

So **returns are a controlled calculation with inputs, versions and an audit trail**, not a small screen element.

> **Boundary check:** GIPS controls how a firm shows composite and pooled-fund performance to possible clients. It does not decide tax or regulatory reports for single accounts. A claim to follow it covers the whole firm: one team cannot comply while another does not.

**Edge cases and exceptions:**

- **Closed accounts stay in history.** A portfolio that leaves a composite keeps its past returns in the composite. Deleting it to make the record look better is exactly what the standard forbids. Your returns store must keep closed portfolios.
- **Restated returns.** A NAV error correction changes past returns. Store each published return with its version and the inputs it used. Then you can show what was published and why it changed.

> **Mini-challenge:** marketing wants a banner: "Our robo portfolios returned up to +18% this year." The +18% is the single best customer account. What is wrong, and what would you show instead?

<details><summary>Answer</summary>

"Up to" the best account is cherry-picking (choosing only the best). It is the best MWR out of thousands, caused by that customer's timing. For possible clients, show the composite's TWR for the strategy, after fees, with the benchmark and the period.

If ApexWealth claims GIPS compliance, the banner would also break the standard. Advertising rules may catch it anyway (check the current rules with compliance).

</details>

### Benchmarks and tracking error

**In plain English:** a benchmark is the cheap alternative you compare with. Tracking error measures how differently the fund behaves from it, week to week.

**The everyday example:** a marathon runner with a pacer (a runner who keeps a set speed). Active return is how far ahead of the pacer you finish. Tracking error is how much the gap changes along the way.

A steady 20 metres is low tracking error. Swinging from 200 metres ahead to 100 behind is high, even if you finish level. A pacer keeps one speed.

But a benchmark has its own rules (rebalancing, dividends, FX timing) that the fund must copy before the gap means anything.

A **benchmark** answers "what if you had just bought the market?". The Apex Balanced Growth Fund uses a mix, rebalanced (reset to these shares) monthly. It is **45% S&P 500, 20% NIFTY 50 (in USD) and 35% a broad US investment-grade bond index** (illustrative).

The fund's return minus the benchmark's return is the **active return**. How much that difference moves around is the **tracking error**: the standard deviation (typical spread) of active returns, annualised.

Eight weeks after the crisis, Nisha, the quant (maths specialist) and risk analyst, put this in the monthly report:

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

Nisha's note under the table mattered more than the table. It said: "Eight weeks is far too short to judge skill; an information ratio near 3 over eight weeks is noise." (The information ratio is active return divided by tracking error.) Tracking error is a **risk** measure.

[Chapter 6](#fin-rebalancing-risk) builds the others: volatility, beta, Sharpe, drawdown and VaR.

> **Watch out!** Calculate a benchmark the same way as the fund: same currency conversion time, same rebalancing rule, same dividend treatment. Suppose you compare a fund struck at 16:00 ET with an index converted at a London rate. The "active return" you get is really just a clock difference.

> **Boundary check:** tracking error looks backwards. It assumes past movement describes the future. It treats a +0.30% week and a −0.30% week as equally "risky". It needs a long history: turning eight weeks into a yearly figure multiplies noise by √52. Read it as a description, not a forecast.

**Edge cases and exceptions:**

- **Price index vs total return index.** A benchmark without dividends makes a dividend-paying fund look 1–2% a year better than it is. Use the total return version, after the same withholding taxes the fund pays.
- **Missing or holiday weeks.** If NIFTY 50 is closed for a holiday week, the mixed benchmark still moves through its US parts. Calculate both series on the same calendar. Otherwise part of the active return is only a holiday effect.
- **Benchmark changes.** When a fund changes benchmark, join the old and new histories at the change date and say so. Never recalculate the old period with the new index.

> **Mini-challenge:** in another eight weeks, the fund beats the benchmark by exactly +0.10% every week. What are the tracking error and information ratio, and should Nisha be impressed?

<details><summary>Answer</summary>

Tracking error is 0%, because the active return never changes. So the information ratio cannot be calculated (division by zero). Be suspicious, not impressed.

A perfectly steady win usually means something constant, such as a fee, dividend or FX timing difference, is counted on one side only. Check that the benchmark is calculated like the fund before you believe it.

</details>

## Boundaries, compliance and anti-patterns

On that Thursday in month 5, rules 1, 2 and 4 of this list were missing.

> [!IMPORTANT]
> Every input to a NAV must belong to the same valuation point. If one doesn't, the run must stop.

### Hard domain rules

The NAV, lot and performance systems must enforce these rules in code, not only in a wiki page.

1. **One valuation point per NAV, and every input carries it.** Prices, FX, accruals, corporate actions and orders all belong to a named valuation run. An input from another moment is rejected. It is not "used as best available" without a clear, logged, approved override.
2. **Fail closed on missing inputs.** A missing price, FX rate or required accrual stops publication. "Zero rows, success" is a failure for any job whose output is required.
3. **Trade-date positions plus receivables and payables.** The NAV uses the economic position. Settled positions are for cash and custodian checks.
4. **The dealing date is set when the order arrives, by the fund's calendar,** in the fund's time zone, with holidays and daylight saving. No later step calculates it again.
5. **Forward pricing, always.** No order is priced at a NAV struck before the order arrived.
6. **Money is `decimal`. Round once, at the end.** Lines keep full precision; fund totals round to cents; NAV per unit rounds once with the documented rule and places.
7. **Published NAVs are append-only.** A correction is a new record that replaces the old one, with a reason, not an UPDATE.
8. **Lots keep cost exactly.** A partial sale splits a lot. The sold part plus the remaining part equals the original cost to the cent, and the remaining part keeps its purchase date.
9. **Lot instructions are recorded at trade time.** A specific identification chosen after the trade does not count.
10. **Lots match positions every day.** For every account and instrument, the open lot quantities add up to the position.
11. **Two named return measures.** TWR for the fund and marketing; MWR for "your return". Never the word "return" alone.
12. **Tax values are settings with a start date,** owned by the tax team, not fixed values owned by engineers.

### When to use which architecture

"We have one fund," Rajesh says. "Why do two firms do the same sum every evening?"

"Because on that Friday, every job on our side was green," Seema says. "The second sum found the mistake."

"Then why did the wrong price go out at all?"

"It came after we had published," you say. "Next time it comes before."

| Decision | Option A | Option B | Choose A when | Choose B when |
|---|---|---|---|---|
| Who strikes the NAV | In-house fund accounting | Outsourced fund administrator | You run many funds, need intraday views, and can staff a controls team | You have one or two funds; you still need a **shadow NAV** in-house to check them |
| Shadow NAV timing | Before publication, as a gate | After publication, as detection | Always, if the administrator can deliver in time | Only as a stopgap while you fix timing |
| NAV calculation style | Scheduled batch per valuation point | Streaming, continuously updated | The official NAV: a deterministic, replayable batch over frozen inputs | Intraday indicative values for dashboards, never for dealing |
| Lot store | Relational tables with relief rows | Event-sourced lot events | Most firms: a lot table plus an append-only relief table is clear and queryable | You need to replay lot history under a changed method or corrected trade; see [event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) |

### Regulatory and risk boundaries

This is an outline, not legal advice. Check the current rules for every country you work in.

| Area | What applies | What it means for the system |
|---|---|---|
| Forward pricing, US | The Investment Company Act's forward-pricing rule for mutual funds (Rule 22c-1); late trading is banned | Apply the cut-off when the order arrives. Order timestamps are evidence and must show any tampering. |
| UCITS NAV publication | UCITS (EU funds) publish buy and sell prices each time units are dealt, and at least twice a month (authorities may allow monthly); valuation rules come from national law or fund rules | Publication is a regulated output; keep what was published, when and where |
| India mutual fund cut-offs | Purchases get the NAV of the day funds are realised before the cut-off (3:00 p.m.; 1:30 p.m. for liquid and overnight); redemptions cut off at 3:00 p.m.; SEBI (Mutual Funds) Regulations, 2026 apply from 1 April 2026 | Track when the money is credited, not when the button was pressed; check whether 2026 changes moved the times |
| NAV error policy | Error limits and compensation rules set by fund policy and, in many places, by the regulator or depositary | Recalculation, effect per transaction and compensation must be automatic and auditable |
| Performance presentation | GIPS (voluntary, for firms that claim it); advertising rules for investment advisers in the US and financial promotion rules in the UK | Returns engine versioned and repeatable; every published figure traceable to its inputs |
| Cost-basis reporting | Brokers report cost basis to tax authorities and customers in several countries, for example the US | Lot data is a regulated record; method choices and lot instructions need audit trails |
| Record keeping | Record-keeping rules for broker-dealers and advisers, for example SEC 17a-4(f) for electronic records | Store published NAVs, order records and lot sales in WORM storage. Azure immutable Blob Storage has an external assessment for SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d), and the policy must be **locked** |

> **Mini-challenge:** a product manager asks to use the live intraday (during the day) NAV on the dashboard for dealing, "because it's more up to date". Which hard domain rules does that break?

<details><summary>Answer</summary>

- Rule 1: one valuation point per NAV. A live value mixes moments on purpose.
- Rule 2: it cannot fail closed on a missing input, because it never stops.
- Rule 5: forward pricing. The customer would see the price before trading at it.

Live estimates are fine as information, if clearly labelled. Dealing stays on the frozen, checked, once-a-day NAV.

</details>

**Bad patterns to name in design reviews:**

- "latest available" inputs (a hidden time mismatch);
- the job that reports success but does nothing;
- UTC dates for dealing decisions;
- UPDATE on a published NAV;
- treating lots as just a cache (copy) of positions;
- returns calculated in the screen code.

## Data model and state machine

Two state machines keep watch here. One controls the daily valuation run, and one controls a customer's order.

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

*`VALUATION_RUN` is the backbone: every input and every NAV belongs to one run. So "which FX rate went into Thursday's NAV?" is one join.*

**In plain English:** each NAV row points to the run that made it, and each run points to the exact inputs it froze. Nothing is overwritten, so yesterday's answer can still be explained.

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

Azure SQL ledger tables have two kinds: **updatable** (UPDATE and DELETE allowed, history kept) and **append-only** (INSERT only). Their digests can be stored automatically in immutable Blob Storage or Azure confidential ledger, and the check fails if anything was changed.

The exact table-creation options are an outline only; check the current docs. For ledger design in general, and why balances are calculated rather than stored, see [Chapter 2](#fin-ledger).

### Ledger entries around a NAV

| Event | Debit | Credit | Amount |
|---|---|---|---|
| Daily management fee accrual | Management fee expense | Management fee payable | $879.45 |
| Bond interest accrual, four notes | Interest receivable | Interest income | $1,111.11 |
| Subscription accepted for Thursday, 1,000 units at $10.70 | Subscription receivable | Capital: units issued | $10,700.00 |
| Subscription cash settles | Cash | Subscription receivable | $10,700.00 |
| Redemption accepted, 50,000 units at $10.70 | Capital: units redeemed | Redemptions payable | $535,000.00 |
| NAV error compensation to the fund | Receivable from manager | Capital: compensation | $2,990.00 |

Each entry carries the valuation run id. So adding up the entries for a run gives that run's net assets.

> **Mini-challenge:** after the crisis, the corrected Thursday NAV of $10.7000 is published. Which rows are written, and which existing rows are changed?

<details><summary>Answer</summary>

Written:

- a new `NAV_RECORD` with `nav_per_unit` 10.7000, `supersedes_nav_id` pointing to the 10.7598 row, and a reason;
- new FX and accrual input rows on a new run for the same valuation point;
- correcting ledger entries for the subscribers, redeemers and late orders.

Changed: nothing. The 10.7598 row stays exactly as published, because it **was** published and used for trades. The ledger table's append-only setting enforces "nothing changes", so it is not just a promise.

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

*You cannot go from `CollectingInputs` straight to `Calculated`. "Latest available" no longer has any path through the machine.*

**Edge cases and exceptions:**

- **Blocked at 17:55.** The run is stopped five minutes before the 18:00 promise. The choice is publish late or publish wrong. Fail closed means late. Tell the platforms the NAV is delayed, keep dealing frozen at the cut-off, and record that you missed the publishing target. A late NAV needs an apology; a wrong one needs compensation.
- **An override is still a state change.** Moving from `Blocked` back to `CollectingInputs` with an approved other source records who approved it, which source and why. If overrides happen every day, the policy is wrong (see the war story below).

The code enforces these rules for moving between states:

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

*The `AwaitingFunds` loop is the India rule written out: a purchase takes the NAV of the day its money arrives before the cut-off.*

## C# and Azure implementation

Four pieces of code do the work: they pick the dealing date, match tax lots, calculate the NAV and measure returns.

### The shape on Azure

The NAV is a **batch job over frozen inputs**, started by the clock and stopped by checks. Prices and FX arrive as events. Orders arrive as commands. The NAV run is a job that reads only what was frozen for its valuation point.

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

*Event Hubs (Azure's event stream service) carries prices and FX. Service Bus carries orders and removes duplicates. Azure SQL Database holds frozen inputs, and append-only ledger tables for NAVs and lot sales, with digests in immutable Blob Storage or Azure confidential ledger. Every service signs in with a managed identity.*

Choices, and why:

| Concern | Choice | Why |
|---|---|---|
| Price and FX stream | Event Hubs, partitioned by instrument or currency | Ordered within a partition; consumer groups let the NAV job and the risk engine read independently; Capture archives raw ticks |
| Dealing orders | Service Bus with duplicate detection on the idempotency key | Duplicate detection works on the send side within a window (10 minutes by default, up to 7 days); consumers still deduplicate, see [the rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) |
| Frozen inputs, NAV, lots | Azure SQL Database with ledger tables | Relational joins for "which inputs made this NAV"; append-only ledger tables for published NAVs and reliefs |
| Publishing a NAV to platforms | Transactional outbox from the same database | The NAV row and the "NAV published" message commit together, see [the insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) |
| Evidence | Immutable Blob Storage with a **locked** time-based policy; digests to Azure confidential ledger | WORM retention for regulators; tamper evidence for auditors |
| Identity and secrets | Managed identities; Key Vault only for vendor API keys | See [Chapter 4 of the Security track](#sec-managed-identity) |

> **Why Event Hubs for prices, and not Service Bus?** Prices come all day, and two readers need them: the NAV job and the risk engine. In Event Hubs, both read the same stored event. In a Service Bus topic, each subscription gets its own copy, and each message costs several operations. A dealing order is different: it has its own result, so it stays on Service Bus. **I'd change when** there are only a few prices a day. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

Exact resource properties, SKUs and API versions are shape only; check the current docs.

### 1. The dealing calendar: decide the dealing date once

The fix for the UTC bug is twenty lines. Store the moment in UTC. Decide the business date in the fund's time zone.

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

Why not worry about the server clock ordering two orders a millisecond apart? You do not need to. Dealing is by date, not by order of arrival.

A few milliseconds of clock difference cannot move an order across a cut-off unless it arrives right at the edge. Then the receipt time from one trusted clock decides (see [clocks](#sd-coordination/h-clocks)).

- A Thursday order at 20:25 UTC is 16:25 New York daylight time, so it maps to Friday.
- One at 19:59:59 UTC maps to Thursday.
- A Friday order after the cut-off maps to Monday.

The calendar's holiday list comes from the security master's market calendars, not from a list written into the code.

**Edge cases and exceptions:**

- **Early-close days.** The class uses one `cutOff` for every date. When the prospectus moves the cut-off earlier, it needs a cut-off for each date from the calendar too. Otherwise orders at 14:00 on a 13:00 day get the wrong date.
- **Time zone names.** Use the IANA ID `America/New_York`. .NET 6 and later understand IANA IDs on Linux and recent Windows. Check that your container image includes time zone data, or `FindSystemTimeZoneById` fails at start-up.
- **Holiday lists that end.** A calendar loaded only until 31 December treats every day of next year as a dealing day, without any warning. Alert when fewer than, say, 90 days of calendar are left (illustrative).

### 2. The lot-matching engine

Unchangeable records, a fixed order, splitting lots while keeping cost exact, and safety against repeats using the disposal (sale) id.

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

Running the HGRIDE example through it gives exactly the tables above:

- FIFO: +$860 then −$60, leaving basis $1,600;
- LIFO: +$510 then +$90, basis $1,400;
- highest cost first: +$420 then +$180, basis $1,400;
- average cost: +$672 then +$96, basis $1,568.

Running `S2` a second time does nothing.

> **Mini-challenge:** a lot of 3 shares cost $100.00. The customer sells 1 share, then another 1, then the last 1. What cost does each sale relieve under this engine?

<details><summary>Answer</summary>

$33.33, then $33.34, then $33.33.

- The first sale takes round(100.00 × 1 / 3) = $33.33, leaving 2 shares at $66.67.
- The second takes round(66.67 × 1 / 2) = round(33.335) = $33.34 with banker's rounding (to even), leaving 1 share at $33.33.
- The third is a whole lot, so it takes exactly the remaining $33.33.

Total: $100.00 to the cent. The rounding rule decides where the odd cent goes, never whether it survives.

</details>

Notes for real systems:

- US average cost still tracks holding periods lot by lot, so keep the original lots next to the pool.
- UK matching looks *forward* 30 days, so a UK gain is temporary until that period ends.
- US wash-sale rules add a disallowed loss to the cost of the replacement lot ([Chapter 6](#fin-rebalancing-risk)).
- Corporate actions change lots: a 10-for-1 split multiplies quantity by 10 and keeps cost and dates ([Chapter 4](#fin-security-master)). The same nothing-lost test applies.

### 3. The NAV calculator

The calculator is a pure function of frozen inputs. It will not mark a NAV as ready to publish if any input belongs to another moment or a required accrual is missing.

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

Run it twice.

- With the 16:00 rate of 87.00 and both accruals, it returns net assets of $42,800,000.00 and a NAV of $10.7000, ready to publish.
- With the Friday 09:00 rate of 85.70 and no fee accrual, it returns $43,039,118.73 and $10.7598, **not ready to publish**, with two breaks:

```text
FX INR snapshot 2026-05-29T09:00:00.0000000-04:00
  is outside the fix window
  2026-05-28T16:00:00.0000000-04:00.
Accrual MGMT_FEE missing for 28/05/2026.
```

*The output is wrapped to fit. The valuation Thursday is 28 May 2026. The date format follows the server's country settings, which is one more reason to log dates in ISO format.*

`ErrorFraction(10.7598m, 10.7000m)` is 0.559%, above the 0.50% threshold. In the crisis, those two lines would have stopped the run at `CollectingInputs` at 16:10 on Thursday. It would not have published at 09:40 on Friday.

Design points:

- **divide, don't multiply**, for a rate quoted as rupees per dollar. Store the quote direction with the rate, because a rate used the wrong way round is a common 100% error;
- the **FX tolerance (allowed time difference) is a policy value** (five minutes here), not an engineering choice;
- there are **no silent fallbacks**: if the official rate is missing, a person approves another source and the run records it.

**Edge cases and exceptions:**

- **A required accrual present but zero.** The check accepts a fee row with zero amount. That is how "no rows, success" comes back in a new form. Add a sense check against yesterday's amount.
- **Duplicate FX rows.** `ToDictionary` fails if the run holds two INR rates. That is correct: two rates for one valuation point is a data problem. Do not solve it by taking the first.
- **Rounding rule in policy.** `MidpointRounding.AwayFromZero` matches "half away from zero" in Apex's documents. The default `ToEven` does not. Take the rule from the fund's policy, as the record does, and test the half-way case.

### 4. Returns: TWR, Modified Dietz and IRR

Look at the signs first. Money in is a plus in one record and a minus in the other.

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

Why use `double` inside the IRR calculation? Because a return is a **measurement**, not money: nobody is paid 12.1244770%. Inputs and outputs that are money stay `decimal`.

The solver uses `Math.Pow`, which `decimal` does not have. It uses bisection (halving the range again and again) instead of Newton-Raphson, because bisection cannot run away. When money changes direction more than once, there may be more than one IRR.

The code says so, rather than returning a confident wrong number.

> **Watch out!** `ModifiedDietz` takes deposits as positive (the account's view). `Irr` takes them as negative (the investor's view). Both are standard, and both use `CashFlow`. If you pass the investor-view list to `ModifiedDietz` by mistake, the customer's 12.03% becomes a nonsense figure of about 272%. In real code, give the two views different types, so the compiler catches the swap.

### Production checklist

- [ ] Every input row carries a valuation run id; the NAV job reads only frozen inputs for its run.
- [ ] FX snapshots are checked against the policy rate time with a tolerance; fallbacks need a recorded human approval.
- [ ] Each fund has a list of required accruals; a missing one stops the run.
- [ ] "Zero rows" is treated as failure for every job whose output is required.
- [ ] Dealing dates are set when the order arrives, by a calendar in the fund's time zone, with holidays and daylight saving, and property-tested.
- [ ] Forward pricing is enforced: no order is priced at a NAV struck before it arrived.
- [ ] Published NAVs are in an append-only ledger table; corrections replace, never update.
- [ ] The shadow NAV comparison runs before publication, with a tolerance.
- [ ] Four-eyes approval: the preparer and approver are different people.
- [ ] Swing decisions (threshold, factor, direction, approver) are stored with the NAV.
- [ ] A NAV error runbook exists: calculate again, measure, compensate, notify, find the root cause, with each fund's threshold in settings.
- [ ] Lots split on partial sales, keep cost exact to the cent, keep purchase dates, and are safe against repeats by disposal id.
- [ ] Lot instructions for specific identification are recorded at trade time.
- [ ] Lots match positions every day; breaks alert operations.
- [ ] A versioned service calculates returns; the app shows "your money-weighted return" and "fund time-weighted return", each with a one-line explanation.
- [ ] Short-period returns are never annualised in customer or marketing screens.
- [ ] Published NAVs, order records and lot sales are kept in locked WORM storage.
- [ ] Alerts fire on run time, input arrival times and blocked runs before the 18:00 deadline. Dashboards and alerts are covered in the [Observability and SRE track](#sre-story).

## War stories

After each story, ask which check would have caught it one day earlier.

> **War story:** *The rate that arrived at 16:00:04.* After the crisis, the FX tolerance was set to zero seconds. The next day the vendor's 16:00 rate arrived stamped 16:00:04, and the run stopped. Seema approved an override, then another. By Friday overrides were normal, which is worse than no control. **Lesson:** a tolerance is a policy value agreed with the valuation committee. Five minutes, written in the policy, ended the overrides.

> **War story:** *The lot that sold twice.* Before the repeat guard existed, a sister system retried after a database timeout and applied the same partial sale twice. The position was still right, because positions came from trades. But the lots now showed 60 fewer shares, and a gain appeared on two tax statements. The daily lots-vs-positions check found it the next morning. **Lesson:** every money write needs an idempotency key. The database uniqueness rule on `(disposal_id, lot_id)` is the last defence when the application forgets.

> **War story:** *A public example of timing abuse.* In 2003, US regulators found widespread abuse in mutual funds: **late trading** and **market timing** (rapid in-and-out trading on old prices). Some middle firms had placed orders after the 16:00 cut-off at that day's price. Some funds had foreign securities with old prices. They had let favoured clients trade quickly in and out of them. The enforcement actions led to tighter rules on order receipt times. They also led to wider use of **fair value pricing** for foreign holdings (see the SEC's materials on late trading and market timing). **Lesson:** a cut-off is not a convenience. It is the line between a fair fund and money moving to whoever sees the news first. The timestamp on every order is evidence.

## Interview corner

Practise explaining NAV and returns in your own words. Then compare with the answers here.

**Q1. Walk me through how a fund's NAV per unit is calculated, and where it goes wrong.**

At the valuation point, value holdings at the day's official close. Convert at the FX rate for the same moment. Add receivables and earned income. Subtract debts, including accrued fees. Divide by units, including today's orders.

It goes wrong when inputs come from different moments, accruals silently stop, position views are mixed, or rounding happens on each line. I tag every input with the valuation run and stop the run if any input does not belong to it. More in [Interview bank · Tier 1](#fin-interview-tier1).

**Q2. A customer's app says +12% and the factsheet says +7% for the same fund and period. Which is right?**

Both. The factsheet shows the **time-weighted return**. It multiplies the part returns together and removes the effect of the investor's deposits, so it measures the manager. The app shows the customer's **money-weighted return**: their IRR, which includes their timing.

A customer invested $10,000 at launch and added $7,600 at the low on day 60. They earned about 12% on their money, while the fund returned 7%. The fix is labels, not maths: "fund return" and "your return", each explained. GIPS requires TWR for composites and pooled funds.

**Q3. Design the lot-relief engine for a robo-advisor operating in the US and the UK.**

- Lots are unchangeable purchase records.
- Sales add new rows that link part of a lot to part of a sale. The rest stays on the open part, so cost is exact to the cent.
- The method is a setting per account and country. US: specific identification at trade time, with FIFO as default. UK: same day, then 30 days forward, then the section 104 pool, with gains temporary for 30 days.
- Sales are idempotent by id, and lots match positions every day.
- A property test checks that realised plus unrealised is the same under every method.

This is a popular Tier 2 question; see [Interview bank · Tier 2](#fin-interview-tier2).

**Q4. A NAV was published 0.56% too high. What happens next?**

Freeze dealing if it is open. Calculate the affected NAVs again. Compare the error with the fund's error threshold (often about 0.5% for share funds; check the policy and rules).

Above it:

- work out the effect on each transaction;
- give buyers the extra units they should have received;
- repay the fund for overpaid sales, rather than asking customers for money back;
- tell the board, trustee or depositary and regulator as required;
- fix the root cause.

Publish the correction as a new NAV record that replaces the old one. Below the threshold: correct from now on and record why.

"And an investor who has closed the account since then?" Prakash asks next.

"They get their money too," you say. "That's why we keep the original trade records, and not only today's balances."

## Check your understanding

1. **Recall:** what four kinds of input must all belong to the same valuation point for a NAV to be valid?

<details><summary>Answer</summary>

Prices, FX rates, accruals (and corporate actions applied to holdings), and the orders that set units outstanding. Any one from another moment turns the single photo into a mix of pieces.

</details>

2. **What happens if** a customer's order reaches the dealing API at 16:00:00.000 ET exactly?

<details><summary>Answer</summary>

It gets the next dealing day's NAV. The rule is "before the cut-off", and 16:00:00.000 is not before 16:00. Put this edge case in a property test so nobody "fixes" it to `<=`.

</details>

3. **Which would you choose:** the administrator can send its shadow NAV at 17:30, or at 09:00 the next day for half the fee. The NAV is published at 18:00.

<details><summary>Answer</summary>

17:30. A shadow NAV that arrives after publication can only find an error customers have already traded on. One that arrives before can stop it. The crisis was the 09:00 option in real life.

</details>

4. **What happens if** the lot engine relieves 120 shares from the right lots but rounds the remaining piece's cost independently?

<details><summary>Answer</summary>

Cost is lost a cent at a time. Over thousands of partial sales, realised plus unrealised no longer equals the lifetime gain, and the property test fails. The remaining part must be "total minus sold", never its own rounded number.

</details>

5. **Recall:** why can both +7% and +12% be honest for the same fund and period?

<details><summary>Answer</summary>

+7% is the time-weighted return, which removes the effect of the investor's payments and grades the manager. +12% is that customer's money-weighted return, which includes their well-timed top-up at the low. Different questions, different answers.

</details>

6. **Which would you choose:** a 0.30% swing factor on a 2% threshold, or no swing pricing and a redemption fee?

<details><summary>Answer</summary>

It depends on the fund's home country rules and documents, so the board decides. Engineering's job is to record either choice for each dealing day, with its inputs and approver. A redemption fee is visible and charged only to sellers. Swing pricing is automatic but adds noise to the published NAV and performance.

</details>

## Key takeaways

1. **A NAV is one photo.** Every input must belong to the same valuation point; the run stops on anything else.
2. **Fail closed.** Missing prices, FX or required accruals stop publication; "zero rows, success" is a failure.
3. **Forward pricing is a legal promise.** Set the dealing date when the order arrives, in the fund's time zone. Never price an order at a NAV struck before it arrived.
4. **Lots keep cost exactly.** Split partial lots, keep purchase dates, record lot instructions at trade time, and match lots to positions daily. Every method gives the same lifetime gain; only the timing differs.
5. **Swing pricing and error fixing protect the investors who stay.** Both are policies with thresholds, approvals and audit trails.
6. **TWR measures the manager; MWR measures the investor.** Show both, name both, and do not annualise short periods.
7. **Published numbers are append-only evidence.** Ledger tables, WORM storage and an outbox make "what did we publish, from what inputs?" a simple query, not an investigation.

## Next steps

- [Chapter 6 · Portfolio construction, rebalancing and risk](#fin-rebalancing-risk)
- [Chapter 4 · Asset classes, instruments and security master data](#fin-security-master)

## Sources

- IRS: [Publication 550, Investment Income and Expenses](https://www.irs.gov/publications/p550) (lot identification, FIFO default, average basis, wash sales).
- HMRC Capital Gains Manual: [CG51560](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560), [CG51555](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51555) and [CG51575](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51575); HMRC [HS284 Shares and Capital Gains Tax](https://www.gov.uk/government/publications/shares-and-capital-gains-tax-hs284-self-assessment-helpsheet/hs284-shares-and-capital-gains-tax-2024).
- UCITS Directive 2009/65/EC, [chapter IX, section 2](https://www.legislation.gov.uk/eudr/2009/65/chapter/IX/section/2/adopted) and the [consolidated text on EUR-Lex](https://eur-lex.europa.eu/eli/dir/2009/65/2026-04-16/eng).
- SEBI: [FAQ on mutual funds, including cut-off timings](https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727242783639.pdf); AMFI: [applicable NAV rule from 1 February 2021](https://www.amfiindia.com/Themes/Theme1/downloads/NewRuleonApplicableNAVeffectivefromFebruary12021.pdf).
- CFA Institute: [GIPS Standards for Firms, 2020](https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf) and the [GIPS Standards Handbook for Firms](https://www.gipsstandards.org/wp-content/uploads/2021/04/gips-standards-handbook-firms.pdf).
- SEC: [T+1 settlement FAQ](https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq). Also the Investment Company Act forward-pricing rule (Rule 22c-1). Also the SEC's 2003–2004 materials on late trading and market timing (check the current text on sec.gov).
- Microsoft Learn: [Ledger overview for Azure SQL](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview) and [automatic digest storage](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-how-to-enable-automatic-digest-storage).
- Microsoft Learn: [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview) and [SEC 17a-4 compliance offering](https://learn.microsoft.com/en-us/compliance/regulatory/offering-sec-docs).
- Microsoft Learn: [Azure confidential ledger overview](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview), [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) and [Event Hubs overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about).
- Microsoft Learn: [Floating-point numeric types in C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types) (`decimal` precision and range).
- Books, in general terms: Carl Bacon, *Practical Portfolio Performance Measurement and Attribution*; Larry Harris, *Trading and Exchanges*.
