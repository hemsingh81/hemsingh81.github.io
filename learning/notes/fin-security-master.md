---
title: Chapter 4 · Asset classes, instruments and security master data
track: Finance Domain
date: 2026-12-02
summary: What equities, bonds, funds, ETFs, options and futures really are, with worked numbers for coupons, yield to maturity, clean and dirty prices and accrued interest; why ISIN, CUSIP, FIGI, ticker plus MIC, LEI and CFI each fail on their own; how to build a security master with a golden record, bitemporal history and reconciled vendor feeds; FX snapshots and triangulation; and how splits, dividends, mergers, spin-offs and ticker changes flow through adjustment factors and an idempotent corporate-action processor in .NET 10 on Azure.
---

## In short

A **security master** is the phone book of everything your customers can own. Every share, bond, fund unit and option contract has one entry, with its names, identifiers, currency, how its price is quoted and what has happened to it over time. Every other system, from portfolios and NAV to trading and tax, looks things up in it.

When the phone book is wrong, everything downstream is confidently wrong. That's the lesson of this chapter's crisis, where one missed **stock split** made 50,000 portfolios show a 900% gain.

The ideas to carry away:

1. **Never use a ticker as a primary key.** Tickers change, get reused and differ by exchange. Use your own permanent internal ID, and keep every external identifier in a cross-reference table with dates.
2. **No external identifier is perfect.** ISIN names the security but not where it trades. Ticker plus **MIC** names a listing but changes. CUSIP is licensed. FIGI is open and granular. LEI names the issuer, not the security. You need several, linked.
3. **History is bitemporal.** "What was true on 3 March?" and "what did we *believe* on 3 March?" are different questions. A security master must answer both.
4. **Corporate actions change positions, not history.** A 10-for-1 split multiplies shares by 10 and divides price by 10. You store raw prices once and apply **adjustment factors** when reading, never by rewriting old rows.
5. **Bonds aren't priced like shares.** A bond quoted at 101.25 costs 101.25% of its face value, plus **accrued interest** that the buyer pays the seller. Confusing the **clean** and **dirty** price is a classic and costly mistake.

Every security in this chapter is fictional, including the identifiers, which are made up but have valid check digits. Nothing here is investment, tax or legal advice.

