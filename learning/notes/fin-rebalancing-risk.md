---
title: Chapter 6 · Portfolio construction, rebalancing and risk
track: Finance Domain
date: 2026-12-02
summary: How model portfolios become orders without moving the market, using drift bands, netting, batching with randomised timing and fractional shares, how tax-loss harvesting avoids wash sales, how pre-trade compliance enforces concentration limits, restricted lists and fund rules, and how volatility, beta, Sharpe, Sortino, drawdown, VaR and expected shortfall are calculated and backtested, worked through the 09:30 sell-off at ApexWealth & Trade.
---

A price runs flat across the screen. Then one red bar falls like a cliff, and forty-five minutes later there's almost nothing left to see. What happened in that minute?

After this page, you can bring thousands of accounts back to the mix that they were promised. That's called **rebalancing**. You can also check tax, limits and risk before the first order leaves.

## Learning objectives

After reading this page, you'll be able to:

- Measure drift and choose bands that decide when to trade
- Turn drift into orders, then net and split them across accounts
- Avoid wash sales when you harvest tax losses
- Explain VaR and why you must test it against real results
- Design a rebalance run with pre-trade compliance checks

## In short

A robo-advisor (software that manages investments) promises each customer a **mix**, say 45% US shares, 15% international shares, 35% bonds and 5% cash. Markets move every day, so the real mix **drifts** (moves away) from the promise.

**Rebalancing** means selling what has grown too big and buying what has shrunk, to get back to the mix. It sounds like simple maths. At large scale it also involves how markets react to orders, tax law and risk.

Four ideas carry the chapter:

1. **Rebalance when the mix drifts, not only by date, and never all at once.**
   - Check every account daily against **bands** (allowed ranges), for example 5 percentage points, or 25% of the target, whichever is tighter.
   - Only accounts outside their bands trade.
   - Then **net** buys against sells across accounts (cancel them against each other) and **batch** what is left. Send it in small parts at **random times**, so you do not move the market yourself.
2. **Tax is part of the trade.** In taxable accounts, choose which lots (purchases) to sell. Take losses when they are worth it (harvesting). Block re-buys that would turn a taken loss into a **wash sale**, a loss the tax office does not allow. In the US this is 30 days before or after the sale, across the customer's linked accounts.
3. **Compliance (rule) checks run before the order leaves, against the right total.** Some rules are checked **pre-trade**: limits on one company, banned lists and fund spreading rules (such as the UCITS 5/10/40 rule). The check uses the portfolio **after** the trade and **after** the day's known money movements.
4. **A risk number you have not tested on past data is a guess.** Volatility, beta, Sharpe, Sortino and drawdown describe the past. **VaR** and **expected shortfall** estimate bad days. A **backtest** counts how often real life was worse than the estimate, and tells you if you can trust it.

Key facts to remember:

- **US wash sale rule:** a loss is not allowed if nearly identical securities are bought within **30 days before or after** the sale (a 61-day window). This includes purchases by a husband or wife, or in an IRA (a US retirement account). The blocked loss is added to the cost of the new shares (IRS Publication 550).
- **UK:** sales are matched first with purchases on the same day. Next come purchases in the **next 30 days** (selling and buying back, called "bed and breakfasting"). Last comes the section 104 pool. This order decides which shares you sold; it does not block the loss.
- **UCITS (EU fund rules) spreading rule**, in short: at most 10% of assets in one issuer (company). Also, holdings above 5% may total at most 40%, with some exceptions (check the current rules).
- **Basel traffic light** (a bank rule for testing risk models) for 99% VaR over 250 days. An exception is a day worse than VaR. Up to 4 exceptions is green, 5 to 9 yellow, and 10 or more red. Check the current rules for your regulator.

This chapter is not investment, tax or legal advice. Every tax example is illustrative. Rules differ by country and change often.

