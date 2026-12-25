---
title: Chapter 4 · Asset classes, instruments and security master data
track: Finance Domain
date: 2026-12-02
summary: What equities, bonds, funds, ETFs, options and futures really are, with worked numbers for coupons, yield to maturity, clean and dirty prices and accrued interest; why ISIN, CUSIP, FIGI, ticker plus MIC, LEI and CFI each fail on their own; how to build a security master with a golden record, bitemporal history and reconciled vendor feeds; FX snapshots and triangulation; and how splits, dividends, mergers, spin-offs and ticker changes flow through adjustment factors and an idempotent corporate-action processor in .NET 10 on Azure.
---

It's seven in the morning, and a phone throws confetti over somebody's savings. Up 900 percent, a record day! The customer asks the only good question: is this real? After this chapter, you can build the **security master**, the one trusted list of everything that your customers can own. And you can change that list without a surprise on anybody's phone.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a ticker must never be a primary key
- Compare the main asset classes and the ways to identify them
- Design records that answer "what was true?" and "what did we know?"
- Apply a corporate action, such as a stock split, safely and only once

## In short

A **security master** is the phone book of everything your customers can own. A security is something you can invest in, such as a share or a bond. Each share, bond, fund unit and option contract has one entry.

The entry holds its names, identifiers (ID codes), currency, how its price is quoted and what has happened to it over time. Every other system looks things up in it: portfolios, NAV (net asset value), trading and tax.

When the phone book is wrong, every system after it is wrong and looks sure of itself. This chapter's crisis shows this. One missed **stock split** made 50,000 portfolios show a 900% gain.

The main ideas:

1. **Never use a ticker (short trading code) as a primary key.** Tickers change, get reused and differ between exchanges. Use your own permanent internal ID. Keep every outside identifier in a lookup table with dates.
2. **No outside identifier is perfect.** ISIN names the security but not where it trades. Ticker plus **MIC** (market code) names a listing but can change. CUSIP needs a licence. FIGI is open and very detailed. LEI names the issuer (the company), not the security. You need several, linked together.
3. **History is bitemporal (two time lines).** "What was true on 3 March?" and "what did we *believe* on 3 March?" are different questions. A security master must answer both.
4. **Corporate actions (company events) change positions, not history.** A 10-for-1 split multiplies shares by 10 and divides price by 10. Store raw prices once. Apply **adjustment factors** when you read them. Never rewrite old rows.
5. **Bonds are not priced like shares.** A bond quoted at 101.25 costs 101.25% of its face value (the amount paid back at the end). The buyer also pays the seller **accrued interest** (interest earned so far). Mixing up the **clean** price (without it) and the **dirty** price (with it) is a common and costly mistake.

Every security in this chapter is made up, including the identifiers. The identifiers are invented but have valid check digits. Nothing here is investment, tax or legal advice.