> 🔗 **Deep dive:** the general idea of reference data shared across services is in [Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs), and master data governance at enterprise scale is in [Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions). Event sourcing, which pairs well with bitemporal records, is in [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

## The financial crisis

### Year 2, month 2, Monday 07:05: the 900% morning

ApexWealth & Trade launched its **robo-advisor** at the start of year 2. Customers answer a risk questionnaire, and the platform builds and maintains a diversified portfolio for them. By month 2 there are **210,000** managed portfolios. The model portfolio for growth investors holds a mid-sized industrial company, **NorthPeak Industries (ticker NPKIND)**, so **50,000** portfolios own some NPKIND.

Six weeks earlier, NorthPeak announced a **10-for-1 stock split**. Each share becomes ten shares, each worth a tenth as much. Nothing about the company changes. If you held 12 shares at $482.00, you now hold 120 shares at $48.20. Your $5,784.00 is still $5,784.00.

At 07:05 on the Monday the split took effect, the first customer emails arrived. By 07:30 there were 2,000.

Smita's phone buzzes on the kitchen counter before her coffee is poured. The support lead has sent one screenshot and four words: "Is this real? Urgent." On the screenshot, a customer's growth portfolio has gone from **$31,400** to **$83,456** overnight (illustrative figures for one customer), and the app has helpfully added a confetti animation for "a record day".

Nobody at ApexWealth has written a line of code since Friday. Nothing was deployed. The market isn't even open. Every wrong number on that screen was already sitting in a file somewhere, waiting for Monday.

> "My portfolio is up 900% overnight. Is this real? Can I withdraw it?"

**Smita Chandran**, head of asset management, opened her own test portfolio. It showed NPKIND at **$57,840.00** instead of $5,784.00. By 10:15, after the market opened, a different group of customers was writing in: their NPKIND holding had **fallen 90%**.

### What went wrong, number by number

ApexWealth's **portfolio** had two kinds of positions in NPKIND:

- **38,000 portfolios** held whole shares at the custodian (the firm that safekeeps securities). The custodian's position file applied the split overnight, so those positions arrived as **120 shares**.
- **12,000 portfolios** held fractional shares on ApexWealth's own internal books. Nobody had told the internal books about the split, so those positions stayed at, for example, **1.5 shares**.

Meanwhile, ApexWealth's **security master** didn't know about the split either. The corporate-actions file from its data vendor had been parsed, but the split record had a layout the parser didn't recognise, and it was skipped. So:

| Time | Position | Price used | Value shown | True value | Error |
|---|---|---|---|---|---|
| 07:00, before the open | 120 shares (custodian, split applied) | $482.00, last close, not adjusted | **$57,840.00** | $5,784.00 | **+900%** |
| 10:00, after the open | 120 shares | $48.20, live | $5,784.00 | $5,784.00 | Correct |
| 10:00, after the open | 1.5 shares (internal book, split not applied) | $48.20, live | **$72.30** | $723.00 | **−90%** |

At 10:20 the robo-advisor's rebalancer ran. It saw those 12,000 portfolios as badly **underweight** NPKIND, because 1.5 shares at $48.20 looked like a tiny holding, and it queued **buy** orders for all of them. **Ambika Sawant**, the quant who owns the rebalancing models, saw the order count spike on her dashboard and paused the rebalancer at 10:31, nine minutes before the orders would have gone to the broker.

```mermaid
timeline
  title Year 2, month 2, NPKIND split day
  section Before the open
    07.00 : Custodian positions show 10x shares
    07.05 : First customer emails about a 900 percent gain
    07.40 : Smita confirms the valuation is wrong
  section After the open
    09.30 : Live NPKIND price arrives at 48.20 dollars
    10.00 : Fractional portfolios now show minus 90 percent
    10.20 : Rebalancer queues buys for 12,000 portfolios
    10.31 : Ambika pauses the rebalancer
  section Afternoon
    13.00 : Venkatesh finds the skipped split record
    16.30 : Split applied, prices adjusted, portfolios correct
  section That week
    Wednesday : Performance history still shows a spike
    Friday : Ticker change breaks another security's history
```

*The split itself was announced six weeks earlier. Every system that needed to know had six weeks to find out.*

> **Mini-challenge:** a customer held **2** whole NPKIND shares at the custodian and **0.4** of a share on the internal fractional book. Before the open on split day, what did the app show for each part, and what was the true total?

<details><summary>Answer</summary>

The custodian part arrived as 20 shares, valued at the unadjusted $482.00 close: **$9,640.00**. The fractional part stayed at 0.4 shares, also at $482.00: **$192.80**. The app showed **$9,832.80**. The true value was 24 shares × $48.20 = **$1,156.80**. One customer, two different bugs, and a total that's wrong by a factor of about 8.5, which is why "it's up 900%" wasn't even consistent across customers.

</details>

### The ticker change, the same week

On Friday, a second problem surfaced. A fictional logistics company, **Vindhya Logistics**, had changed its name to Vindhya Global and its ticker from **VINDLG** to **VINDGL**.

ApexWealth's first portfolio service had been built in year 1, when the only "security" was cash, by a small team racing to launch. It used the **ticker as the primary key** of the security table. Positions, prices, tax lots and performance history all pointed at `"VINDLG"`. On Friday, the vendor feed delivered prices for `"VINDGL"`, so the system did the only thing it could: it created a **new security** called VINDGL with no history.

For **3,100** customers, the app showed that they had "sold" VINDLG and "bought" VINDGL. Their performance charts broke at Friday. Worse, the tax lots were re-created with Friday's date, so long-term holdings looked short-term, which would have printed wrong tax forms at year end. Nobody on that year-1 team did anything unreasonable; the schema simply had no way to say "this is the same security with a new name".

> **Aha!** A primary key makes a promise: "this value identifies this thing, forever". A ticker can't keep that promise, because the exchange and the company can change it on any Friday. Choose keys you control.

### The bond that cost 100 times too much

**Venkatesh Gowda**, who runs operations and reconciliation, found the third problem while reconciling the conservative model portfolio. It held a fictional corporate bond, **Kaveri Power 6.00% 2031**. The vendor quoted its price as **101.25**. ApexWealth's valuation engine, built for shares, read that as **$101.25 per bond**.

Bond prices are quoted as a **percentage of face value**. Each bond has a face value of $1,000, so the clean price is **$1,012.50**, and the buyer also owes **accrued interest** (explained below). The engine had valued 50 bonds at $5,062.50 instead of about **$51,083**. The conservative portfolios looked 90% smaller than they were, and their reported returns were nonsense.

```mermaid
flowchart TB
  subgraph root["Root causes"]
    R1["Corporate action<br/>record skipped"]
    R2["Ticker used as<br/>primary key"]
    R3["Price quote type<br/>not stored"]
  end
  subgraph sym["What customers saw"]
    S1["NPKIND up 900 percent<br/>38,000 portfolios"]
    S2["NPKIND down 90 percent<br/>12,000 portfolios"]
    S3["VINDLG sold, VINDGL bought<br/>3,100 portfolios"]
    S4["Bond holdings<br/>90 percent too small"]
  end
  R1 --> S1
  R1 --> S2
  R2 --> S3
  R3 --> S4
  S2 --> RB["Rebalancer queues<br/>12,000 wrong buys"]
```

*Three gaps in reference data, four kinds of wrong number, and one near-miss in trading.*

**Vishwanath Kamat** asks you the question that frames this chapter: "Our portfolio maths was right. Our reference data was wrong. Why does nobody own reference data?" By the end of the week, the security master has an owner (Smita's team, with you as architect), and you have a design brief: **a permanent internal ID, bitemporal history, every identifier dated, every price typed, and a corporate-action pipeline that fails loudly**.

> **Aha!** Notice what *didn't* go wrong. The custodian applied the split correctly, and the market priced it correctly. Every error was in ApexWealth's own reference data: a skipped record, a key that couldn't change, and a missing "how is this price quoted?" field.

## How the business actually works

### Asset classes in plain English

An **asset class** is a family of things you can own that behave alike. For a security master, each family brings different fields, different price conventions and different events.

**The everyday analogy:** a hospital's patient records. Every patient has a name, a date of birth and a record number, but a maternity patient also has a due date and a cardiac patient has a medication history. One form for everybody either wastes fields or loses information. A security master is the same: a shared core (ID, issuer, currency, quote type) plus a section per asset class.

```mermaid
mindmap
  root((What a customer can own))
    Equities
      Common shares
      Preferred shares
      Depositary receipts
    Fixed income
      Government bonds
      Corporate bonds
      Treasury bills
    Funds
      Mutual funds
      Exchange traded funds
    Derivatives
      Options
      Futures
    Cash and FX
      Currency balances
      Money market funds
```

*Each branch needs its own attributes in the security master: a bond has a coupon and a maturity, an option has a strike and an underlying, a fund has share classes.*

> **Boundary check:** asset classes are a reporting convenience, not laws of nature. A convertible bond is a bond that can become shares; a preferred share pays a fixed dividend like a bond; a money market fund is a fund that behaves like cash. Model the core plus typed extensions, and expect a few instruments to need fields from two branches.

#### Equities: a slice of a company

A **share** is a slice of ownership. If a company has 50,000,000 shares and you own 120, you own 0.00024% of it. The **market capitalisation** is shares × price: 50,000,000 × $48.20 = **$2.41 billion**.

Shares earn money two ways: the price changes, and the company may pay a **dividend**, a cash payment per share. If NPKIND pays **$0.08** per share each quarter and you hold 120 shares, you receive **$9.60** a quarter.

What the security master stores for a share: issuer, share class, currency, listings (each with its exchange and ticker), shares outstanding, the corporate-action history and the price **quote type**, which is "per share".

**The everyday analogy:** a share is one ticket in a raffle for the company's future profits. More tickets printed (a split) means each ticket is worth less, but the prize is the same size.

**Edge cases and exceptions:**

- **Share classes.** One company can have class A and class B shares with different votes and different prices, each with its own ISIN. Store them as separate securities linked to one issuer, never as one security with two prices.
- **Depositary receipts.** A US-listed receipt for a foreign company's shares may represent a ratio, say 1 receipt = 5 underlying shares, and the ratio itself can change. Store the ratio as dated data, so a ratio change is a corporate action, not a mystery price jump.
- **Dividends in another currency.** A company may declare a dividend in one currency and pay holders of a foreign listing in another. The CA record needs both currencies and the FX rate the paying agent used.

#### Bonds: a loan with a price

A **bond** is a loan you can buy and sell. The issuer borrows money and promises to pay interest (the **coupon**) on fixed dates, and to repay the **face value** (also called par or principal) at **maturity**.

**The everyday analogy:** a bond is an IOU you can sell to a stranger. Your friend borrowed $1,000 and promised $30 every six months and the $1,000 back in 2031. If you need the cash now, you sell the IOU, and the buyer pays whatever a promise like that is worth today. Where the analogy breaks: your friend can't usually "call" the IOU back early, but many bonds let the issuer do exactly that.

Take the fictional **Kaveri Power 6.00% 2031**:

| Term | Meaning | Kaveri Power |
|---|---|---|
| **Face value** | What you get back at maturity | $1,000 per bond |
| **Coupon rate** | Interest per year, as a percentage of face | 6.00% |
| **Coupon payment** | Cash paid on each coupon date | $60 a year, paid as **$30** every six months |
| **Maturity** | When the face value is repaid | 15 March 2031 |
| **Price quote** | **Percentage of face**, not dollars | 101.25 means $1,012.50 per bond |

**Why does the price move away from 100?** Because interest rates elsewhere move. If new, similar bonds pay 7%, nobody pays full price for a 6% bond. Its price falls until the buyer's overall return matches 7%. If rates fall to 5%, the 6% bond becomes attractive and its price rises above 100. **Price and yield move in opposite directions.**

> **Boundary check:** "price moves with interest rates" assumes the issuer will pay. When investors doubt that, the price falls for a different reason (credit risk), and a defaulted bond may trade **flat**, with no accrued interest at all. A security master needs a status field for that, not just a coupon.

**Edge cases and exceptions:**

- **Callable bonds** can be repaid early by the issuer, usually when rates fall. The maturity date in your record is then a ceiling, not a promise; store the call schedule.
- **Floating-rate notes** reset their coupon from a reference rate each period. The coupon is a time series, not a constant, so it belongs in bitemporal history.
- **Zero-coupon bonds and T-bills** pay no coupon at all; all the return is the gap between price and face. Code that divides by the coupon rate will divide by zero.

#### Yield and yield to maturity

**Current yield** is the coupon divided by the price you pay. At a price of 98.00 ($980): $60 ÷ $980 = **6.12%**.

Current yield ignores something important: if you pay $980 and get $1,000 back at maturity, you also gain $20. **Yield to maturity (YTM)** is the single interest rate that makes all the bond's future cash flows, discounted back to today, equal the price you pay. It's the bond's "all-in" annual return if you hold it to maturity and every payment arrives.

A worked example: a bond with exactly **5 years** left, a 6% coupon paid twice a year, priced at **96.00** ($960).

| Approach | Calculation | Result |
|---|---|---|
| Rule of thumb | (annual coupon + gain per year) ÷ average of face and price = ($60 + $40 ÷ 5) ÷ (($1,000 + $960) ÷ 2) = $68 ÷ $980 | **≈ 6.94%** |
| Exact YTM | Solve for y in $960 = Σ $30 ÷ (1 + y/2)^k for k = 1..10, + $1,000 ÷ (1 + y/2)^10 | **6.96%** |

And the same bond priced at **104.00** has a YTM of about **5.08%**, below its coupon, because you lose $40 by maturity. The intuition to keep: **below 100, YTM is above the coupon; above 100, YTM is below it; at 100, they're equal.**

**The everyday analogy:** YTM is the "all-in annual rate" on a car loan advert. The headline rate (the coupon) is one number; the fees and discounts you pay up front change what you really earn or pay each year. YTM folds the up-front price into a single annual rate so you can compare two bonds fairly.

> **Boundary check:** YTM is a promise only if three things hold: you keep the bond to maturity, every payment arrives on time, and you can reinvest each coupon at the same yield. Break any one and your realised return differs. For callable bonds, professionals quote **yield to worst**, the lowest yield across every date the issuer could repay; check which yield your vendor sends before you display it.

> **Mini-challenge:** Kaveri Power is quoted at **101.25**. Without calculating, is its YTM above or below 6.00%? And what does a customer see if the app shows the current yield instead?

<details><summary>Answer</summary>

**Below** 6.00%, because the price is above 100: the buyer pays $12.50 more than they get back at maturity. The current yield is $60 ÷ $1,012.50 = **5.93%**. It ignores the $12.50 loss, so it's slightly higher than the YTM. Both are "yields", which is exactly why the security master stores a **yield type** next to every yield it holds.

</details>

#### Clean price, dirty price and accrued interest

Coupons are paid every six months, but bonds trade every day. If you sell a bond halfway between coupon dates, you've "earned" half a coupon that the buyer will collect. So the buyer pays you that interest on top of the quoted price.

**The everyday analogy:** selling a car with a full tank. The advertised price (clean) is for the car. If the tank is three-quarters full, the buyer fairly pays you for the fuel on top (accrued). The cash that changes hands (dirty) is car plus fuel. Dealers advertise the car without the fuel because the fuel level changes every day; bond markets quote clean prices for the same reason.

- The **clean price** is the quoted price, without interest. Markets quote clean prices because they don't jump on coupon dates.
- **Accrued interest** is the coupon earned since the last coupon date.
- The **dirty price** (or full price) is clean plus accrued. It's what cash actually changes hands for.

The number of days depends on the bond's **day-count convention**. US corporate bonds commonly use **30/360** (every month has 30 days, the year has 360), and government bonds often use actual/actual. Check the bond's terms; the convention is a field in the security master.

A worked example. ApexWealth buys **50** Kaveri Power bonds (face **$50,000**) at a clean price of **101.25**. The last coupon was paid on **15 March**, and the trade settles on **10 May**.

| Step | Calculation | Result |
|---|---|---|
| Days accrued, 30/360 | 15 Mar to 15 Apr = 30, 15 Apr to 10 May = 25 | **55 days** |
| Days in the coupon period | 6 months × 30 | 180 days |
| Accrued interest per bond | $30 × 55 ÷ 180 | **$9.1667** |
| Clean price per bond | 101.25% × $1,000 | $1,012.50 |
| Dirty price per bond | $1,012.50 + $9.1667 | **$1,021.67** |
| Clean value, 50 bonds | $1,012.50 × 50 | $50,625.00 |
| Accrued, 50 bonds | $9.1667 × 50 | **$458.33** |
| **Cash paid at settlement** | $50,625.00 + $458.33 | **$51,083.33** |

Rounding: compute accrued interest on the whole holding where the market convention does, and round once at the end to the currency's minor units, as [Chapter 2](#fin-ledger) explains.

> **Boundary check:** clean plus accrued equals dirty only for a bond that's paying. Some markets also have an **ex-interest** period just before a coupon date, when the seller keeps the next coupon and accrued interest becomes **negative**. Your accrual code must allow a negative result where the bond's terms say so, rather than clamping it to zero.

**Edge cases and exceptions:**

- **Month ends under 30/360.** The 30/360 family has several variants that treat the 31st and the end of February differently. "30/360" alone is not enough; store the exact variant the prospectus names.
- **Leap years under actual/actual.** A coupon period that contains 29 February has one more day, so the same 55 days accrue a slightly different fraction. Unit tests need a leap-year case.
- **Settlement date, not trade date.** Accrual runs to the **settlement** date. Move from T+1 to T+0 and the accrued amount changes for the same trade.

> **Mini-challenge:** the same 50 Kaveri Power bonds settle on **10 June** instead of 10 May, at the same clean price. What is the cash paid?

<details><summary>Answer</summary>

30/360 days from 15 March to 10 June: 30 + 30 + 25 = **85**. Accrued per bond: $30 × 85 ÷ 180 = $14.1667. For 50 bonds: **$708.33**. Cash paid: $50,625.00 + $708.33 = **$51,333.33**. The clean value didn't change; only the fuel in the tank did.

</details>

An Indian government security works the same way with different numbers. Face is **₹100** per unit; a 7.10% G-sec priced at **₹101.50** means ₹101.50 per ₹100 of face. Buying ₹10,00,000 of face (10,000 units) costs ₹10,15,000 clean, plus accrued interest by the convention for that market. Check the current market conventions before you code them.

> **Watch out!** Never store a single `Price` column without a **quote type**. A bond's 101.25 (percent of par), a share's 101.25 (dollars per share) and a yield quote of 5.08 (percent) are different things. ApexWealth's bond bug was one missing column.

#### Mutual funds vs ETFs

Both pool many investors' money into one portfolio. The difference is **how you buy and sell**.

**The everyday analogy:** a mutual fund is a bakery that sells today's loaves at one price, set after closing, to everyone who ordered before 3 p.m. An ETF is the same loaves traded at a market stall all day, where the price wobbles a little above or below what the flour cost, and a few big wholesalers (the authorised participants) keep it honest.

| | Mutual fund | Exchange-traded fund (ETF) |
|---|---|---|
| Where you buy | From the fund itself | On an exchange, from another investor |
| Price | **NAV**, struck once a day at the valuation point | Market price, all day long |
| When your order prices | At the next NAV after the cut-off | At the moment of the trade |
| Can the price differ from the portfolio's value? | No, you get NAV | Yes, a small **premium or discount** to the indicative NAV |
| How units are created | The fund issues units for cash | **Authorised participants** create or redeem units in large blocks |

**NAV** (net asset value) per unit = (assets − liabilities) ÷ units outstanding. For the **Apex Balanced Growth Fund**, ApexWealth's own fund, on one day in month 2 (it launched at $10.00 at the start of year 2 and was drifting down with the market):

| Item | Amount |
|---|---|
| Market value of holdings and cash | $29,481,000 |
| Liabilities, including accrued fees | $81,000 |
| Units outstanding | 3,000,000 |
| **NAV per unit** | ($29,481,000 − $81,000) ÷ 3,000,000 = **$9.80** |

If an ETF holding the same portfolio trades at **$9.83** while its indicative NAV is $9.80, it's at a premium of about **0.31%** ($0.03 ÷ $9.80). Authorised participants close the gap: they can deliver the underlying shares to the ETF issuer, receive new ETF units, and sell them at the higher price.

```mermaid
sequenceDiagram
  participant AP as Authorised participant
  participant ETF as ETF issuer
  participant MKT as Exchange
  participant CUS as Custodian
  Note over MKT: ETF trades at 9.83, indicative NAV 9.80
  AP->>MKT: buy the basket of underlying shares
  AP->>ETF: deliver the basket, request one creation unit
  ETF->>CUS: basket received into the fund
  ETF-->>AP: new ETF units issued
  AP->>MKT: sell ETF units at about 9.83
  Note over MKT: extra supply pulls the price back toward 9.80
```

*Creation and redemption are why an ETF's price stays close to its portfolio's value. A mutual fund doesn't need this, because everyone transacts at NAV.*

In India, the cut-off decides which day's NAV you get. Under SEBI's rules, for purchases the NAV depends on when the money is **realised** (credited to the scheme) before the cut-off: **3:00 p.m.** for most schemes and **1:30 p.m.** for liquid and overnight funds, and redemptions also cut off at 3:00 p.m. So ₹50,000 realised at 2:45 p.m. buys at today's NAV, and ₹50,000 realised at 3:10 p.m. buys at the next business day's NAV. The **SEBI (Mutual Funds) Regulations, 2026** replaced the 1996 Regulations from 1 April 2026; whether any cut-offs changed is unconfirmed, so check the current rules. NAV calculation itself is [Chapter 5](#fin-portfolio-nav).

For the security master, a fund isn't one security. It has **share classes** (or, in India, plans and options such as direct vs regular and growth vs income distribution), and each usually has its **own ISIN**, its own fees and its own NAV.

> **Boundary check:** the ETF arbitrage only keeps the price near NAV while authorised participants can trade the underlying basket. When the underlying market is shut or stressed (a foreign market on holiday, a bond market in a panic), premiums and discounts can widen a lot. Show the premium or discount; don't assume it's small.

**Edge cases and exceptions:**

- **A fund's NAV is late.** Mutual fund prices arrive hours after the close. A valuation run that waits for every NAV must know which ones may be estimated and flagged, and which block the run.
- **SIP units in India** are bought in fractional amounts at each NAV, so unit quantities carry more decimal places than shares. Fix the scale per asset class in the schema.

> **Mini-challenge:** Smita's team wants to show the Apex Balanced Growth Fund's "price" at 11:00 on a working day. What should the app show, and with what label?

<details><summary>Answer</summary>

The **last struck NAV** (here, yesterday's $9.80), labelled with its valuation date, plus a note that today's orders will deal at **today's** NAV, not yet known. Showing an intraday estimate as if it were the dealing price invites complaints, because the customer will get a different number. ETFs are different: their live market price is the dealing price.

</details>

#### Options and futures: contracts on something else

A **derivative** is a contract whose value depends on another asset, the **underlying**.

**The everyday analogy:** an option is a non-refundable holding deposit on a house. You pay a small fee now for the right to buy at an agreed price within three months. If prices rise, you use the right; if they fall, you walk away and lose only the fee. A future is the same deal with no walking away: both sides must complete, and each evening they settle up on how the price moved.

An **option** gives the right, not the obligation, to buy (**call**) or sell (**put**) the underlying at a fixed **strike** price before or at **expiry**. You pay a **premium** for that right. US-listed equity options usually cover **100 shares** per contract (the **multiplier**).

A worked example: one call on NPKIND, strike **$50**, premium **$2.10**, expiring in a month.

| Item | Calculation | Amount |
|---|---|---|
| Premium paid | $2.10 × 100 | **$210.00** |
| NPKIND at expiry | | $55.00 |
| Value at expiry | ($55.00 − $50.00) × 100 | $500.00 |
| Profit | $500.00 − $210.00 | **$290.00** |
| If NPKIND ends at $48 | Option expires worthless | Loss of $210.00 |

A **future** is an **obligation** to buy or sell at a fixed price on a future date. There's no premium. Instead, both sides post **margin**, and gains and losses are settled **every day** (marked to market). Buy one equity-index future with an illustrative multiplier of **$50** at **5,000.00**: the notional exposure is **$250,000**. If the index closes at 5,040.00, you receive **$2,000** of variation margin that evening; if it closes at 4,960.00, you pay $2,000.

For the security master, a derivative has a **link to its underlying**, a strike, an expiry, a multiplier and a settlement type. When the underlying has a corporate action, the clearing house adjusts listed options (for example, after a split, the strike or the deliverable changes) so the position's value is unchanged. Check the clearing house's adjustment notice for each event; don't assume.

> **Boundary check:** the 100-share multiplier is a convention for standard US equity options, not a law. Adjusted options, index options, Indian equity derivatives (traded in exchange-set lot sizes) and futures all carry their own multiplier or lot size, and lot sizes change. Never hard-code 100.

**Edge cases and exceptions:**

- **Adjusted contracts.** After an odd corporate action, an option may deliver "100 shares plus some cash" or a basket. Its symbol often changes too. Keep the deliverable as structured data, not a single multiplier.
- **Expiry on a holiday.** If the expiry date isn't a trading day, the exchange's calendar decides when it expires. Store the exchange's date; don't compute it.
- **Physical vs cash settlement.** An equity option may deliver shares; an index future settles in cash. The settlement type decides whether a position becomes a share holding or a ledger entry at expiry.

> **Mini-challenge:** before the split, a customer held one NPKIND call with strike **$500** and the standard 100-share multiplier. What would a typical adjustment for a 10-for-1 split look like, and what stays the same?

<details><summary>Answer</summary>

For a whole-number split like this one, a common adjustment is to turn the contract into **10 contracts at a $50.00 strike**, each on 100 shares. What stays the same is the economics: the right to buy 1,000 new shares for $50,000, the same as 100 old shares for $50,000. The exact method is the clearing house's choice, so the processor reads it from the adjustment notice rather than assuming.

</details>

```mermaid
quadrantChart
  title Asset classes by reference-data effort
  x-axis Simple pricing --> Complex pricing
  y-axis Few lifecycle events --> Many lifecycle events
  quadrant-1 Most effort
  quadrant-2 Event heavy
  quadrant-3 Easiest
  quadrant-4 Pricing heavy
  Cash: [0.05, 0.05]
  Common shares: [0.20, 0.70]
  ETFs: [0.30, 0.45]
  Mutual fund units: [0.35, 0.40]
  Government bonds: [0.65, 0.30]
  Corporate bonds: [0.75, 0.55]
  Listed options: [0.85, 0.80]
```

*Shares look simple until you count their corporate actions. Options inherit their underlying's events and add their own.*

### Identifiers, and why none is perfect

A person has a passport number, a national ID number, a phone number and a nickname. Each identifies them in some context and fails in others: the phone number changes, the nickname is shared, the passport expires. Securities are the same.

| Identifier | Standard | Length and shape | Identifies | Weakness |
|---|---|---|---|---|
| **ISIN** | ISO 6166 | 12 chars: 2-letter country code, 9-char national number, 1 check digit | The **security** (the instrument) | Doesn't say where it trades or in which currency; one ISIN can trade on many exchanges |
| **CUSIP** | CUSIP Global Services | 9 chars: 6 issuer, 2 issue, 1 check digit | US and Canadian securities | Licensed data; a US ISIN embeds the CUSIP in positions 3–11 |
| **CINS** | CUSIP Global Services | 9 chars, first char a letter for the country or region | Non-North American securities in the CUSIP system | Same licensing |
| **FIGI** | OMG standard; US standard ANSI X9.145-2021 | 12 chars, alphanumeric | Instruments at several levels, including individual listings | Bloomberg is the registration authority; data is free under the MIT licence via OpenFIGI |
| **Ticker + MIC** | Exchange symbol + ISO 10383 | Ticker varies; MIC is 4 chars, e.g. XNAS | A **listing** on one venue | Tickers change and are reused; the same ticker means different things on different venues |
| **LEI** | ISO 17442 | 20 chars: 4-char LOU prefix, entity part, 2 numeric check digits | The **legal entity** (issuer, fund, counterparty) | Not a security identifier at all |
| **CFI** | ISO 10962 | 6 letters; the first is the category | The **type** of instrument | A classification, not an identifier |

A few details that matter in code:

- **MICs come in two kinds**: an **operating MIC** for the exchange operator and a **segment MIC** for a market segment within it. Store which one you have.
- **ISINs carry no meaning** beyond the country prefix. Don't parse them for anything else.
- **FIGI's spec version** is shown inconsistently on OMG's pages, so check the current docs before relying on version-specific behaviour.

> **Boundary check:** even the "permanent" identifiers move. Issuers often get a **new CUSIP, and so a new ISIN**, after a reverse split or a restructuring, and a merger retires the target's codes. That's why ISIN rows in the cross-reference carry validity dates too, exactly like tickers.

**Edge cases and exceptions:**

- **One ISIN, many listings.** Resolving an ISIN gives you an instrument, not a price. A price lookup must also say which listing (MIC and currency) it wants, or it may get a foreign listing's price in the wrong currency.

#### A worked check digit

Check digits catch typos. Here's the ISIN for NorthPeak Industries in this story: **US98NPK11097** (fictional, but with a valid check digit). The ISIN is "US" + the CUSIP **98NPK1109** + a check digit, calculated with the "double-add-double" method:

| Step | Working |
|---|---|
| 1. Take the first 11 characters | U S 9 8 N P K 1 1 0 9 |
| 2. Letters become numbers (A = 10 … Z = 35) | 30 28 9 8 23 25 20 1 1 0 9 → digit string **3028982325201109** |
| 3. From the right, double every other digit, starting with the rightmost | 9→18, 1→2, 0→0, 5→10, 3→6, 8→16, 8→16, 0→0 |
| 4. Add the digits of the doubled values | 1+8, 2, 0, 1+0, 6, 1+6, 1+6, 0 = **32** |
| 5. Add the digits that weren't doubled | 0, 1, 2, 2, 2, 9, 2, 3 = **21** |
| 6. Total, then (10 − total mod 10) mod 10 | 53 → (10 − 3) mod 10 = **7** |

So the full ISIN is US98NPK1109**7**. A validator that runs this on every inbound identifier catches most transcription errors before they reach the golden record.

> **Boundary check:** a valid check digit proves the string is well-formed, not that the security exists or that it's the one you meant. A single-character typo is always caught; some swaps of two neighbouring characters are not. Validate the digit, then match against the master.

> **Mini-challenge:** a vendor file contains **US98NPK11098**. Accept it as NorthPeak?

<details><summary>Answer</summary>

No. The first 11 characters are NorthPeak's, but the check digit for them is **7**, not 8. The record fails validation and becomes a break. Never "fix" it by recomputing the digit: the error could be in any of the other 11 characters.

</details>

#### How the identifiers fit together

```mermaid
flowchart TB
  ISS["Issuer<br/>NorthPeak Industries<br/>LEI"]
  INS["Instrument<br/>common shares<br/>ISIN, CUSIP, CFI"]
  L1["Listing on a US exchange<br/>ticker NPKIND, MIC, USD<br/>listing-level FIGI"]
  L2["Listing on another venue<br/>different ticker, MIC, currency<br/>listing-level FIGI"]
  OPT["Listed option<br/>underlying is the instrument"]
  ISS --> INS
  INS --> L1
  INS --> L2
  INS --> OPT
```

*Prices belong to listings; corporate actions belong to instruments; credit risk belongs to issuers. Mixing the levels is how bugs start.*

### Security master design

#### The golden record

ApexWealth's new security master has one rule above all: **every security gets an internal ID that never changes and is never reused.** Call it `SecurityId`, a surrogate key such as `SEC-000418`. Every external identifier, including the ticker, lives in a **cross-reference table** with a validity period.

**In plain English:** the golden record is ApexWealth's own, single answer to "what is this security?", built from several suppliers' answers, with a note of who said what.

**The everyday analogy:** a hospital gives every patient a medical record number at their first visit. Your surname can change, your address can change, and two patients can share a name, but the number follows you for life and is never given to anyone else. Every scan and prescription points at the number, not the name.

With that rule, the VINDLG ticker change is a single new row:

| SecurityId | Scheme | Value | Valid from | Valid to |
|---|---|---|---|---|
| SEC-000418 | TICKER@XNAS | VINDLG | year 1, day 1 | year 2, month 2, Friday |
| SEC-000418 | TICKER@XNAS | VINDGL | year 2, month 2, Friday | (open) |
| SEC-000418 | ISIN | US98VND11033 | year 1, day 1 | (open) |

Positions, tax lots and prices all point at `SEC-000418`. Nothing else moves. (The MIC above is a real venue code used only to show the shape; the company and its identifiers are fictional.)

The **golden record** is the single trusted version of each security's attributes. It's built from several sources, because no single vendor is right about everything:

| Field | Preferred source (ApexWealth's survivorship rule) | Fallback |
|---|---|---|
| Name, issuer, ISIN | Primary vendor A | Vendor B |
| Coupon, maturity, day count | Bond prospectus data from vendor B | Vendor A, flagged for review |
| Shares outstanding | Vendor A | Exchange filings |
| Corporate actions | **Both vendors, compared**, plus the exchange's notice | Manual entry with four-eyes approval |
| Listing status and ticker | Exchange data | Vendor A |

The survivorship rules are **per field, per asset class** and are themselves versioned data, so you can explain why a field has the value it has.

```mermaid
sequenceDiagram
  participant VA as Vendor A file
  participant VB as Vendor B file
  participant ST as Staging
  participant MT as Matcher
  participant GR as Golden record
  participant BQ as Break queue
  participant DS as Downstream via Service Bus
  VA->>ST: daily reference and CA file
  VB->>ST: daily reference and CA file
  ST->>ST: schema and check-digit validation, record counts
  ST->>MT: candidate records
  MT->>MT: match on ISIN, then FIGI, then CUSIP to SecurityId
  MT->>GR: apply survivorship per field
  MT->>BQ: field disagreements beyond tolerance
  GR->>DS: SecurityChanged and CorporateActionAnnounced events
  BQ-->>GR: analyst resolves with reason, change applied
```

*Matching never uses the ticker. A new identifier that can't be matched creates a break for review, not a new security.*

> **Boundary check:** survivorship rules pick the best available answer, not the true one. If both vendors copy the same wrong field from the same exchange notice, the golden record agrees with itself and is still wrong. That's why corporate actions also need the issuer's or exchange's own notice, and why every field keeps its source.

**Edge cases and exceptions:**

- **Two securities claim one identifier.** After a merger, a vendor may briefly attach the old CUSIP to the new security. The resolver throws "maps to 2 securities"; that's a break, never a coin toss.
- **A vendor withdraws a record.** A vendor deleting a security from its file doesn't mean it stopped existing. Mark it "not reported by vendor A since date X" and keep it; delisting is a corporate action with its own evidence.
- **A late, manual record.** For a private placement no vendor covers, an analyst creates the record by hand. It goes through four-eyes approval and carries "manual" as its source, so nobody later mistakes it for vendor data.

> **Mini-challenge:** vendor B sends a record with a valid ISIN that matches nothing, and a FIGI that matches `SEC-000221`. What should the loader do?

<details><summary>Answer</summary>

Match on the FIGI to `SEC-000221`, then raise a **break**: one identifier says "known security", the other says "unknown". Possible causes are a new ISIN after a corporate action (add a dated row once confirmed) or a vendor error. Creating a new security would split one holding's history in two, which is the VINDLG bug again.

</details>

#### Reconciling vendor feeds

The NPKIND split was in **both** vendors' files. Vendor A's record was skipped by the parser; vendor B's was never compared because ApexWealth only consumed vendor A. A comparison would have shown: "vendor B announces a 10-for-1 split on NPKIND effective Monday; vendor A has no event." That's a **break**, and Venkatesh's team would have seen it weeks before the ex-date.

The reconciliation compares golden-record fields and corporate actions across sources every day and classifies differences:

```mermaid
pie title Reference-data breaks in the first month after the fix
  "Corporate action in one vendor only" : 34
  "CA terms differ, ratio or dates" : 21
  "Coupon or day count mismatch" : 12
  "Ticker or listing status" : 18
  "Shares outstanding beyond tolerance" : 9
  "Identifier missing or invalid" : 6
```

*Most breaks were corporate actions. That's where the money is, so that's where the comparison effort goes.*

Each break has an owner, an age and a **materiality**: a break on a security nobody holds can wait; a break on a security held in 50,000 portfolios with an ex-date in three days is urgent.

**The everyday analogy:** two witnesses to the same car accident. When their stories match, you trust them more. When one saw a red car and the other a blue one, you don't average them to purple: you ask a third source, the CCTV, which here is the exchange's or issuer's notice.

> **Boundary check:** comparing two vendors finds disagreements. It can't find an event both vendors missed, and it adds a day of noise when one vendor is simply later than the other. Tolerate known timing lags for a set window, then escalate.

**Edge cases and exceptions:**

- **Different conventions, same event.** One vendor sends a split as "10 for 1", another as a ratio of 10.0, a third as a 900% stock dividend. Normalise to one canonical form before comparing, or every split becomes a false break.
- **Time zones.** An Indian vendor's file and a US vendor's file for "the same day" are cut at different moments. Compare by business date and market, not by file arrival time.

#### Bitemporal history: what was true, and what did we know?

Every fact in a security master has **two** timelines:

- **Valid time** (or business time): when the fact was true in the world. "VINDGL has been the ticker since Friday."
- **System time** (or transaction time): when *your system* recorded it. "We learnt about it on Friday at 18:05."

The analogy is a diary. The date at the top of the page is valid time: when things happened. The date you actually wrote the entry is system time. If you write on Wednesday that you had a cold on Monday, the cold's valid time is Monday and its system time is Wednesday.

Where the analogy breaks: in a diary you'd cross out a wrong entry. In a bitemporal store you never cross anything out; you write a new entry that says "correction", and both stay readable.

Why both matter: on Tuesday, a regulator or a customer asks, "why did you value the Kaveri bond at that price last Thursday?" To answer, you need what you **believed** last Thursday, not what you know now. And to fix a report, you need what was **actually true** last Thursday. A **bitemporal** record keeps both.

A worked example. Vendor B corrects the Kaveri Power coupon. It was recorded as 6.25% at set-up; the prospectus says 6.00%. The correction arrives in month 2.

| Row | Coupon | Valid from | Valid to | Recorded at (system from) | Superseded at (system to) |
|---|---|---|---|---|---|
| 1 | 6.25% | Issue date | (open) | Year 1, month 9 | Year 2, month 2, day 12 |
| 2 | 6.00% | Issue date | (open) | Year 2, month 2, day 12 | (open) |

Nothing is updated in place. Row 1 is closed in **system time**; row 2 is inserted. Now both questions have answers:

- "What coupon did we use for the month 1 valuation?" → query as of system time month 1 → **6.25%** (and that's why month 1 was wrong).
- "What is the true coupon for month 1?" → query valid time month 1, latest system time → **6.00%**, which is what the restatement uses.

```mermaid
gantt
  title Bitemporal rows for the Kaveri Power coupon
  dateFormat YYYY-MM-DD
  axisFormat Y%-y M%-m
  section Valid time
    True from issue, coupon 6.00 percent      :v1, 2001-01-01, 2002-06-01
  section System time
    Believed 6.25 percent, row 1             :s1, 2001-09-01, 2002-02-12
    Believed 6.00 percent, row 2             :s2, 2002-02-12, 2002-06-01
```

*Valid time says the coupon was always 6.00%. System time shows that, for five months, the system believed something else.*

> **Boundary check:** bitemporal history lets you **explain** a past number and **compute** the corrected one. It doesn't decide whether to restate a published report, refund a customer or tell a regulator; that's a policy with thresholds, covered for NAV errors in [NAV errors: thresholds and remediation](#fin-portfolio-nav/h-nav-errors-thresholds-and-remediation). The price you pay is storage and query complexity: every read needs two dates.

**Edge cases and exceptions:**

- **A correction to a correction.** Each one appends another row; "as known at" queries still work, because they take the latest row recorded at or before the chosen moment.
- **Whose clock is system time?** Use the database's commit time (or one trusted clock), not each writer's local clock, or two writers can record events in an impossible order.

> **Mini-challenge:** on day 20 of month 2, an auditor asks: "On day 5 of month 2, which coupon did your system hold for Kaveri Power?" Which query, and what's the answer?

<details><summary>Answer</summary>

`AsOf(history, validOn: day 5, knownAt: day 5)`. The 6.00% row wasn't recorded until day 12, so the answer is **6.25%**. Asking `Current` would wrongly answer 6.00%, which is what you know **now**, not what you believed **then**.

</details>

Azure SQL's **system-versioned temporal tables** give you system time for free: SQL Server keeps a history table and supports `FOR SYSTEM_TIME AS OF` queries. They **don't** give you valid time; you model that yourself with `ValidFrom` and `ValidTo` columns. In PostgreSQL you can use range types with exclusion constraints to stop overlapping valid periods. Schema changes to these tables need the zero-downtime techniques in [Schema migrations](#db-schema-migrations).

### Multi-currency: FX rates and snapshot time

A customer in India may hold US shares priced in USD, and a fund may hold bonds in EUR. To show one total, every price is converted into a **base currency** with an **FX rate**. Two details decide whether the number is right.

**The everyday analogy:** an airport exchange booth shows two prices for every currency, one for buying and one for selling, and both change during the day. "What's the euro worth?" has no answer until you say which side, at what time, at which booth.

**Snapshot time.** An FX rate changes every second. A portfolio valued at the US close (4:00 p.m. New York time) should use FX rates taken at the same moment, not a morning rate or a rate from another market's close. The security master stores the **FX source and snapshot time** with each rate, and valuations name the snapshot they used. Chapter 5's NAV crisis is partly a wrong snapshot, so the full treatment is in [Chapter 5](#fin-portfolio-nav).

**Triangulation.** Data vendors don't quote every currency pair. To get EUR/INR you go through USD:

| Pair | Mid | Bid | Ask |
|---|---|---|---|
| EUR/USD | 1.0850 | 1.0848 | 1.0852 |
| USD/INR | 83.40 | 83.38 | 83.42 |
| **EUR/INR** (derived) | 1.0850 × 83.40 = **90.4890** | 1.0848 × 83.38 = **90.4506** | 1.0852 × 83.42 = **90.5274** |

```mermaid
flowchart LR
  EUR["EUR"] -->|"EUR/USD 1.0850"| USD["USD"]
  USD -->|"USD/INR 83.40"| INR["INR"]
  EUR -.->|"derived EUR/INR 90.4890<br/>store as derived, with both inputs"| INR
```

*Store a derived rate with the two rates and the snapshot it came from, so the derivation can be audited.*

Three rules keep FX safe: **bid with bid, ask with ask** (when crossing through USD, a customer selling EUR gets the bid side of both legs); **store rates as `decimal` with enough places** (6 to 8) and round only the final amount to the currency's minor units; and **respect minor units**, because JPY has 0 decimal places and KWD has 3.

One more trap: some markets quote prices in a **sub-unit**. London-listed shares are often quoted in **pence (GBp)**, not pounds (GBP). A price of 1,250 means £12.50. A security master must store the **price currency and unit** for each listing, or a 100× error is waiting.

> **Boundary check:** a triangulated rate is an estimate of what a dealer would quote, not a rate anyone actually traded at. It's fine for valuation when the pair isn't quoted; for an actual customer conversion, the rate is whatever the bank or broker executes, and that rate goes in the ledger.

**Edge cases and exceptions:**

- **Holidays.** On a US holiday there may be no 4:00 p.m. New York fix. The valuation policy must say which rate to use (the last one, or another market's fix) and record that it did.
- **Inverted quotes.** Some vendors send USD/INR, others INR/USD. Store each pair with its direction, and never invert a bid without swapping it with the ask.
- **Restricted currencies.** Some currencies have onshore and offshore rates that differ. Store which market a rate came from; check the current rules before converting customer money.

> **Mini-challenge:** a customer sells EUR 1,000 for INR through the USD cross. Which derived rate applies, and roughly how much do they receive?

<details><summary>Answer</summary>

The customer sells EUR, so they get the **bid** on both legs: **90.4506**. EUR 1,000 × 90.4506 = **₹90,450.60**, before any fee. Using the mid (90.4890) would give ₹90,489.00, overstating what they get by ₹38.40.

</details>

### Corporate actions: when the company changes the pieces

A **corporate action** (CA) is anything a company does that changes its securities or pays its holders. The analogy is a pizza. A **split** cuts the same pizza into more slices. A **dividend** hands out some of the pizza as cash. A **merger** swaps your slices for slices of a different pizza. A **spin-off** cuts off a corner and serves it as a new, separate pizza. A **ticker change** just renames the pizza.

Where the analogy breaks: cutting a pizza never changes who's entitled to a slice. With real CAs, **when** you held the shares decides whether you're entitled at all, so every event comes with dates that matter as much as its ratio.

CAs come in three kinds:

- **Mandatory**: happens to every holder, no choice (splits, cash dividends, most mergers).
- **Mandatory with choice**: happens to everyone, but holders pick the form (cash or shares).
- **Voluntary**: holders choose whether to take part (tender offers, rights issues).

ApexWealth's robo-advisor handles mandatory events automatically and treats elections as a policy decision by Smita's team.

| Event | Positions | Cash | Cost basis | Historical prices |
|---|---|---|---|---|
| **Split** 10-for-1 | × 10 | None | Same total; per-share ÷ 10 | Adjust by 0.1 |
| **Reverse split** 1-for-10 | ÷ 10, fractions paid in cash | Cash in lieu of fractions | Same total, less the part for the fraction | Adjust by 10 |
| **Cash dividend** | Unchanged | Paid on pay date | Unchanged (usually) | Adjust for total-return series |
| **Stock dividend** 5% | × 1.05 | Maybe cash for fractions | Same total, spread over more shares | Adjust by 1 ÷ 1.05 |
| **Merger**, stock plus cash | Old shares out, new shares in | Cash component | Carried over or recognised, by tax rules | Old security's history ends |
| **Spin-off** | Parent unchanged, new security added | Maybe cash for fractions | Split between parent and spin-off | Parent adjusted by the spin-off's value |
| **Ticker or name change** | Unchanged | None | Unchanged | None; same security |

Tax treatment varies by country and by the event's legal form, so the "cost basis" column shows common treatments, not rules. Use the issuer's tax notice and check the current rules.

> **Boundary check:** the table covers events with known terms. Issuers amend terms, cancel events and announce ratios that are only fixed later (a merger priced on an average over a window). Until the terms are final, the event stays **Announced** and nothing downstream may act on it.

#### Worked examples

**Split, 10-for-1, NPKIND.** A customer holds 12 shares bought at $400.00 each (cost $4,800.00).

| | Before | After |
|---|---|---|
| Shares | 12 | **120** |
| Price | $482.00 | **$48.20** |
| Value | $5,784.00 | $5,784.00 |
| Cost per share | $400.00 | **$40.00** |
| Total cost | $4,800.00 | $4,800.00 |

Nothing economic changes. The portfolio's value and the customer's gain are identical. That's why a 900% "gain" is always a data bug.

**Reverse split, 1-for-10, with cash in lieu.** A fictional miner, **Tungabhadra Mining**, consolidates 10 shares into 1. A customer holds **125** shares. They get 12 new shares and 0.5 of a share, which the company doesn't issue; instead it pays **cash in lieu** at, say, $31.40 per new share: 0.5 × $31.40 = **$15.70**.

**Cash dividend.** NPKIND pays **$0.08** per share. 120 shares × $0.08 = **$9.60**, before any withholding tax. Withholding depends on the investor's country and any tax treaty, so check the current rules.

**Stock dividend, 5%.** 120 shares become **126**. Total cost stays the same, spread over more shares.

**Merger, stock plus cash.** Fictional **Narmada Infra** acquires **Godavari Cement**. Each Godavari share becomes **0.75** Narmada shares plus **$5.00** cash.

| Holding | Narmada shares | Cash |
|---|---|---|
| 200 Godavari | 200 × 0.75 = **150** | 200 × $5.00 = **$1,000.00** |
| 135 Godavari | 135 × 0.75 = 101.25 → **101**, plus 0.25 in cash | $675.00 + 0.25 × Narmada price |

Godavari's history **ends**; it doesn't become Narmada's history. The customer's performance shows a disposal and an acquisition linked by the event.

**Spin-off, 1-for-4.** Fictional **Saffron Bay Foods** spins off **Saffron Bay Dairy**: one Dairy share for every 4 Foods shares. A customer holds **400** Foods shares with a cost of **$20,000**. They receive **100** Dairy shares. The cost is split by relative value, using prices the issuer specifies (here, first-day prices of $45.00 for Foods and $30.00 for Dairy):

| | Value | Share of total | Cost allocated |
|---|---|---|---|
| Foods: 400 × $45.00 | $18,000 | 85.71% | **$17,142.86** |
| Dairy: 100 × $30.00 | $3,000 | 14.29% | **$2,857.14** |
| Total | $21,000 | 100% | $20,000.00 |

**Ticker change.** VINDLG becomes VINDGL. In a correct design, that's one cross-reference row and zero changes to positions.

**Edge cases and exceptions:**

- **Fractions that belong to a fractional book.** ApexWealth's internal book can hold 0.5 of a share, but the custodian can't. The custodian pays cash in lieu on its side while the internal book keeps the fraction, so the two books disagree by design; recon must know which fractions are expected.
- **Elections with a default.** For a cash-or-shares choice, a holder who doesn't elect gets the issuer's default. The default must be stored, because "no election" is a real outcome.
- **Withholding tax on dividends.** The gross $9.60 and the net cash received differ by the withholding rate, which depends on the holder. Book gross income and the tax separately.

> **Mini-challenge:** a customer holds **137** Godavari Cement shares in the merger, and Narmada closes at **$40.00** on the pay date (illustrative). What do they receive?

<details><summary>Answer</summary>

Shares: 137 × 0.75 = 102.75, so **102** Narmada shares and 0.75 of a share in cash: 0.75 × $40.00 = **$30.00**. Cash component: 137 × $5.00 = **$685.00**. Total cash **$715.00**, before tax. On ApexWealth's fractional book, the policy might keep 102.75 shares instead; the CA rule must say which.

</details>

#### Adjustment factors: correct history without rewriting it

On NPKIND's ex-date, the raw price falls from $482.00 to $48.20. A chart of raw prices shows a 90% crash, and a return calculated from raw prices says −90%. Both are false. The fix is an **adjustment factor**: a multiplier that makes old prices comparable with new ones.

| Event | Price factor for dates before the ex-date | Worked example |
|---|---|---|
| Split N-for-1 | 1 ÷ N | 10-for-1 → **0.1** |
| Reverse split 1-for-N | N | 1-for-10 → **10** |
| Stock dividend of p% | 1 ÷ (1 + p) | 5% → 1 ÷ 1.05 = **0.952381** |
| Cash dividend D (total-return series) | (P − D) ÷ P, where P is the last close before the ex-date | $0.80 on a $50.00 close → 49.20 ÷ 50.00 = **0.984** |
| Spin-off | (P − value of the spin-off per parent share) ÷ P | Foods closes at $52.50; ¼ Dairy share at $30.00 = $7.50 → 45.00 ÷ 52.50 = **0.857143** |

For volume, use the inverse of the price factor for splits (10-for-1 means old volumes × 10).

**The everyday analogy:** converting an old family recipe from cups to grams. You don't rewrite your grandmother's card; you keep it and apply a conversion when you cook. If the conversion turns out wrong, you fix the conversion table, and the card is still there.

NPKIND's prices around the split, raw and adjusted:

| Day | Raw close | Factor | Adjusted close | Daily return, adjusted |
|---|---|---|---|---|
| Ex-date − 2 | $480.00 | 0.1 | $48.00 | |
| Ex-date − 1 | $482.00 | 0.1 | $48.20 | +0.42% |
| Ex-date | $48.20 | 1 | $48.20 | **0.00%** |
| Ex-date + 1 | $48.50 | 1 | $48.50 | +0.62% |

Factors **compound**: the cumulative factor for a date is the product of every factor for events after it. If NPKIND later has a 2-for-1 split, prices before the first split get 0.1 × 0.5 = 0.05.

The rule that protects history: **store raw prices once, store factors as events, and compute adjusted prices on read** (or in a derived, rebuildable table). Never overwrite the raw rows. Raw prices are what actually traded and are needed for trade checks, tax and audit; adjusted prices are for charts, returns and models.

```mermaid
flowchart LR
  RAW["Raw prices<br/>append-only, as traded"]
  CA["Corporate action events<br/>with factor and ex-date"]
  CF["Cumulative factor<br/>per security and date"]
  ADJ["Adjusted series<br/>computed on read or rebuilt"]
  RET["Returns and charts"]
  TAX["Trade checks, tax, audit"]
  RAW --> ADJ
  CA --> CF
  CF --> ADJ
  ADJ --> RET
  RAW --> TAX
```

*If a factor is wrong, you fix one event and rebuild the derived series. The raw history never changed, so there's nothing to restore.*

> **Boundary check:** adjusted prices are for comparing across time, never for trading or tax. A limit price, a stop trigger or a capital-gains calculation uses the raw price that traded on that day. Showing an adjusted historical price as "what you paid" is a customer complaint waiting to happen.

> **Mini-challenge:** after the 10-for-1 split, NPKIND later does a **2-for-1** split. What adjusted price does the chart show for the $482.00 close from the day before the first split?

<details><summary>Answer</summary>

Cumulative factor 0.1 × 0.5 = 0.05, so $482.00 × 0.05 = **$24.10**. The raw row still says $482.00, which is what a customer's tax lot from that day was bought at.

</details>

> **Watch out!** Two different "adjusted" series exist. A **price-adjusted** series adjusts only for splits and similar events. A **total-return** series also adjusts for cash dividends. Performance reporting and risk models need to agree on which one they use, or the same fund will show two different returns. More in [Chapter 5](#fin-portfolio-nav).

#### The CA event lifecycle

Four dates matter:

| Date | Plain English |
|---|---|
| **Announcement** | The company publishes the event and its terms. |
| **Ex-date** | The first day the shares trade **without** the entitlement. Buy on or after it and you don't get the dividend; prices adjust from this day. |
| **Record date** | The day the company checks its register to see who's entitled. |
| **Pay date** | Cash or new shares are delivered. |

The ex-date exists because trades take time to settle. Since the US moved to **T+1** on **28 May 2024**, the ex-date and record date for regular cash dividends usually fall on the same business day. Some events, such as large stock distributions and splits, follow different ex-date rules set by the exchange, and some ex-dates fall after the pay date. India also runs T+1, with optional T+0 for some stocks. Always take the dates from the exchange's or issuer's notice, and check the current rules.

**The everyday analogy:** a wedding invitation. The announcement is the invitation arriving. The RSVP deadline (ex-date) decides who's on the list; the caterer counts heads on the record date; the meal arrives on the pay date. Turn up after the RSVP deadline and you're not fed, however much you'd like to be.

**Edge cases and exceptions:**

- **Ex-date after the pay date.** For large distributions, buyers before the ex-date may be owed the new shares through a **due bill**. Positions are briefly "entitled but not yet delivered"; model that state explicitly.
- **Failed settlements across the record date.** A buy the day before the ex-date entitles the buyer, even if settlement fails and the seller is still on the register on the record date. The dividend then moves between them as a **market claim**, so entitlement follows the trade, not just the register.
- **Cancelled after announcement.** An issuer can withdraw an event weeks after announcing it. Anything you dry-ran must be unwound cleanly, which is why the dry run writes to a shadow copy.

```mermaid
timeline
  title NPKIND 10-for-1 split, as ApexWealth now processes it
  section Six weeks before
    Announcement : Vendor A and B files carry the event
                 : Golden record status Announced
  section Two weeks before
    Confirmation : Terms match across vendors and exchange notice
                 : Status Confirmed, downstream warned
  section Ex-date minus 1
    Dry run : Positions and prices adjusted in a shadow run
            : Totals checked, value change must be zero
  section Ex-date
    Apply : Factor live, positions times 10, lots repriced
  section Pay date
    Reconcile : Custodian positions match internal books
```

*The six weeks are the opportunity. A pipeline that confirms early and dry-runs the day before turns the ex-date into a non-event.*

Here's the processing on the ex-date. Each step is idempotent, keyed by the CA event ID and the account ID, so a rerun after a crash changes nothing that's already done.

```mermaid
sequenceDiagram
  participant SM as Security master
  participant SB as Service Bus topic, session per SecurityId
  participant CAP as CA processor
  participant PB as Position book
  participant LG as Ledger
  participant PX as Price service
  participant RB as Rebalancer
  SM->>SB: CorporateActionEffective NPKIND split 10 for 1, event CA-7731
  SM->>RB: freeze NPKIND trading until applied
  SB->>CAP: event, in order for this security
  CAP->>PB: for each holding, apply if CA-7731 not yet applied to the account
  PB-->>CAP: 50,000 accounts updated, quantities times 10, lot costs divided by 10
  CAP->>LG: memo entries for quantity, no cash moves
  CAP->>PX: register factor 0.1 for dates before the ex-date
  CAP->>CAP: check portfolio value before equals after, per account
  CAP->>RB: NPKIND released
```

*The rebalancer is frozen on the security until the action is applied and checked. That single step would have stopped the 12,000 wrong buys.*

> **Boundary check:** the freeze protects automated trading. It doesn't stop a customer selling NPKIND themselves on the exchange, and it mustn't: a frozen sell button on a split day is its own complaint. Manual orders route to market as normal, priced against the live, raw price.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **The internal `SecurityId` is permanent and never reused.** No external identifier is a primary key.
2. **A ticker means nothing without its MIC and a date.** Resolve tickers only through the dated cross-reference.
3. **Match inbound records on ISIN, then FIGI, then CUSIP.** An unmatched record is a break, never a new security.
4. **Validate check digits** on every inbound ISIN, CUSIP and LEI.
5. **Every price has a quote type, currency and unit**: per share, percent of par or yield; GBP or GBp.
6. **Bonds settle at the dirty price.** Store clean price and accrued interest separately; the day-count convention is a field.
7. **Reference data is bitemporal.** Corrections insert rows; nothing is updated in place.
8. **Raw prices are append-only.** Adjusted series are derived from factors and can be rebuilt.
9. **Corporate actions come from at least two sources and are compared.** A one-source event is a break.
10. **A security with a pending CA is frozen for automated trading** until the action is applied and checked.
11. **A split must not change value.** Check value before equals value after, per account, within rounding.
12. **Applying a CA is idempotent per (event, account).**
13. **Tax lots keep their acquisition dates through splits and ticker changes.**
14. **FX rates carry a source and snapshot time**, and valuations name the snapshot they used.

### When to use which architecture

| Decision | Choose A when… | Choose B when… |
|---|---|---|
| **Build vs buy** the security master | Buy an enterprise data management product when you hold many asset classes across many markets | Build a focused master when the universe is modest (ApexWealth year 2: a few thousand securities) and you need tight control |
| **One vendor vs two** | One, for a prototype with no real money | **Two**, as soon as customer money depends on it, at least for corporate actions |
| **Bitemporal tables vs event sourcing** | Bitemporal tables for attributes you query "as of" constantly | Event sourcing for CA processing, where the sequence of events is the record |
| **Adjust on read vs materialised** | On read for small universes and ad hoc queries | A rebuildable materialised table for heavy analytics and model training |
| **Azure SQL temporal vs PostgreSQL ranges** | Azure SQL: system time built in, valid time by columns | Azure Database for PostgreSQL: range types and exclusion constraints guard valid-time overlaps |

### Regulatory and risk boundaries

- **Data licences.** Vendor reference data and prices come with licences that restrict redistribution and display, and CUSIP data is licensed. FIGI data is free under the MIT licence. Know what your contracts allow before you show a vendor field in a customer app or share it with a partner.
- **Books and records.** Investment advisers, fund managers and broker-dealers have record-keeping duties that cover the data behind valuations and trades. Bitemporal history is how you answer "what did you know, and when?" Check the current rules for each licence.
- **Tax reporting.** Brokers in many countries report cost basis to tax authorities. A wrong split or spin-off allocation becomes a wrong tax form. Lot relief methods and wash-sale rules differ by country (US and UK examples are in [Chapter 5](#fin-portfolio-nav) and [Chapter 6](#fin-rebalancing-risk)). This chapter isn't tax advice.
- **Customer elections.** For voluntary events, the customer, or the manager under the mandate, must decide in time. A missed election deadline is a real loss, so elections need their own clock and owner.
- **India.** ISINs for Indian securities are allotted by the national numbering agency, and fund plans and options each have their own ISIN. Check the current depository and SEBI rules for how CA records are distributed.

## Data model and state machine

```mermaid
erDiagram
  ISSUER ||--o{ SECURITY : "issues"
  SECURITY ||--o{ SECURITY_IDENTIFIER : "known as"
  SECURITY ||--o{ LISTING : "trades as"
  VENUE ||--o{ LISTING : "hosts"
  SECURITY ||--o| BOND_TERMS : "has"
  LISTING ||--o{ PRICE_RAW : "prices"
  SECURITY ||--o{ CORPORATE_ACTION : "subject of"
  CORPORATE_ACTION ||--o{ CA_SOURCE_RECORD : "evidenced by"
  CORPORATE_ACTION ||--o| ADJUSTMENT_FACTOR : "produces"
  CORPORATE_ACTION ||--o{ CA_APPLICATION : "applied to accounts"
  SECURITY ||--o{ HOLDING : "held in"
  HOLDING ||--o{ TAX_LOT : "made of"
  ISSUER {
    string issuer_id PK
    string lei
    string name
    string country
  }
  SECURITY {
    string security_id PK
    string issuer_id FK
    string asset_class
    string cfi
    string quote_type "PerUnit PercentOfPar Yield"
    string currency
  }
  SECURITY_IDENTIFIER {
    string security_id FK
    string scheme "ISIN CUSIP FIGI TICKER_AT_MIC"
    string value
    date valid_from
    date valid_to
    datetime recorded_at
  }
  LISTING {
    string listing_id PK
    string security_id FK
    string mic FK
    string price_currency
    decimal price_unit_multiplier "0.01 for GBp"
  }
  VENUE {
    string mic PK
    string operating_mic
    string name
  }
  BOND_TERMS {
    string security_id FK
    decimal coupon_rate
    int coupons_per_year
    string day_count
    date maturity
    bigint face_minor
    date valid_from
    datetime recorded_at
  }
  PRICE_RAW {
    string listing_id FK
    date price_date
    decimal close
    string source
    datetime recorded_at
  }
  CORPORATE_ACTION {
    string ca_id PK
    string security_id FK
    string kind
    date ex_date
    date record_date
    date pay_date
    decimal ratio_new
    decimal ratio_old
    bigint cash_per_share_minor
    string state
  }
  CA_SOURCE_RECORD {
    string ca_id FK
    string source
    string raw_payload_uri
    datetime received_at
  }
  ADJUSTMENT_FACTOR {
    string ca_id FK
    string security_id FK
    date applies_before
    decimal price_factor
    decimal volume_factor
  }
  CA_APPLICATION {
    string ca_id FK
    string account_id FK
    datetime applied_at
    string result_hash
  }
  HOLDING {
    string account_id PK
    string security_id PK
    decimal quantity
  }
  TAX_LOT {
    string lot_id PK
    string account_id FK
    decimal quantity
    bigint cost_minor
    date acquired_on
  }
```

*CA_APPLICATION has a unique key on (ca_id, account_id). That constraint is the idempotency guarantee.*

The corporate-action lifecycle in the golden record:

```mermaid
stateDiagram-v2
  [*] --> Announced: first source reports it
  Announced --> Confirmed: terms match a second source and the notice
  Announced --> Break: sources disagree
  Break --> Confirmed: analyst resolves with reason
  Confirmed --> Amended: issuer changes terms
  Amended --> Confirmed: amended terms matched
  Confirmed --> Effective: ex-date reached, factor live
  Effective --> Entitled: record date, entitlements fixed
  Entitled --> Paid: pay date, cash or shares delivered
  Paid --> Reconciled: custodian matches internal books
  Announced --> Cancelled: issuer withdraws
  Confirmed --> Cancelled: issuer withdraws
  Reconciled --> [*]
  Cancelled --> [*]
```

*A CA can't become Effective from Announced. In month 2, NPKIND never left Announced in ApexWealth's system, because it never got there at all.*

Ledger entries for the three NPKIND events, for one customer (ledger rules are in [Chapter 2](#fin-ledger)):

| Event | Entry | Debit | Credit |
|---|---|---|---|
| Split, ex-date | **Quantity memo only**: NPKIND 12 → 120 shares; no cash entry | | |
| Cash dividend, ex-date | Dividends receivable · cus_51220 | $9.60 | |
| | Dividend income · cus_51220 | | $9.60 |
| Cash dividend, pay date | Cash at custodian | $9.60 | |
| | Dividends receivable · cus_51220 | | $9.60 |
| Cash in lieu (reverse split elsewhere) | Cash at custodian | $15.70 | |
| | Proceeds from fractional disposal · cus_51220 | | $15.70 |

A split that produces any cash entry is a bug.

> **Mini-challenge:** a reviewer proposes dropping the unique key on `CA_APPLICATION (ca_id, account_id)` because "Service Bus sessions already deliver each event once, in order". What breaks?

<details><summary>Answer</summary>

Sessions guarantee order, not exactly-once delivery. If the processor crashes after committing the holding but before completing the message, the event is redelivered, and without the key NPKIND is multiplied by 10 again: 120 becomes 1,200. The value check would catch it only if it ran, which a crash between steps doesn't guarantee. The database constraint is the guarantee.

</details>

## C# and Azure implementation

```mermaid
flowchart LR
  subgraph ingest["Ingest"]
    BLOB["Storage Account<br/>vendor file landing"]
    EH["Event Hubs<br/>exchange prices"]
  end
  subgraph proc["Azure Container Apps"]
    LOAD["Reference loader<br/>validate and match"]
    RECON["Vendor reconciliation"]
    CAP["CA processor"]
    API["Security master API"]
  end
  SQL["Azure SQL Database<br/>bitemporal tables"]
  SB["Service Bus<br/>sessions per SecurityId"]
  REDIS["Azure Managed Redis<br/>identifier lookups"]
  KV["Key Vault"]
  BLOB --> LOAD
  EH --> SQL
  LOAD --> SQL
  LOAD --> RECON
  RECON --> SQL
  SQL --> SB
  SB --> CAP
  CAP --> SQL
  API --> REDIS
  API --> SQL
  LOAD -.-> KV
```

*Service Bus sessions keyed by SecurityId keep each security's events in order; see [Azure Service Bus](#messaging-service-bus). Raw price ticks partitioned by time are covered in [PostgreSQL at scale](#db-postgres-scale).*

### 1. A bitemporal security record

The design is **fully append-only**: a correction is a new row with a later `RecordedAt`. A query picks, for a valid date, the latest row recorded at or before the "known at" time.

```csharp
public readonly record struct SecurityId(string Value)
{
    public override string ToString() => Value;
}

public enum QuoteType { PerUnit, PercentOfPar, Yield }
public enum DayCount { Thirty360, ActualActual, Actual365 }

public sealed record BondTerms(
    decimal CouponRate,          // 0.0600m for 6.00%
    int CouponsPerYear,
    DayCount DayCount,
    DateOnly Maturity,
    long FaceMinor,              // 100_000 = $1,000.00
    QuoteType QuoteType);

/// One version of a fact. Valid time is [ValidFrom, ValidTo); system time starts at RecordedAt.
public sealed record Bitemporal<T>(
    SecurityId SecurityId,
    T Value,
    DateOnly ValidFrom,
    DateOnly? ValidTo,
    DateTimeOffset RecordedAt,
    string Source,
    string Reason)
{
    public bool IsValidOn(DateOnly d) => d >= ValidFrom && (ValidTo is null || d < ValidTo);
}

public static class BitemporalQuery
{
    /// "What did we believe on knownAt about the value on validOn?"
    public static Bitemporal<T>? AsOf<T>(IEnumerable<Bitemporal<T>> history, DateOnly validOn, DateTimeOffset knownAt) =>
        history.Where(r => r.RecordedAt <= knownAt && r.IsValidOn(validOn))
               .OrderByDescending(r => r.RecordedAt)
               .FirstOrDefault();

    /// "What is true, as best we know now, about validOn?"
    public static Bitemporal<T>? Current<T>(IEnumerable<Bitemporal<T>> history, DateOnly validOn) =>
        AsOf(history, validOn, DateTimeOffset.MaxValue);

    /// A correction never edits a row. It appends one, recorded now.
    public static Bitemporal<T> Correct<T>(Bitemporal<T> wrong, T corrected, TimeProvider clock, string source, string reason) =>
        wrong with { Value = corrected, RecordedAt = clock.GetUtcNow(), Source = source, Reason = reason };
}
```

With the Kaveri Power rows, `AsOf(history, month1Date, endOfMonth1)` returns the 6.25% row (what the month 1 valuation used) and `Current(history, month1Date)` returns 6.00% (what the restatement uses). In Azure SQL the same query is an index seek on `(SecurityId, ValidFrom)` with a `RecordedAt <= @knownAt` filter and `TOP (1) … ORDER BY RecordedAt DESC`. Concurrency for the writers follows [Concurrency](#db-concurrency).

Identifier resolution never accepts a bare ticker:

```csharp
public sealed record IdentifierRow(SecurityId SecurityId, string Scheme, string Value);

public sealed class IdentifierResolver(IReadOnlyList<Bitemporal<IdentifierRow>> rows)
{
    public SecurityId? Resolve(string scheme, string value, DateOnly on, DateTimeOffset knownAt)
    {
        if (scheme == "TICKER")
            throw new ArgumentException("A ticker needs a MIC: use scheme TICKER@<MIC>.", nameof(scheme));
        if (scheme == "ISIN" && !Isin.IsValid(value)) return null;

        var matches = rows
            .Where(r => r.Value.Scheme == scheme && r.Value.Value == value && r.RecordedAt <= knownAt && r.IsValidOn(on))
            .GroupBy(r => r.Value.SecurityId)
            .Select(g => g.OrderByDescending(r => r.RecordedAt).First())
            .ToList();

        return matches.Count switch
        {
            0 => null,
            1 => matches[0].Value.SecurityId,
            _ => throw new InvalidOperationException($"{scheme} {value} maps to {matches.Count} securities on {on}: open a break.")
        };
    }
}

public static class Isin
{
    public static bool IsValid(string isin)
    {
        if (isin.Length != 12 || !char.IsAsciiLetterUpper(isin[0]) || !char.IsAsciiLetterUpper(isin[1])) return false;
        var digits = new StringBuilder(24);
        foreach (var c in isin.AsSpan(0, 11))
        {
            if (char.IsAsciiDigit(c)) digits.Append(c);
            else if (char.IsAsciiLetterUpper(c)) digits.Append(c - 'A' + 10);
            else return false;
        }
        int sum = 0; bool doubleIt = true;
        for (int i = digits.Length - 1; i >= 0; i--, doubleIt = !doubleIt)
        {
            int d = digits[i] - '0';
            if (doubleIt) { d *= 2; if (d > 9) d -= 9; }
            sum += d;
        }
        return char.IsAsciiDigit(isin[11]) && (10 - sum % 10) % 10 == isin[11] - '0';
    }
}
```

`Isin.IsValid("US98NPK11097")` returns `true`; change any character and it returns `false`.

### 2. A corporate-action processor

The processor is a **pure function** from (event, holding) to (new holding, ledger postings). The host around it supplies idempotency and ordering.

**In plain English:** the rules know nothing about databases or messages. Give them an event and a holding, and they hand back the new holding and any cash postings. That makes every CA type testable in a few lines, with the numbers from this chapter as the test cases.

```csharp
public sealed record TaxLot(string LotId, decimal Quantity, long CostMinor, DateOnly AcquiredOn);
public sealed record Holding(string AccountId, SecurityId SecurityId, ImmutableArray<TaxLot> Lots)
{
    public decimal Quantity => Lots.Sum(l => l.Quantity);
}

public sealed record Posting(string Account, long DebitMinor, long CreditMinor, string Memo);

public abstract record CorporateAction(string CaId, SecurityId SecurityId, DateOnly ExDate, DateOnly PayDate);
public sealed record Split(string CaId, SecurityId SecurityId, DateOnly ExDate, DateOnly PayDate,
    decimal NewShares, decimal OldShares, bool AllowFractions, long CashInLieuPricePerShareMinor)
    : CorporateAction(CaId, SecurityId, ExDate, PayDate);
public sealed record CashDividend(string CaId, SecurityId SecurityId, DateOnly ExDate, DateOnly PayDate,
    long PerShareMinor) : CorporateAction(CaId, SecurityId, ExDate, PayDate);

public sealed record CaOutcome(Holding After, ImmutableArray<Posting> Postings);

public static class CaRules
{
    public static CaOutcome Apply(CorporateAction ca, Holding h) => ca switch
    {
        Split s => ApplySplit(s, h),
        CashDividend d => ApplyDividend(d, h),
        _ => throw new NotSupportedException($"{ca.GetType().Name} needs its own rule and tests.")
    };

    static CaOutcome ApplySplit(Split s, Holding h)
    {
        var ratio = s.NewShares / s.OldShares;                    // 10m for 10-for-1, 0.1m for 1-for-10
        var lots = h.Lots.Select(l => l with { Quantity = l.Quantity * ratio }).ToList();   // cost and date unchanged
        var postings = ImmutableArray.CreateBuilder<Posting>();

        if (!s.AllowFractions)
        {
            var total = lots.Sum(l => l.Quantity);
            var fraction = total - decimal.Floor(total);
            if (fraction > 0m)
            {
                // Remove the fraction from the newest lots first (it may span more than one lot);
                // pay cash in lieu, rounded once to minor units.
                var remaining = fraction;
                for (int i = lots.Count - 1; i >= 0 && remaining > 0m; i--)
                {
                    var lot = lots[i];
                    var take = Math.Min(lot.Quantity, remaining);
                    var costShare = (long)decimal.Round(lot.CostMinor * take / lot.Quantity, MidpointRounding.ToEven);
                    lots[i] = lot with { Quantity = lot.Quantity - take, CostMinor = lot.CostMinor - costShare };
                    remaining -= take;
                }
                var cash = (long)decimal.Round(fraction * s.CashInLieuPricePerShareMinor, MidpointRounding.ToEven);
                postings.Add(new Posting("cash-at-custodian", cash, 0, $"{s.CaId} cash in lieu"));
                postings.Add(new Posting($"fractional-proceeds:{h.AccountId}", 0, cash, $"{s.CaId} cash in lieu"));
            }
        }
        return new CaOutcome(h with { Lots = [.. lots.Where(l => l.Quantity > 0m)] }, postings.ToImmutable());
    }

    static CaOutcome ApplyDividend(CashDividend d, Holding h)
    {
        // Entitlement uses the holding as of the record date; the host passes that snapshot in.
        var amount = (long)decimal.Round(h.Quantity * d.PerShareMinor, MidpointRounding.ToZero);  // never overpay
        if (amount == 0) return new CaOutcome(h, []);
        return new CaOutcome(h,
        [
            new Posting($"dividends-receivable:{h.AccountId}", amount, 0, $"{d.CaId} entitlement"),
            new Posting($"dividend-income:{h.AccountId}", 0, amount, $"{d.CaId} entitlement")
        ]);
    }
}
```

**Edge cases and exceptions:**

- **A fraction larger than the newest lot.** Two lots of 3 shares in a 1-for-10 reverse split become 0.3 and 0.3, a 0.6 fraction in total. The loop removes it from the newest lot, then the next, instead of driving one lot negative.
- **A cash-in-lieu price that differs from the last close.** Fractions are often sold in aggregate at whatever the market pays, so the host's one-cent value check would halt a correct event. Use the cash-in-lieu price in the check, or a tolerance that the CA terms define.

For the NPKIND customer, `ApplySplit` turns one lot of 12 shares costing 480,000 cents into 120 shares costing 480,000 cents, with the original acquisition date, and no postings. For Tungabhadra Mining, 125 shares with `AllowFractions = false` become 12 shares, and 0.5 × 3,140 cents produces a 1,570-cent ($15.70) cash-in-lieu pair. ApexWealth's internal fractional book uses `AllowFractions = true`, so 1.5 NPKIND shares become exactly 15.

The host applies each event once per account, in order per security, and checks that value didn't change:

```csharp
public sealed class CaProcessorHost(SecMasterDb db, IPriceService prices, ILogger<CaProcessorHost> log)
{
    // Called by a Service Bus session processor whose session ID is the SecurityId, so events arrive in order.
    public async Task HandleAsync(CorporateAction ca, CancellationToken ct)
    {
        var preClose = await prices.RawCloseAsync(ca.SecurityId, ca.ExDate.AddDays(-1), ct);   // last close before ex-date
        var factor = await prices.FactorAsync(ca.CaId, ct);                                    // 0.1 for NPKIND

        await foreach (var holding in db.HoldingsFor(ca.SecurityId, ct))
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            // Idempotency: unique (CaId, AccountId). A retry finds the row and skips.
            if (!await db.TryInsertApplicationAsync(ca.CaId, holding.AccountId, ct))
            {
                await tx.RollbackAsync(ct);
                continue;
            }

            var outcome = CaRules.Apply(ca, holding);

            if (ca is Split)
            {
                var before = holding.Quantity * preClose;
                var after = outcome.After.Quantity * preClose * factor
                            + outcome.Postings.Where(p => p.DebitMinor > 0).Sum(p => p.DebitMinor) / 100m;
                if (Math.Abs(before - after) > 0.01m)
                    throw new InvalidOperationException(
                        $"{ca.CaId} changed value for {holding.AccountId}: {before} to {after}. Halting.");
            }

            await db.ReplaceHoldingAsync(outcome.After, ct);
            await db.AddPostingsAsync(ca.CaId, outcome.Postings, ct);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        log.LogInformation("Applied {CaId} to all holdings of {SecurityId}", ca.CaId, ca.SecurityId);
    }
}
```

The value check divides by 100 because the example currency has two minor units; production code reads the exponent from the currency's ISO 4217 metadata. If the check throws, the session's message is abandoned and retried; repeated failure dead-letters it, the security stays frozen for trading, and Venkatesh's team gets the break. That's the "fail loudly" the crisis needed. Duplicate deliveries are harmless because of the unique key; the reasoning is in [Delivery, ordering and idempotency](#messaging-delivery).

### Production checklist

- [ ] `SecurityId` is a surrogate key; no table uses a ticker, ISIN or CUSIP as a primary or foreign key.
- [ ] Ticker lookups require a MIC and a date; ISIN, CUSIP and LEI check digits are validated on ingest.
- [ ] Every price row has listing, quote type, currency and unit; bonds store clean price and accrued interest separately.
- [ ] Reference tables are bitemporal and append-only; "as known at" queries are tested against real corrections.
- [ ] Two vendors feed corporate actions; one-source events and term mismatches create breaks with owners and due dates.
- [ ] Breaks are prioritised by holdings affected and days to ex-date.
- [ ] CA states reach Confirmed before the ex-date; an unconfirmed event on a held security pages operations two days before.
- [ ] A dry run applies each CA in a shadow copy the day before and checks value invariance.
- [ ] Securities with a CA in progress are frozen for the rebalancer and order entry until applied.
- [ ] CA application is idempotent per (event, account); Service Bus sessions keep events ordered per security.
- [ ] Raw prices are never overwritten; adjusted series are rebuilt from factors.
- [ ] FX rates store source and snapshot time; triangulated rates store their inputs.
- [ ] Tax lots keep acquisition dates through splits and renames; spin-off cost allocation follows the issuer's notice and is reviewed.

## War stories

> **War story: the six-week warning nobody read.** NPKIND's split was announced six weeks before the ex-date and sat in two vendors' files. The failure wasn't speed; it was that a skipped record produced no error and only one vendor was read. After the fix, the same class of event shows up as a break within a day of announcement, and the dry run the day before is the last line of defence, not the first.

> **War story: pence and pounds.** A common industry failure: a feed delivers a London price of 1,250 in pence, and a system that assumes pounds values the holding at £1,250 per share instead of £12.50, a 100× error. ApexWealth added `price_unit_multiplier` to every listing before it bought its first London-listed share, because the cheapest bug is the one you design out on paper.

> **War story: the ticker that came back.** Eight months after VINDLG became VINDGL, a new company listed under the old ticker VINDLG. A system keyed by ticker would have attached the newcomer to 3,100 customers' old tax lots and performance history. In the new security master, VINDLG on that date resolves to a brand-new `SecurityId`, and the old one's history stays where it belongs.

## Interview corner

**Q: Why shouldn't a ticker be a primary key?**
Tickers change on renames, get reused after delistings and mean different things on different venues. Use a permanent surrogate key and a dated cross-reference of identifiers, with tickers always qualified by MIC. More reference-data questions are in [Tier 1](#fin-interview-tier1).

**Q: Walk me through clean price, dirty price and accrued interest with numbers.**
Clean is the quoted percent of par; accrued is the coupon earned since the last payment by the bond's day count; dirty is clean plus accrued and is what settles. For 50 bonds at 101.25 with 55 of 180 days accrued on a 6% semi-annual coupon: $50,625.00 + $458.33 = $51,083.33.

**Q: A 10-for-1 split is tomorrow. How do you make sure no portfolio shows a 900% gain?**
Two-source confirmation weeks ahead, a shadow dry run that checks value invariance, a trading freeze on the security until the action is applied, idempotent per-account application ordered per security, and adjustment factors on read so returns don't jump. Tax lots keep their dates. See [Tier 2](#fin-interview-tier2).

**Q: Design a security master that can answer "what did we believe last Thursday?"**
Bitemporal, append-only rows with valid time and system time; corrections insert rows; queries take a valid date and a known-at time. Azure SQL temporal tables give system time; valid time is modelled explicitly. Pair it with event-sourced corporate actions and rebuildable adjusted series. Reconciliation failures at scale are a theme of [Tier 3](#fin-interview-tier3).

## Check your understanding

**1. Why can't the ticker be a primary key, even if you add the MIC?**

<details><summary>Answer</summary>

A ticker plus MIC still changes on renames and can be reused by a new company after a delisting. It identifies a listing **on a date**. The primary key must be a permanent internal ID, with ticker plus MIC as a dated attribute.

</details>

**2. A bond is quoted at 98.50 with $12.00 of accrued interest per $1,000 bond. What does one bond cost at settlement?**

<details><summary>Answer</summary>

$985.00 clean plus $12.00 accrued = **$997.00** dirty. The quote is a percentage of face, and the buyer pays the dirty price.

</details>

**3. What happens if the CA processor applies the NPKIND split twice to the same account, and what stops it?**

<details><summary>Answer</summary>

The holding becomes 1,200 shares instead of 120, a 900% error in the other direction. The unique key on (CA ID, account ID) stops the second application at the database, and the value check would halt the run if it slipped through.

</details>

**4. On a US holiday there's no 4:00 p.m. New York fix. Which would you choose: the latest rate in the cache, or the rate the valuation policy names?**

<details><summary>Answer</summary>

The policy's rate (often the last available fix), and the valuation records the snapshot it actually used. "Whatever the cache had" is unrepeatable and unauditable.

</details>

**5. Vendor A reports a split and vendor B doesn't. Two days before the ex-date, what should happen?**

<details><summary>Answer</summary>

The event stays in **Break**, the break is urgent because it's held and near its ex-date, operations confirm against the exchange or issuer notice, and the security stays frozen for automated trading until the event is confirmed and applied.

</details>

## Key takeaways

- A security master is everyone's dependency; give it an owner and treat its errors as production incidents.
- Use a permanent internal ID. Tickers, ISINs and CUSIPs are dated attributes, and a ticker needs its MIC.
- Bonds are quoted in percent of par and settle at the dirty price; store quote type, day count and accrued interest.
- Below par, YTM is above the coupon; above par, it's below.
- Bitemporal history answers both "what was true?" and "what did we know?". Corrections append.
- Corporate actions change positions, not history. Store raw prices once and apply adjustment factors on read.
- Confirm CAs from two sources, dry-run them, freeze trading on the security, apply idempotently, and check that value didn't change.
- FX rates need a snapshot time; triangulated rates need their inputs; prices need their units.

## Sources

- ANNA, the ISIN registration authority, and ISO 6166 (2021 edition): identifier structure and check digits.
- CUSIP Global Services: CUSIP and CINS structure.
- Object Management Group FIGI specification and OpenFIGI: FIGI structure and licensing; ANSI X9.145-2021.
- GLEIF: ISO 17442 LEI code structure.
- ISO 20022 registration authority FAQ on ISO 10383 (MIC); SIX ISO standards fact sheet for ISO 10962 (CFI).
- US Securities and Exchange Commission: T+1 FAQ and the adopting release for Rule 15c6-1(a) (Release 34-96930).
- SEBI FAQ on mutual fund cut-off timings and AMFI's note on applicable NAV from 1 February 2021; reports of the SEBI (Mutual Funds) Regulations, 2026.
- SIX ISO 4217 List One: currency minor units.
- Microsoft Learn: temporal tables in Azure SQL Database; Azure Service Bus message sessions and duplicate detection; Azure Managed Redis; Azure Event Hubs.
- CFA Institute curriculum material on fixed income valuation, in general terms; standard fixed-income handbooks on yield, day counts and accrued interest; Harris, *Trading and Exchanges*, for market structure.
