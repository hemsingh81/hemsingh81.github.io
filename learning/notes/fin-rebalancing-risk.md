---
title: Chapter 6 · Portfolio construction, rebalancing and risk
track: Finance Domain
date: 2026-12-02
summary: How model portfolios become orders without moving the market, using drift bands, netting, batching with randomised timing and fractional shares, how tax-loss harvesting avoids wash sales, how pre-trade compliance enforces concentration limits, restricted lists and fund rules, and how volatility, beta, Sharpe, Sortino, drawdown, VaR and expected shortfall are calculated and backtested, worked through the 09:30 sell-off at ApexWealth & Trade.
---

## In short

A robo-advisor promises each customer a **mix**: say 45% US shares, 15% international shares, 35% bonds and 5% cash. Markets move every day, so the real mix **drifts** away from the promise. **Rebalancing** is the act of selling what has grown too big and buying what has shrunk, to bring the mix back. It sounds like arithmetic. At scale it is market microstructure, tax law and risk management at once.

Four ideas carry the chapter:

1. **Rebalance on drift, not on the calendar alone, and never all at once.** Check every account daily against **bands** (for example 5 percentage points, or 25% of the target, whichever is tighter). Only accounts outside their bands trade. Then **net** buys against sells across accounts, **batch** what remains, and release it in slices with **randomised timing** so you don't become the market.
2. **Tax is part of the trade.** In taxable accounts, choose which lots to sell, harvest losses when they're worth it, and block repurchases that would turn a harvested loss into a **wash sale** (US: 30 days before or after the sale, across the customer's linked accounts).
3. **Compliance runs before the order leaves, on the right denominator.** Concentration limits, restricted lists and fund diversification rules (such as the UCITS 5/10/40 rule) are checked **pre-trade**, against the portfolio **after** the trade and **after** the day's known flows.
4. **A risk number you haven't backtested is a guess.** Volatility, beta, Sharpe, Sortino and drawdown describe the past. **VaR** and **expected shortfall** estimate bad days; a **backtest** counts how often reality was worse than the estimate and tells you whether to believe it.

Key facts to anchor on:

- **US wash sale rule:** a loss is disallowed if substantially identical securities are bought within **30 days before or after** the sale (a 61-day window), including purchases by a spouse or in an IRA; the disallowed loss is added to the replacement shares' basis (IRS Publication 550).
- **UK:** disposals are matched first with same-day acquisitions, then with acquisitions in the **next 30 days** ("bed and breakfasting"), then with the section 104 pool. It is a matching rule, not a disallowance rule.
- **UCITS diversification**, in outline: at most 10% of assets in one issuer, and holdings above 5% may total at most 40%, with exceptions (check the current rules).
- **Basel traffic light** for 99% VaR over 250 days: up to 4 exceptions is green, 5 to 9 yellow, 10 or more red (check the current rules for your regime).

This chapter is not investment, tax or legal advice. Every tax example is illustrative; rules differ by country and change often.