> 🔗 **Deep dive:** shared reference data (data many services need) is in [Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs). Managing master data across a large company is in [Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions). Event sourcing (storing every change as an event) works well with bitemporal records. It is in [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

## Words you need

| Word | Simple meaning |
|---|---|
| Security | Something you can invest in, such as a share or bond |
| Security master | The one trusted list of all securities and their details |
| Ticker | A short code used to trade a share, such as NPKIND |
| Listing | One security trading on one exchange (market) |
| Identifier | A code that names a company, security or listing |
| Stock split | Each share becomes several smaller shares |
| Corporate action | A company event that changes what holders own, such as a split |
| Dividend | Cash a company pays to share holders |
| Coupon | The interest a bond pays |
| Face value | The amount a bond pays back at the end |
| Accrued interest | Bond interest earned since the last payment |
| Golden record | The one best version of a record, chosen from many sources |
| Bitemporal | Keeping both "when it was true" and "when we learnt it" |
| FX | Foreign exchange: changing one currency into another |
| Idempotent | Safe to run twice with the same result |

## The financial crisis

### Year 2, month 2, Monday 07:05: the 900% morning

ApexWealth & Trade launched its **robo-advisor** (software that manages investments) at the start of year 2. Customers answer questions about risk. The platform then builds and looks after a mixed (diversified) portfolio for them.

By month 2 there are **210,000** managed portfolios. The model portfolio for growth investors holds a mid-sized industrial company, **NorthPeak Industries (ticker NPKIND)**. So **50,000** portfolios own some NPKIND.

Six weeks earlier, NorthPeak announced a **10-for-1 stock split**. Each share becomes ten shares, each worth one tenth as much. Nothing about the company changes. If you held 12 shares at $482.00, you now hold 120 shares at $48.20. Your $5,784.00 is still $5,784.00.

At 07:05 on the Monday the split started, the first customer emails arrived. By 07:30 there were 2,000.

Anita's phone buzzes on the kitchen counter before she pours her coffee. The support lead has sent one screenshot and four words: "Is this real? Urgent." The screenshot shows a customer's growth portfolio.

It went from **$31,400** to **$83,456** overnight (illustrative figures for one customer). The app even added a confetti animation for "a record day".

Nobody at ApexWealth has written any code since Friday. Nothing was deployed. The market is not even open. Every wrong number on that screen was already in a file somewhere, waiting for Monday.

> "My portfolio is up 900% overnight. Is this real? Can I withdraw it?"

**Anita**, head of asset management, opened her own test portfolio. It showed NPKIND at **$57,840.00** instead of $5,784.00. By 10:15, after the market opened, a different group of customers was writing: their NPKIND holding had **fallen 90%**.

### What went wrong, number by number

ApexWealth's **portfolio** system had two kinds of NPKIND positions (holdings):

- **38,000 portfolios** held whole shares at the custodian (the firm that keeps securities safe). The custodian's position file applied the split overnight. So those positions arrived as **120 shares**.
- **12,000 portfolios** held fractional shares (parts of a share) in ApexWealth's own internal records. Nobody had told these records about the split. So those positions stayed at, for example, **1.5 shares**.

ApexWealth's **security master** did not know about the split either. The system had read the corporate-actions file from its data vendor (supplier). But the split record had a layout the parser (the reading code) did not know, so it was skipped. So:

| Time | Position | Price used | Value shown | True value | Error |
|---|---|---|---|---|---|
| 07:00, before the open | 120 shares (custodian, split applied) | $482.00, last close, not adjusted | **$57,840.00** | $5,784.00 | **+900%** |
| 10:00, after the open | 120 shares | $48.20, live | $5,784.00 | $5,784.00 | Correct |
| 10:00, after the open | 1.5 shares (internal book, split not applied) | $48.20, live | **$72.30** | $723.00 | **−90%** |

At 10:20 the robo-advisor's rebalancer (the tool that restores the target mix) ran. It saw those 12,000 portfolios as badly **underweight** (holding too little) NPKIND, because 1.5 shares at $48.20 looked very small. It queued **buy** orders for all of them.

**Nisha** is the quant (maths specialist) who owns the rebalancing models. She saw the order count jump on her dashboard. She paused the rebalancer at 10:31, nine minutes before the orders would have gone to the broker.

```mermaid
timeline
  title Year 2, month 2, NPKIND split day
  section Before the open
    07.00 : Custodian positions show 10x shares
    07.05 : First customer emails about a 900 percent gain
    07.40 : Anita confirms the valuation is wrong
  section After the open
    09.30 : Live NPKIND price arrives at 48.20 dollars
    10.00 : Fractional portfolios now show minus 90 percent
    10.20 : Rebalancer queues buys for 12,000 portfolios
    10.31 : Nisha pauses the rebalancer
  section Afternoon
    13.00 : Pankaj finds the skipped split record
    16.30 : Split applied, prices adjusted, portfolios correct
  section That week
    Wednesday : Performance history still shows a spike
    Friday : Ticker change breaks another security's history
```

*The split was announced six weeks earlier. Every system that needed to know had six weeks to find out.*

> **Mini-challenge:** a customer held **2** whole NPKIND shares at the custodian and **0.4** of a share on the internal fractional book. Before the open on split day, what did the app show for each part, and what was the true total?

<details><summary>Answer</summary>

- The custodian part arrived as 20 shares, valued at the old, unadjusted $482.00 close: **$9,640.00**.
- The fractional part stayed at 0.4 shares, also at $482.00: **$192.80**.
- The app showed **$9,832.80**.
- The true value was 24 shares × $48.20 = **$1,156.80**.

One customer had two different bugs. The total was wrong by about 8.5 times. That is why "it's up 900%" was not even the same for all customers.

</details>

### The ticker change, the same week

On Friday, a second problem appeared. A made-up logistics company, **Vindhya Logistics**, changed its name to Vindhya Global. Its ticker changed from **VINDLG** to **VINDGL**.

A small team in a hurry built ApexWealth's first portfolio service in year 1. Then the only "security" was cash. They used the **ticker as the primary key** (the unique ID) of the security table.

Positions, prices, tax lots (records of each purchase) and performance history all pointed at `"VINDLG"`. On Friday, the vendor feed sent prices for `"VINDGL"`. The system did the only thing it could: it created a **new security** called VINDGL with no history.

For **3,100** customers, the app showed that they had "sold" VINDLG and "bought" VINDGL. Their performance charts broke at Friday. Worse, the tax lots were created again with Friday's date.

So shares held for a long time looked newly bought. This would have printed wrong tax forms at year end. Nobody on that year-1 team did anything unreasonable.

The database design just had no way to say "this is the same security with a new name".

> **Aha!** A primary key makes a promise: "this value identifies this thing, forever". A ticker cannot keep that promise, because the exchange and the company can change it any Friday. Choose keys you control.

### The bond that cost 100 times too much

**Pankaj** runs operations and reconciliation (matching one set of records against another). He found the third problem while reconciling the conservative (low-risk) model portfolio. It held a made-up company bond, **Kaveri Power 6.00% 2031**.

The vendor quoted its price as **101.25**. ApexWealth's valuation engine was built for shares. It read that as **$101.25 per bond**.

Bond prices are quoted as a **percentage of face value**. Each bond has a face value of $1,000. So the clean price is **$1,012.50**, and the buyer also owes **accrued interest** (explained below).

The engine had valued 50 bonds at $5,062.50 instead of about **$51,083**. The conservative portfolios looked 90% smaller than they were, and their reported returns were nonsense.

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

*Three gaps in reference data caused four kinds of wrong number and one near miss in trading.*

**Rajesh** asks you the question behind this chapter: "Our portfolio maths was right. Our reference data was wrong. Why does nobody own reference data?" By the end of the week, the security master has an owner: Anita's team, with you as architect. You have a design brief:

- **a permanent internal ID**;
- **bitemporal history**;
- **every identifier dated**;
- **every price typed** (saying how it is quoted);
- **a corporate-action pipeline that fails loudly**.

> **Aha!** Notice what did *not* go wrong. The custodian applied the split correctly, and the market priced it correctly. Every error was in ApexWealth's own reference data: a skipped record, a key that could not change, and a missing "how is this price quoted?" field.

## How the business actually works

In the app, everything a customer owns is one line with a number behind it. But a share, a bond and a fund don't behave alike. And a company can change the pieces overnight. Such a change is a **corporate action**, for example a stock split.

### Asset classes in plain English

An **asset class** is a family of things you can own that behave alike. For a security master, each family has different fields, price rules and events. For example, a bond ends on a fixed day, and a share has no end date at all.

**The everyday example:** a hospital's patient records. Every patient has a name, a date of birth and a record number. A pregnant patient also has a due date.

A heart patient has a medicine history. One form for everyone wastes fields or loses information. A security master is the same: a shared core (ID, issuer, currency, quote type) plus a section for each asset class.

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

*Each branch needs its own fields in the security master. A bond has a coupon and a maturity date. An option has a strike (fixed price) and an underlying (the thing it is based on). A fund has share classes.*

> **Boundary check:** asset classes help with reporting. They are not fixed laws. A convertible bond is a bond that can become shares. A preferred share pays a fixed dividend, like a bond. A money market fund is a fund that behaves like cash. Model the core plus extra typed parts. Expect a few instruments to need fields from two branches.

#### Equities: a slice of a company

A **share** is a piece of ownership. If a company has 50,000,000 shares and you own 120, you own 0.00024% of it. The **market capitalisation** (total value of all shares) is shares × price: 50,000,000 × $48.20 = **$2.41 billion**.

Shares earn money in two ways: the price changes, and the company may pay a **dividend** (a cash payment per share). If NPKIND pays **$0.08** per share each quarter and you hold 120 shares, you get **$9.60** a quarter.

For a share, the security master stores:

- issuer, share class and currency;
- listings (each with its exchange and ticker);
- shares outstanding (in issue);
- the corporate-action history;
- the price **quote type**, which is "per share".

**The everyday example:** a share is one raffle ticket for the company's future profits. If more tickets are printed (a split), each ticket is worth less, but the prize stays the same size.

**Edge cases and exceptions:**

- **Share classes.** One company can have class A and class B shares with different votes and prices, each with its own ISIN. Store them as separate securities linked to one issuer. Never store them as one security with two prices.
- **Depositary receipts.** A US-listed receipt for a foreign company's shares may stand for a ratio, say 1 receipt = 5 real shares. The ratio can change. Store it as dated data. Then a ratio change is a corporate action, not a mystery price jump.
- **Dividends in another currency.** A company may declare a dividend in one currency and pay holders of a foreign listing in another. The CA (corporate action) record needs both currencies and the FX rate the paying agent used.

#### Bonds: a loan with a price

A **bond** is a loan you can buy and sell. The issuer borrows money. It promises to pay interest (the **coupon**) on fixed dates, and to pay back the **face value** (also called par or principal) at **maturity** (the end date).

**The everyday example:** a bond is an IOU (a written promise to pay) that you can sell to a stranger. Your friend borrowed $1,000 and promised $30 every six months, and the $1,000 back in 2031.

If you need cash now, you sell the IOU. The buyer pays what that promise is worth today. But your friend usually cannot "call" (repay) the IOU early, and many bonds let the issuer do exactly that.

Take the made-up **Kaveri Power 6.00% 2031**:

| Term | Meaning | Kaveri Power |
|---|---|---|
| **Face value** | What you get back at maturity | $1,000 per bond |
| **Coupon rate** | Interest per year, as a percentage of face | 6.00% |
| **Coupon payment** | Cash paid on each coupon date | $60 a year, paid as **$30** every six months |
| **Maturity** | When the face value is repaid | 15 March 2031 |
| **Price quote** | **Percentage of face**, not dollars | 101.25 means $1,012.50 per bond |

**Why does the price move away from 100?** Because interest rates elsewhere move.

- If new, similar bonds pay 7%, nobody pays full price for a 6% bond. Its price falls until the buyer's total return matches 7%.
- If rates fall to 5%, the 6% bond looks good, and its price rises above 100.

**Price and yield move in opposite directions.**

> **Boundary check:** "price moves with interest rates" assumes the issuer will pay. When investors doubt that, the price falls for another reason (credit risk). A bond in default (not paying) may trade **flat**, with no accrued interest at all. A security master needs a status field for that, not just a coupon.

**Edge cases and exceptions:**

- **Callable bonds** can be paid back early by the issuer, usually when rates fall. Then the maturity date in your record is the latest date, not a promise. Store the call schedule.
- **Floating-rate notes** set their coupon again each period from a market reference rate. The coupon is a series over time, not a fixed number. So it belongs in bitemporal history.
- **Zero-coupon bonds and T-bills** (short government debt) pay no coupon. All the return is the gap between price and face value. Code that divides by the coupon rate will divide by zero.

#### Yield and yield to maturity

**Current yield** is the coupon divided by the price you pay. At a price of 98.00 ($980): $60 ÷ $980 = **6.12%**.

Current yield misses something. If you pay $980 and get $1,000 back at maturity, you also gain $20. **Yield to maturity (YTM)** is one interest rate with a special property.

Take all the bond's future payments and reduce (discount) them to today's value using that rate. The total equals the price you pay. It is the bond's full yearly return, if you hold it to maturity and every payment arrives.

A worked example: a bond with exactly **5 years** left, a 6% coupon paid twice a year, priced at **96.00** ($960).

| Approach | Calculation | Result |
|---|---|---|
| Rule of thumb | (annual coupon + gain per year) ÷ average of face and price = ($60 + $40 ÷ 5) ÷ (($1,000 + $960) ÷ 2) = $68 ÷ $980 | **≈ 6.94%** |
| Exact YTM | Solve for y in $960 = Σ $30 ÷ (1 + y/2)^k for k = 1..10, + $1,000 ÷ (1 + y/2)^10 | **6.96%** |

The same bond priced at **104.00** has a YTM of about **5.08%**, below its coupon, because you lose $40 by maturity. Remember this: **below 100, YTM is above the coupon; above 100, YTM is below it; at 100, they are equal.**

**The everyday example:** YTM is the "total yearly rate" on a car loan advert. The main rate (the coupon) is one number. Fees and discounts paid at the start change what you really earn or pay each year. YTM folds the starting price into one yearly rate, so you can compare two bonds fairly.

> **Boundary check:** YTM is true only if three things happen. You keep the bond to maturity, every payment arrives on time, and you can invest each coupon again at the same yield. If any one fails, your real return is different. For callable bonds, professionals quote **yield to worst**. This is the lowest yield across every date the issuer could repay. Check which yield your vendor sends before you show it.

> **Mini-challenge:** Kaveri Power is quoted at **101.25**. Without calculating, is its YTM above or below 6.00%? And what does a customer see if the app shows the current yield instead?

<details><summary>Answer</summary>

**Below** 6.00%, because the price is above 100. The buyer pays $12.50 more than they get back at maturity. The current yield is $60 ÷ $1,012.50 = **5.93%**.

It ignores the $12.50 loss, so it is a little higher than the YTM. Both are "yields". That is why the security master stores a **yield type** next to every yield.

</details>

#### Clean price, dirty price and accrued interest

Coupons are paid every six months, but bonds trade every day. If you sell a bond halfway between two coupon dates, you have "earned" half a coupon that the buyer will receive. So the buyer pays you that interest on top of the quoted price.

**The everyday example:** selling a car with a full tank. The advertised price (clean) is for the car. If the tank is three-quarters full, the buyer fairly pays for the fuel on top (accrued).

The money paid (dirty) is car plus fuel. Dealers advertise without the fuel because the fuel level changes every day. Bond markets quote clean prices for the same reason.

- The **clean price** is the quoted price, without interest. Markets quote clean prices because they do not jump on coupon dates.
- **Accrued interest** is the coupon earned since the last coupon date.
- The **dirty price** (or full price) is clean plus accrued. It is the money actually paid.

The number of days depends on the bond's **day-count convention** (the rule for counting days). US company bonds often use **30/360**: every month has 30 days and the year has 360. Government bonds often use actual/actual (real calendar days). Check the bond's terms. The convention is a field in the security master.

A worked example. ApexWealth buys **50** Kaveri Power bonds (face **$50,000**) at a clean price of **101.25**. The last coupon was paid on **15 March**, and the trade settles (money and bonds change hands) on **10 May**.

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

Rounding: where the market rule says so, calculate accrued interest on the whole holding. Round once, at the end, to the currency's smallest unit, as [Chapter 2](#fin-ledger) explains.

> **Boundary check:** clean plus accrued equals dirty only for a bond that is paying. Some markets also have an **ex-interest** period just before a coupon date. Then the seller keeps the next coupon, and accrued interest is **negative**. Your code must allow a negative result where the bond's terms say so. Do not force it to zero.

**Edge cases and exceptions:**

- **Month ends under 30/360.** There are several versions of 30/360, and they treat the 31st and the end of February differently. "30/360" alone is not enough. Store the exact version named in the prospectus (the bond's official document).
- **Leap years under actual/actual.** A coupon period that includes 29 February has one more day. So the same 55 days give a slightly different fraction. Unit tests need a leap-year case.
- **Settlement date, not trade date.** Interest counts up to the **settlement** date. Change from T+1 (one day after trading) to T+0 and the accrued amount changes for the same trade.

> **Mini-challenge:** the same 50 Kaveri Power bonds settle on **10 June** instead of 10 May, at the same clean price. What is the cash paid?

<details><summary>Answer</summary>

30/360 days from 15 March to 10 June: 30 + 30 + 25 = **85**. Accrued per bond: $30 × 85 ÷ 180 = $14.1667. For 50 bonds: **$708.33**. Cash paid: $50,625.00 + $708.33 = **$51,333.33**. The clean value did not change. Only the fuel in the tank changed.

</details>

An Indian government security works the same way with different numbers. Face value is **₹100** per unit. A 7.10% G-sec (government bond) priced at **₹101.50** means ₹101.50 per ₹100 of face.

Buying ₹10,00,000 of face (10,000 units) costs ₹10,15,000 clean, plus accrued interest by that market's rule. Check the current market rules before you code them.

> **Watch out!** Never store just a `Price` column without a **quote type**. A bond's 101.25 (percent of face), a share's 101.25 (dollars per share) and a yield of 5.08 (percent) are different things. ApexWealth's bond bug came from one missing column.

#### Mutual funds vs ETFs

Both pool many investors' money into one portfolio. The difference is **how you buy and sell**.

**The everyday example:** a mutual fund is a bakery that sells today's bread at one price. The price is set after closing, for everyone who ordered before 3 p.m. An ETF is the same bread sold at a market stall all day.

The price moves a little above or below the cost. A few big wholesalers (the authorised participants) keep it honest.

| | Mutual fund | Exchange-traded fund (ETF) |
|---|---|---|
| Where you buy | From the fund itself | On an exchange, from another investor |
| Price | **NAV**, struck once a day at the valuation point | Market price, all day long |
| When your order prices | At the next NAV after the cut-off | At the moment of the trade |
| Can the price differ from the portfolio's value? | No, you get NAV | Yes, a small **premium or discount** to the indicative NAV |
| How units are created | The fund issues units for cash | **Authorised participants** create or redeem units in large blocks |

**NAV** (net asset value) per unit = (assets − liabilities) ÷ units outstanding. Liabilities are money the fund owes. Here is the **Apex Balanced Growth Fund**, ApexWealth's own fund, on one day in month 2. It started at $10.00 at the start of year 2 and was slowly falling with the market:

| Item | Amount |
|---|---|
| Market value of holdings and cash | $29,481,000 |
| Liabilities, including accrued fees | $81,000 |
| Units outstanding | 3,000,000 |
| **NAV per unit** | ($29,481,000 − $81,000) ÷ 3,000,000 = **$9.80** |

Say an ETF holding the same portfolio trades at **$9.83** while its indicative (estimated) NAV is $9.80. It is at a premium (above value) of about **0.31%** ($0.03 ÷ $9.80). Authorised participants close the gap. They give the underlying shares to the ETF issuer, receive new ETF units, and sell them at the higher price.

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

*Creating and redeeming (returning) units is why an ETF's price stays close to its portfolio's value. A mutual fund does not need this, because everyone trades at NAV.*

In India, the cut-off time decides which day's NAV you get. Under SEBI's (India's market regulator) rules, for purchases the NAV depends on when the money is **realised** (received by the scheme) before the cut-off.

- The cut-off is **3:00 p.m.** for most schemes and **1:30 p.m.** for liquid and overnight funds.
- Redemptions (selling back) also cut off at 3:00 p.m.
- So ₹50,000 received at 2:45 p.m. buys at today's NAV.
- ₹50,000 received at 3:10 p.m. buys at the next business day's NAV.

The **SEBI (Mutual Funds) Regulations, 2026** replaced the 1996 Regulations from 1 April 2026. It is not confirmed whether any cut-offs changed, so check the current rules. NAV calculation itself is in [Chapter 5](#fin-portfolio-nav).

For the security master, a fund is not one security. It has **share classes** (in India, plans and options such as direct vs regular and growth vs income distribution). Each usually has its **own ISIN**, its own fees and its own NAV.

> **Boundary check:** ETF trading keeps the price near NAV only while authorised participants can trade the underlying shares or bonds. When that market is closed or under stress (a holiday abroad, a panic in bonds), premiums and discounts can grow a lot. Show the premium or discount. Do not assume it is small.

**Edge cases and exceptions:**

- **A fund's NAV is late.** Mutual fund prices arrive hours after the close. A valuation run that waits for every NAV must know which ones it may estimate and flag, and which ones stop the run.
- **SIP units in India** (regular monthly investing) are bought in part units at each NAV. So unit numbers need more decimal places than shares. Set the number of decimals for each asset class in the database.

> **Mini-challenge:** Anita's team wants to show the Apex Balanced Growth Fund's "price" at 11:00 on a working day. What should the app show, and with what label?

<details><summary>Answer</summary>

The **last struck (calculated) NAV**, here yesterday's $9.80, labelled with its valuation date. Add a note that today's orders will use **today's** NAV, which is not known yet. Showing a live estimate as if it were the order price causes complaints, because the customer will get a different number.

ETFs are different: their live market price is the trading price.

</details>

#### Options and futures: contracts on something else

A **derivative** is a contract whose value depends on another thing, the **underlying**.

**The everyday example:** an option is like a non-refundable deposit on a house. You pay a small fee now for the right to buy at an agreed price within three months. If prices rise, you use the right.

If they fall, you walk away and lose only the fee. A future is the same deal with no walking away. Both sides must complete, and every evening they settle the change in price.

An **option** gives a right, not a duty, to buy (**call**) or sell (**put**) the underlying at a fixed **strike** price, before or at **expiry** (the end date). You pay a **premium** (fee) for that right. US-listed share options usually cover **100 shares** per contract (the **multiplier**).

A worked example: one call on NPKIND, strike **$50**, premium **$2.10**, expiring in a month.

| Item | Calculation | Amount |
|---|---|---|
| Premium paid | $2.10 × 100 | **$210.00** |
| NPKIND at expiry | | $55.00 |
| Value at expiry | ($55.00 − $50.00) × 100 | $500.00 |
| Profit | $500.00 − $210.00 | **$290.00** |
| If NPKIND ends at $48 | Option expires worthless | Loss of $210.00 |

A **future** is a **duty** to buy or sell at a fixed price on a future date. There is no premium. Instead, both sides pay **margin** (a safety deposit), and gains and losses are settled **every day** (marked to market).

Buy one equity-index future with an illustrative multiplier of **$50** at **5,000.00**. The notional exposure (the value you are tied to) is **$250,000**. If the index closes at 5,040.00, you receive **$2,000** of variation margin (the daily gain) that evening. If it closes at 4,960.00, you pay $2,000.

For the security master, a derivative has a **link to its underlying**, a strike, an expiry, a multiplier and a settlement type. When the underlying has a corporate action, the clearing house (the middle party that guarantees trades) adjusts listed options.

For example, after a split, the strike or what gets delivered changes, so the position's value stays the same. Check the clearing house's notice for each event. Do not assume.

> **Boundary check:** the 100-share multiplier is a custom for standard US share options, not a law. Adjusted options, index options, Indian equity derivatives (traded in lot sizes set by the exchange) and futures have their own multiplier or lot size, and lot sizes change. Never write 100 into the code.

**Edge cases and exceptions:**

- **Adjusted contracts.** After an unusual corporate action, an option may deliver "100 shares plus some cash", or a group of shares. Its symbol often changes too. Keep what gets delivered as structured data, not as one multiplier.
- **Expiry on a holiday.** If the expiry date is not a trading day, the exchange's calendar decides when the option expires. Store the exchange's date. Do not calculate it.
- **Physical vs cash settlement.** A share option may deliver shares; an index future settles in cash. The settlement type decides if a position becomes a share holding or a ledger entry at expiry.

> **Mini-challenge:** before the split, a customer held one NPKIND call with strike **$500** and the standard 100-share multiplier. What would a typical adjustment for a 10-for-1 split look like, and what stays the same?

<details><summary>Answer</summary>

For a whole-number split like this, a common adjustment is to turn the contract into **10 contracts at a $50.00 strike**, each on 100 shares. The value stays the same: the right to buy 1,000 new shares for $50,000, like 100 old shares for $50,000.

The clearing house chooses the exact method. So the processor reads it from the adjustment notice and does not assume.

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

*Shares look simple until you count their corporate actions. Options take on their underlying's events and add their own.*

### Identifiers, and why none is perfect

A person has a passport number, a national ID number, a phone number and a nickname. Each one identifies them in some places and fails in others. The phone number changes, the nickname is shared, and the passport expires. Securities are the same.

| Identifier | Standard | Length and shape | Identifies | Weakness |
|---|---|---|---|---|
| **ISIN** | ISO 6166 | 12 chars: 2-letter country code, 9-char national number, 1 check digit | The **security** (the instrument) | Does not say where it trades or in which currency. One ISIN can trade on many exchanges. |
| **CUSIP** | CUSIP Global Services | 9 chars: 6 issuer, 2 issue, 1 check digit | US and Canadian securities | Licensed (paid) data. A US ISIN contains the CUSIP in positions 3–11. |
| **CINS** | CUSIP Global Services | 9 chars, first char a letter for the country or region | Non-North American securities in the CUSIP system | Same licensing |
| **FIGI** | OMG standard; US standard ANSI X9.145-2021 | 12 chars, letters and numbers | Instruments at several levels, including single listings | Bloomberg manages the register. Data is free under the MIT licence through OpenFIGI. |
| **Ticker + MIC** | Exchange symbol + ISO 10383 | Ticker varies; MIC is 4 chars, e.g. XNAS | A **listing** on one market | Tickers change and are reused. The same ticker means different things on different markets. |
| **LEI** | ISO 17442 | 20 chars: 4-char LOU prefix, entity part, 2 numeric check digits | The **legal entity** (issuer, fund, the other party) | Not a security identifier at all |
| **CFI** | ISO 10962 | 6 letters; the first is the category | The **type** of instrument | A way to group, not an identifier |

**Nisha:** "Then let's take the ISIN as our own key. It's a world standard, and nobody renames it on a Friday."

**Pankaj:** "Nobody renames it. But after a reverse split, the company can get a new one."

**Nisha:** "So the same Friday again, only with twelve characters."

Some details that matter in code:

- **There are two kinds of MIC**: an **operating MIC** for the exchange company and a **segment MIC** for one market inside it. Store which one you have.
- **ISINs mean nothing** beyond the country prefix. Do not read anything else from them.
- **FIGI's spec version** is shown differently on different OMG pages. So check the current docs before you depend on one version's behaviour.

> **Boundary check:** even "permanent" identifiers change. Issuers often get a **new CUSIP, and so a new ISIN**, after a reverse split (several shares become one) or a restructuring. For example, a miner that joins 10 shares into 1 may come back on Monday with a new code. A merger ends the bought company's codes. That is why ISIN rows in the lookup table have valid dates too, like tickers.

**Edge cases and exceptions:**

- **One ISIN, many listings.** An ISIN finds you an instrument, not a price. A price lookup must also say which listing (MIC and currency) it wants. Otherwise it may get a foreign listing's price in the wrong currency.

#### A worked check digit

Check digits catch typing mistakes. Here is the ISIN for NorthPeak Industries in this story: **US98NPK11097** (made up, but with a valid check digit). The ISIN is "US" + the CUSIP **98NPK1109** + a check digit. The check digit is calculated with the "double-add-double" method:

| Step | Working |
|---|---|
| 1. Take the first 11 characters | U S 9 8 N P K 1 1 0 9 |
| 2. Letters become numbers (A = 10 … Z = 35) | 30 28 9 8 23 25 20 1 1 0 9 → digit string **3028982325201109** |
| 3. From the right, double every other digit, starting with the rightmost | 9→18, 1→2, 0→0, 5→10, 3→6, 8→16, 8→16, 0→0 |
| 4. Add the digits of the doubled values | 1+8, 2, 0, 1+0, 6, 1+6, 1+6, 0 = **32** |
| 5. Add the digits that weren't doubled | 0, 1, 2, 2, 2, 9, 2, 3 = **21** |
| 6. Total, then (10 − total mod 10) mod 10 | 53 → (10 − 3) mod 10 = **7** |

So the full ISIN is US98NPK1109**7**. A check that runs this on every incoming identifier catches most copying errors before they reach the golden record.

> **Boundary check:** a correct check digit proves the text is well formed. It does not prove the security exists or that it is the one you meant. One wrong character is always caught. Some swaps of two neighbouring characters are not. Check the digit, then match against the master.

> **Mini-challenge:** a vendor file contains **US98NPK11098**. Should you accept it as NorthPeak?

<details><summary>Answer</summary>

No. The first 11 characters are NorthPeak's, but their check digit is **7**, not 8. The record fails the check and becomes a break (a mismatch for a person to solve). Never "fix" it by calculating the digit again, because the error could be in any of the other 11 characters.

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

*Prices belong to listings. Corporate actions belong to instruments. Credit risk belongs to issuers. Mixing these levels creates bugs.*

### Security master design

#### The golden record

ApexWealth's new security master has one most important rule: **every security gets an internal ID that never changes and is never used again.** Call it `SecurityId`, a surrogate key such as `SEC-000418`. (A surrogate key is a made-up ID with no meaning.) Every outside identifier, including the ticker, goes in a **cross-reference table** (lookup table) with a valid period.

**In plain English:** the golden record is ApexWealth's own single answer to "what is this security?". It is built from several suppliers' answers, with a note of who said what.

**The everyday example:** a hospital gives each patient a record number at the first visit. Your surname can change, your address can change, and two patients can share a name. The number stays with you for life and is never given to anyone else. Every scan and prescription points to the number, not the name.

With that rule, the VINDLG ticker change is just one new row:

| SecurityId | Scheme | Value | Valid from | Valid to |
|---|---|---|---|---|
| SEC-000418 | TICKER@XNAS | VINDLG | year 1, day 1 | year 2, month 2, Friday |
| SEC-000418 | TICKER@XNAS | VINDGL | year 2, month 2, Friday | (open) |
| SEC-000418 | ISIN | US98VND11033 | year 1, day 1 | (open) |

Positions, tax lots and prices all point to `SEC-000418`. Nothing else changes. (The MIC above is a real market code, used only to show the format. The company and its identifiers are made up.)

The **golden record** is the one trusted version of each security's details. It is built from several sources, because no single vendor is right about everything:

| Field | Preferred source (ApexWealth's survivorship rule) | Fallback |
|---|---|---|
| Name, issuer, ISIN | Primary vendor A | Vendor B |
| Coupon, maturity, day count | Bond prospectus data from vendor B | Vendor A, flagged for review |
| Shares outstanding | Vendor A | Exchange filings |
| Corporate actions | **Both vendors, compared**, plus the exchange's notice | Manual entry with four-eyes approval |
| Listing status and ticker | Exchange data | Vendor A |

The survivorship rules (which source wins) are **per field and per asset class**. They are versioned data themselves, so you can explain why a field has its value. For example, if the vendors disagree about Kaveri Power's coupon, vendor B wins, because it reads the prospectus.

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

*Matching never uses the ticker. A new identifier with no match creates a break for review, not a new security.*

> **Boundary check:** survivorship rules pick the best answer available, not the true one. If both vendors copy the same wrong field from the same exchange notice, the golden record agrees with itself and is still wrong. That is why corporate actions also need the issuer's or exchange's own notice, and why every field keeps its source.

**Edge cases and exceptions:**

- **Two securities claim one identifier.** After a merger, a vendor may briefly put the old CUSIP on the new security. The lookup code raises the error "maps to 2 securities". That is a break. Never pick one at random.
- **A vendor removes a record.** When a vendor deletes a security from its file, the security still exists. Mark it "not reported by vendor A since date X" and keep it. Delisting (removal from the exchange) is a corporate action with its own evidence.
- **A late, manual record.** For a private sale that no vendor covers, an analyst creates the record by hand. A second person approves it (four eyes). Its source says "manual", so nobody later thinks it is vendor data.

> **Mini-challenge:** vendor B sends a record with a valid ISIN that matches nothing, and a FIGI that matches `SEC-000221`. What should the loader do?

<details><summary>Answer</summary>

Match on the FIGI to `SEC-000221`, then raise a **break**. One identifier says "known security" and the other says "unknown". Possible causes are a new ISIN after a corporate action (add a dated row once confirmed) or a vendor error.

A new security would split one holding's history in two. That is the VINDLG bug again.

</details>

#### Reconciling vendor feeds

The NPKIND split was in **both** vendors' files. The parser skipped vendor A's record. Vendor B's was never compared, because ApexWealth only used vendor A.

A comparison would have shown: "vendor B announces a 10-for-1 split on NPKIND effective Monday; vendor A has no event." That is a **break**. Pankaj's team would have seen it weeks before the ex-date (the day the split takes effect for trading).

Every day, the reconciliation compares golden-record fields and corporate actions between sources. It sorts the differences into types:

```mermaid
pie title Reference-data breaks in the first month after the fix
  "Corporate action in one vendor only" : 34
  "CA terms differ, ratio or dates" : 21
  "Coupon or day count mismatch" : 12
  "Ticker or listing status" : 18
  "Shares outstanding beyond tolerance" : 9
  "Identifier missing or invalid" : 6
```

*Most breaks were corporate actions. That is where the money is, so put the comparison effort there.*

Each break has an owner, an age and a **materiality** (how much it matters). A break on a security nobody holds can wait. A break on a security held in 50,000 portfolios, with an ex-date in three days, is urgent.

**The everyday example:** two people who saw the same car accident. When their stories match, you trust them more. If one saw a red car and the other a blue one, you do not mix them into purple.

You ask a third source, such as the security camera. Here that is the exchange's or issuer's notice.

> **Boundary check:** comparing two vendors finds disagreements. It cannot find an event both vendors missed. It also adds a day of false alarms when one vendor is just later than the other. Allow known delays for a set time, then escalate.

**Edge cases and exceptions:**

- **Different formats, same event.** One vendor sends a split as "10 for 1", another as a ratio of 10.0, a third as a 900% stock dividend. Change them all into one standard form before you compare. Otherwise every split looks like a false break.
- **Time zones.** An Indian vendor's file and a US vendor's file for "the same day" are made at different moments. Compare by business date and market, not by the time the file arrived.

#### Bitemporal history: what was true, and what did we know?

Every fact in a security master has **two** time lines:

- **Valid time** (or business time): when the fact was true in the real world. "VINDGL has been the ticker since Friday."
- **System time** (or transaction time): when *your system* recorded it. "We learnt about it on Friday at 18:05."

Think of a diary. The date at the top of the page is valid time: when things happened. The date you actually wrote the note is system time. If you write on Wednesday that you had a cold on Monday, the cold's valid time is Monday and its system time is Wednesday.

But in a diary you would cross out a wrong note. In a bitemporal store you never cross anything out. You write a new note that says "correction", and both stay readable.

Why both matter: on Tuesday, a regulator or customer asks, "why did you value the Kaveri bond at that price last Thursday?" To answer, you need what you **believed** last Thursday, not what you know now. To fix a report, you need what was **actually true** last Thursday. A **bitemporal** record keeps both.

A worked example. Vendor B corrects the Kaveri Power coupon. It was first recorded as 6.25%. The prospectus says 6.00%. The correction arrives in month 2.

| Row | Coupon | Valid from | Valid to | Recorded at (system from) | Superseded at (system to) |
|---|---|---|---|---|---|
| 1 | 6.25% | Issue date | (open) | Year 1, month 9 | Year 2, month 2, day 12 |
| 2 | 6.00% | Issue date | (open) | Year 2, month 2, day 12 | (open) |

No row is changed in place. Row 1 is closed in **system time**, and row 2 is added. Now both questions have answers:

- "What coupon did we use for the month 1 valuation?" Query as of system time month 1. Answer: **6.25%** (that is why month 1 was wrong).
- "What is the true coupon for month 1?" Query valid time month 1 with the latest system time. Answer: **6.00%**, which the corrected report (restatement) uses.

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

> **Boundary check:** bitemporal history lets you **explain** a past number and **calculate** the corrected one. It does not decide whether to publish a report again, refund a customer or tell a regulator. That is a policy with limits, covered for NAV errors in [NAV errors: thresholds and remediation](#fin-portfolio-nav/h-nav-errors-thresholds-and-remediation). The cost is more storage and harder queries: every read needs two dates.

**Edge cases and exceptions:**

- **A correction to a correction.** Each one adds another row. "As known at" queries still work, because they take the latest row recorded at or before the chosen moment.
- **Whose clock is system time?** Use the database's commit (save) time, or one trusted clock. Do not use each writer's own clock. Otherwise two writers can record events in an impossible order.

> **Mini-challenge:** on day 20 of month 2, an auditor asks a question. "On day 5 of month 2, which coupon did your system hold for Kaveri Power?" Which query answers this, and what is the answer?

<details><summary>Answer</summary>

`AsOf(history, validOn: day 5, knownAt: day 5)`. The 6.00% row was not recorded until day 12, so the answer is **6.25%**. Asking `Current` would wrongly answer 6.00%. That is what you know **now**, not what you believed **then**.

</details>

Azure SQL's **system-versioned temporal tables** give you system time for free. SQL Server keeps a history table and supports `FOR SYSTEM_TIME AS OF` queries. They do **not** give you valid time.

You model that yourself with `ValidFrom` and `ValidTo` columns. In PostgreSQL you can use range types with exclusion constraints (rules) to stop valid periods overlapping. To change these tables without downtime, use the techniques in [Schema migrations](#db-schema-migrations).

### Multi-currency: FX rates and snapshot time

A customer in India may hold US shares priced in USD, and a fund may hold bonds in EUR. To show one total, you change every price into a **base currency** with an **FX rate** (exchange rate). Two details decide if the number is right.

**The everyday example:** an airport money exchange booth shows two prices for each currency, one to buy and one to sell, and both change during the day. "What is the euro worth?" has no answer until you say which side, at what time, at which booth.

**Snapshot time.** An FX rate changes every second. A portfolio valued at the US close (4:00 p.m. New York time) should use FX rates taken at the same moment.

Do not use a morning rate, or a rate from another market's close. For example, a 4:00 p.m. share price and a breakfast dollar rate make a total that was never true. The security master stores the **FX source and snapshot time** with each rate. Each valuation names the snapshot it used.

Chapter 5's NAV crisis is partly a wrong snapshot, so the full details are in [Chapter 5](#fin-portfolio-nav).

**Triangulation** (going through a third currency). Data vendors do not quote every currency pair. To get EUR/INR, you go through USD:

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

*Store a calculated rate with the two source rates and the snapshot, so anyone can check the calculation.*

Three rules keep FX safe:

- **bid with bid, ask with ask**. Bid is the price the dealer buys at, ask is the price they sell at. When you go through USD, a customer selling EUR gets the bid side of both steps.
- **store rates as `decimal` with enough places** (6 to 8), and round only the final amount to the currency's smallest unit.
- **respect minor units** (decimal places), because JPY has 0 decimal places and KWD has 3.

One more trap: some markets quote prices in a **sub-unit** (a smaller unit). London-listed shares are often quoted in **pence (GBp)**, not pounds (GBP). A price of 1,250 means £12.50. A security master must store the **price currency and unit** for each listing. Otherwise a 100× error is waiting.

> **Boundary check:** a triangulated rate is an estimate of what a dealer would quote. Nobody actually traded at it. It is fine for valuation when the pair is not quoted. For a real customer conversion, the rate is whatever the bank or broker executes, and that rate goes in the ledger.

**Edge cases and exceptions:**

- **Holidays.** On a US holiday there may be no 4:00 p.m. New York rate. The valuation policy must say which rate to use (the last one, or another market's rate) and record that it did.
- **Inverted quotes.** Some vendors send USD/INR, others INR/USD. Store each pair with its direction. If you turn a bid around, you must also swap it with the ask.
- **Restricted currencies.** Some currencies have different rates inside the country (onshore) and outside (offshore). Store which market a rate came from. Check the current rules before you convert customer money.

> **Mini-challenge:** a customer sells EUR 1,000 for INR through the USD cross. Which derived rate applies, and roughly how much do they receive?

<details><summary>Answer</summary>

The customer sells EUR, so they get the **bid** on both steps: **90.4506**. EUR 1,000 × 90.4506 = **₹90,450.60**, before any fee. Using the mid (middle rate, 90.4890) would give ₹90,489.00. That shows ₹38.40 more than they really get.

</details>

### Corporate actions: when the company changes the pieces

A **corporate action** (CA) is anything a company does that changes its securities or pays its holders. Think of a pizza.

- A **split** cuts the same pizza into more slices.
- A **dividend** gives out some of the pizza as cash.
- A **merger** swaps your slices for slices of a different pizza.
- A **spin-off** cuts off a corner and serves it as a new, separate pizza.
- A **ticker change** just renames the pizza.

But cutting a pizza never changes who gets a slice. With real CAs, **when** you held the shares decides if you get anything at all. So every event has dates that matter as much as its ratio.

There are three kinds of CA:

- **Mandatory**: happens to every holder, with no choice (splits, cash dividends, most mergers).
- **Mandatory with choice**: happens to everyone, but holders pick the form (cash or shares).
- **Voluntary**: holders choose whether to take part (tender offers, where a buyer offers to buy your shares, and rights issues, where you may buy new shares).

ApexWealth's robo-advisor handles mandatory events automatically. Choices (elections) are a policy decision for Anita's team.

| Event | Positions | Cash | Cost basis | Historical prices |
|---|---|---|---|---|
| **Split** 10-for-1 | × 10 | None | Same total; per-share ÷ 10 | Adjust by 0.1 |
| **Reverse split** 1-for-10 | ÷ 10, fractions paid in cash | Cash in lieu of fractions | Same total, less the part for the fraction | Adjust by 10 |
| **Cash dividend** | Unchanged | Paid on pay date | Unchanged (usually) | Adjust for total-return series |
| **Stock dividend** 5% | × 1.05 | Maybe cash for fractions | Same total, spread over more shares | Adjust by 1 ÷ 1.05 |
| **Merger**, stock plus cash | Old shares out, new shares in | Cash component | Carried over or recognised, by tax rules | Old security's history ends |
| **Spin-off** | Parent unchanged, new security added | Maybe cash for fractions | Split between parent and spin-off | Parent adjusted by the spin-off's value |
| **Ticker or name change** | Unchanged | None | Unchanged | None; same security |

Tax rules differ by country and by the legal form of the event. So the "cost basis" (what you paid, for tax) column shows common treatment, not rules. Use the issuer's tax notice and check the current rules.

> **Boundary check:** the table covers events with known terms. Issuers change terms, cancel events and sometimes fix ratios only later (a merger priced on an average over some days). Until the terms are final, the event stays **Announced**, and no later system may act on it. For example, a merger ratio that is fixed next Friday can't be applied today.

#### Worked examples

**Split, 10-for-1, NPKIND.** A customer holds 12 shares bought at $400.00 each (cost $4,800.00).

| | Before | After |
|---|---|---|
| Shares | 12 | **120** |
| Price | $482.00 | **$48.20** |
| Value | $5,784.00 | $5,784.00 |
| Cost per share | $400.00 | **$40.00** |
| Total cost | $4,800.00 | $4,800.00 |

Nothing changes in value. The portfolio value and the customer's gain are the same. That is why a 900% "gain" is always a data bug.

**Reverse split, 1-for-10, with cash in lieu (cash instead).** A made-up miner, **Tungabhadra Mining**, joins 10 shares into 1. A customer holds **125** shares. They get 12 new shares and 0.5 of a share.

The company does not issue part shares. Instead it pays **cash in lieu** at, say, $31.40 per new share: 0.5 × $31.40 = **$15.70**.

**Cash dividend.** NPKIND pays **$0.08** per share. 120 shares × $0.08 = **$9.60**, before any withholding tax (tax taken before you are paid). This tax depends on the investor's country and any tax treaty, so check the current rules.

**Stock dividend, 5%** (a dividend paid in shares). 120 shares become **126**. Total cost stays the same, spread over more shares.

**Merger, stock plus cash.** The made-up **Narmada Infra** buys **Godavari Cement**. Each Godavari share becomes **0.75** Narmada shares plus **$5.00** cash.

| Holding | Narmada shares | Cash |
|---|---|---|
| 200 Godavari | 200 × 0.75 = **150** | 200 × $5.00 = **$1,000.00** |
| 135 Godavari | 135 × 0.75 = 101.25 → **101**, plus 0.25 in cash | $675.00 + 0.25 × Narmada price |

Godavari's history **ends**. It does not become Narmada's history. The customer's performance shows a sale and a purchase linked by the event.

**Spin-off, 1-for-4.** The made-up **Saffron Bay Foods** splits off **Saffron Bay Dairy** as a new company: one Dairy share for every 4 Foods shares. A customer holds **400** Foods shares that cost **$20,000**. They receive **100** Dairy shares.

The cost is split by relative value, using prices the issuer states (here, first-day prices of $45.00 for Foods and $30.00 for Dairy):

| | Value | Share of total | Cost allocated |
|---|---|---|---|
| Foods: 400 × $45.00 | $18,000 | 85.71% | **$17,142.86** |
| Dairy: 100 × $30.00 | $3,000 | 14.29% | **$2,857.14** |
| Total | $21,000 | 100% | $20,000.00 |

**Ticker change.** VINDLG becomes VINDGL. In a good design, this is one row in the lookup table and no changes to positions.

**Edge cases and exceptions:**

- **Fractions in the internal records.** ApexWealth's internal records can hold 0.5 of a share, but the custodian cannot. The custodian pays cash in lieu on its side, while the internal records keep the fraction. So the two differ on purpose, and reconciliation must know which fractions to expect.
- **Choices with a default.** For a cash-or-shares choice, a holder who does not choose gets the issuer's default. Store the default, because "no choice" is a real outcome.
- **Withholding tax on dividends.** The gross (before tax) $9.60 and the cash received differ by the withholding rate, which depends on the holder. Record gross income and tax separately.

> **Mini-challenge:** a customer holds **137** Godavari Cement shares in the merger, and Narmada closes at **$40.00** on the pay date (illustrative). What do they receive?

<details><summary>Answer</summary>

- Shares: 137 × 0.75 = 102.75. So they get **102** Narmada shares, and 0.75 of a share in cash: 0.75 × $40.00 = **$30.00**.
- Cash part: 137 × $5.00 = **$685.00**.
- Total cash: **$715.00**, before tax.

On ApexWealth's internal fractional records, the policy might keep 102.75 shares instead. The CA rule must say which.

</details>

#### Adjustment factors: correct history without rewriting it

On NPKIND's ex-date, the raw (real traded) price falls from $482.00 to $48.20. A chart of raw prices shows a 90% crash. A return calculated from raw prices says −90%. Both are false. The fix is an **adjustment factor**: a number you multiply old prices by, so they compare fairly with new ones.

| Event | Price factor for dates before the ex-date | Worked example |
|---|---|---|
| Split N-for-1 | 1 ÷ N | 10-for-1 → **0.1** |
| Reverse split 1-for-N | N | 1-for-10 → **10** |
| Stock dividend of p% | 1 ÷ (1 + p) | 5% → 1 ÷ 1.05 = **0.952381** |
| Cash dividend D (total-return series) | (P − D) ÷ P, where P is the last close before the ex-date | $0.80 on a $50.00 close → 49.20 ÷ 50.00 = **0.984** |
| Spin-off | (P − value of the spin-off per parent share) ÷ P | Foods closes at $52.50; ¼ Dairy share at $30.00 = $7.50 → 45.00 ÷ 52.50 = **0.857143** |

For volume (number of shares traded), use the opposite of the price factor for splits. A 10-for-1 split means old volumes × 10.

**The everyday example:** changing an old family recipe from cups to grams. You do not rewrite your grandmother's card. You keep it and convert when you cook. If the conversion is wrong, you fix the conversion table, and the card is still there.

NPKIND's prices around the split, raw and adjusted:

| Day | Raw close | Factor | Adjusted close | Daily return, adjusted |
|---|---|---|---|---|
| Ex-date − 2 | $480.00 | 0.1 | $48.00 | |
| Ex-date − 1 | $482.00 | 0.1 | $48.20 | +0.42% |
| Ex-date | $48.20 | 1 | $48.20 | **0.00%** |
| Ex-date + 1 | $48.50 | 1 | $48.50 | +0.62% |

Factors **compound** (multiply together). The total factor for a date is all the factors for events after it, multiplied. If NPKIND later has a 2-for-1 split, prices before the first split get 0.1 × 0.5 = 0.05.

The rule that protects history: **store raw prices once, store factors as events, and calculate adjusted prices when you read** (or in a second table you can rebuild). Never overwrite the raw rows. Raw prices are what really traded.

You need them for trade checks, tax and audit. Adjusted prices are for charts, returns and models.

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

*If a factor is wrong, you fix one event and rebuild the calculated series. The raw history never changed, so there is nothing to restore.*

> **Boundary check:** adjusted prices are for comparing over time, never for trading or tax. A limit price, a stop trigger or a capital-gains calculation uses the raw price traded that day. Showing an adjusted old price as "what you paid" will cause a customer complaint.

> **Mini-challenge:** after the 10-for-1 split, NPKIND later does a **2-for-1** split. What adjusted price does the chart show for the $482.00 close from the day before the first split?

<details><summary>Answer</summary>

The total factor is 0.1 × 0.5 = 0.05, so $482.00 × 0.05 = **$24.10**. The raw row still says $482.00. That is the price of a customer's tax lot bought that day.

</details>

> **Watch out!** There are two different "adjusted" series. A **price-adjusted** series adjusts only for splits and similar events. A **total-return** series also adjusts for cash dividends. Performance reports and risk models must agree on which one they use. Otherwise the same fund shows two different returns. More in [Chapter 5](#fin-portfolio-nav).

#### The CA event lifecycle

Four dates matter:

| Date | Plain English |
|---|---|
| **Announcement** | The company publishes the event and its terms. |
| **Ex-date** | The first day the shares trade **without** the right to the benefit. Buy on or after it and you do not get the dividend. Prices adjust from this day. |
| **Record date** | The day the company checks its share register to see who gets the benefit. |
| **Pay date** | Cash or new shares are delivered. |

The ex-date exists because trades take time to settle. The US moved to **T+1** on **28 May 2024**. Since then, the ex-date and record date for regular cash dividends usually fall on the same business day.

Some events, such as large share distributions and splits, follow other ex-date rules set by the exchange. Some ex-dates come after the pay date. India also uses T+1, with optional T+0 for some shares.

Always take the dates from the exchange's or issuer's notice, and check the current rules.

**The everyday example:** a wedding invitation. The announcement is the invitation arriving. The reply deadline (ex-date) decides who is on the list. The caterer counts guests on the record date. The meal comes on the pay date. If you reply after the deadline, you do not get fed.

**Edge cases and exceptions:**

- **Ex-date after the pay date.** This can happen for large distributions. People who buy before the ex-date may be owed the new shares through a **due bill** (an IOU for shares). For a short time the position has the right but not the shares. Model that state clearly.
- **Failed settlements across the record date.** A buy the day before the ex-date gives the buyer the right. This is true even if settlement fails and the seller is still on the register on the record date. The dividend then moves between them as a **market claim**. So the right follows the trade, not only the register.
- **Cancelled after announcement.** An issuer can withdraw an event weeks after announcing it. Anything you tested with a dry run must be undone cleanly. That is why the dry run writes to a separate shadow copy.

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

*The six weeks are your chance. A pipeline that confirms early and does a practice run the day before makes the ex-date a normal day.*

Here is the processing on the ex-date. Each step is idempotent, keyed by the CA event ID and the account ID. So running it again after a crash does not change anything already done.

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

*The rebalancer is stopped for this security until the action is applied and checked. That one step would have stopped the 12,000 wrong buys.*

> **Boundary check:** the stop protects automatic trading. It does not stop a customer selling NPKIND themselves on the exchange, and it must not: a frozen sell button on split day causes its own complaint. Manual orders go to the market as normal, using the live raw price.

## Boundaries, compliance and anti-patterns

Behind most of these rules stands a morning or a Friday from the story above.

> [!CAUTION]
> Never use a ticker as your primary key. Tickers change, get reused and differ between exchanges.

### Hard domain rules

**Nisha:** "My favourite is rule 11. A split must not change value. If it does, I stop everything."

**Pankaj:** "Even for one cent?"

**Nisha:** "One cent is rounding. 52,056 dollars is confetti."

1. **The internal `SecurityId` is permanent and never used again.** No outside identifier is a primary key.
2. **A ticker means nothing without its MIC and a date.** Look up tickers only through the dated lookup table.
3. **Match incoming records on ISIN, then FIGI, then CUSIP.** A record with no match is a break, never a new security.
4. **Check the check digits** on every incoming ISIN, CUSIP and LEI.
5. **Every price has a quote type, currency and unit**: per share, percent of face or yield; GBP or GBp.
6. **Bonds settle at the dirty price.** Store clean price and accrued interest separately. The day-count convention is a field.
7. **Reference data is bitemporal.** Corrections add rows. Nothing is changed in place.
8. **Raw prices are append-only.** Adjusted series are calculated from factors and can be rebuilt.
9. **Corporate actions come from at least two sources and are compared.** An event from only one source is a break.
10. **A security with a waiting CA is frozen for automatic trading** until the action is applied and checked.
11. **A split must not change value.** Check that value before equals value after, per account, allowing for rounding.
12. **Applying a CA is idempotent per (event, account).**
13. **Tax lots keep their purchase dates through splits and ticker changes.**
14. **FX rates have a source and snapshot time**, and valuations name the snapshot they used.

### When to use which architecture

**Rajesh:** "Two vendors means two bills. Do we really need both?"

**Pankaj:** "If my only vendor is wrong, nothing on my screen turns red. If I have two, I see that they disagree."

**Rajesh:** "And that's worth the second bill?"

"For a prototype, no," you say. "For customers' money, yes. Start with corporate actions, because that's where a silent mistake costs most."

| Decision | Choose A when… | Choose B when… |
|---|---|---|
| **Build vs buy** the security master | Buy an enterprise data management product when you hold many asset classes across many markets | Build a focused master when the universe is modest (ApexWealth year 2: a few thousand securities) and you need tight control |
| **One vendor vs two** | One, for a prototype with no real money | **Two**, as soon as customer money depends on it, at least for corporate actions |
| **Bitemporal tables vs event sourcing** | Bitemporal tables for attributes you query "as of" constantly | Event sourcing for CA processing, where the sequence of events is the record |
| **Adjust on read vs materialised** | On read for small universes and ad hoc queries | A rebuildable materialised table for heavy analytics and model training |
| **Azure SQL temporal vs PostgreSQL ranges** | Azure SQL: system time built in, valid time by columns | Azure Database for PostgreSQL: range types and exclusion constraints guard valid-time overlaps |

### Regulatory and risk boundaries

- **Data licences.** Vendor reference data and prices come with licences that limit sharing and display, and CUSIP data is licensed. FIGI data is free under the MIT licence. Know what your contracts allow before you show a vendor field in a customer app or share it with a partner.
- **Books and records.** Investment advisers, fund managers and broker-dealers must keep records, including the data behind valuations and trades. Bitemporal history is how you answer "what did you know, and when?" Check the current rules for each licence.
- **Tax reporting.** Brokers in many countries report cost basis to tax authorities. A wrong split or spin-off share of cost becomes a wrong tax form. Lot relief methods (which purchase is sold first) and wash-sale rules (limits on selling at a loss and buying back) differ by country. US and UK examples are in [Chapter 5](#fin-portfolio-nav) and [Chapter 6](#fin-rebalancing-risk). This chapter is not tax advice.
- **Customer choices.** For voluntary events, the customer, or the manager acting for them, must decide in time. A missed deadline is a real loss. So choices need their own clock and owner.
- **India.** The national numbering agency gives ISINs to Indian securities. Each fund plan and option has its own ISIN. Check the current depository (share-holding service) and SEBI rules for how CA records are sent out.

## Data model and state machine

Look where the ticker went. It isn't in the main table any more. It has moved into a list of names, and every name there has dates.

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

*CA_APPLICATION has a unique key on (ca_id, account_id). That rule makes applying it idempotent.*

The life cycle of a corporate action in the golden record:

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

*A CA cannot move from Announced straight to Effective. In month 2, NPKIND never left Announced in ApexWealth's system, because it never got there at all.*

Ledger entries for three NPKIND events, for one customer (ledger rules are in [Chapter 2](#fin-ledger)):

| Event | Entry | Debit | Credit |
|---|---|---|---|
| Split, ex-date | **Quantity memo only**: NPKIND 12 → 120 shares; no cash entry | | |
| Cash dividend, ex-date | Dividends receivable · cus_51220 | $9.60 | |
| | Dividend income · cus_51220 | | $9.60 |
| Cash dividend, pay date | Cash at custodian | $9.60 | |
| | Dividends receivable · cus_51220 | | $9.60 |
| Cash in lieu (reverse split elsewhere) | Cash at custodian | $15.70 | |
| | Proceeds from fractional disposal · cus_51220 | | $15.70 |

If a split produces any cash entry, it is a bug.

> **Mini-challenge:** a reviewer wants to remove the unique key on `CA_APPLICATION (ca_id, account_id)`. Their reason: "Service Bus sessions already deliver each event once, in order". What breaks?

<details><summary>Answer</summary>

Sessions guarantee order, not exactly-once delivery. Say the processor crashes after saving the holding but before marking the message done. The event is sent again.

Without the key, NPKIND is multiplied by 10 again: 120 becomes 1,200. The value check would catch it only if it ran, and a crash between steps does not guarantee that. The database rule is the guarantee.

</details>

## C# and Azure implementation

Find the short arrow from the reference loader to the vendor reconciliation. On split day, that arrow didn't exist.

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

*Service Bus (Azure's message queue) sessions keyed by SecurityId keep each security's events in order; see [Azure Service Bus](#messaging-service-bus). Storing raw price ticks split by time is covered in [PostgreSQL at scale](#db-postgres-scale).*

> **Why Service Bus, and not Event Hubs, for corporate actions?** A stock split must be applied in the right order for one security. A Service Bus session keeps that order, and each event ends as done, failed or try again. Event Hubs fits the exchange prices in the same picture, because many readers share one stored stream. **I'd change when** several teams want to read the same corporate actions again, days later. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

### 1. A bitemporal security record

The design is **fully append-only**: a correction is a new row with a later `RecordedAt`. For a valid date, a query picks the latest row recorded at or before the "known at" time.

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

With the Kaveri Power rows, `AsOf(history, month1Date, endOfMonth1)` returns the 6.25% row (used by the month 1 valuation). `Current(history, month1Date)` returns 6.00% (used by the corrected report). In Azure SQL the same query is an index seek (a fast lookup) on `(SecurityId, ValidFrom)`. It has a `RecordedAt <= @knownAt` filter and `TOP (1) … ORDER BY RecordedAt DESC`. How writers avoid clashing is in [Concurrency](#db-concurrency).

Identifier lookup never accepts a ticker on its own:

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

`Isin.IsValid("US98NPK11097")` returns `true`. Change any character and it returns `false`.

### 2. A corporate-action processor

The processor is a **pure function** from (event, holding) to (new holding, ledger entries). The host code around it handles idempotency and ordering.

**In plain English:** the rules know nothing about databases or messages. You give them an event and a holding. They give back the new holding and any cash entries.

**Nisha:** "So I can test a merger without two companies that merge?"

"In a few lines," you say. "Take Godavari: 200 shares go in, 150 Narmada shares and 1,000 dollars come out. Every worked example in this chapter is a test."

**Pankaj:** "And if it runs twice?"

"The function doesn't know. That's the job of the code around it, further down."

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

- **A fraction bigger than the newest lot.** Two lots of 3 shares in a 1-for-10 reverse split become 0.3 and 0.3, a 0.6 fraction in total. The loop takes it from the newest lot, then the next. It never makes one lot negative.
- **A cash-in-lieu price that differs from the last close.** Fractions are often sold all together at whatever the market pays. Then the host's one-cent value check would stop a correct event. Use the cash-in-lieu price in the check, or an allowed difference set by the CA terms.

For the NPKIND customer, `ApplySplit` turns one lot of 12 shares costing 480,000 cents into 120 shares costing 480,000 cents. It keeps the purchase date and creates no cash entries. For Tungabhadra Mining, 125 shares with `AllowFractions = false` become 12 shares, and 0.5 × 3,140 cents gives a 1,570-cent ($15.70) cash-in-lieu pair of entries.

ApexWealth's internal fractional records use `AllowFractions = true`, so 1.5 NPKIND shares become exactly 15.

The host applies each event once per account, in order for each security, and checks that the value did not change:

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

The value check divides by 100 because the example currency has two decimal places. Real code reads the number of decimals from the currency's ISO 4217 (currency standard) data. If the check fails:

- the session's message is given up and retried;
- after repeated failures it goes to the dead-letter queue (a place for failed messages);
- the security stays frozen for trading;
- Pankaj's team gets the break.

That is the "fail loudly" the crisis needed. Repeated deliveries do no harm because of the unique key. The reasons are in [Delivery, ordering and idempotency](#messaging-delivery).

### Production checklist

**Pankaj:** "Which box would have saved our Monday?"

**Anita:** "The fifth. Two vendors, and a person who looks when they disagree."

**Nisha:** "And the eighth. I like a rehearsal without an audience."

- [ ] `SecurityId` is a surrogate key; no table uses a ticker, ISIN or CUSIP as a primary or foreign key.
- [ ] Ticker lookups require a MIC and a date; ISIN, CUSIP and LEI check digits are checked when data comes in.
- [ ] Every price row has listing, quote type, currency and unit; bonds store clean price and accrued interest separately.
- [ ] Reference tables are bitemporal and append-only; "as known at" queries are tested against real corrections.
- [ ] Two vendors supply corporate actions; one-source events and mismatched terms create breaks with owners and due dates.
- [ ] Breaks are ranked by number of holdings affected and days to ex-date.
- [ ] CA states reach Confirmed before the ex-date; an unconfirmed event on a held security alerts operations two days before.
- [ ] A dry run applies each CA to a shadow copy the day before and checks that value does not change.
- [ ] Securities with a CA in progress are frozen for the rebalancer and order entry until applied.
- [ ] CA application is idempotent per (event, account); Service Bus sessions keep events in order for each security.
- [ ] Raw prices are never overwritten; adjusted series are rebuilt from factors.
- [ ] FX rates store source and snapshot time; triangulated rates store their inputs.
- [ ] Tax lots keep purchase dates through splits and renames; spin-off cost sharing follows the issuer's notice and is reviewed.

## War stories

In none of these stories did a program crash. That's why they were hard to see.

> **War story: the six-week warning nobody read.** NPKIND's split was announced six weeks before the ex-date and was in two vendors' files. The problem was not speed. A skipped record gave no error, and only one vendor was read. After the fix, the same kind of event shows up as a break within a day of announcement. The practice run the day before is the last defence, not the first.

> **War story: pence and pounds.** A common failure in the industry: a feed sends a London price of 1,250 in pence. A system that assumes pounds values each share at £1,250 instead of £12.50, a 100× error. ApexWealth added `price_unit_multiplier` to every listing before it bought its first London-listed share. The cheapest bug is the one you remove while still designing.

> **War story: the ticker that came back.** Eight months after VINDLG became VINDGL, a new company listed under the old ticker VINDLG. A system keyed by ticker would have linked the new company to 3,100 customers' old tax lots and performance history. In the new security master, VINDLG on that date leads to a brand-new `SecurityId`. The old one's history stays where it belongs.

**Anita:** "VINDLG is back? Do I have to explain it to 3,100 customers again?"

**Pankaj:** "No. It's an old name on a new company. Our number is different, so nobody's history moves."

## Interview corner

Practise these short answers out loud. Try each question yourself first.

**Q: Why shouldn't a ticker be a primary key?**
Tickers change when companies rename, get reused after delisting and mean different things on different markets. Use a permanent surrogate key and a dated lookup table of identifiers, and always pair tickers with their MIC. More reference-data questions are in [Tier 1](#fin-interview-tier1).

**Q: Walk me through clean price, dirty price and accrued interest with numbers.**
Clean is the quoted percent of face. Accrued is the coupon earned since the last payment, counted by the bond's day-count rule. Dirty is clean plus accrued, and it is what you pay. For 50 bonds at 101.25, with 55 of 180 days accrued on a 6% coupon paid twice a year: $50,625.00 + $458.33 = $51,083.33.

**Q: A 10-for-1 split is tomorrow. How do you make sure no portfolio shows a 900% gain?**
- Get two sources to confirm it weeks before.
- Do a practice run on a shadow copy and check that value does not change.
- Freeze trading on the security until the action is applied.
- Apply it idempotently for each account, in order for each security.
- Apply adjustment factors when reading, so returns do not jump.

Tax lots keep their dates. See [Tier 2](#fin-interview-tier2).

**Q: Design a security master that can answer "what did we believe last Thursday?"**
Use bitemporal, append-only rows with valid time and system time. Corrections add rows. Queries take a valid date and a "known at" time. Azure SQL temporal tables give system time; you model valid time yourself. Add event sourcing for corporate actions and adjusted series you can rebuild. Reconciliation failures at large scale are a theme of [Tier 3](#fin-interview-tier3).

## Check your understanding

**1. Why can't the ticker be a primary key, even if you add the MIC?**

<details><summary>Answer</summary>

A ticker plus MIC still changes on renames, and a new company can reuse it after a delisting. It identifies a listing **on a date**. The primary key must be a permanent internal ID, with ticker plus MIC stored as a dated detail.

</details>

**2. A bond is quoted at 98.50 with $12.00 of accrued interest per $1,000 bond. What does one bond cost at settlement?**

<details><summary>Answer</summary>

$985.00 clean plus $12.00 accrued = **$997.00** dirty. The quote is a percentage of face value, and the buyer pays the dirty price.

</details>

**3. What happens if the CA processor applies the NPKIND split twice to the same account, and what stops it?**

<details><summary>Answer</summary>

The holding becomes 1,200 shares instead of 120, a 900% error in the other direction. The unique key on (CA ID, account ID) stops the second run at the database. If it got past that, the value check would stop the run.

</details>

**4. On a US holiday there is no 4:00 p.m. New York rate. Which would you choose: the latest rate in the cache, or the rate the valuation policy names?**

<details><summary>Answer</summary>

The policy's rate (often the last available one), and the valuation records the snapshot it really used. "Whatever the cache had" cannot be repeated or audited.

</details>

**5. Vendor A reports a split and vendor B doesn't. Two days before the ex-date, what should happen?**

<details><summary>Answer</summary>

The event stays in **Break**. It is urgent, because we hold the security and the ex-date is near. Operations confirm it against the exchange or issuer notice. The security stays frozen for automatic trading until the event is confirmed and applied.

</details>

## Key takeaways

- Everyone depends on the security master. Give it an owner and treat its errors as production incidents.
- Use a permanent internal ID. Tickers, ISINs and CUSIPs are dated details, and a ticker needs its MIC.
- Bonds are quoted in percent of face and settle at the dirty price. Store quote type, day count and accrued interest.
- Below face value, YTM is above the coupon; above face value, it is below.
- Bitemporal history answers both "what was true?" and "what did we know?". Corrections add rows.
- Corporate actions change positions, not history. Store raw prices once and apply adjustment factors when reading.
- Confirm CAs from two sources, do a practice run, freeze trading on the security, apply idempotently, and check that value did not change.
- FX rates need a snapshot time. Triangulated rates need their inputs. Prices need their units.

## Next steps

- [Chapter 5 · Portfolio accounting, NAV and performance](#fin-portfolio-nav)
- [Finance glossary and cheat sheet](#fin-cheatsheet)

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
- CFA Institute curriculum material on fixed income valuation, in general terms. Standard fixed-income handbooks on yield, day counts and accrued interest. Harris, *Trading and Exchanges*, for market structure.