> 🔗 **Deep dive:**
>
> - Tax lots, cost basis and lot relief methods are built in [Chapter 5](#fin-portfolio-nav), with the NAV (fund price) that compliance limits are measured against.
> - How an order reaches a market, through an OMS, an EMS and FIX, is [Chapter 7](#fin-trading-anatomy).
> - Pre-trade risk for a trading platform, not a fund, is [Chapter 9](#fin-risk-settlement).

## Words you need

| Word | Simple meaning |
|---|---|
| Model portfolio | The promised mix for a type of customer |
| Sleeve | One part of the mix, such as US shares |
| Drift | How far the real mix has moved from the target |
| Band | How much drift is allowed before trading |
| Rebalance | Trade to get back to the target mix |
| Netting | Cancelling buys against sells before sending |
| Market order | An order to trade now at whatever price is available |
| ETF | A fund that trades on a stock exchange like a share |
| Harvesting | Selling at a loss on purpose to reduce tax |
| Wash sale | A loss not allowed because you bought back too soon |
| Pre-trade | Checked before the order is sent |
| VaR | A loss that should be passed only rarely |
| Expected shortfall | The average loss on the very worst days |
| Backtest | Testing a model against what really happened |
| Volatility | How much returns move up and down |

## The financial crisis

It starts with a chart, and it ends on Friday with a question that nobody can answer.

### Year 2, month 9, Monday 09:30: everyone sells at once

Tuesday, 11:00. Vikram turns his screen towards Anita. It shows a one-minute price chart of LRKUSE for Monday morning. The line is flat. At 09:30 there is one red bar that drops like a cliff. Then the price slowly climbs back over the next forty-five minutes.

"That's not the market," he says. "That's us. We're the cliff."

Anita reads the numbers under the chart twice. The drop cost ApexWealth's own customers about $1.2 million in one minute. And the rebalancer had done exactly what it was told.

By month 9 of year 2, ApexWealth's robo-advisor managed **182,000 accounts** in the US. Anita, head of asset management, owns the model portfolios. The rebalancer was built in the first months of year 2.

It followed a simple rule: **on the first business day of each quarter, when the market opens, bring every account back to its model.**

The last quarter had been strong for US shares. On Monday, the first business day of the new quarter, 141,000 accounts held too much of the **Larkspur Total US Equity ETF (LRKUSE)**. This is a made-up fund that follows the whole US market (every Larkspur fund in this chapter is made up).

At **09:30:00** a scheduler started 141,000 jobs. Each one sent two **market orders** (trade now at any price): sell that account's extra LRKUSE, and buy the bond ETF, **Larkspur Core Bond ETF (LRKBND)**. In the same minute, the regular-deposit job bought LRKUSE for 41,000 other accounts. Nobody had connected the two.

```mermaid
timeline
  title Year 2, month 9, the quarterly rebalance, times in US Eastern
  section Monday morning
    09.30.00 : 141,000 sell orders for LRKUSE leave in 40 seconds
    09.30.00 : 41,000 recurring-deposit buys for LRKUSE leave separately
    09.31 : LRKUSE falls from 90.00 to 88.65, spreads widen
    09.35 : Tax-loss harvesting sells LRKUSE lots at a loss in 23,000 accounts
    10.15 : LRKUSE recovers to 89.95
  section Monday afternoon
    14.00 : Fund rebalancer buys 500,000 dollars of LUMORA
    16.00 : Fund accepts 3,500,000 dollars of redemptions
  section Tuesday
    08.30 : Post-trade compliance flags LUMORA at 10.11 percent of the fund
    11.00 : Vikram shows Anita the LRKUSE one-minute chart
  section Week 2
    Wednesday : First wash-sale complaint from a customer's accountant
    Friday : Prakash asks Nisha for the VaR backtest, there is none
```

*Each order was correct by itself. Together they were 2.8 times the volume that normally trades in LRKUSE in the first five minutes.*

These are the numbers Vikram, head of trading technology, showed:

| Measure | Value |
|---|---|
| LRKUSE average daily volume | 12,000,000 shares |
| Typical volume in the first 5 minutes | 450,000 shares |
| Robo sell orders at 09:30 | 141,000 orders, 1,260,000 shares |
| Robo buy orders at 09:30 (deposits) | 41,000 orders, 310,000 shares |
| Price before the open (arrival price) | $90.00 |
| Average robo sell fill | $89.19 |
| Low | $88.65 (−1.5%) |
| Price at 10:15 | $89.95 |
| **Implementation shortfall on sells** | 1,260,000 × ($90.00 − $89.19) = **$1,020,600** |
| Extra cost buying LRKBND into wide opening spreads | **$186,000** |
| **Total cost to customers** | **$1,206,600** |

```mermaid
pie title Where the 1,206,600 dollars went
  "LRKUSE market impact" : 742000
  "LRKUSE wide opening spread" : 278600
  "LRKBND wide opening spread" : 186000
```

*Most of the cost came from ApexWealth's own orders pushing the price down against its own customers.*

Rekha, head of compliance, saw this as a **best execution** question (did clients get the best reasonable deal?). An investment adviser must look for the best terms reasonably available for its clients' trades. For broker-dealers, FINRA Rule 5310 asks for "reasonable diligence to ascertain the best market". It looks at price, volatility, liquidity (how easy to trade), size and the number of markets checked.

Sending 141,000 market orders into the first minute without thinking about size was hard to defend. ApexWealth paid the estimated $1,206,600 back to the affected accounts.

> **Mini-challenge:** say the rebalancer had netted Monday's deposit buys against the rebalancing sells before sending anything. How many LRKUSE shares would have gone to the market? And is "$1,020,600 × 950/1,260" a fair estimate of the shortfall (lost money)?

<details><summary>Answer</summary>

950,000 shares (1,260,000 sold minus 310,000 bought). Reducing the shortfall in the same proportion gives about $769,500. But that is **too high**.

Market impact (price pushed by your own orders) grows faster than size. So a quarter less volume in the first minute removes more than a quarter of the impact. Netting is the first and cheapest fix. Spreading orders over the day does the rest.

</details>

### Wash sales: the harvest that undid itself

At 09:35, the **tax-loss harvesting** job ran. It sold LRKUSE lots that had been bought at about $96 to $100, before a fall in spring, in 23,000 taxable accounts. This took losses that customers could use to reduce tax on gains.

It is a good idea, but it ran in the same hour that the deposit job was buying LRKUSE.

One customer, step by step:

| Date | Account | Event | Shares | Price | Effect |
|---|---|---|---|---|---|
| Month 4 | Taxable | Bought (lot L7) | 200 | $100.00 | basis $20,000 |
| Month 9, day 1, 09:30 | Taxable | Recurring deposit bought | 50 | $90.40 | new lot L9 |
| Month 9, day 1, 09:35 | Taxable | Harvest sold L7 | 200 | $90.00 | loss $2,000 |
| Month 9, day 10 | IRA | Contribution bought | 30 | $91.00 | new IRA lot |

Under the US rule, the loss is not allowed if you bought nearly identical shares within 30 days before or after the sale. It applies to as many shares as were bought, **including in the customer's IRA**:

| Replacement purchase | Shares | Share of the $2,000 loss disallowed | Where it goes |
|---|---|---|---|
| L9, taxable, 5 minutes **before** the sale | 50 | 50/200 × $2,000 = $500 | Added to L9's basis: 50 × $90.40 + $500 = $5,020, or $100.40 a share |
| IRA purchase, 9 days after | 30 | 30/200 × $2,000 = $300 | Not allowed. It is commonly understood that IRA basis is not increased, so it may be lost for good (check the current rules). |
| **Loss still allowed** | | **$1,200** of the $2,000 | |

Across the 23,000 harvested accounts, wash sales blocked about **$1.87M** of the **$9.2M** in harvested losses. The customers' tax statements had to show the changes. The first complaint came from a customer's accountant. They asked why ApexWealth's "tax-smart" feature had created wash sales by itself.

> **Mini-challenge:** say the one pipeline had existed, and it sent this customer's 09:30 deposit buy to the replacement ETF (LRKLCP) instead of LRKUSE. How much of the $2,000 loss would have been allowed?

<details><summary>Answer</summary>

$1,700. The taxable L9 purchase disappears, so its $500 block disappears too. The IRA payment nine days later still buys LRKUSE, so it still blocks 30/200 × $2,000 = $300.

That stops only if the IRA's buys also go to the replacement. So the wash window must cover the whole household, not one account. With both sent to the replacement, the full $2,000 is allowed.

</details>

### A concentration breach in the fund

The same afternoon, the fund side made its own mistake. The **Apex Balanced Growth Fund**'s prospectus (official document) limits any one issuer to **10% of net assets**. Its rebalancer bought more Lumora Health (LUMORA):

| | Morning view (what the check used) | After the day's redemptions (reality) |
|---|---|---|
| Fund net assets | $50,000,000 | $50,000,000 − $3,500,000 = $46,500,000 |
| LUMORA before the trade | $4,200,000 | $4,200,000 |
| Buy | $500,000 | $500,000 |
| LUMORA after the trade | $4,700,000 | $4,700,000 |
| **LUMORA weight** | **9.40%**: warning only | **10.11%**: breach |

The pre-trade check divided by the morning NAV. By 16:00 the fund had accepted $3,500,000 of redemptions (investors taking money out), known since 11:00. So the real total (denominator) was smaller.

"But the check let it through," Anita says. "We were at 9.40%."

"9.40% of the morning's fund," Rekha says. "By 16:00, that fund didn't exist any more."

The firm's own trade had broken the limit, so Rekha called it an **active breach**, which must be fixed quickly. The fund sold $60,000 of LUMORA on Tuesday to get back to 9.98%.

### The VaR nobody had checked

On Friday, Prakash, the Chief Risk Officer, read the incident reports. He asked a question nobody could answer: "Our risk report says the fund's one-day 99% **value at risk** is $988,550. How many days in the last year did we lose more than that?"

Nisha, the quant (maths specialist) and risk analyst, had built the VaR model in month 2 of year 2. It was parametric (a formula), assumed a normal distribution (bell curve), and measured volatility from a calm year. It had never been **backtested**. She ran the backtest that afternoon:

| Test | Expected exceptions in 250 days | Actual | Verdict |
|---|---|---|---|
| 99% VaR, $988,550 | 2.5 | **11** | Basel traffic light: **red** |
| 95% VaR, $699,125 | 12.5 | **23** | Kupiec test rejects the model |

The model said a loss above $988,550 should happen about once every 100 trading days. It had happened 11 times in 250. Nisha wrote directly to Prakash: "The model assumed calm, normally distributed days. The real year had fatter tails (more extreme days). Nobody, including me, was required to check, so nobody did."

### What the review found

Anita, Vikram, Rekha, Nisha and Prakash met with **you** on the following Monday.

```mermaid
flowchart LR
  Cal["Calendar rebalance<br/>at 09.30 for everyone"] --> Herd["141,000 market orders<br/>in one minute"]
  Dep["Deposit job buying<br/>the same ETF"] --> NoNet["No netting<br/>across jobs"]
  Herd --> Impact["1,206,600 dollars<br/>of trading cost"]
  NoNet --> Impact
  TLH["Harvest job unaware<br/>of other buys"] --> Wash["1.87M of losses<br/>disallowed"]
  Dep --> Wash
  Den["Compliance on the<br/>morning NAV"] --> Breach["LUMORA at 10.11 percent"]
  VaR["Parametric VaR,<br/>never backtested"] --> Blind["11 exceptions<br/>in 250 days"]
  Impact --> Fix["One pipeline: drift, tax,<br/>net, comply, slice, backtest"]
  Wash --> Fix
  Breach --> Fix
  Blind --> Fix
```

*Four jobs, each correct alone, each unable to see the others. The fix is one pipeline that sees every planned trade before any of them leaves.*

You agreed this design goal:

- **one rebalancing pipeline each day that calculates every account's planned trades (rebalance, deposits, withdrawals, harvests) together**;
- it applies tax and compliance rules to the whole picture;
- it nets what it can;
- it sends the rest gradually.

And a risk model that is tested every day against what really happened.

## How the business actually works

Follow one account with $108,000 on this path. It's 5.4 points away from its promise, and you'll see which orders come out of that.

### Model portfolios and target allocation

**In plain English:** a model portfolio is the promised mix for one type of customer. Every account on that model should look like it, within a band.

**The everyday example:** a thali (set meal) in a busy restaurant. The menu promises dal, rice, two vegetable dishes and a roti in set amounts. Every plate should match, whoever cooked it.

But a thali does not change after it is served. A portfolio's proportions start changing when markets open.

A **model portfolio** is a recipe: a list of building blocks, called **sleeves**, with a target weight (share) for each. The customer answers questions about goals, time and how much risk they accept. The robo turns the answers into a model, and the model decides what to buy.

Anita's investment committee owns the models. They change them rarely, and record each decision.

| Model (US, illustrative) | LRKUSE, US equity | LRKINT, international equity | LRKBND, bonds | Cash |
|---|---|---|---|---|
| Conservative | 20% | 10% | 60% | 10% |
| **Moderate** | **45%** | **15%** | **35%** | **5%** |
| Growth | 65% | 25% | 7% | 3% |

The Indian business uses the same idea with rupee funds. A Moderate customer in Pune investing ₹10,00,000 (ten lakh):

| Sleeve (illustrative) | Target | Amount |
|---|---|---|
| Apex NIFTY 50 index fund | 50% | ₹5,00,000 |
| Apex short-duration debt fund | 40% | ₹4,00,000 |
| Apex liquid fund | 10% | ₹1,00,000 |

Two rules make models safe at large scale.

- **Weights add up to exactly 100%**, checked in code. A model at 99.9% leaves cash nobody planned for. For example, that's 108 dollars in an account of 108,000.
- **A model change is a versioned event.** Say Moderate's bonds change from 35% to 30% on a Tuesday. Without care, 100,000 accounts would "drift" overnight and all trade at once: the 09:30 problem again. So roll out model changes to groups of accounts over several days.

> **Boundary check:** a model fixes **weights**, not **risk**. Shares and bonds may start moving together more (correlation changes). Then the same 45/15/35/5 mix can move much more than last year. A model alone is also not suitability (being right for the customer). Matching the customer to a model is a separate decision, with its own audit.

**Edge cases and exceptions:**

- **Accounts too small for the model.** A $50 account cannot sensibly hold four sleeves. Set a minimum per sleeve. Keep the money in a simpler starter model until the account grows.
- **Customer restrictions.** "No tobacco" or "no LRKINT" turns one model into thousands of versions. Treat each restriction as a rule the rebalancer must follow, and share out the freed weight by a written formula.
- **Weights stored as decimals.** 0.45 + 0.15 + 0.35 + 0.05 is exactly 1 in `decimal` but not in `double`. Check the sum in the type you store. Never compare floating-point weights for equality.

> **Mini-challenge:** the committee moves Moderate from 35% to 30% bonds and from 45% to 50% US shares, released on a Tuesday evening. With the 5/25 bands and a strict "greater than" breach test, which accounts trade on Wednesday?

<details><summary>Answer</summary>

Not every account, which surprises people. An account exactly on the old targets now shows LRKBND at +5.00 points and LRKUSE at −5.00 points. The band for both is 5.00, and 5.00 is not greater than 5.00, so there is no breach.

Accounts that had already drifted towards bonds or away from shares breach at once. The rest breach in the following days as markets move. The result depends on band edges nobody chose for this.

That is why model changes are released carefully in groups and simulated first.

</details>

### Drift: absolute and relative bands


**In plain English:** drift is how far an account has moved from its promised mix. A band is how far you allow it to move before you act.

**The everyday example:** a home thermostat (temperature control). Set it to 20 °C. It does not start the heater the moment the room drops to 19.9 °C.

It waits for a band, say 19.5 °C, or it would switch on and off all evening. But heating has one setting. A portfolio has several sleeves moving at once, each with its own band.

Fixing one sleeve changes the weights of all the others.

Six months after rebalancing, one Moderate customer's $108,000 account looks like this:

| Sleeve | Shares | Price | Value | Actual weight | Target | Absolute drift | Relative drift |
|---|---|---|---|---|---|---|---|
| LRKUSE | 604.8 | $90.00 | $54,432 | 50.4% | 45% | **+5.4 points** | +12.0% |
| LRKINT | 378 | $40.00 | $15,120 | 14.0% | 15% | −1.0 points | −6.7% |
| LRKBND | 474 | $72.00 | $34,128 | 31.6% | 35% | −3.4 points | −9.7% |
| Cash | | | $4,320 | 4.0% | 5% | −1.0 points | **−20.0%** |
| **Total** | | | **$108,000** | 100% | 100% | | |

There are two ways to say "too far":

- **Absolute band:** actual minus target, in percentage points. LRKUSE is 5.4 points over.
- **Relative band:** the absolute drift divided by the target. Cash is 1 point under a 5% target, which is 20% relative.

Each one alone behaves badly. A 5-point absolute band lets a 5% cash sleeve fall to zero without any warning. A 20% relative band makes that small cash sleeve trade at every small move, and lets a 45% sleeve move 9 points.

A common rule of thumb, sometimes called the **5/25 rule**, uses whichever is **tighter** for each sleeve:

| Sleeve | Target | 5 points | 25% of target | Band used | Drift | Breach? |
|---|---|---|---|---|---|---|
| LRKUSE | 45% | 5.00 | 11.25 | **5.00** | +5.4 | **Yes** |
| LRKINT | 15% | 5.00 | 3.75 | **3.75** | −1.0 | No |
| LRKBND | 35% | 5.00 | 8.75 | **5.00** | −3.4 | No |
| Cash | 5% | 5.00 | 1.25 | **1.25** | −1.0 | No |

One sleeve breaches, so this account rebalances. The band values are illustrative. Anita's committee sets them for each model.

> **Aha!** A band is a trade-off between cost and benefit. Tighter bands keep risk closer to the promise but trade more. That costs spreads, commissions and (in taxable accounts) taxable gains. Wider bands are cheaper but let risk drift. For example, a band of 10 points would let 45% US shares grow to 55% before anybody trades. No setting is free. There is only a written one.

> **Boundary check:** bands measure **weights**, which can look calm while risk changes. In a sharp market fall, every share sleeve falls together and bond weights rise. So drift fires on most accounts on the same day, and the crowd returns by another route. That is why drift orders still go through netting and slicing.

**Edge cases and exceptions:**

- **Old prices create false drift.** One ETF priced at yesterday's close makes every account look drifted. The run's snapshot must reject prices with no date or old dates, as the state machine's rule does.
- **Deposits not yet invested.** A $5,000 deposit that arrived at 15:00 sits in cash and breaks the cash band. Treat new cash as an order to invest, not as drift.
- **Exactly on the band.** The code uses "greater than", so 5.00 points is not a breach. Either choice is fine. Write it down and test the edge, so a code cleanup to "greater than or equal" does not trade thousands of extra accounts.

> **Mini-challenge:** another Moderate account has LRKINT at 18.9% against its 15% target, and every other sleeve is inside its band. Rebalance or not?

<details><summary>Answer</summary>

Rebalance. LRKINT's band is the tighter of 5 points and 25% × 15% = 3.75 points, so it is 3.75. Its drift is +3.9 points, outside the band. A 5-point absolute band alone would have let it grow to 20%.

</details>

### Calendar or threshold rebalancing?

**In plain English:** you can rebalance on a date, when an account has drifted too far, or both. The question is cost against discipline.

**The everyday example:** servicing a car every twelve months whatever the distance driven, or only when the warning light comes on. The calendar is easy to plan but services cars that did not need it. The warning light catches problems in between but needs a sensor you trust. Most owners do both.

| Approach | How it works | Strength | Weakness |
|---|---|---|---|
| **Calendar** | Rebalance every account on a fixed date, for example quarterly | Simple, predictable, easy to explain | Trades accounts that barely drifted; everyone trades on the same day |
| **Threshold** | Check daily; trade only accounts outside their bands | Trades only when needed; accounts breach on different days | Needs daily valuation and a pipeline that runs every day |
| **Hybrid** | Threshold checks daily, plus a calendar sweep that trades only if drift exceeds a smaller inner band | Catches slow drift without herding | More parameters to govern |

```mermaid
quadrantChart
  title Rebalancing approaches, tracking the model vs trading cost
  x-axis Low trading cost --> High trading cost
  y-axis Loose tracking --> Tight tracking
  quadrant-1 Precise but expensive
  quadrant-2 The goal
  quadrant-3 Cheap but drifty
  quadrant-4 Worst of both
  Daily full rebalance: [0.9, 0.95]
  Threshold 5 by 25: [0.35, 0.7]
  Hybrid with inner band: [0.4, 0.8]
  Quarterly calendar: [0.55, 0.45]
  Annual calendar: [0.2, 0.2]
  Calendar at the open for all: [0.85, 0.4]
```

*The 09:30 design is at the bottom right. It paid for precision it did not get, because the market moved against it. Positions are illustrative.*

"A fixed date is easy to explain," Anita says. "Now we look at 182,000 accounts every day?"

"Looking costs us computer time," Nisha says. "Trading costs the customer money. And each account has its own deposits and withdrawals, so they don't all leave their bands on the same day."

ApexWealth moved to the **hybrid**: daily threshold checks with the 5/25 bands, plus a check every quarter that trades only accounts outside a tighter inner band.

> **Boundary check:** threshold rebalancing spreads trading over days only when accounts have different histories. A new product sold to 50,000 customers in one week creates 50,000 accounts with the same history, which drift together. Watch the daily number of breaching accounts for each instrument, not only the rule.

**Edge cases and exceptions:**

- **Market holidays.** A daily check on a US holiday has no new prices. Skip the run using the calendar. Do not run it on yesterday's prices and call it today.

### Trade generation: from drift to orders


**In plain English:** work out in dollars how far each sleeve is from its target, sell the extra, and spend that money on what is short.

For the breaching account, the rebalancer calculates the gap to target for each sleeve. It sells first, and sizes buys to the cash available:

| Sleeve | Value now | Target value (108,000 × weight) | Gap | Price | Order |
|---|---|---|---|---|---|
| LRKUSE | $54,432 | $48,600 | −$5,832 | $90.00 | **Sell 64.8 shares** |
| LRKINT | $15,120 | $16,200 | +$1,080 | $40.00 | **Buy 27 shares** |
| LRKBND | $34,128 | $37,800 | +$3,672 | $72.00 | **Buy 51 shares** |
| Cash | $4,320 | $5,400 | +$1,080 | | Kept from the sale |

The sale frees $5,832. Buys use $1,080 + $3,672 = $4,752. Cash rises by $1,080 to $5,400, exactly 5%. Real rebalancers add four improvements:

- **Minimum trade size.** Skip any order under, say, $25. Trading $3 of a bond ETF costs more in fees and effort than the drift costs in risk.
- **Cash floor.** Never let buys take cash below a reserve that covers fees and waiting withdrawals.
- **Tax-aware selling.** In taxable accounts, sell the highest-cost lots first ([Chapter 5](#fin-portfolio-nav)). Try to rebalance with **new deposits** and **dividends** instead of sales. Buying the low sleeves with new cash fixes drift without any taxable gain.
- **Partial rebalancing.** Trade back only to the edge of an inner band, not all the way to target. Trading drops a lot, and the mix stays almost as close.

> **Boundary check:** orders are sized using **estimated** prices from the snapshot. By the time they execute, prices have moved. So a buy sized to the last dollar can cost more than the cash freed. For example, 51 shares of LRKBND at 72.00 cost 3,672 dollars. At 72.50 they cost 25.50 more. That is why you keep a cash reserve and use limit prices (a highest price you accept). Selling first also means the customer is briefly under-invested if a buy is late or blocked.

**Edge cases and exceptions:**

- **Buying with unsettled money.** The sale settles T+1, but the buys go out the same day. In a US cash account, buying with unsettled money is usually allowed. But selling the new shares before the first sale settles can be a "good faith" violation under the broker's rules (check the current rules). The robo must never immediately sell what it just bought.
- **Leftover drift.** A $24 gap under a $25 minimum stays. That is intended; the next deposit will close it.

### Netting across accounts

**In plain English:** before you trade with the market, match your own customers' buys and sells with each other and send only the difference.

**The everyday example:** in an office, half the team wants to swap a lunch voucher for a coffee voucher, and the other half wants the opposite. Swapping across the desk is free. Queuing at the canteen to trade each one costs everyone time.

But shares change price during the morning, and vouchers do not. So netted customers must still be treated fairly on price, which is what allocation does.

"While 141,000 accounts sold LRKUSE, 41,000 others bought it," Vikram says.

"From whom?" Anita asks.

"From the market. The same one that we were pushing down."

Every share one customer bought could have come from another customer's sale, with no effect on the market at all. That is **netting**.

Three accounts on one day:

| Account | Reason | LRKUSE |
|---|---|---|
| A | Rebalance, overweight | Sell 64.8 |
| B | New deposit | Buy 20.0 |
| C | Rebalance, overweight | Sell 10.2 |
| **Net** | | **Sell 55.0** |

On the crisis day, 1,260,000 shares to sell and 310,000 to buy net to **950,000 shares** to sell. A quarter of the market impact disappears before any order leaves.

Netting has a legal side. Matching one customer's buy with another's sell inside the firm is a **cross**. The firm may act as agent (for the client) or principal (for itself).

Depending on that, and on its broker-dealer setup, a cross may need disclosures, consent or a broker to carry it out (check the current rules).

The safe choice at ApexWealth in year 2:

- send the **net** quantity to the broker as one large (block) order;
- then **allocate** (share out) the block's single average price to every account involved, buyers and sellers alike;
- follow a written allocation policy.

Year 3's internal matching engine changes this, as [Chapter 8](#fin-matching-engine) explains.

> **Watch out!** Fairness is won or lost in allocation. If the block fills in parts at different prices, every account in it must get the same average price, in proportion. For example, half of a block fills at 90.00 and half at 89.60. Then everybody gets 89.80. Giving the best prices to some accounts (cherry-picking) is a serious breach of rules. Write the allocation rule in code and test it. Do not let a trader choose.

> **Boundary check:** netting removes market impact only for orders that can be combined: same instrument, same day, matching limits and compliance status. If compliance blocks an order after netting, the net changes. For example, 100 to sell and 40 to buy net to 60. Block the buy, and it's 100 again. So netting must run **after** compliance, as the pipeline does. The legal form of the cross (agent, principal, through a broker) is not an engineering choice.

**Edge cases and exceptions:**

- **Partial fills of the block.** Say only 700,000 of a 950,000-share net sell fills by 15:30. The internal side has still been matched in full. The written policy must say how the unfilled 250,000 are shared among sellers, normally in proportion. The rest moves to tomorrow.
- **Accounts at different custodians or in different countries** may not be nettable at all. Net only within the group that can legally be combined.

> **Mini-challenge:** accounts A (sell 64.8), B (buy 20.0) and C (sell 10.2) are netted into one block that sells 55 shares, filling at an average of $89.80. What price does B pay?

<details><summary>Answer</summary>

$89.80, the same as A and C receive. B's shares came from A and C inside the firm. But the policy gives everyone the block's single average price. So nobody gains by being on the matched side, and nobody is picked to get good prices.

</details>

### Order batching with randomised timing

**In plain English:** big orders are cut into small pieces and sent during the day at slightly random times. Then the market can take them without the price moving much.

**The everyday example:** emptying a cricket stadium. Opening every gate at the last ball sends 30,000 people into one road at once. Letting stands out in groups, a few minutes apart, gets everyone home sooner.

The random delay is like changing the group times, so taxi sellers cannot wait at the right corner. A crowd does not fight back. But other traders actively look for predictable flows, so they can trade just before them.

Even after netting, 950,000 shares is about 8% of a day's volume. Selling it in one minute moves the price. Spreading it over the day does not. The new release schedule:

| Rule | Setting (illustrative) | Why |
|---|---|---|
| No trading in the first 15 minutes | Start 09:45 or later | Opening spreads are wide and prices are still forming |
| Slices | 12 slices between 10:00 and 15:30 | Spread the footprint |
| Random offset per slice | ± 7 minutes | A predictable schedule invites others to trade ahead of it |
| Participation cap | At most 10% of the volume traded in each slice's window | Size stays proportional to liquidity |
| Order type | Limit or broker algorithm with a limit, never a naked market order | Caps the worst price |
| Leftover | Rolls to the next slice; anything left at 15:30 rolls to tomorrow | No end-of-day panic |

```mermaid
gantt
  title Rebalance day after the fix, US Eastern
  dateFormat HH:mm
  axisFormat %H:%M
  section Compute
  Daily valuation and drift check    :a1, 07:00, 60m
  Tax rules and wash-sale screen     :a2, 08:00, 30m
  Net across accounts and comply     :a3, 08:30, 45m
  section Market
  Open, no robo trading              :b0, 09:30, 15m
  Slice 1, random start              :b1, 10:04, 20m
  Slice 2                            :b2, 10:31, 20m
  Slice 3                            :b3, 11:02, 20m
  Slices 4 to 11, jittered           :b4, 11:30, 210m
  Slice 12                           :b5, 15:05, 20m
  section After
  Allocate fills to accounts         :c1, 15:30, 30m
  Reconcile with broker              :c2, 16:00, 60m
```

*Slices start at random times inside their windows. On a heavy day, the leftover moves to tomorrow. It is not forced out before the close.*

"So we sell until the afternoon," Anita says. "And if the price falls in the meantime?"

"Then we get less," Vikram says. "That's what slow costs. On that Monday, we paid what fast costs."

At the crisis-day size, about 10,200,000 LRKUSE shares trade between 10:00 and 15:30 (illustrative). A 10% cap allows about 1,020,000 shares. That is enough for the 950,000 net sell in one day, with much less price impact.

```mermaid
sequenceDiagram
  participant Sch as Daily scheduler
  participant Drift as Drift and tax engine
  participant Comp as Pre-trade compliance
  participant Net as Netting and batching
  participant OMS as Order management system
  participant Brk as Broker
  participant Alloc as Allocation
  Sch->>Drift: value accounts, find breaches, add deposits and harvests
  Drift->>Comp: proposed orders per account
  Comp-->>Drift: pass, warn or block per order with reasons
  Drift->>Net: approved orders only
  Net->>Net: net buys against sells per instrument
  Net->>OMS: block orders with slice schedule and limits
  loop each jittered slice
    OMS->>Brk: child order, capped at 10 percent of volume
    Brk-->>OMS: fills
  end
  OMS->>Alloc: block fills and average price
  Alloc->>Alloc: same average price to every account, pro rata
  Alloc-->>Drift: account positions and lots updated
```

*Every source of trades goes through one pipeline. The harvest job and the deposit job no longer place their own orders.*

> **Boundary check:** a participation cap (a share of market volume) ties your trading to everyone else's. In a crash, volume rises as prices fall. So a pure percent-of-volume plan sells **faster** just when it should slow down. That is the Flash Crash lesson in the war stories below. Every slice also needs a price limit and a pause rule.

**Edge cases and exceptions:**

- **A trading halt during a slice.** If trading in LRKUSE stops, the open child order (the small piece) waits at the market or the broker cancels it. The plan must pause. It must not "catch up" by doubling the next slice when trading starts again.
- **The leftover that moves to tomorrow.** Accounts in the unfilled part stay out of band for another day. Give them priority in tomorrow's run instead of putting them at the back of the queue.

> **Mini-challenge:** the market is falling fast, and LRKUSE volume is three times normal. So the 10% participation cap lets the rebalancer sell three times more per slice. Is that good?

<details><summary>Answer</summary>

Not by itself. High volume in a falling market often means more sellers than buyers. So selling more adds pressure and gets worse prices.

The cap needs a limit price for each slice next to it (for example, no more than 0.5% below the arrival price, illustrative). It also needs a rule that pauses the plan when the price moves outside a set range.

Volume tells you how much you **can** trade, not whether you **should**.

</details>

The same pattern calms a thundering herd (everyone arriving at once) in any system: spread the load with jitter (random delay). The system design track covers it in [the thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) and in [retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Fractional shares

**In plain English:** the platform buys whole shares in bulk and keeps a careful record of which customer owns which part.

**The everyday example:** a pizza shop that sells by the slice. It bakes whole pizzas, sells eight slices each, and keeps any spare slice. A pizza shop can throw away a cold slice. But a broker must account for every millionth of a share, every day, for ever.

A customer who puts $250 into Moderate cannot buy whole shares of everything. Robo platforms buy **fractions** (parts of a share): the customer orders a dollar amount, and the platform gives part quantities.

| Sleeve | Target | Dollars | Price | Quantity (floored to 6 places) | Charged, to the cent |
|---|---|---|---|---|---|
| LRKUSE | 45% | $112.50 | $90.00 | 1.250000 | $112.50 |
| LRKINT | 15% | $37.50 | $40.00 | 0.937500 | $37.50 |
| LRKBND | 35% | $87.50 | $72.00 | 1.215277 | $87.50 |
| Cash | 5% | $12.50 | | | |

Behind this, exchanges trade whole shares. The platform (or its broker) buys whole shares into an **omnibus** (shared) account and records each customer's part in its own books. One simple rule must always hold and must be checked every day:

| LRKUSE fractional entitlements | Quantity |
|---|---|
| Customer 1 | 1.250000 |
| Customer 2 | 0.333333 |
| Customer 3 | 2.666666 |
| Customer 4 | 0.750000 |
| **Sum of customer entitlements** | **4.999999** |
| Whole shares held in omnibus | 5 |
| **Residual held by the firm** | **0.000001** |

Customer parts plus the firm's leftover must equal the whole shares held, exactly. **Floor** (round down) customer quantities, never round up. Rounding up creates shares the shared account does not have. How the firm holds and trades the leftover depends on its broker-dealer setup and the rules (check the current rules). One example is as riskless principal, buying only to fill customer orders.

Precision is usually 6 decimal places, but brokers differ. So store the precision per instrument and per broker, not fixed in code.

> **Boundary check:** a fractional share is a record in the platform's books. You usually cannot move it to another broker as it is (the part is sold and the cash moves). Voting and corporate-action rights on parts follow the broker's terms. Say this clearly in the product, not only in small print.

**Edge cases and exceptions:**

- **Dividends on fractions.** The shared account receives one dividend on the whole shares. Calculate each customer's amount from their part, round down to the cent, and handle leftover cents by a written rule.
- **Splits.** A 3-for-1 split multiplies every part by 3. A reverse split can turn a customer's 0.25 into 0.0125, which some brokers pay out as cash. Run the same "parts plus leftover equals shared account" check after every corporate action.
- **Selling everything.** A customer who sells "all" must sell exactly 1.215277, not 1.215280 after a rounding mistake. Sell-all is a quantity read from the books, never a dollar amount turned back into shares.

> **Mini-challenge:** LRKUSE pays $0.33 a share. The shared account holds 5 shares and receives $1.65. Using the four customers in the table above and rounding each down to the cent, how much is left over, and who should get it?

<details><summary>Answer</summary>

Customer amounts:

- 1.25 × 0.33 = $0.4125 → $0.41;
- 0.333333 × 0.33 = $0.10999989 → $0.10;
- 2.666666 × 0.33 = $0.87999978 → $0.87;
- 0.75 × 0.33 = $0.2475 → $0.24.

They total $1.62, leaving **$0.03**. The firm's own leftover (0.000001 shares) earns almost nothing. A fair, common rule is **largest remainder**: the three biggest leftover parts of a cent (customers 2, 3 and 4) get one cent each.

The payments become $0.41, $0.11, $0.88 and $0.25, totalling $1.65. Quietly keeping the cents is the "salami" problem (stealing tiny slices). The rule belongs in the written policy.

</details>

### Tax-loss harvesting and wash-sale avoidance

**In plain English:** sometimes an investment is worth less than you paid. Sell it to record the loss for tax, and buy something similar so your portfolio hardly changes. The tax rules then decide if that loss counts.

**The everyday example:** you return a jumper to a shop for a refund and buy the same jumper the next day. The shop (the tax office) treats this as if you never returned it. Buying a similar jumper from another brand is a real change.

"Another brand" is clear in a shop. But for two ETFs, tax advisers must judge whether they are "substantially identical". Comparing tickers in code is not enough.

**Tax-loss harvesting (TLH)** means selling a holding that is below its cost to take a loss. The loss can reduce tax on gains. Then you immediately buy something **similar but not substantially identical**, so the portfolio's risk stays about the same.

The value is usually a **delay** of tax, not a gift. Sell 200 LRKUSE bought at $100 for $90, and you take a $2,000 loss now. Buy a replacement at $90, and its cost is $90.

So when you sell it later, your gain is that much bigger. At an illustrative 24% tax rate, the $2,000 loss saves $480 now. You may pay it back later, maybe at a lower long-term rate.

Anita's committee decides, with tax advice, if this is worth the trading cost and extra work. This chapter is not tax advice.

**United States: the wash sale rule.** A loss is not allowed if substantially identical securities are bought **within 30 days before or after** the sale, a **61-day window**. Purchases by a husband or wife, a company you control, or in an IRA or Roth IRA count.

The blocked loss is added to the cost of the replacement shares. "Substantially identical" has no exact definition. Two ETFs that follow **different** indexes are commonly treated as not substantially identical, but check with tax advisers.

The design that avoids wash sales:

| Control | What it does |
|---|---|
| **Household view** | Treat taxable accounts, IRAs and a husband's or wife's accounts at ApexWealth as one wash-sale group |
| **Look back 30 days** | Before harvesting, check purchases in the last 30 days (deposits, dividends reinvested) |
| **Look forward 30 days** | After harvesting, open a **wash window** that blocks buying the sold security in the whole group for 31 days |
| **Replacement security** | Send the group's US share buys to an ETF on a different index during the window, for example the made-up **Larkspur Large Cap ETF (LRKLCP)** |
| **Dividends** | During the window, pay that security's dividends as cash instead of reinvesting them |
| **Swap back** | After day 31, optionally go back to LRKUSE if the replacement drifts from what the model wants |

**United Kingdom: same-day and 30-day matching.** Nothing is "disallowed". Instead, a sale is matched first with purchases on the same day, then with purchases in the **30 days after**, then with the section 104 pool. Selling and buying back within 30 days (once called **bed and breakfasting**) simply matches the sale to the new purchase:

| | Pound amounts, illustrative |
|---|---|
| Pool before | 200 shares, cost £20,000 (£100 average) |
| Sell 200 at £90 | Proceeds £18,000 |
| Buy 200 back at £91, 10 days later | Cost £18,200 |
| Disposal matched with | The repurchase, not the pool |
| Loss realised | £18,000 − £18,200 = **−£200**, not −£2,000 |
| Pool afterwards | Still 200 shares at £20,000 |

The rest of the loss stays inside the pool's higher cost. Notice the direction: the UK rule looks at purchases **after** the sale, not before. A UK harvest must keep the replacement for more than 30 days, or buy a different security.

**India.** There is no direct rule like the US wash sale rule, as usually described. But tax authorities can question trades with no real business reason. Rates and holding-period limits change with each budget. Treat any India harvesting feature as "check the current rules with a tax adviser".

> **Boundary check:** harvesting helps only in taxable accounts, only when the investor has gains (now or later) to reduce, and mostly as a **delay** of tax. Losses inside an IRA have no tax value at all. A harvest that saves $15 of tax at a 24% rate but costs $20 in spreads is a loss that looks like a feature. Set a minimum loss worth harvesting.

**Edge cases and exceptions:**

- **Accounts you cannot see.** A husband's or wife's account at another broker counts for wash sales, but ApexWealth cannot see it. Tell customers, and let them list outside accounts. Do not claim the feature guarantees no wash sales.
- **Dividend reinvestment.** A $12 dividend put back into LRKUSE on day 20 is a purchase, and it blocks part of the loss. Pay dividends as cash during the window.
- **Wash sales that chain.** A blocked loss moves into the replacement lot's cost. If that lot is later harvested inside another window, it moves again. Store the change and its source on each lot, so tax statements can explain it.
> **Interview tip:** when asked to design TLH, the senior answer starts with the **household**, not the account. Wash sales cross accounts (husband or wife, IRA). So the wash-window check must run on every buy from every source, including deposits and dividend reinvestment, not only inside the harvesting job.

### Pre-trade compliance

**In plain English:** before any order leaves, imagine the portfolio after it and check every rule. If one fails, the order does not go.

**The everyday example:** airport security happens **before** you board, so a banned item never reaches the plane. Customs when you land is post-trade compliance: it catches what changed on the way. Airport security checks one passenger at a time.

But a fund's limits depend on **all** of the day's orders together. Checking each one alone can miss the total.

**Pre-trade compliance** asks of every planned order: "If this trade happens, will any rule be broken?" It runs **before** the order leaves. So it prevents a breach instead of finding it later. **Post-trade compliance** runs afterwards on real holdings. It catches what pre-trade cannot see (market moves, money in and out).

| Rule type | Example at ApexWealth | Typical severity |
|---|---|---|
| **Restricted list** | A company about which the firm may hold inside (non-public) information, for example because a director joined its board; Rekha owns the list, as part of the compliance programme in [Chapter 3](#fin-compliance) | Block |
| **Single-issuer concentration** (too much in one company) | Fund: no issuer above 10% of net assets; robo direct-indexing accounts (holding the index shares directly): no single share above 5% | Block above limit, warn near it |
| **Fund diversification rules** | UCITS-style 5/10/40, or the US "diversified fund" test for funds that choose it (check the current rules) | Block |
| **Wash-sale window** | No buy of a security with an open wash window in the household | Block, and send to the replacement |
| **Banned instruments** | No leveraged or inverse ETFs (which multiply or reverse market moves), no shorting (selling what you do not own), in robo accounts | Block |
| **Cash and buying power** | No buy above settled cash plus money from sales the same day | Block |

**The denominator rule.** A concentration limit is a fraction. The crisis breach came from using the wrong bottom number. Measure against **net assets after today's known money movements**, with the trade included:

| | Value |
|---|---|
| Fund net assets this morning | $50,000,000 |
| Redemptions already accepted for today | −$3,500,000 |
| **Denominator** | **$46,500,000** |
| LUMORA after the proposed buy | $4,700,000 |
| **Weight** | **10.11%: block** |
| Largest buy that stays at or under 10% | $4,650,000 − $4,200,000 = $450,000 |

**The UCITS 5/10/40 test, in short.** For a UCITS fund, the broad rule is this. No more than 10% of assets may be in transferable securities (tradable investments) of one issuer. The holdings above 5% may together total no more than 40%. There are exceptions (government securities, index-tracking funds, deposits), so check the current rules. A made-up $100M UCITS fund:

| Issuer | Before | After buying $2M of F |
|---|---|---|
| A | 9.0% | 9.0% |
| B | 8.0% | 8.0% |
| C | 7.0% | 7.0% |
| D | 6.0% | 6.0% |
| E | 6.0% | 6.0% |
| F | 4.5% | **6.5%** |
| **Sum of holdings above 5%** | 36.0% | **42.5%: block** |
| Largest single issuer | 9.0% | 9.0%: fine |

No single issuer passes 10%. But going over 5% moves F into the 40% group and breaks the total. Engineers often build the 10% check and forget the 40%.

```mermaid
flowchart TB
  Order["Proposed order"] --> Snap["Freeze snapshot:<br/>holdings, flows, lists"]
  Snap --> R1["Restricted list"]
  Snap --> R2["Issuer concentration<br/>on post-flow NAV"]
  Snap --> R3["Fund rules, 5, 10, 40"]
  Snap --> R4["Wash-sale window<br/>for the household"]
  Snap --> R5["Cash and<br/>prohibited instruments"]
  R1 --> Agg["Worst result wins"]
  R2 --> Agg
  R3 --> Agg
  R4 --> Agg
  R5 --> Agg
  Agg --> Q{"Outcome"}
  Q -->|"pass"| Go["Release to netting"]
  Q -->|"warn"| Ack["Release, flag<br/>for review"]
  Q -->|"block"| Hold["Hold, compliance<br/>override with reason"]
```

*Every rule runs on the same frozen snapshot. Every result is recorded, even after a block, so compliance sees the whole picture.*

**Active and passive breaches.** A breach caused by the firm's own trade is **active** and usually must be fixed quickly. A breach caused by market moves or investors' money moving is **passive**. For example, LUMORA rises from 9.8% to 10.2% of the fund, and nobody has traded. A passive breach is often given time to fix, always in the investors' interest.

The exact treatment depends on the fund's rules and regulator; check them.

> **Boundary check:** pre-trade compliance can only see what is known at the snapshot: today's planned orders and accepted money movements. Tomorrow's price moves, a withdrawal accepted at 15:55 after the run, or a corporate action can still cause a passive breach. So post-trade compliance also runs every day. A pre-trade "pass" shows you took care; it is not a guarantee.

**Edge cases and exceptions:**

- **Several orders for one issuer in one run.** Each order checked alone against the frozen snapshot can pass, while together they break the limit. Add up planned orders per issuer, or apply them one by one to a working copy of the snapshot, before you decide.
- **Look-through exposure.** An ETF that holds LUMORA adds indirect exposure. Whether limits apply to it depends on the fund's rules. If they do, the snapshot needs the ETF's holdings, with dates.
- **A rule that crashes.** The rule chain turns an error into a Block. If a rule starts failing for every order, the run blocks everything. That is correct, and it must alert a person before the market opens.

> **Mini-challenge:** in one run, the fund proposes two separate buys of LUMORA, $300,000 each. The total after money movements is $46,500,000 and LUMORA is at $4,200,000. What does the chain in this chapter return for each, and what is the truth?

<details><summary>Answer</summary>

Each order alone takes LUMORA to $4,500,000, or 9.68%. So each gets a **Warn**, and both are released. Together they take it to $4,800,000, or 10.32%: an active breach.

The rule is right, but the way the steps are run is wrong. Either add up the orders per issuer before compliance, or check them one after another against a snapshot that includes earlier approved orders.

</details>

### Risk metrics with worked numbers

**In plain English:** each measure is one honest sentence about past returns. It says how much they moved and how much they followed the market. It says how much return you got for the movement, and how far they fell from the top.

**The everyday example:** a long car journey. Volatility is how bumpy the road was. Beta is how much your car bounces when the road does.

Sharpe is distance covered per bump. Drawdown is the deepest hole you hit. But the road ahead is not the road behind. Each number describes the trip you have already had.

Risk numbers answer "how bumpy is the ride, and how bad can a bad day be?" Here is the Moderate model's last 12 months against its benchmark mix. It is partly simulated before launch and real since:

| Month | Model | Benchmark | Model growth of $100,000 |
|---|---|---|---|
| 1 | +1.8% | +1.5% | $101,800 |
| 2 | +2.4% | +2.0% | $104,243 |
| 3 | −0.6% | −0.8% | $103,618 |
| 4 | +1.2% | +1.0% | **$104,861** (peak) |
| 5 | −3.5% | −3.0% | $101,191 |
| 6 | −2.1% | −2.4% | **$99,066** (trough) |
| 7 | +2.9% | +2.5% | $101,939 |
| 8 | +1.5% | +1.2% | $103,468 |
| 9 | +0.8% | +1.0% | $104,296 |
| 10 | −1.4% | −1.0% | $102,836 |
| 11 | +3.1% | +2.6% | $106,024 |
| 12 | +1.6% | +1.4% | **$107,720** |

| Metric | Plain English | Calculation | Value |
|---|---|---|---|
| 12-month return | What you made | $107,720 / $100,000 − 1 | **+7.72%** (benchmark +5.97%) |
| **Volatility** | How much returns move up and down | standard deviation (typical spread) of monthly returns (2.088%) × √12 | **7.23%** a year |
| **Beta** | How much it moves when the benchmark moves 1% | covariance(model, benchmark) / variance(benchmark) = 0.0003856 / 0.0003460 | **1.11** |
| **Sharpe ratio** | Return above cash, per unit of all movement | (7.72% − 4.00% risk-free, illustrative) / 7.23% | **0.51** |
| **Sortino ratio** | Return above cash, per unit of **downward** movement only | (7.72% − 4.00%) / downside deviation 4.36% (monthly 1.258% × √12, below 0%) | **0.85** |
| **Maximum drawdown** | Worst fall from a high point | $99,066 / $104,861 − 1 | **−5.53%** |

Read them together.

- Beta above 1 says the model is a bit more aggressive than its benchmark, which matches its higher return.
- Sortino is higher than Sharpe because much of the movement was upward.
- The drawdown is the number customers *feel*. A $100,000 account showed $99,066 at the bottom, for a short time below what they put in.

> **Watch out!** Turning monthly figures into yearly ones with √12 assumes months are independent and alike. Twelve monthly values give a very rough volatility. Quote it with its time period. Never compare a Sharpe ratio from monthly data with one from daily data without saying so.

> **Boundary check:** these numbers describe one year of a partly simulated history. Sharpe treats upward and downward movement the same. Beta depends completely on which benchmark you choose. Drawdown from month-end values misses falls that recovered within the month. None of them predicts the future.

**Edge cases and exceptions:**

- **Negative Sharpe ratios.** When return is below the risk-free rate, a **more** volatile strategy shows a less negative Sharpe and looks "better". Do not rank strategies by Sharpe in a bad year.
- **Wrong risk-free rate.** Use a rate for the same period and currency as the returns. A US cash rate against a rupee portfolio gives a meaningless ratio.
- **Drawdown inside a month.** Month 5's −3.5% could hide a −6% low on day 18. If customers see daily values, measure drawdown on daily values.

> **Mini-challenge:** the model's maximum drawdown is −5.53% on month-end values. Could a customer have seen a bigger fall in the app?

<details><summary>Answer</summary>

Yes. Month-end values only sample the path. Between the month-4 high and the month-6 low, a mid-month low could have been below $99,066. The app shows daily values. So the drawdown told to customers should come from daily data, or say "month-end".

</details>

#### Value at risk, three ways

**The everyday example:** a weather forecast says "99 days in 100, rainfall will stay under 20 mm". It helps you plan an umbrella. It says nothing about whether the hundredth day is 21 mm or a flood.

VaR is the 20 mm line. Expected shortfall is the average depth of the floods. The weather does not react to the forecast.

Markets do. If every firm uses similar VaR limits, they all sell together when VaR rises, which makes the bad day worse.

**Value at risk (VaR)** answers: "On a normal bad day, how much could we lose?" Take a one-day 99% VaR of $X. It means that on 99 days out of 100, the loss should be smaller than $X. It says **nothing** about how big the loss is on the hundredth day. **Expected shortfall** is for that.

Nisha calculated the fund's VaR again on its $50,000,000 of net assets, in three ways.

**1. Historical simulation.** Take today's holdings. Value them under each of the last 250 days' real market moves. Sort the 250 results. The worst 15:

| Rank | Return | P&L on $50M |
|---|---|---|
| 1 | −3.12% | −$1,560,000 |
| 2 | −2.85% | −$1,425,000 |
| 3 | −2.61% | **−$1,305,000** ← 99% VaR |
| 4 | −2.40% | −$1,200,000 |
| 5 | −2.22% | −$1,110,000 |
| 6 | −2.05% | −$1,025,000 |
| 7 | −1.94% | −$970,000 ← 97.5% VaR |
| 8 | −1.81% | −$905,000 |
| 9 | −1.73% | −$865,000 |
| 10 | −1.66% | −$830,000 |
| 11 | −1.58% | −$790,000 |
| 12 | −1.52% | −$760,000 |
| 13 | −1.47% | **−$735,000** ← 95% VaR |
| 14 | −1.41% | −$705,000 |
| 15 | −1.38% | −$690,000 |

The rule used: with 250 cases, the 99% VaR is the k-th worst where k = ⌈250 × 1%⌉ = 3. For 95%, k = ⌈12.5⌉ = 13. (⌈ ⌉ means round up.) Trading desks differ (some average between values), so write yours down.

**2. Parametric (variance-covariance).** Assume daily returns follow a normal (bell-shaped) curve with volatility σ. Nisha's first model used σ = 0.85% a day, estimated from a calm year:

| Confidence | z-score | VaR % | VaR on $50M |
|---|---|---|---|
| 95% | 1.645 | 1.645 × 0.85% = 1.398% | **$699,125** |
| 99% | 2.326 | 2.326 × 0.85% = 1.977% | **$988,550** |
| 99%, 10 days (√10 scaling, assumes independent days) | 2.326 × √10 | 6.25% | $3,126,070 |

**3. Monte Carlo** (random simulation). Fit a model of returns, here a Student-t distribution with 4 degrees of freedom (it has fatter tails than normal), scaled to the same 0.85% daily volatility.

Simulate 10,000 days, sort them, and read the values at the cut points. One run with a fixed seed (random starting number) gave a 95% VaR of about **$640,000** and a 99% VaR of about **$1,119,000**.

Another seed differs by a few per cent. That sampling error is part of the answer. Monte Carlo is worth the cost when portfolios hold options or other non-linear positions (value does not move in a straight line), which the parametric method handles badly.

| Method | 95% VaR | 99% VaR | Main assumption |
|---|---|---|---|
| Historical | $735,000 | $1,305,000 | The last 250 days represent tomorrow |
| Parametric, normal | $699,125 | $988,550 | Returns are normal with a known σ |
| Monte Carlo, Student-t | ≈ $640,000 | ≈ $1,119,000 | The fitted distribution is right |

See the pattern: at 95% the methods roughly agree. At 99% the normal model is far lower than history. Normal curves have thin tails (few extreme days), and markets do not.

> **Boundary check:** VaR assumes today's positions are held for the whole period and can be sold at model prices. A fund that must sell into a falling market to pay withdrawals also loses liquidity costs (the cost of selling fast), which VaR does not see. The √10 scaling assumes independent days. That fails exactly in crises, when bad days come together.

**Edge cases and exceptions:**

- **Non-linear positions.** Options and callable bonds do not move in step with the market. Parametric VaR based on deltas (a straight-line estimate) under-counts their extreme losses. Use full revaluation in historical or Monte Carlo VaR.
- **Missing data in the period.** A holding listed six months ago has 125 days of history, not 250. Use a similar instrument in its place (a proxy) and record that as an assumption in the model register. Do not drop it silently.

> **Mini-challenge:** the fund's historical 99% VaR is $1,305,000. Tomorrow it loses $1,400,000. Is the model broken?

<details><summary>Answer</summary>

Not on that alone. A 99% VaR expects about 2.5 exceptions in 250 days, so one is normal. What matters is the count over the period, and whether they come together. That is the backtest's job. One loss above VaR is information; eleven in a year is a judgement against the model.

</details>

#### Expected shortfall

**Expected shortfall (ES)**, also called conditional VaR, is the average loss **on the days worse than VaR**. Banking rules for market risk moved from 99% VaR towards 97.5% ES exactly because ES looks into the extreme days (check the current rules for your regulator).

| Measure | Historical | Parametric, normal |
|---|---|---|
| 95% ES | average of the 13 worst = **$1,036,923** | σ × φ(1.645) / 0.05 × $50M = $876,442 |
| 97.5% ES | average of the 7 worst = **$1,227,857** | σ × φ(1.96) / 0.025 × $50M = $993,496 |

#### Backtesting VaR

A backtest compares each day's VaR forecast with the next day's real profit or loss. It counts **exceptions** (days when the loss was bigger than VaR). For 99% VaR over 250 days you expect 2.5.

| Exceptions in 250 days (99% VaR) | Basel traffic-light zone |
|---|---|
| 0 to 4 | Green |
| 5 to 9 | Yellow |
| 10 or more | Red |

Nisha's 99% model had **11**: red. A sharper statistical check is the **Kupiec proportion-of-failures test**. It is a likelihood ratio (a score comparing two explanations). It compares the observed exception rate (11/250 = 4.4%) with the promised one (1%):

| Test | Expected | Observed | Kupiec LR | Critical value, 95% | Verdict |
|---|---|---|---|---|---|
| 99% VaR | 2.5 | 11 | 15.89 | 3.84 | Reject the model |
| 95% VaR | 12.5 | 23 | 7.52 | 3.84 | Reject the model |

Too **few** exceptions is also a failure. A VaR that is never passed is probably too careful. It ties up money, or worries the committee for nothing. The Kupiec test catches both directions. It does not catch **clustering** (all 11 exceptions in one bad month). Tests of independence, such as Christoffersen's, do.

**The everyday example:** checking a weather forecaster's record. They promised "rain on 1 day in 100", and it rained on 11 of the last 250 days. You stop trusting them. If it never rained at all, you also stop trusting them: they were too careful, and you carried an umbrella for nothing.

> **Mini-challenge:** a new VaR model has **zero** exceptions in 250 days at 99%. Basel says green. What does the Kupiec test say?

<details><summary>Answer</summary>

It rejects the model. With x = 0, the statistic is −2 × 250 × ln(0.99) = 5.03, above the 3.84 limit. The traffic light only punishes too many exceptions. Kupiec also flags a VaR so careful that it is never passed. That usually means limits are holding back risk budget the fund could use.

</details>

### Nisha's models

"Who checks this model?" Prakash asks.

"I do," Nisha says. "I also built it."

"Then it needs a second pair of eyes."

After the review, Nisha's VaR, Sharpe and rebalancing models stopped being spreadsheets. They became **governed models**: registered, documented, checked (validated) by someone who did not build them, and monitored. The Enterprise Architecture track uses the same discipline for AI models in [the model and agent register](#ea-data-ai/h-the-model-and-agent-register-your-memory). It applies to quant models too.

```mermaid
mindmap
  root((Nisha's model inventory))
    Risk models
      Historical VaR 99 and 97.5
      Expected shortfall
      Stress scenarios
      Daily backtest and Kupiec
    Performance models
      Volatility and beta
      Sharpe and Sortino
      Drawdown
      Tracking error
    Portfolio models
      Drift bands per model
      Rebalance optimiser
      Tax lot selection
      Harvest threshold
    Governance
      Owner and validator
      Assumptions register
      Change log and versions
      Annual review
```

*Every model has an owner, an independent checker, written assumptions and a test that tells you when it has stopped working.*

| Model register field | Example: fund VaR |
|---|---|
| Owner | Nisha |
| Independent validator | An external reviewer engaged by Prakash |
| Purpose and users | Daily risk limit for the fund; board risk report |
| Method and version | Historical simulation, 250 days, full revaluation, v2.1 |
| Key assumptions | The last year represents tomorrow; prices are accurate; positions are complete |
| Known limitations | Slow to react to regime change; ignores intraday liquidity |
| Ongoing test | Daily backtest with Kupiec and traffic light; monthly report to Prakash |
| Trigger for review | Yellow zone for two months, any red, or a change in fund strategy |

US bank regulators' guidance on model risk is a well-known reference for this kind of control, even for firms it does not directly bind. The current one is SR 26-2 (April 2026). It replaced the older SR 11-7, a name that you will still hear.

## Boundaries, compliance and anti-patterns

Rules 1 and 2 of this list would have kept that Monday quiet.

> [!CAUTION]
> Don't send all accounts to the market at the same moment. Net the orders, split them and use random timing.

### Hard domain rules

1. **One pipeline sees every planned trade.** Rebalances, deposits, withdrawals, dividend reinvestments and harvests are planned together, so netting, tax and compliance see the whole day.
2. **Never trade everyone at once.** Use drift-triggered accounts, model changes in groups, no trading in the first minutes, randomly timed slices and a participation cap.
3. **Never send a market order without a price limit from an automatic rebalancer.** Every order has a limit, or a broker algorithm with a price cap.
4. **Model weights add up to exactly 100%,** and model changes are versioned and released in groups.
5. **Round fractional quantities down.** Customer parts plus the firm's leftover equal the shared account position, every day.
6. **Wash-sale checks run on every buy, for the household,** looking back and forward 30 days (US), whatever caused the buy.
7. **Compliance runs before the trade, on a frozen snapshot, using the total after the trade and after money movements.** Post-trade compliance still runs, for passive breaches.
8. **Every rule result is stored,** with the snapshot time and rule-set version. An override needs a named approver and a reason.
9. **A rule that crashes fails closed** (block), never open.
10. **Block allocations give every account the same average price,** by a written rule in code.
11. **Order ids are deterministic** (always the same) from run, account, instrument and side, so a retried run cannot trade twice.
12. **No risk number without a backtest.** VaR is backtested daily; a red zone starts a model review.

### When to use which architecture

"Can't we buy a compliance engine?" Prakash asks.

"We can, when we have many kinds of funds in many countries," Rekha says. "Today my list of rules is short, and I want to read every one of them."

| Decision | Option A | Option B | Choose A when | Choose B when |
|---|---|---|---|---|
| Rebalance trigger | Daily threshold check | Calendar | Daily valuations exist and the pipeline is automated | Very small books, or regimes where clients expect a fixed date (still with bands) |
| Execution | Net, batch and slice through an OMS and broker algorithms | Per-account orders straight to the broker | Any scale beyond a few hundred accounts per instrument | Tiny books where impact is negligible |
| Rebalance method | Heuristic: bands, sell-first, tax-aware lot choice | Optimiser: minimise tracking error plus costs plus tax, subject to constraints | Simple models, few sleeves | Direct indexing with hundreds of stocks, many constraints and tax lots |
| Compliance engine | Rules in code with versioned configuration | Bought compliance product | Few, stable rules and a strong engineering team | Many fund types and jurisdictions; the vendor maintains rule libraries |
| VaR method | Historical simulation with full revaluation | Parametric | Linear and non-linear holdings, fat tails matter | Quick intraday estimates for linear books, clearly labelled |
| Risk engine cadence | Overnight batch on end-of-day positions | Streaming intraday | Funds and robo books | Trading desks with intraday limits ([Chapter 9](#fin-risk-settlement)) |

### Regulatory and risk boundaries

This is an outline, not legal or tax advice. Check the current rules in every country.

| Area | What applies (in outline) | What it means for the system |
|---|---|---|
| Best execution | Advisers must look for the best terms reasonably available; for broker-dealers, FINRA Rule 5310's reasonable diligence factors; in the EU and UK, MiFID II's best-execution duty still applies, though RTS 28 reporting was removed | Execution policy in code: slicing, limits, review of markets and brokers; keep evidence of every decision |
| Trade aggregation and allocation | Advisers may commonly combine client orders only under a written allocation policy that treats clients fairly | Same average price for every account; allocation rule coded and tested |
| Wash sales (US) | IRS Publication 550: 30 days before or after, including husband, wife and IRA purchases; loss added to the replacement's cost | Household wash-sale windows; cost changes on replacement lots; correct tax reporting |
| Share matching (UK) | Same day, next 30 days, section 104 pool (HMRC CG51560) | Gains are temporary until the 30-day window ends |
| Fund diversification | UCITS 5/10/40 for UCITS; the US Investment Company Act "diversified" definition for funds that choose it; fund prospectus limits | Rules as settings for each fund; total after money movements; handling of active vs passive breaches |
| Restricted lists | Firm policy to manage inside information and conflicts of interest | Restricted list owned by compliance, with start dates, enforced before trading |
| Suitability | Models must match the customer's risk level | Choosing and changing models is audited; no silent model swaps |
| Model risk | Regulator guidance on model risk (for example SR 26-2 in US banking) as good practice | Model register, independent check, regular backtests |
| Record keeping | Broker-dealer and adviser record rules (for example SEC 17a-4(f)) | Orders, compliance decisions and allocations in WORM storage with a **locked** retention policy |

> **Mini-challenge:** at 08:30 on a rebalance day, the compliance service is down. The run has 9,000 drifted accounts, and the market opens in an hour. Should you trade the accounts that hold only ETFs (which "can't breach anything"), or stop?

<details><summary>Answer</summary>

Stop, because of rule 9 and the state machine. ETF-only accounts still need the wash-sale window, banned-instrument and cash checks. "Can't breach anything" is the same thinking that caused the LUMORA breach.

Waiting costs one more day of drift in accounts that already had it. Trading without checks costs a breach with no record that you took care.

</details>

**Bad patterns to name in design reviews:**

- the scheduler that starts one job per account in the same second;
- separate jobs that each place their own orders;
- compliance measured on yesterday's or this morning's NAV;
- a 10% rule without its 40% partner;
- rounding fractional shares up;
- a harvesting job that checks only its own account;
- a VaR in the board report with no backtest next to it.

## Data model and state machine

One run leaves a trail: what it saw, what it planned, what was blocked and what was sent.

### Tables

```mermaid
erDiagram
  MODEL_PORTFOLIO ||--o{ MODEL_WEIGHT : defines
  MODEL_PORTFOLIO ||--o{ ACCOUNT : assigned_to
  HOUSEHOLD ||--o{ ACCOUNT : groups
  ACCOUNT ||--o{ HOLDING : holds
  ACCOUNT ||--o{ TAX_LOT : holds
  HOUSEHOLD ||--o{ WASH_WINDOW : restricts
  REBALANCE_RUN ||--o{ DRIFT_RESULT : evaluates
  REBALANCE_RUN ||--o{ PROPOSED_ORDER : proposes
  PROPOSED_ORDER ||--o{ COMPLIANCE_RESULT : checked_by
  PROPOSED_ORDER }o--o| BLOCK_ORDER : netted_into
  BLOCK_ORDER ||--o{ CHILD_SLICE : released_as
  BLOCK_ORDER ||--o{ ALLOCATION : allocated_by
  ALLOCATION }o--|| ACCOUNT : credits
  MODEL_WEIGHT {
    string model_id FK
    int version
    string sleeve
    decimal target
    decimal abs_band
    decimal rel_band
  }
  REBALANCE_RUN {
    string run_id PK
    date business_date
    string state
    datetime snapshot_utc
    string rule_set_version
  }
  PROPOSED_ORDER {
    string order_id PK
    string run_id FK
    string account_id FK
    string instrument_id
    string side
    decimal quantity
    string reason
  }
  COMPLIANCE_RESULT {
    string order_id FK
    string rule_id
    string severity
    string message
    string override_by
  }
  BLOCK_ORDER {
    string block_id PK
    string instrument_id
    string side
    decimal net_quantity
    decimal limit_price
    decimal avg_fill_price
  }
  ALLOCATION {
    string block_id FK
    string account_id FK
    decimal quantity
    decimal price
  }
  WASH_WINDOW {
    string household_id FK
    string instrument_id
    date loss_sale_date
    date opens
    date closes
    string replacement_id
  }
```

*The household, not the account, owns the wash window. The proposed order, not the block, owns the compliance result.*

Key constraints in Azure SQL:

```sql
-- One proposed order per run, account, instrument and side: retries cannot duplicate.
ALTER TABLE robo.proposed_order
  ADD CONSTRAINT uq_proposed UNIQUE (run_id, account_id, instrument_id, side);

-- Allocations must exactly exhaust each block's filled quantity.
-- LEFT JOIN, so a filled block with no allocations at all is reported too.
SELECT b.block_id, b.filled_quantity, ISNULL(SUM(a.quantity), 0) AS allocated
FROM   robo.block_order AS b
LEFT JOIN robo.allocation AS a ON a.block_id = b.block_id
GROUP BY b.block_id, b.filled_quantity
HAVING ISNULL(SUM(a.quantity), 0) <> b.filled_quantity;

-- Fractional invariant: customer entitlements plus firm residual equal the omnibus position.
-- LEFT JOINs, so shares in the omnibus with no customer or residual rows still show as a break.
SELECT o.instrument_id, o.omnibus_quantity,
       ISNULL(SUM(h.quantity), 0) + ISNULL(r.residual_quantity, 0) AS books
FROM   robo.omnibus_position AS o
LEFT JOIN robo.holding       AS h ON h.instrument_id = o.instrument_id
LEFT JOIN robo.firm_residual AS r ON r.instrument_id = o.instrument_id
GROUP BY o.instrument_id, o.omnibus_quantity, r.residual_quantity
HAVING ISNULL(SUM(h.quantity), 0) + ISNULL(r.residual_quantity, 0) <> o.omnibus_quantity;
```

Compliance results and allocations are facts. Store them in append-only ledger tables, as in [Chapter 5](#fin-portfolio-nav), with digests in immutable storage.

> **Watch out!** A reconciliation query built on inner joins cannot see the worst break of all. This is a block that filled and was **never** allocated, or shared-account shares that no customer row claims. Both checks above use left joins for that reason. When you write a check, test it on the empty case first.

> **Mini-challenge:** the rebalance job crashes after saving half its planned orders. The scheduler restarts it with the same run id. What stops the second try from doubling the first half?

<details><summary>Answer</summary>

Two layers. The order ids are deterministic (a hash of run, account, sleeve and side), so the retry creates identical ids. And the `uq_proposed` rule on (run, account, instrument, side) rejects a second row.

The job should treat "already exists" as success and continue. Service Bus duplicate detection on the order id protects the send to the OMS (order management system) in the same way.

</details>

### The rebalance run state machine

```mermaid
stateDiagram-v2
  [*] --> Scheduled
  Scheduled --> Snapshotted: positions, prices, lots, flows frozen
  Snapshotted --> DriftEvaluated: bands checked per account
  DriftEvaluated --> Proposed: orders from drift, deposits, harvests
  Proposed --> ComplianceChecked: every rule run per order
  ComplianceChecked --> Netted: blocked orders held, rest netted
  Netted --> Releasing: block orders with slice schedule
  Releasing --> Releasing: next jittered slice
  Releasing --> Allocated: all slices done or rolled
  Allocated --> Reconciled: broker, omnibus and lots agree
  Reconciled --> [*]
  Snapshotted --> Aborted: stale prices or missing data
  ComplianceChecked --> Aborted: rule engine unavailable
  Aborted --> [*]
```

*If the rule engine is down, the run stops. Trading without compliance checks is not a reduced mode; it is a breach.*

**Edge cases and exceptions:**

- **Stopping after some slices have gone.** If the run fails in `Releasing`, part of a block has traded. The restart must continue from the recorded fills. It must not plan again from a new snapshot, or it will trade the filled part twice.
- **A block order that expires.** Blocked orders waiting for an override must expire at the end of the day, and their accounts are checked again tomorrow. Then an old approval cannot send yesterday's order into today's prices.

| From | To | Guard |
|---|---|---|
| Scheduled | Snapshotted | prices dated today for every held instrument; deposits and withdrawals cut off |
| Proposed | ComplianceChecked | every proposed order has a result for every active rule |
| ComplianceChecked | Netted | only Pass and Warn orders proceed; Block orders wait for an override or expire |
| Releasing | Allocated | filled plus rolled quantity equals the block quantity |
| Allocated | Reconciled | allocations sum to fills; omnibus invariant holds; lots updated |

## C# and Azure implementation

Four pieces of code do the work: they find drift, create orders, run compliance checks and calculate risk.

### The shape on Azure

```mermaid
flowchart LR
  subgraph data["Inputs"]
    MD["Event Hubs<br/>prices"]
    SQL["Azure SQL Database<br/>accounts, lots, models"]
  end
  subgraph pipe["Daily rebalance pipeline"]
    Job["Rebalance job on<br/>Azure Container Apps"]
    Rules["Compliance service on<br/>Azure Container Apps"]
    Cache["Azure Managed Redis<br/>restricted list and windows"]
  end
  subgraph exec["Execution"]
    SB["Service Bus<br/>block orders"]
    OMS["OMS and broker<br/>gateway"]
  end
  MD --> SQL
  SQL --> Job
  Job --> Rules
  Rules --> Cache
  Job --> SB
  SB --> OMS
  OMS --> SQL
  Job --> Blob["Storage Account<br/>immutable evidence"]
  Job --> KV["Key Vault"]
  Job --> Mon["Azure Monitor"]
```

*The job is a deterministic batch over a frozen snapshot. Service Bus sessions keyed by instrument keep each block's slices in order. The OMS is covered in [Chapter 7](#fin-trading-anatomy).*

| Concern | Choice | Why |
|---|---|---|
| Daily run | Azure Container Apps job, one run id per business day | Replayable: same snapshot and run id give the same orders and ids |
| Snapshot and results | Azure SQL Database; compliance results and allocations in append-only ledger tables | Joins across accounts, lots and orders; tamper-evident decisions |
| Block orders to the OMS | Service Bus with sessions per instrument and duplicate detection on the order id | Ordered slices per instrument; send-side dedupe, with idempotent consumers as in [sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) |
| Hot lookups | Azure Managed Redis for the restricted list and open wash windows | Fast reads during proposal; SQL stays the source of truth |
| Evidence | Immutable Blob Storage with a locked retention policy | Compliance decisions and allocations retained as WORM records |
| Risk batch | A separate Container Apps job for VaR and backtests after the close | Risk never blocks trading on compute; its limits feed tomorrow's compliance rules |

> **Why a Container Apps job, and not Azure Functions?** The rebalance is one run each day, with a start, an end and a run id. It holds a whole snapshot of accounts and lots. A Flex instance of Functions has at most 4,096 MB of memory, and a platform update leaves 10 minutes to finish. Functions needs no image, which is less work. **I'd change when** the run can be cut into small steps, one for each instrument. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

Exact SKUs, properties and API versions are shape only; check the current docs.

### 1. The drift detector

```csharp
namespace Apex.Robo.Rebalancing;

public sealed record ModelWeight(string Sleeve, decimal Target);            // 0.45m = 45%
public sealed record DriftBand(decimal AbsolutePoints, decimal Relative);    // 0.05m and 0.25m
public sealed record Position(string Sleeve, decimal Quantity, decimal Price) // Sleeve "CASH" has Price 1
{
    public decimal Value => Math.Round(Quantity * Price, 2);
}

public sealed record SleeveDrift(string Sleeve, decimal Target, decimal Actual, decimal AbsoluteDrift,
    decimal RelativeDrift, bool Breach);

public sealed record DriftReport(string AccountId, decimal TotalValue, IReadOnlyList<SleeveDrift> Sleeves)
{
    public bool NeedsRebalance => Sleeves.Any(s => s.Breach);
}

public static class DriftDetector
{
    // A big sleeve is held to the absolute band (5 points of 45%); a small sleeve to the
    // relative band (25% of 5% is 1.25 points), so neither is too loose nor too twitchy.
    public static DriftReport Evaluate(string accountId, IReadOnlyList<Position> positions,
        IReadOnlyList<ModelWeight> model, DriftBand band)
    {
        decimal total = positions.Sum(p => p.Value);
        if (total <= 0m) return new DriftReport(accountId, 0m, []);
        if (model.Sum(m => m.Target) != 1m) throw new InvalidOperationException("Model weights must sum to 100%.");

        var rows = model.Select(m =>
        {
            decimal actual = positions.Where(p => p.Sleeve == m.Sleeve).Sum(p => p.Value) / total;
            decimal abs = actual - m.Target;
            decimal rel = m.Target == 0m ? (actual > 0m ? 1m : 0m) : abs / m.Target;
            // The "5/25" style rule: whichever band is tighter for this sleeve wins.
            decimal threshold = Math.Min(band.AbsolutePoints, band.Relative * m.Target);
            bool breach = Math.Abs(abs) > threshold;
            return new SleeveDrift(m.Sleeve, m.Target, Math.Round(actual, 4), Math.Round(abs, 4), Math.Round(rel, 4), breach);
        }).ToList();
        return new DriftReport(accountId, total, rows);
    }
}

```

For the $108,000 account, `Evaluate` returns LRKUSE at 0.504 with +0.054 absolute and +0.12 relative drift, a **breach**. LRKINT, LRKBND and cash are inside their bands. The model-sum check raises an error on a model that does not add to exactly 100%.

**Edge cases and exceptions:**

- **Holdings outside the model.** The model may no longer have a sleeve you hold (say, an ETF removed from Moderate). That position counts in `total` but appears in no row. So it is never reported as drift and never sold. Add a row for every held sleeve, with a target of zero.

### 2. The rebalancer

```csharp
using System.Security.Cryptography;
using System.Text;

namespace Apex.Robo.Rebalancing;

public enum Side { Buy, Sell }

public sealed record ProposedOrder(string OrderId, string RunId, string AccountId, string Sleeve, Side Side,
    decimal Quantity, decimal EstimatedPrice)
{
    public decimal Notional => Math.Round(Quantity * EstimatedPrice, 2);
}

public sealed record RebalancePolicy(decimal MinTradeNotional, int QuantityDecimals, decimal CashBufferFloor);

public static class Rebalancer
{
    // Turns drift into orders for one account. Sells first, buys sized to the cash the sells release.
    // Quantities are floored (never round up into money the customer does not have).
    public static IReadOnlyList<ProposedOrder> Propose(string runId, string accountId,
        IReadOnlyList<Position> positions, IReadOnlyList<ModelWeight> model, RebalancePolicy policy,
        IReadOnlySet<string> buyBlockedSleeves)                       // for example open wash-sale windows
    {
        decimal total = positions.Sum(p => p.Value);
        var price = positions.Where(p => p.Sleeve != "CASH").ToDictionary(p => p.Sleeve, p => p.Price);
        var orders = new List<ProposedOrder>();

        foreach (var m in model.Where(m => m.Sleeve != "CASH").OrderBy(m => m.Sleeve, StringComparer.Ordinal))
        {
            decimal current = positions.Where(p => p.Sleeve == m.Sleeve).Sum(p => p.Value);
            decimal gap = Math.Round(m.Target * total, 2) - current;     // + buy, - sell
            if (Math.Abs(gap) < policy.MinTradeNotional) continue;
            if (gap > 0m && buyBlockedSleeves.Contains(m.Sleeve)) continue; // the cash waits; never wash
            decimal qty = Floor(Math.Abs(gap) / price[m.Sleeve], policy.QuantityDecimals);
            if (qty == 0m) continue;
            var side = gap > 0m ? Side.Buy : Side.Sell;
            orders.Add(new ProposedOrder(OrderId(runId, accountId, m.Sleeve, side), runId, accountId,
                m.Sleeve, side, qty, price[m.Sleeve]));
        }

        // Cash check: buys may not take cash below the floor.
        decimal cash = positions.Where(p => p.Sleeve == "CASH").Sum(p => p.Value);
        decimal available = cash + orders.Where(o => o.Side == Side.Sell).Sum(o => o.Notional) - policy.CashBufferFloor;
        decimal buys = orders.Where(o => o.Side == Side.Buy).Sum(o => o.Notional);
        if (buys > available && buys > 0m)
        {
            decimal scale = Math.Max(0m, available) / buys;
            orders = orders.Select(o => o.Side == Side.Sell ? o
                : o with { Quantity = Floor(o.Quantity * scale, policy.QuantityDecimals) })
                .Where(o => o.Quantity > 0m).ToList();
        }
        return orders.OrderBy(o => o.Side == Side.Sell ? 0 : 1).ThenBy(o => o.Sleeve, StringComparer.Ordinal).ToList();
    }

    private static decimal Floor(decimal value, int dp)
    {
        decimal f = (decimal)Math.Pow(10, dp);
        return Math.Floor(value * f) / f;
    }

    // Same run, account, sleeve and side always give the same id, so a retried run cannot double-trade.
    private static string OrderId(string runId, string accountId, string sleeve, Side side)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"{runId}|{accountId}|{sleeve}|{side}"));
        return "RB-" + Convert.ToHexString(bytes, 0, 10);
    }
}
```

The same account produces three orders: sell 64.8 LRKUSE ($5,832.00), buy 51 LRKBND ($3,672.00) and buy 27 LRKINT ($1,080.00). Their ids, such as `RB-B6FFF918BE08D4D1F99A`, are the same every time the run is repeated.

Passing `LRKUSE` in `buyBlockedSleeves` (an open wash window) leaves the LRKUSE sell as it is but would skip any LRKUSE buy. In real use, the household's replacement security takes that buy. Netting, slicing and allocation happen later, across accounts.

**Edge cases and exceptions:**

- **A model sleeve the account does not hold yet.** Prices come from `positions`, so an account with no LRKINT row makes `price["LRKINT"]` fail. Either include a zero-quantity position for every model sleeve, or pass a price list from the frozen snapshot. Do not let a new sleeve crash the whole run.

### 3. The pre-trade compliance chain

```csharp
namespace Apex.Compliance.PreTrade;

public enum Severity { Pass, Warn, Block }

public sealed record OrderIntent(string OrderId, string PortfolioId, string IssuerId, string InstrumentId,
    bool IsBuy, decimal Notional, DateOnly TradeDate);

// Everything a rule may look at, frozen at one moment so every rule sees the same world.
public sealed record PortfolioSnapshot(
    string PortfolioId,
    decimal NetAssetsAfterKnownFlows,                 // NAV minus redemptions already accepted for today
    IReadOnlyDictionary<string, decimal> IssuerExposure,
    DateTimeOffset AsOf);

public sealed record RuleResult(string RuleId, Severity Severity, string Message);

public interface IPreTradeRule
{
    string RuleId { get; }
    RuleResult Evaluate(OrderIntent order, PortfolioSnapshot snapshot);
}

public sealed class RestrictedListRule(IReadOnlySet<string> restrictedIssuers) : IPreTradeRule
{
    public string RuleId => "RESTRICTED_LIST";
    public RuleResult Evaluate(OrderIntent o, PortfolioSnapshot s) =>
        restrictedIssuers.Contains(o.IssuerId)
            ? new(RuleId, Severity.Block, $"{o.IssuerId} is on the restricted list.")
            : new(RuleId, Severity.Pass, "Not restricted.");
}

// A single-issuer cap measured on the post-trade, post-flow denominator.
public sealed class IssuerConcentrationRule(decimal hardLimit, decimal warnAt) : IPreTradeRule
{
    public string RuleId => "ISSUER_CONCENTRATION";
    public RuleResult Evaluate(OrderIntent o, PortfolioSnapshot s)
    {
        decimal before = s.IssuerExposure.GetValueOrDefault(o.IssuerId);
        decimal after = before + (o.IsBuy ? o.Notional : -o.Notional);
        decimal weight = after / s.NetAssetsAfterKnownFlows;
        if (!o.IsBuy) return new(RuleId, Severity.Pass, $"Sell reduces {o.IssuerId} to {weight:P2}.");
        if (weight > hardLimit) return new(RuleId, Severity.Block, $"{o.IssuerId} would be {weight:P2}, limit {hardLimit:P0}.");
        if (weight > warnAt) return new(RuleId, Severity.Warn, $"{o.IssuerId} would be {weight:P2}, warning at {warnAt:P0}.");
        return new(RuleId, Severity.Pass, $"{o.IssuerId} at {weight:P2}.");
    }
}

// The UCITS-style 5/10/40 diversification test (illustrative; check the fund's rules and the current law).
public sealed class FiveTenFortyRule : IPreTradeRule
{
    public string RuleId => "DIVERSIFICATION_5_10_40";
    public RuleResult Evaluate(OrderIntent o, PortfolioSnapshot s)
    {
        var after = new Dictionary<string, decimal>(s.IssuerExposure);
        after[o.IssuerId] = after.GetValueOrDefault(o.IssuerId) + (o.IsBuy ? o.Notional : -o.Notional);
        var weights = after.Values.Select(v => v / s.NetAssetsAfterKnownFlows).ToList();

        decimal max = weights.Max();
        decimal over5 = weights.Where(w => w > 0.05m).Sum();
        if (max > 0.10m) return new(RuleId, Severity.Block, $"Largest issuer {max:P2} exceeds 10%.");
        if (over5 > 0.40m) return new(RuleId, Severity.Block, $"Issuers above 5% total {over5:P2}, above 40%.");
        return new(RuleId, Severity.Pass, $"Max {max:P2}; issuers above 5% total {over5:P2}.");
    }
}

public sealed class WashSaleWindowRule(IReadOnlyDictionary<string, DateOnly> lossSaleDates) : IPreTradeRule
{
    public string RuleId => "WASH_SALE_WINDOW";
    public RuleResult Evaluate(OrderIntent o, PortfolioSnapshot s)
    {
        if (!o.IsBuy || !lossSaleDates.TryGetValue(o.InstrumentId, out var soldAt))
            return new(RuleId, Severity.Pass, "No open loss window.");
        int days = Math.Abs(o.TradeDate.DayNumber - soldAt.DayNumber);
        return days <= 30
            ? new(RuleId, Severity.Block, $"Buy is {days} days from a loss sale of {o.InstrumentId}.")
            : new(RuleId, Severity.Pass, "Outside the 30-day window.");
    }
}

public sealed record ComplianceDecision(string OrderId, Severity Outcome, IReadOnlyList<RuleResult> Results,
    DateTimeOffset SnapshotAsOf, string RuleSetVersion);

public sealed class PreTradeChain(IReadOnlyList<IPreTradeRule> rules, string ruleSetVersion)
{
    // Every rule runs, even after a block, so compliance sees the full picture in one record.
    public ComplianceDecision Check(OrderIntent order, PortfolioSnapshot snapshot)
    {
        var results = rules.Select(r =>
        {
            try { return r.Evaluate(order, snapshot); }
            catch (Exception ex) { return new RuleResult(r.RuleId, Severity.Block, $"Rule failed closed: {ex.Message}"); }
        }).ToList();
        var outcome = results.Max(r => r.Severity);
        return new ComplianceDecision(order.OrderId, outcome, results, snapshot.AsOf, ruleSetVersion);
    }
}
```

The crisis snapshot has net assets after money movements $46,500,000 and LUMORA $4,200,000. With it, a $500,000 LUMORA buy returns **Block**: 10.11% against a 10% limit. The 5/10/40 rule's largest-issuer check agrees. With the morning NAV of $50,000,000 instead, it would have returned **Warn** at 9.40%. That is exactly what went wrong.

For the made-up UCITS fund, buying $2,000,000 of issuer F returns **Block**: issuers above 5% total 42.50%.

Design points:

- the snapshot is frozen once per run, so every rule sees the same data;
- every rule runs, even after a block;
- an error inside a rule becomes a Block ("fail closed");
- the decision records the rule-set version, so an auditor can replay it.

**Edge cases and exceptions:**

- **Dividing by zero or a negative total.** In a fund that is closing down, withdrawals can exceed net assets, so `NetAssetsAfterKnownFlows` is zero or negative. The concentration rule then fails or returns nonsense. The chain's fail-closed catch turns this into a Block, which is right for such a fund.
- **Wash windows keyed by instrument.** `WashSaleWindowRule` only sees the instrument id that was sold. Tax advisers may decide two different tickers are substantially identical. Then map both to one group id and key the window on the group.

### 4. Historical VaR, expected shortfall and the backtest

```csharp
namespace Apex.Risk;

public sealed record VarResult(decimal Confidence, int Observations, int TailIndex, decimal VaR, decimal ExpectedShortfall);

public sealed record BacktestResult(int Days, int Exceptions, double Expected, double KupiecLr, bool RejectAt95, string BaselZone);

public static class HistoricalVar
{
    // pnl: one value per scenario day, in money, for TODAY's positions revalued with each
    // historical day's market moves (not the P&L the portfolio actually had back then).
    // Convention used here: VaR is the k-th worst loss with k = ceil(n * (1 - confidence)).
    // ES is the average of the k worst losses. Write your convention down; desks differ.
    public static VarResult Compute(IReadOnlyList<decimal> pnl, decimal confidence)
    {
        if (confidence is <= 0.5m or >= 1m) throw new ArgumentOutOfRangeException(nameof(confidence));
        if (pnl.Count < 100) throw new ArgumentException("Too few scenarios for a meaningful tail.");

        var sorted = pnl.OrderBy(x => x).ToArray();                 // worst (most negative) first
        int k = (int)Math.Ceiling(pnl.Count * (1m - confidence));
        decimal var = -sorted[k - 1];
        decimal es = -sorted.Take(k).Average();
        return new VarResult(confidence, pnl.Count, k, Math.Round(var, 2), Math.Round(es, 2));
    }

    // Kupiec proportion-of-failures test: is the exception count consistent with the confidence level?
    public static BacktestResult Backtest(IReadOnlyList<decimal> actualPnl, IReadOnlyList<decimal> varForecasts,
        decimal confidence)
    {
        if (actualPnl.Count != varForecasts.Count) throw new ArgumentException("Series must align day by day.");
        int t = actualPnl.Count;
        int x = actualPnl.Zip(varForecasts).Count(d => d.First < -d.Second);   // loss worse than VaR
        double p = 1 - (double)confidence;
        double lr = Kupiec(t, x, p);

        // The Basel traffic light is defined for 99% VaR over 250 days; shown only in that case.
        string zone = confidence == 0.99m && t == 250 ? x <= 4 ? "green" : x <= 9 ? "yellow" : "red" : "n/a";
        return new BacktestResult(t, x, t * p, lr, lr > 3.841, zone);       // 3.841 = chi-square, 1 df, 95%
    }

    private static double Kupiec(int t, int x, double p)
    {
        double LogLik(double q) =>
            (t - x) * Math.Log(1 - q) + (x == 0 ? 0 : x * Math.Log(q));
        double observed = (double)x / t;
        if (x == 0) return -2 * (LogLik(p) - 0);
        if (x == t) return -2 * (LogLik(p) - 0);
        return -2 * (LogLik(p) - LogLik(observed));
    }
}
```

On the fund's 250 scenarios, `Compute` returns 95% VaR $735,000 (13th worst) with ES $1,036,923.08, and 99% VaR $1,305,000 (3rd worst) with ES $1,430,000. `Backtest` on Nisha's first 99% forecast of $988,550 counts 11 exceptions, a Kupiec statistic of 15.89 and a **red** zone.

At 95% ($699,125) it counts 23 exceptions and a statistic of 7.52. Both reject the model.

Two notes. The profit and loss list must be **today's positions valued under each past day's moves**, not the fund's actual past results. Otherwise the VaR describes last year's portfolio. And the Kupiec statistic is calculated in `double`, because it is a statistic, not money.

### Production checklist

- [ ] One daily pipeline plans all trades: rebalances, deposits, withdrawals, dividends and harvests.
- [ ] Drift uses bands for each sleeve (the tighter of absolute and relative), set and versioned by the investment committee.
- [ ] Model changes are released in groups; model weights are checked to add to exactly 100%.
- [ ] Buys and sells are netted per instrument across accounts before anything leaves.
- [ ] Block orders are sliced with random timing and a participation cap; no robo trading in the first minutes; never a market order without a limit.
- [ ] Allocation gives every account the block's average price, in proportion, by a rule in code; allocations add up to fills.
- [ ] Fractional quantities are rounded down; customer parts plus firm leftover equal the shared account position daily.
- [ ] Wash-sale windows are per household, look back and forward 30 days, and apply to every buy from every source.
- [ ] UK sales are matched same day, then 30 days forward, then the pool; gains stay temporary for 30 days.
- [ ] Pre-trade compliance runs on a frozen snapshot with the total after the trade and money movements; results and overrides are stored with the rule-set version.
- [ ] Rules fail closed; the run stops if the rule engine is not available.
- [ ] Post-trade compliance runs daily for passive breaches, tracking the time allowed to fix them.
- [ ] VaR is historical (or another choice with a reason). It is backtested daily with Kupiec and the traffic light. Every report shows it next to its backtest.
- [ ] Every quant model has an owner, an independent checker, a list of assumptions and a review trigger.
- [ ] Order ids are deterministic; Service Bus duplicate detection and idempotent consumers make repeats harmless.
- [ ] Writers to the same account (rebalance, deposit, withdrawal) go one at a time per account, or use optimistic concurrency ([Databases track](#db-concurrency)).
- [ ] Alerts fire on run stages, slice fills and compliance blocks (covered in the [Observability and SRE track](#sre-story)).

## War stories

After each story, ask what would have shown the trouble one day earlier.

> **War story:** *The model change that traded every account.* A robo platform changed the bond share of its Moderate model by five points. It released the change on a Tuesday evening. Wednesday's drift check found every Moderate account out of band and released one huge block. Slicing protected the price. But the trading costs and taxable gains were real. **Lesson:** a model change is a migration. Release it in groups, and try to move accounts using new cash first. Show the committee the estimated trading and tax before approval.

> **War story:** *A risk number nobody owned.* A fund's daily VaR came from a vendor model. After an upgrade, its volatility window quietly got shorter. Reported VaR fell by a third overnight, limits looked loose, and positions grew. The backtest went yellow, then red, over the next quarter, but nobody was named to read it. **Lesson:** a backtest without an owner and a trigger is only decoration. Put the exception count next to the VaR in the report, and name who must act at yellow.

> **War story:** *A public example of an algorithm that ignored price.* On 6 May 2010, there was a large automatic sell program in E-mini futures (stock index contracts). It was about 75,000 contracts, worth roughly $4.1 billion. It traded at a target of 9% of market volume with no regard to price or time. As buyers pulled back, it helped cause the Flash Crash, a sudden market fall (joint CFTC-SEC staff report, 30 September 2010). **Lesson:** a participation cap alone is not enough. A rebalancer also needs price limits. It must be able to pause when the market stops behaving normally.

## Interview corner

Practise these design answers. Say your own version first, then check what you missed.

**Q1. Design a rebalancer for 200,000 robo accounts.**

Every day, value every account on a frozen snapshot. Check drift for each sleeve against the tighter of an absolute and a relative band.

- Create orders for breaching accounts together with deposits, withdrawals and harvests.
- Sell first and size buys to the cash available.
- Prefer rebalancing with new cash, choose highest-cost lots in taxable accounts, and round fractions down.
- Run pre-trade compliance on each order.
- Net buys against sells per instrument.
- Send blocks in randomly timed slices with a participation cap and limits.
- Share out the average price in proportion, and check lots and the shared account.

"And if the run stops after slice 5 of 12?" Prakash asks next.

"It goes on from the recorded fills," you say. "It never plans again from a new snapshot, or it sells the same shares twice."

Deterministic order ids make the run safe to replay. See [Interview bank · Tier 2](#fin-interview-tier2).

**Q2. How do you stop tax-loss harvesting from creating wash sales?**

Treat the household as one unit, because US wash sales count purchases by a husband or wife and in IRAs. Before harvesting, look back 30 days for purchases, including reinvested dividends. After harvesting, open a 31-day window that blocks buying the sold security from every source.

Send those buys to a replacement on a different index. Pay that security's dividends as cash during the window. For the UK, remember it is a matching rule that looks 30 days forward.

And say it is not tax advice: "substantially identical" needs a tax lawyer.

**Q3. Your pre-trade concentration check passed, but the fund breached its 10% limit the same day. How?**

The wrong bottom number. The check divided by the morning NAV. But the fund had accepted withdrawals that shrank net assets from $50.0M to $46.5M.

So a $4.7M position was 9.40% on paper and 10.11% in reality. Measure against net assets after known money movements, with the trade included, on a frozen snapshot. Also run post-trade compliance, and classify the breach: it is active, because our trade caused it, so fix it quickly.

**Q4. Explain VaR and how you'd know whether to trust it.**

One-day 99% VaR is the loss that should be passed on only 1 day in 100. It says nothing about how bad that day is, which is why expected shortfall averages the worst days. I would prefer historical simulation over a normal curve for returns with fat tails.

I would backtest daily. I would count exceptions over 250 days and compare them with the expected 2.5. I would use the Basel traffic light and the Kupiec test, and check if they come together. Our parametric model had 11 exceptions, which is red. Kupiec was 15.89 against 3.84, so the model was rejected.

More in [Interview bank · Tier 1](#fin-interview-tier1) and Tier 3.

## Check your understanding

1. **Recall:** what does the 5/25 rule do for a 5% cash sleeve and for a 45% equity sleeve?

<details><summary>Answer</summary>

It uses the tighter band for each. Cash gets 25% × 5% = 1.25 points. Shares get 5 points (25% of 45% would be 11.25). So small sleeves cannot disappear, and big ones cannot wander far.

</details>

2. **What happens if** the deposit job and the rebalancer place orders separately on the same morning?

<details><summary>Answer</summary>

They cannot be netted. So the firm buys and sells the same ETF against itself in the market, paying spreads and price impact on both sides. In taxable accounts, the deposit buy can also turn a harvested loss into a wash sale.

</details>

3. **Which would you choose:** a 10% participation cap alone, or a 10% cap plus a per-slice limit price and a pause rule?

<details><summary>Answer</summary>

The cap plus limits and a pause. A cap alone sells faster as volume rises in a falling market. The Flash Crash sell program ran at a fixed share of volume with no regard to price.

</details>

4. **Recall:** in the US, which purchases can disallow a harvested loss?

<details><summary>Answer</summary>

Substantially identical securities bought within 30 days before or after the sale, including by a husband or wife and in an IRA, and including reinvested dividends. The blocked loss is added to the cost of the replacement shares.

</details>

5. **What happens if** pre-trade compliance divides by this morning's NAV on a day with large accepted redemptions?

<details><summary>Answer</summary>

Limits look looser than they are. A position that is 9.40% of the morning NAV can be 10.11% of the net assets after money movements. That is an active breach the check said was fine.

</details>

6. **Which would you choose** to trust: a VaR with 3 exceptions in 250 days, or one with 0?

<details><summary>Answer</summary>

The one with 3. The expected number is 2.5, and three fits a 99% model. Zero exceptions fails Kupiec (statistic 5.03 against 3.84). That model is too careful to tell you anything precise.

</details>

## Key takeaways

1. **Rebalance on drift, with a band for each sleeve,** and never trade every account at the same moment.
2. **One pipeline for all trades** lets you net buys against sells, apply tax rules across the household and check compliance on the whole day.
3. **Slice with random timing, cap participation, use limits,** and give one average price to everyone in a block.
4. **Round fractions down and check the shared account.** Customer parts plus the firm's leftover equal the shares held.
5. **Avoiding wash sales is a household rule on every buy,** not a feature of the harvesting job. The UK's rule looks forward only, not both ways.
6. **Compliance uses the right total,** fails closed and records every result with its rule-set version.
7. **Risk numbers need backtests and owners.** VaR without an exception count next to it is a guess.

## Next steps

- [Chapter 7 · Anatomy of a trading platform: OMS, EMS, market data and FIX](#fin-trading-anatomy)
- [Chapter 5 · Portfolio accounting, NAV and performance](#fin-portfolio-nav)

## Sources

- IRS: [Publication 550, Investment Income and Expenses](https://www.irs.gov/publications/p550) (wash sales, basis).
- HMRC Capital Gains Manual: [CG51560](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560) and [CG51575](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51575) (share matching and the section 104 pool).
- FINRA: [Rule 5310, Best Execution and Interpositioning](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310).
- ESMA: [MiFID II and MiFIR review](https://www.esma.europa.eu/trading/mifid-ii-and-mifir-review) (best execution reporting changes).
- UCITS Directive 2009/65/EC, [consolidated text on EUR-Lex](https://eur-lex.europa.eu/eli/dir/2009/65/2026-04-16/eng) (investment and diversification limits).
- CFTC and SEC staff: [Findings regarding the market events of May 6, 2010](https://www.sec.gov/news/studies/2010/marketevents-report.pdf).
- Basel Committee on Banking Supervision: the supervisory framework for backtesting internal market-risk models (the traffic-light approach). Also the later move from VaR to expected shortfall for market risk (check the current standards on bis.org).
- Paul Kupiec, "Techniques for verifying the accuracy of risk measurement models", *Journal of Derivatives*, 1995; Peter Christoffersen, "Evaluating interval forecasts", *International Economic Review*, 1998.
- Board of Governors of the Federal Reserve System: [SR 26-2, Revised Guidance on Model Risk Management](https://www.federalreserve.gov/supervisionreg/srletters/SR2602.htm) (April 2026, it replaced SR 11-7).
- Microsoft Learn: [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions), [duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) and [immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview).
- Microsoft Learn: [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq) (move to Azure Managed Redis).
- Books, in general terms: Philippe Jorion, *Value at Risk*; Larry Harris, *Trading and Exchanges*; Richard Grinold and Ronald Kahn, *Active Portfolio Management*.