> 🔗 **Deep dive:** tax lots, cost basis and lot relief methods are built in [Chapter 5](#fin-portfolio-nav), along with the NAV that compliance limits are measured against. How an order actually reaches a venue, through an OMS, an EMS and FIX, is [Chapter 7](#fin-trading-anatomy). Pre-trade risk for a trading platform, as opposed to a fund, is [Chapter 9](#fin-risk-settlement).

## The financial crisis

### Year 2, month 9, Monday 09:30: everyone sells at once

By month 9 of year 2, ApexWealth's robo-advisor managed **182,000 accounts** in the US. Smita Chandran, head of asset management, owns the model portfolios. The rebalancer, built in year 2's first months, worked on a simple rule: **on the first business day of each quarter, at the market open, bring every account back to its model.**

The previous quarter had been a strong one for US shares. On Monday, the first business day of the quarter, 141,000 accounts held too much of the **Larkspur Total US Equity ETF (LRKUSE)**, a fictional fund that tracks the broad US market (every Larkspur fund in this chapter is fictional). At **09:30:00** a scheduler started 141,000 jobs. Each sent a **market order** to sell that account's excess LRKUSE, and a market order to buy the bond ETF, **Larkspur Core Bond ETF (LRKBND)**. The same minute, the recurring-deposit job bought LRKUSE for 41,000 other accounts. Nobody had connected the two.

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
    11.00 : Hrishikesh shows Smita the LRKUSE one-minute chart
  section Week 2
    Wednesday : First wash-sale complaint from a customer's accountant
    Friday : Damodar asks Ambika for the VaR backtest, there is none
```

*The orders were correct one by one. Together they were 2.8 times the volume that normally trades in LRKUSE in the first five minutes.*

The numbers Hrishikesh Apte, head of trading technology, put on the screen:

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

*Most of the cost was ApexWealth's own orders pushing the price down against its own customers.*

Sudha Kelkar, head of compliance, treated it as a **best execution** question. An investment adviser must seek the most favourable terms reasonably available for its clients' trades; for broker-dealers, FINRA Rule 5310 asks for "reasonable diligence to ascertain the best market", weighing price, volatility, liquidity, size and the number of markets checked. Sending 141,000 market orders into the opening minute with no regard to size was hard to defend. ApexWealth credited the estimated $1,206,600 back to the affected accounts.

### Wash sales: the harvest that undid itself

At 09:35, the **tax-loss harvesting** job ran. It sold LRKUSE lots that had been bought at around $96 to $100, before a spring dip, in 23,000 taxable accounts, realising losses customers could use against gains. A good idea, applied in the same hour that the deposit job was buying LRKUSE.

One customer, worked through:

| Date | Account | Event | Shares | Price | Effect |
|---|---|---|---|---|---|
| Month 4 | Taxable | Bought (lot L7) | 200 | $100.00 | basis $20,000 |
| Month 9, day 1, 09:30 | Taxable | Recurring deposit bought | 50 | $90.40 | new lot L9 |
| Month 9, day 1, 09:35 | Taxable | Harvest sold L7 | 200 | $90.00 | loss $2,000 |
| Month 9, day 10 | IRA | Contribution bought | 30 | $91.00 | new IRA lot |

Under the US rule, the loss is disallowed to the extent substantially identical shares were bought within 30 days before or after the sale, **including in the customer's IRA**:

| Replacement purchase | Shares | Share of the $2,000 loss disallowed | Where it goes |
|---|---|---|---|
| L9, taxable, 5 minutes **before** the sale | 50 | 50/200 × $2,000 = $500 | Added to L9's basis: 50 × $90.40 + $500 = $5,020, or $100.40 a share |
| IRA purchase, 9 days after | 30 | 30/200 × $2,000 = $300 | Disallowed; commonly understood that IRA basis is not increased, so it may be lost for good (check the current rules) |
| **Loss still allowed** | | **$1,200** of the $2,000 | |

Across the 23,000 harvested accounts, wash sales disallowed about **$1.87M** of the **$9.2M** in harvested losses, and the customers' tax statements had to show the adjustments. The first complaint came from a customer's accountant, who asked why ApexWealth's "tax-smart" feature had generated wash sales by itself.

### A concentration breach in the fund

The same afternoon, the fund side made its own mistake. The **Apex Balanced Growth Fund**'s prospectus limits any single issuer to **10% of net assets**. Its rebalancer topped up Lumora Health (LUMORA):

| | Morning view (what the check used) | After the day's redemptions (reality) |
|---|---|---|
| Fund net assets | $50,000,000 | $50,000,000 − $3,500,000 = $46,500,000 |
| LUMORA before the trade | $4,200,000 | $4,200,000 |
| Buy | $500,000 | $500,000 |
| LUMORA after the trade | $4,700,000 | $4,700,000 |
| **LUMORA weight** | **9.40%**: warning only | **10.11%**: breach |

The pre-trade check divided by the morning NAV. By 16:00 the fund had accepted $3,500,000 of redemptions, known since 11:00, so the real denominator was smaller. The check passed a trade that created a breach. Because the firm's own trade caused it, Sudha classed it as an **active breach**, which must be corrected promptly: the fund sold $60,000 of LUMORA on Tuesday to get back to 9.98%.

### The VaR nobody had checked

On Friday, Damodar Pai, the Chief Risk Officer, read the incident reports and asked a question nobody could answer: "Our risk report says the fund's one-day 99% **value at risk** is $988,550. How many days in the last year did we lose more than that?"

Ambika Sawant, the quant and risk analyst, had built the VaR model in year 2's second month: parametric, normal distribution, volatility estimated from a calm year. It had never been **backtested**. She ran the backtest that afternoon:

| Test | Expected exceptions in 250 days | Actual | Verdict |
|---|---|---|---|
| 99% VaR, $988,550 | 2.5 | **11** | Basel traffic light: **red** |
| 95% VaR, $699,125 | 12.5 | **23** | Kupiec test rejects the model |

The model said a loss above $988,550 should happen about once every 100 trading days. It had happened 11 times in 250. Ambika was blunt in her note to Damodar: "The model assumed calm, normally distributed days. The real year had fatter tails. Nobody, including me, was required to check, so nobody did."

### What the review found

Smita, Hrishikesh, Sudha, Ambika and Damodar met with **you** on the following Monday.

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

*Four jobs, each correct alone, each blind to the others. The fix is one pipeline that sees every intended trade before any of them leaves.*

The design goal you agreed: **one rebalancing pipeline per day that computes every account's intended trades (rebalance, deposits, withdrawals, harvests) together, applies tax and compliance rules to the combined picture, nets what it can, and releases the rest gradually.** And a risk model that is tested every day against what actually happened.

## How the business actually works

### Model portfolios and target allocation

A **model portfolio** is a recipe: a list of building blocks, called **sleeves**, with a target weight for each. The customer answers questions about goals, time horizon and appetite for risk; the robo maps those answers to a model; the model decides what to buy. Smita's investment committee owns the models and changes them rarely, with a recorded decision.

| Model (US, illustrative) | LRKUSE, US equity | LRKINT, international equity | LRKBND, bonds | Cash |
|---|---|---|---|---|
| Conservative | 20% | 10% | 60% | 10% |
| **Moderate** | **45%** | **15%** | **35%** | **5%** |
| Growth | 65% | 25% | 7% | 3% |

The Indian business runs the same idea with rupee funds. A Moderate customer in Pune investing ₹10,00,000 (ten lakh):

| Sleeve (illustrative) | Target | Amount |
|---|---|---|
| Apex NIFTY 50 index fund | 50% | ₹5,00,000 |
| Apex short-duration debt fund | 40% | ₹4,00,000 |
| Apex liquid fund | 10% | ₹1,00,000 |

Two rules make models safe to run at scale. First, **weights sum to exactly 100%**, checked in code; a model at 99.9% leaves cash nobody planned for. Second, **a model change is a versioned event**. Changing Moderate's bonds from 35% to 30% on a Tuesday would otherwise make 100,000 accounts "drift" overnight and trade at once: the 09:30 problem in another costume. Model changes are rolled out in cohorts over days.

### Drift: absolute and relative bands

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
- **Relative band:** absolute drift divided by target. Cash is 1 point under a 5% target, which is 20% relative.

Each alone misbehaves. A 5-point absolute band lets a 5% cash sleeve fall to zero without complaint. A 20% relative band makes that same small cash sleeve trigger a trade on every wobble, and lets a 45% sleeve wander 9 points. A common heuristic, sometimes called the **5/25 rule**, uses whichever is **tighter** for each sleeve:

| Sleeve | Target | 5 points | 25% of target | Band used | Drift | Breach? |
|---|---|---|---|---|---|---|
| LRKUSE | 45% | 5.00 | 11.25 | **5.00** | +5.4 | **Yes** |
| LRKINT | 15% | 5.00 | 3.75 | **3.75** | −1.0 | No |
| LRKBND | 35% | 5.00 | 8.75 | **5.00** | −3.4 | No |
| Cash | 5% | 5.00 | 1.25 | **1.25** | −1.0 | No |

One sleeve breaches, so this account rebalances. The band values are illustrative; Smita's committee sets them per model.

> **Aha!** A band is a cost-benefit decision. Tighter bands keep the risk closer to the promise but trade more, which costs spreads, commissions and (in taxable accounts) realised gains. Wider bands are cheaper but let risk drift. There is no free setting, only a documented one.

### Calendar or threshold rebalancing?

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

*The 09:30 design sat bottom right: it paid for precision it didn't get, because the market moved against it. Positions are illustrative.*

ApexWealth moved to the **hybrid**: daily threshold checks with the 5/25 bands, plus a quarterly sweep that trades only accounts outside a tighter inner band. Because drift depends on each account's history of deposits and withdrawals, breaches now arrive spread across days.

### Trade generation: from drift to orders

For the breaching account, the rebalancer computes the gap to target for each sleeve, sells first, and sizes buys to the cash available:

| Sleeve | Value now | Target value (108,000 × weight) | Gap | Price | Order |
|---|---|---|---|---|---|
| LRKUSE | $54,432 | $48,600 | −$5,832 | $90.00 | **Sell 64.8 shares** |
| LRKINT | $15,120 | $16,200 | +$1,080 | $40.00 | **Buy 27 shares** |
| LRKBND | $34,128 | $37,800 | +$3,672 | $72.00 | **Buy 51 shares** |
| Cash | $4,320 | $5,400 | +$1,080 | | Kept from the sale |

The sale releases $5,832. Buys use $1,080 + $3,672 = $4,752. Cash rises by $1,080 to $5,400, exactly 5%. Real rebalancers add four refinements:

- **Minimum trade size.** Skip any order under, say, $25. Trading $3 of a bond ETF costs more in friction than the drift costs in risk.
- **Cash floor.** Never let buys take cash below a buffer that covers fees and pending withdrawals.
- **Tax-aware selling.** In taxable accounts, sell the highest-cost lots first ([Chapter 5](#fin-portfolio-nav)) and prefer to rebalance with **new deposits** and **dividends** instead of sales: buying the underweight sleeves with incoming cash fixes drift without realising any gain.
- **Partial rebalancing.** Trade back to the edge of an inner band rather than all the way to target; turnover drops sharply and tracking barely changes.

### Netting across accounts

At 09:30 in the crisis, 141,000 accounts sold LRKUSE while 41,000 bought it. Every share bought by one customer could have come from another customer's sale, with no market impact at all. That is **netting**.

Three accounts on one day:

| Account | Reason | LRKUSE |
|---|---|---|
| A | Rebalance, overweight | Sell 64.8 |
| B | New deposit | Buy 20.0 |
| C | Rebalance, overweight | Sell 10.2 |
| **Net** | | **Sell 55.0** |

Scale it to the crisis day: 1,260,000 shares to sell and 310,000 to buy net to **950,000 shares** to sell. A quarter of the market impact disappears before any order leaves.

Netting has a regulatory edge. Matching one customer's buy against another's sell inside the firm is a **cross**: depending on whether the firm acts as agent or principal, and on its broker-dealer arrangements, crossing may need disclosures, consent or a broker to execute it (check the current rules). The safe default at ApexWealth in year 2: send the **net** quantity to the broker as one block order, then **allocate** the block's single average price to every participating account, buyers and sellers alike, under a written allocation policy. Year 3's internal crossing engine changes this, as [Chapter 8](#fin-matching-engine) explains.

> **Watch out!** Allocation is where fairness is won or lost. If the block fills in parts at different prices, every account in the block must get the same average price, pro rata. Giving the best fills to some accounts (cherry-picking) is a serious regulatory breach. Write the allocation rule in code and test it, don't let a trader choose.

### Order batching with randomised timing

Even net, 950,000 shares is about 8% of a day's volume. Selling it in one minute moves the price; selling it across the day doesn't. The new release schedule:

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

*Slices start at jittered times inside their windows. On a heavy day, the leftover rolls to tomorrow rather than forcing the close.*

At the crisis-day scale, LRKUSE trades roughly 10,200,000 shares between 10:00 and 15:30 (illustrative). A 10% cap allows about 1,020,000 shares, enough for the 950,000 net sell in one day, at a fraction of the impact.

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

*Every source of trades goes through one pipeline. The harvest job and the deposit job no longer place orders of their own.*

The pattern here is the same one that tames a thundering herd in any system: spread the load with jitter. The system design track covers it in [the thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) and in [retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Fractional shares

A customer who deposits $250 into Moderate cannot buy "a share" of everything. Robo platforms buy **fractions**: the customer orders by dollar amount, and the platform allocates fractional quantities.

| Sleeve | Target | Dollars | Price | Quantity (floored to 6 places) | Charged, to the cent |
|---|---|---|---|---|---|
| LRKUSE | 45% | $112.50 | $90.00 | 1.250000 | $112.50 |
| LRKINT | 15% | $37.50 | $40.00 | 0.937500 | $37.50 |
| LRKBND | 35% | $87.50 | $72.00 | 1.215277 | $87.50 |
| Cash | 5% | $12.50 | | | |

Behind the scenes, exchanges trade whole shares. The platform (or its broker) buys whole shares into an **omnibus** account and records each customer's fraction in its books. The core invariant is simple and must be checked every day:

| LRKUSE fractional entitlements | Quantity |
|---|---|
| Customer 1 | 1.250000 |
| Customer 2 | 0.333333 |
| Customer 3 | 2.666666 |
| Customer 4 | 0.750000 |
| **Sum of customer entitlements** | **4.999999** |
| Whole shares held in omnibus | 5 |
| **Residual held by the firm** | **0.000001** |

Customer fractions plus the firm's residual must equal the whole shares held, exactly. **Floor** customer quantities, never round up: rounding up creates shares the omnibus doesn't hold. How the firm holds and trades the residual (for example as riskless principal) depends on its broker-dealer arrangements and the rules (check the current rules). Precision is typically 6 decimal places, but brokers differ, so store the precision per instrument and per broker rather than hard-coding it.

### Tax-loss harvesting and wash-sale avoidance

**Tax-loss harvesting (TLH)** means selling a holding that is below its cost to realise a loss, which can offset gains, and immediately buying something **similar but not substantially identical** so the portfolio's risk stays roughly the same.

The value is usually a **deferral**, not a gift. Sell 200 LRKUSE bought at $100 for $90 and you realise a $2,000 loss now. Buy a replacement at $90, and its basis is $90, so when you eventually sell it you'll have a gain that much larger. At an illustrative 24% tax rate, the $2,000 loss saves $480 now and may cost it back later, possibly at a lower long-term rate. Whether that's worth trading costs and complexity is a judgement Smita's committee makes with tax advice; this chapter is not tax advice.

**United States: the wash sale rule.** A loss is disallowed if substantially identical securities are bought **within 30 days before or after** the sale, a **61-day window**. Purchases by a spouse, a controlled corporation, or in an IRA or Roth IRA count. The disallowed loss is added to the basis of the replacement shares. "Substantially identical" isn't precisely defined; two ETFs tracking **different** indexes are commonly treated as not substantially identical, but check with tax advisers.

The design that avoids wash sales:

| Control | What it does |
|---|---|
| **Household view** | Treat taxable accounts, IRAs and a spouse's accounts at ApexWealth as one wash-sale group |
| **Look back 30 days** | Before harvesting, check purchases in the last 30 days (deposits, dividend reinvestments) |
| **Look forward 30 days** | After harvesting, open a **wash window** that blocks buys of the sold security in the whole group for 31 days |
| **Replacement security** | Route the group's buys of US equity to a different-index ETF during the window, for example a fictional **Larkspur Large Cap ETF (LRKLCP)** |
| **Dividends** | Switch dividend reinvestment for that security to cash during the window |
| **Swap back** | After day 31, optionally return to LRKUSE if the replacement drifts from the model's intent |

**United Kingdom: same-day and 30-day matching.** There is no "disallowance". Instead, a disposal is matched first with same-day acquisitions, then with acquisitions in the **30 days after**, then with the section 104 pool. Selling and buying back within 30 days (once called **bed and breakfasting**) simply matches the sale to the new purchase:

| | Pound amounts, illustrative |
|---|---|
| Pool before | 200 shares, cost £20,000 (£100 average) |
| Sell 200 at £90 | Proceeds £18,000 |
| Buy 200 back at £91, 10 days later | Cost £18,200 |
| Disposal matched with | The repurchase, not the pool |
| Loss realised | £18,000 − £18,200 = **−£200**, not −£2,000 |
| Pool afterwards | Still 200 shares at £20,000 |

The rest of the loss stays inside the pool's higher cost. Note the direction: the UK rule looks at acquisitions **after** the disposal, not before. A UK harvest must hold the replacement for more than 30 days, or buy a different security.

**India.** There is no direct equivalent of the US wash sale rule in the way it is commonly described, but tax authorities can question transactions without commercial substance, and rates and holding-period thresholds change with each budget. Treat any India harvesting feature as "check the current rules with a tax adviser".

> **Interview tip:** when asked to design TLH, the senior answer starts with the **household**, not the account. Wash sales cross account boundaries (spouse, IRA), so the wash-window check must run on every buy from every source, including deposits and dividend reinvestment, not just inside the harvesting job.

### Pre-trade compliance

**Pre-trade compliance** asks, for every proposed order: "If this trade happens, will any rule be broken?" It runs **before** the order leaves, so a breach is prevented, not detected. **Post-trade compliance** runs afterwards on actual holdings, catching what pre-trade can't see (market moves, flows).

| Rule type | Example at ApexWealth | Typical severity |
|---|---|---|
| **Restricted list** | An issuer about which the firm may hold inside information, for example because a director joined its board; Sudha owns the list, as part of the compliance programme in [Chapter 3](#fin-compliance) | Block |
| **Single-issuer concentration** | Fund: no issuer above 10% of net assets; robo direct-indexing accounts: no single stock above 5% | Block above limit, warn near it |
| **Fund diversification rules** | UCITS-style 5/10/40, or the US "diversified fund" test for funds that elect it (check the current rules) | Block |
| **Wash-sale window** | No buy of a security in an open wash window in the household | Block, and route to the replacement |
| **Prohibited instruments** | No leveraged or inverse ETFs, no shorting, in robo accounts | Block |
| **Cash and buying power** | No buy beyond settled cash plus proceeds of sales the same day | Block |

**The denominator rule.** A concentration limit is a fraction, and the crisis breach came from using the wrong bottom line. Measure against **net assets after today's known flows**, with the trade applied:

| | Value |
|---|---|
| Fund net assets this morning | $50,000,000 |
| Redemptions already accepted for today | −$3,500,000 |
| **Denominator** | **$46,500,000** |
| LUMORA after the proposed buy | $4,700,000 |
| **Weight** | **10.11%: block** |
| Largest buy that stays at or under 10% | $4,650,000 − $4,200,000 = $450,000 |

**The UCITS 5/10/40 test, in outline.** For a UCITS fund, broadly: no more than 10% of assets in transferable securities of one issuer, and the holdings above 5% may together total no more than 40%. There are exceptions (government securities, index-tracking funds, deposits), so check the current rules. A hypothetical $100M UCITS fund:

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

No single issuer breaks 10%, but crossing 5% moves F into the 40% bucket and breaks the aggregate. Engineers often implement the 10% check and forget the 40%.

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

*Every rule runs against the same frozen snapshot, and every result is recorded, even after a block, so compliance sees the whole picture.*

**Active and passive breaches.** A breach caused by the firm's own trade is **active** and normally must be fixed promptly. A breach caused by market moves or investor flows is **passive** and is often allowed a cure period, with the priority of correcting it in the investors' interest. Exact treatment depends on the fund's rules and regime; check them.

### Risk metrics with worked numbers

Risk numbers answer "how bumpy is the ride, and how bad can a bad day be?" Here is the Moderate model's last 12 months (partly simulated before launch, live since) against its benchmark blend:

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
| **Volatility** | How much returns wobble | standard deviation of monthly returns (2.088%) × √12 | **7.23%** a year |
| **Beta** | How much it moves when the benchmark moves 1% | covariance(model, benchmark) / variance(benchmark) = 0.0003856 / 0.0003460 | **1.11** |
| **Sharpe ratio** | Return above cash, per unit of total wobble | (7.72% − 4.00% risk-free, illustrative) / 7.23% | **0.51** |
| **Sortino ratio** | Return above cash, per unit of **downside** wobble only | (7.72% − 4.00%) / downside deviation 4.36% (monthly 1.258% × √12, below 0%) | **0.85** |
| **Maximum drawdown** | Worst fall from a peak | $99,066 / $104,861 − 1 | **−5.53%** |

Read them together. Beta above 1 says the model is a little more aggressive than its benchmark, which matches its higher return. Sortino is higher than Sharpe because much of the wobble was upward. The drawdown is the number customers *feel*: a $100,000 account showed $99,066 at the bottom, briefly below what they put in.

> **Watch out!** Annualising with √12 assumes months are independent and alike. Twelve monthly observations give a very rough volatility; quote it with the period it came from, and never compare a Sharpe ratio built on monthly data with one built on daily data without saying so.

#### Value at risk, three ways

**Value at risk (VaR)** answers: "On a normal bad day, how much could we lose?" Precisely: a one-day 99% VaR of $X means that on 99 days out of 100, the loss should be smaller than $X. It says **nothing** about how big the loss is on the hundredth day. That's what **expected shortfall** is for.

Ambika recalculated the fund's VaR on its $50,000,000 of net assets three ways.

**1. Historical simulation.** Take today's holdings, revalue them under each of the last 250 days' actual market moves, and sort the 250 results. The worst 15:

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

The convention used: with 250 scenarios, the 99% VaR is the k-th worst where k = ⌈250 × 1%⌉ = 3; for 95%, k = ⌈12.5⌉ = 13. Desks differ (some interpolate), so write yours down.

**2. Parametric (variance-covariance).** Assume daily returns are normal with volatility σ. Ambika's original model used σ = 0.85% a day, estimated from a calm year:

| Confidence | z-score | VaR % | VaR on $50M |
|---|---|---|---|
| 95% | 1.645 | 1.645 × 0.85% = 1.398% | **$699,125** |
| 99% | 2.326 | 2.326 × 0.85% = 1.977% | **$988,550** |
| 99%, 10 days (√10 scaling, assumes independent days) | 2.326 × √10 | 6.25% | $3,126,070 |

**3. Monte Carlo.** Fit a model of returns (here, a fat-tailed Student-t with 4 degrees of freedom, scaled to the same 0.85% daily volatility), simulate 10,000 days, sort, and read off the quantiles. One run with a fixed seed gave a 95% VaR of about **$640,000** and a 99% VaR of about **$1,119,000**. Another seed will differ by a few per cent; that sampling error is part of the answer. Monte Carlo earns its cost when portfolios hold options or other non-linear positions that the parametric method handles badly.

| Method | 95% VaR | 99% VaR | Main assumption |
|---|---|---|---|
| Historical | $735,000 | $1,305,000 | The last 250 days represent tomorrow |
| Parametric, normal | $699,125 | $988,550 | Returns are normal with a known σ |
| Monte Carlo, Student-t | ≈ $640,000 | ≈ $1,119,000 | The fitted distribution is right |

Notice the pattern: at 95% the methods roughly agree; at 99% the normal model is far lower than history. Normal distributions have thin tails, and markets do not.

#### Expected shortfall

**Expected shortfall (ES)**, also called conditional VaR, is the average loss **on the days beyond VaR**. Banking rules for market risk moved from 99% VaR toward 97.5% ES precisely because ES looks into the tail (check the current rules for your regime).

| Measure | Historical | Parametric, normal |
|---|---|---|
| 95% ES | average of the 13 worst = **$1,036,923** | σ × φ(1.645) / 0.05 × $50M = $876,442 |
| 97.5% ES | average of the 7 worst = **$1,227,857** | σ × φ(1.96) / 0.025 × $50M = $993,496 |

#### Backtesting VaR

A backtest compares each day's VaR forecast with the next day's actual P&L and counts **exceptions** (days when the loss exceeded VaR). For 99% VaR over 250 days you expect 2.5.

| Exceptions in 250 days (99% VaR) | Basel traffic-light zone |
|---|---|
| 0 to 4 | Green |
| 5 to 9 | Yellow |
| 10 or more | Red |

Ambika's 99% model had **11**: red. A sharper statistical check is the **Kupiec proportion-of-failures test**, a likelihood ratio comparing the observed exception rate (11/250 = 4.4%) with the promised one (1%):

| Test | Expected | Observed | Kupiec LR | Critical value, 95% | Verdict |
|---|---|---|---|---|---|
| 99% VaR | 2.5 | 11 | 15.89 | 3.84 | Reject the model |
| 95% VaR | 12.5 | 23 | 7.52 | 3.84 | Reject the model |

Too **few** exceptions is also a failure: a VaR that is never breached is probably too conservative, tying up capital or scaring the committee for nothing. The Kupiec test catches both directions. It doesn't catch **clustering** (all 11 exceptions in one bad month); tests of independence, such as Christoffersen's, do.

### Ambika's models

After the review, Ambika's VaR, Sharpe and rebalancing models stopped being spreadsheets and became **governed models**: registered, documented, validated by someone who didn't build them, and monitored. The same discipline the Enterprise Architecture track applies to AI models in [the model and agent register](#ea-data-ai/h-the-model-and-agent-register-your-memory) applies to quant models.

```mermaid
mindmap
  root((Ambika's model inventory))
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

*Every model has an owner, an independent validator, written assumptions and a test that would tell you it has stopped working.*

| Model register field | Example: fund VaR |
|---|---|
| Owner | Ambika Sawant |
| Independent validator | An external reviewer engaged by Damodar |
| Purpose and users | Daily risk limit for the fund; board risk report |
| Method and version | Historical simulation, 250 days, full revaluation, v2.1 |
| Key assumptions | The last year represents tomorrow; prices are accurate; positions are complete |
| Known limitations | Slow to react to regime change; ignores intraday liquidity |
| Ongoing test | Daily backtest with Kupiec and traffic light; monthly report to Damodar |
| Trigger for review | Yellow zone for two months, any red, or a change in fund strategy |

US banking supervisors' model risk guidance (often referred to as SR 11-7) is a well-known reference for this kind of governance, even for firms it doesn't directly bind; check the current guidance.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **One pipeline sees every intended trade.** Rebalances, deposits, withdrawals, dividend reinvestments and harvests are proposed together, so netting, tax and compliance see the whole day.
2. **Never trade everyone at once.** Drift-triggered accounts, cohorted model changes, no trading in the opening minutes, jittered slices and a participation cap.
3. **Never send a naked market order from an automated rebalancer.** Every order has a limit or a broker algorithm with a price cap.
4. **Model weights sum to exactly 100%,** and model changes are versioned and rolled out in cohorts.
5. **Floor fractional quantities.** Customer fractions plus the firm's residual equal the omnibus position, every day.
6. **Wash-sale checks run on every buy, for the household,** looking back and forward 30 days (US), whatever the source of the buy.
7. **Compliance is pre-trade, on a frozen snapshot, on the post-trade, post-flow denominator.** Post-trade compliance still runs, for passive breaches.
8. **Every rule result is stored,** with the snapshot time and the rule-set version. An override needs a named approver and a reason.
9. **A rule that throws fails closed** (block), never open.
10. **Block allocations give every account the same average price,** by a written, coded rule.
11. **Order ids are deterministic** from run, account, instrument and side, so a retried run cannot double-trade.
12. **No risk number without a backtest.** VaR is backtested daily; a red zone triggers model review.

### When to use which architecture

| Decision | Option A | Option B | Choose A when | Choose B when |
|---|---|---|---|---|
| Rebalance trigger | Daily threshold check | Calendar | Daily valuations exist and the pipeline is automated | Very small books, or regimes where clients expect a fixed date (still with bands) |
| Execution | Net, batch and slice through an OMS and broker algorithms | Per-account orders straight to the broker | Any scale beyond a few hundred accounts per instrument | Tiny books where impact is negligible |
| Rebalance method | Heuristic: bands, sell-first, tax-aware lot choice | Optimiser: minimise tracking error plus costs plus tax, subject to constraints | Simple models, few sleeves | Direct indexing with hundreds of stocks, many constraints and tax lots |
| Compliance engine | Rules in code with versioned configuration | Bought compliance product | Few, stable rules and a strong engineering team | Many fund types and jurisdictions; the vendor maintains rule libraries |
| VaR method | Historical simulation with full revaluation | Parametric | Linear and non-linear holdings, fat tails matter | Quick intraday estimates for linear books, clearly labelled |
| Risk engine cadence | Overnight batch on end-of-day positions | Streaming intraday | Funds and robo books | Trading desks with intraday limits ([Chapter 9](#fin-risk-settlement)) |

### Regulatory and risk boundaries

This is a map, not legal or tax advice. Check the current rules in every jurisdiction.

| Area | What applies (in outline) | What it means for the system |
|---|---|---|
| Best execution | Advisers must seek the most favourable terms reasonably available; for broker-dealers, FINRA Rule 5310's reasonable diligence factors; in the EU and UK, MiFID II's best-execution duty still applies though RTS 28 reporting was removed | Execution policy in code: slicing, limits, venue and broker review; keep evidence of every decision |
| Trade aggregation and allocation | Advisers commonly may aggregate client orders only under a written allocation policy that treats clients fairly | Same average price to every account; allocation rule coded and tested |
| Wash sales (US) | IRS Publication 550: 30 days before or after, including spouse and IRA purchases; loss added to replacement basis | Household wash-sale windows; basis adjustments on replacement lots; correct tax reporting |
| Share matching (UK) | Same day, next 30 days, section 104 pool (HMRC CG51560) | Provisional gains until the 30-day window passes |
| Fund diversification | UCITS 5/10/40 for UCITS; the US Investment Company Act "diversified" definition for funds that elect it; fund prospectus limits | Rules as configuration per fund; post-flow denominator; active vs passive breach handling |
| Restricted lists | Firm policy to manage inside information and conflicts | Restricted list owned by compliance, effective-dated, enforced pre-trade |
| Suitability | Models must match the customer's risk profile | Model assignment and changes are audited; no silent model swaps |
| Model risk | Supervisory model-risk guidance (for example SR 11-7 in US banking) as good practice | Model register, independent validation, ongoing backtests |
| Record keeping | Broker-dealer and adviser books-and-records rules (for example SEC 17a-4(f)) | Orders, compliance decisions and allocations in WORM storage with a **locked** retention policy |

**Anti-patterns to name in design reviews:** the scheduler that starts one job per account at the same second; separate jobs that each place their own orders; compliance measured on yesterday's or this morning's NAV; a 10% rule without its 40% partner; rounding fractional shares up; a harvesting job that checks only its own account; and a VaR in the board pack with no backtest beside it.

## Data model and state machine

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
SELECT b.block_id, b.filled_quantity, SUM(a.quantity) AS allocated
FROM   robo.block_order AS b
JOIN   robo.allocation  AS a ON a.block_id = b.block_id
GROUP BY b.block_id, b.filled_quantity
HAVING SUM(a.quantity) <> b.filled_quantity;

-- Fractional invariant: customer entitlements plus firm residual equal the omnibus position.
SELECT o.instrument_id, o.omnibus_quantity,
       SUM(h.quantity) + r.residual_quantity AS books
FROM   robo.omnibus_position AS o
JOIN   robo.holding          AS h ON h.instrument_id = o.instrument_id
JOIN   robo.firm_residual    AS r ON r.instrument_id = o.instrument_id
GROUP BY o.instrument_id, o.omnibus_quantity, r.residual_quantity
HAVING SUM(h.quantity) + r.residual_quantity <> o.omnibus_quantity;
```

Compliance results and allocations are facts; store them in append-only ledger tables, as in [Chapter 5](#fin-portfolio-nav), with digests in immutable storage.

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

*If the rule engine is down, the run aborts. Trading without compliance is not a degraded mode; it's a breach.*

| From | To | Guard |
|---|---|---|
| Scheduled | Snapshotted | prices dated today for every held instrument; deposits and withdrawals cut off |
| Proposed | ComplianceChecked | every proposed order has a result for every active rule |
| ComplianceChecked | Netted | only Pass and Warn orders proceed; Block orders wait for an override or expire |
| Releasing | Allocated | filled plus rolled quantity equals the block quantity |
| Allocated | Reconciled | allocations sum to fills; omnibus invariant holds; lots updated |

## C# and Azure implementation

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

*The job is a deterministic batch over a frozen snapshot. Service Bus sessions keyed by instrument keep each block's slices in order; the OMS is [Chapter 7](#fin-trading-anatomy)'s subject.*

| Concern | Choice | Why |
|---|---|---|
| Daily run | Azure Container Apps job, one run id per business day | Replayable: same snapshot and run id give the same orders and ids |
| Snapshot and results | Azure SQL Database; compliance results and allocations in append-only ledger tables | Joins across accounts, lots and orders; tamper-evident decisions |
| Block orders to the OMS | Service Bus with sessions per instrument and duplicate detection on the order id | Ordered slices per instrument; send-side dedupe, with idempotent consumers as in [sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) |
| Hot lookups | Azure Managed Redis for the restricted list and open wash windows | Fast reads during proposal; SQL stays the source of truth |
| Evidence | Immutable Blob Storage with a locked retention policy | Compliance decisions and allocations retained as WORM records |
| Risk batch | A separate Container Apps job for VaR and backtests after the close | Risk never blocks trading on compute; its limits feed tomorrow's compliance rules |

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

For the $108,000 account, `Evaluate` returns LRKUSE at 0.504 with +0.054 absolute and +0.12 relative drift, **breach**; LRKINT, LRKBND and cash inside their bands. The model-sum check throws on a model that doesn't add to exactly 100%.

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

The same account produces three orders: sell 64.8 LRKUSE ($5,832.00), buy 51 LRKBND ($3,672.00) and buy 27 LRKINT ($1,080.00), with ids like `RB-B6FFF918BE08D4D1F99A` that are identical every time the run is replayed. Passing `LRKUSE` in `buyBlockedSleeves` (an open wash window) leaves the LRKUSE sell untouched but would skip any LRKUSE buy; in production, the household's replacement security takes that buy instead. Netting, slicing and allocation sit downstream, across accounts.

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

Fed the crisis snapshot (post-flow net assets $46,500,000, LUMORA $4,200,000), a $500,000 LUMORA buy comes back **Block**: concentration 10.11% against a 10% limit, and the 5/10/40 rule's largest-issuer check agrees. Fed the morning NAV of $50,000,000 instead, it would have returned **Warn** at 9.40%, which is exactly what went wrong. For the hypothetical UCITS fund, buying $2,000,000 of issuer F returns **Block**: issuers above 5% total 42.50%.

Design points: the snapshot is frozen once per run so every rule sees the same world; every rule runs even after a block; an exception inside a rule becomes a Block ("fail closed"); and the decision records the rule-set version, so an auditor can replay it.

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

On the fund's 250 scenarios, `Compute` returns 95% VaR $735,000 (13th worst) with ES $1,036,923.08, and 99% VaR $1,305,000 (3rd worst) with ES $1,430,000. `Backtest` on Ambika's original 99% forecast of $988,550 counts 11 exceptions, a Kupiec statistic of 15.89 and a **red** zone; at 95% ($699,125) it counts 23 exceptions and a statistic of 7.52. Both reject the model.

Two notes. The P&L vector must be **today's positions revalued under each historical day's moves**, not the fund's actual past P&L, or the VaR describes last year's portfolio. And the Kupiec statistic is computed in `double` because it's a statistic, not money.

### Production checklist

- [ ] One daily pipeline proposes all trades: rebalances, deposits, withdrawals, dividends and harvests.
- [ ] Drift uses per-sleeve bands (tighter of absolute and relative), set and versioned by the investment committee.
- [ ] Model changes roll out in cohorts; model weights are checked to sum to exactly 100%.
- [ ] Buys and sells are netted per instrument across accounts before anything leaves.
- [ ] Block orders are sliced with jitter and a participation cap; no robo trading in the opening minutes; never a naked market order.
- [ ] Allocation gives every account the block's average price, pro rata, by a coded rule; allocations sum to fills.
- [ ] Fractional quantities are floored; customer fractions plus firm residual equal the omnibus position daily.
- [ ] Wash-sale windows are per household, look back and forward 30 days, and are enforced on every buy from every source.
- [ ] UK disposals are matched same-day, then 30 days forward, then the pool; gains stay provisional for 30 days.
- [ ] Pre-trade compliance runs on a frozen snapshot with the post-trade, post-flow denominator; results and overrides are stored with the rule-set version.
- [ ] Rules fail closed; the run aborts if the rule engine is unavailable.
- [ ] Post-trade compliance runs daily for passive breaches, with cure-period tracking.
- [ ] VaR is historical (or justified otherwise), backtested daily with Kupiec and the traffic light, and shown beside its backtest in every report.
- [ ] Every quant model has an owner, an independent validator, an assumptions register and a review trigger.
- [ ] Order ids are deterministic; Service Bus duplicate detection and idempotent consumers make replays harmless.
- [ ] Concurrent writers to the same account (rebalance, deposit, withdrawal) are serialised per account or use optimistic concurrency ([Databases track](#db-concurrency)).
- [ ] Run stages, slice fills and compliance blocks are alerted on (covered in the [Observability and SRE track](#sre-story)).

## War stories

> **War story:** *The model change that traded a whole book.* A robo platform changed its Moderate model's bond weight by five points and deployed it on a Tuesday evening. Wednesday's drift check found every Moderate account out of band and released one enormous block. Slicing saved the price, but the trading costs and realised gains in taxable accounts were real. **Lesson:** a model change is a migration. Roll it out in cohorts, prefer to move accounts with incoming cash, and show the committee the turnover and tax estimate before approving it.

> **War story:** *A risk number nobody owned.* A fund's daily VaR came from a vendor model whose volatility window quietly shortened after an upgrade. Reported VaR dropped by a third overnight, limits looked loose, and positions grew. The backtest went yellow, then red, over the next quarter, but nobody was named to read it. **Lesson:** a backtest without an owner and a trigger is decoration. Put the exception count beside the VaR in the report, and name who must act at yellow.

> **War story:** *A public example of an algorithm that ignored price.* On 6 May 2010, a large automated sell program in E-mini futures, about 75,000 contracts worth roughly $4.1 billion, executed at a target of 9% of volume with no regard to price or time, and interacted with liquidity withdrawal to help drive the Flash Crash (joint CFTC-SEC staff report, 30 September 2010). **Lesson:** a participation cap alone is not enough. A rebalancer also needs price limits and the ability to pause when the market stops behaving.

## Interview corner

**Q1. Design a rebalancer for 200,000 robo accounts.**

Daily, value every account on a frozen snapshot and check drift per sleeve against the tighter of an absolute and a relative band. Generate orders for breaching accounts together with deposits, withdrawals and harvests, sell first and size buys to available cash, prefer rebalancing with cash flows, choose highest-cost lots in taxable accounts, and floor fractional quantities. Run pre-trade compliance per order. Net buys against sells per instrument, release blocks in jittered slices with a participation cap and limits, allocate the average price pro rata, and reconcile lots and the omnibus position. Deterministic order ids make the run replayable. See [Interview bank · Tier 2](#fin-interview-tier2).

**Q2. How do you stop tax-loss harvesting from creating wash sales?**

Treat the household as the unit, because US wash sales count purchases by a spouse and in IRAs. Before harvesting, look back 30 days for purchases, including dividend reinvestment. After harvesting, open a 31-day window that blocks buys of the sold security from every source and routes them to a replacement that tracks a different index. Switch dividend reinvestment to cash for that security during the window. For the UK, remember it's a matching rule looking 30 days forward. And say it isn't tax advice: "substantially identical" needs tax counsel.

**Q3. Your pre-trade concentration check passed, but the fund breached its 10% limit the same day. How?**

Wrong denominator. The check divided by the morning NAV, but the fund had accepted redemptions that shrank net assets from $50.0M to $46.5M, so a position of $4.7M was 9.40% on paper and 10.11% in reality. Measure against net assets after known flows, with the trade applied, on a frozen snapshot. Also run post-trade compliance, and classify the breach: active, because our trade caused it, so it is corrected promptly.

**Q4. Explain VaR and how you'd know whether to trust it.**

One-day 99% VaR is the loss that should be exceeded on only 1 day in 100; it says nothing about how bad that day is, which is why expected shortfall averages the tail. I'd prefer historical simulation over a normal model for fat-tailed returns, and I'd backtest daily: count exceptions over 250 days, compare with the expected 2.5 using the Basel traffic light and the Kupiec test, and check clustering. Our parametric model had 11 exceptions, red, Kupiec 15.89 against 3.84, so it was rejected. More in [Interview bank · Tier 1](#fin-interview-tier1) and Tier 3.

## Key takeaways

1. **Rebalance on drift, with bands per sleeve,** and never trade every account at the same moment.
2. **One pipeline for all trades** lets you net buys against sells, apply tax rules across the household and see compliance on the whole day.
3. **Slice with jitter, cap participation, use limits,** and allocate one average price to everyone in a block.
4. **Floor fractions and reconcile the omnibus.** Customer fractions plus the firm's residual equal the shares held.
5. **Wash-sale avoidance is a household rule on every buy,** not a feature of the harvesting job. The UK's rule looks forward, not both ways.
6. **Compliance uses the right denominator,** fails closed and records every result with its rule-set version.
7. **Risk numbers need backtests and owners.** VaR without an exception count beside it is a guess.

## Sources

- IRS: [Publication 550, Investment Income and Expenses](https://www.irs.gov/publications/p550) (wash sales, basis).
- HMRC Capital Gains Manual: [CG51560](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560) and [CG51575](https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51575) (share matching and the section 104 pool).
- FINRA: [Rule 5310, Best Execution and Interpositioning](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310).
- ESMA: [MiFID II and MiFIR review](https://www.esma.europa.eu/trading/mifid-ii-and-mifir-review) (best execution reporting changes).
- UCITS Directive 2009/65/EC, [consolidated text on EUR-Lex](https://eur-lex.europa.eu/eli/dir/2009/65/2026-04-16/eng) (investment and diversification limits).
- CFTC and SEC staff: [Findings regarding the market events of May 6, 2010](https://www.sec.gov/news/studies/2010/marketevents-report.pdf).
- Basel Committee on Banking Supervision: the supervisory framework for backtesting internal market-risk models (the traffic-light approach), and the later move from VaR to expected shortfall for market risk (check the current standards on bis.org).
- Paul Kupiec, "Techniques for verifying the accuracy of risk measurement models", *Journal of Derivatives*, 1995; Peter Christoffersen, "Evaluating interval forecasts", *International Economic Review*, 1998.
- Board of Governors of the Federal Reserve System: SR 11-7, Supervisory Guidance on Model Risk Management (check the current guidance).
- Microsoft Learn: [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions), [duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) and [immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview).
- Microsoft Learn: [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq) (move to Azure Managed Redis).
- Books, in general terms: Philippe Jorion, *Value at Risk*; Larry Harris, *Trading and Exchanges*; Richard Grinold and Ronald Kahn, *Active Portfolio Management*.
