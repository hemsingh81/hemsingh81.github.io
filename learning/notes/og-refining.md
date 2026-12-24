---
title: Ch 10 · Refining, blending and trading
track: Oil and Gas Domain
date: 2026-12-24
summary: What happens to crude oil in a refinery, how a refinery earns money, and why a cheap crude can cost more. With margin and sulphur sums, a small planning model, hedging in simple words and the systems of a trading desk.
---

A trader sees one number: the price of a barrel. A refinery sees a hundred: sulphur, weight, metals, boiling points. Both look at the same oil. After this page, you can calculate what a barrel is worth to one refinery, and design the data flow that brings the two views together.

## Learning objectives

After reading this page, you'll be able to:

- Explain what makes one crude oil more valuable than another
- Follow crude through distillation, cracking, treating and blending
- Calculate a crack spread and a simple refinery margin
- Show with numbers why a cheap crude can be the wrong one
- Explain physical and paper trades, position, exposure and hedge in simple words
- Design the data flow between laboratory, planning, trading and refinery

## In short

A refinery buys crude, separates it, changes the heavy parts into lighter ones, cleans everything and blends it. It earns the difference between the value of the products and the cost of the crude, minus the cost of running. This difference is often thin. So planners calculate it again and again.

Each crude is different, and each refinery has different limits. That's why the cheapest crude isn't always the best one. **A crude has no fixed value. It has a value for one refinery, in one month, with that refinery's limits.** Your systems must bring the newest quality data to the people who decide.

## The story

It's the first Tuesday of the month. Sarah counted barrels for years as hydrocarbon accountant. Now Sarah works on the crude trading desk that buys for Bay Refinery. On the screen stands last month's result.

"We bought 600,000 barrels of crude B," says Sarah. "Six credits a barrel cheaper than our normal crude A. That's a saving of 3.6 million credits."

"Great," says Rohan. "So it was a good month?"

"It was a bad month. We earned about 3 million less than with crude A alone."

Rohan looks at the numbers again. "Cheaper oil, and less money?"

"The refinery had to slow down," says the planner of Bay Refinery. "There was too much sulphur in crude B. Our cleaning units were full. For ten days we ran at 88% of the normal rate."

Kavita asks, "Didn't the planning model know the sulphur?"

"It knew a number," says the planner. "2.2%."

"And the ship?"

"3.0%."

Arjun opens the file behind the model. It's a spreadsheet from the crude library. The analysis of crude B carries a date. It's four years old.

Nisha scrolls down. "There's a newer one," says Nisha. "The laboratory uploaded it seven weeks ago. That was before we bought."

"Where?" asks Sarah.

"In the laboratory system. The planning model doesn't read it. Somebody copies the values by hand, twice a year."

Sarah is quiet for a moment. "So we had the right number. But the people who decided didn't see it." (Numbers of the story.)

## Words you need

The first six words come from the refinery. All the others are about money.

| Word | Simple meaning |
|---|---|
| Assay | The full laboratory analysis of a crude oil |
| API gravity | A number for density. Higher means lighter oil |
| Sweet and sour | Crude with little sulphur, and crude with much sulphur |
| Cut | One part of the crude, separated by its boiling range |
| Yield | How much of each product you get from one barrel |
| Crude slate | The mix of crudes that a refinery runs in a period |
| Crack spread | Simple difference between product prices and crude price |
| Gross margin | Value of all products minus the cost of the crude |
| Benchmark | A well-known crude price that others refer to |
| Differential | How much a crude is priced above or below the benchmark |
| Position | What you own or owe, bought minus sold |
| Exposure | How much money you win or lose when a price moves |
| Hedge | A second trade that balances the price risk of the first |
| ETRM | Energy trading and risk management system |

## What a barrel is made of

Crude oil is a mix of thousands of different molecules. Some are small and boil early. Others are big and heavy, almost like tar. Two numbers describe a crude for a first look.

**API gravity** describes density. The US Energy Information Administration (EIA) calls crude above 35 degrees light and below 25 degrees heavy. Other sources use slightly different borders.

**Sulphur** must be removed, because it damages units and makes air dirty. EIA calls crude with under 1% sulphur sweet, and with more than 1% sour.

"Sweet?" asks Rohan. "Who tasted it?"

"Nobody here," says Sarah. "It only means less sulphur. Light sweet crude is usually more expensive, because it's easier to turn into petrol and diesel."

These are the two crudes of the story. Traders look at the last row first. This time, start with the row above it.

| | Crude A, normal | Crude B, cheap |
|---|---|---|
| API gravity | 34 | 24 |
| Weight of one barrel | 135.8 kg | 144.5 kg |
| Sulphur by weight | 0.6% | 3.0%, but 2.2% in the old file |
| Sulphur in one barrel | 0.815 kg | 4.336 kg |
| Price, story credits | 70 | 64 |

So one barrel of crude B brings more than five times the sulphur of crude A.

An **assay** says much more than these two numbers. It gives the yield and quality of each cut, metals, acid and how the oil flows when it's cold. An assay is a snapshot. Fields change with age, and blends change with their sources. So the same crude name can mean another oil after some years. It's like a tea stall that keeps its name but changes the cook.

## How a refinery works

Follow the heavy parts in this diagram. They take the longest way to a product. Real plants have many more units and recycle streams.

```mermaid
flowchart TB
  A["Crude tanks"] --> B["Desalter<br/>washes out salt and water"]
  B --> C["Distillation<br/>separates by boiling range"]
  C --> D["Light parts<br/>gas and naphtha"]
  C --> E["Middle parts<br/>jet fuel and diesel"]
  C --> F["Heavy parts"]
  F --> G["Cracking or coking<br/>big molecules become small ones"]
  D --> H["Reforming<br/>raises octane"]
  E --> I["Hydrotreating<br/>takes out sulphur"]
  G --> I
  H --> J["Blending"]
  I --> J
  G --> J
  J --> K["Petrol, jet, diesel, fuel oil"]
```

- **Distillation** separates. It doesn't change the molecules.
- **Cracking and coking** change heavy parts into lighter, more valuable ones.
- **Hydrotreating** uses hydrogen to remove sulphur. These were the full units in the story. A sulphur plant then makes solid or liquid sulphur, which can be sold.
- **Blending** mixes the streams until each product meets its rules.

**Think of it like this:** a sawmill gets tree trunks and sells boards. The mill chooses how to cut, but it can't get wide boards from thin trees. In a refinery it's similar, with one big difference. A refinery can really change the material, not only cut it.

### The cuts

The table goes from light to heavy. The borders are approximate. They differ between regions, and each refinery moves them a little to earn more.

| Cut | Boils at about | Goes to |
|---|---|---|
| Gases | Below 30 °C | Fuel gas, bottled gas, chemicals |
| Naphtha | 30–180 °C | Petrol, chemicals |
| Kerosene | 180–240 °C | Jet fuel |
| Gas oil | 240–350 °C | Diesel, heating oil |
| Residue | Above 350 °C | Second distillation in vacuum, cracking, fuel oil |

### More comes out than goes in

In the US, a barrel of 42 gallons gave about 45 gallons of products in 2023. EIA calls this **processing gain**, about 6.3%. The products are lighter than the crude, so they take more space.

No mass appears from nowhere. In tonnes, the balance must close: products, fuel, losses and stock changes together equal the input. So a refinery keeps two balances. Volume is good for sales, and mass is good for finding errors. For example, a loss of 1% can hide behind a gain of 6% in barrels. In tonnes, it can't hide.

### Blending and quality limits

A product must meet a list of limits, such as sulphur, octane, density and vapour pressure.

"Our diesel has 8 ppm sulphur, and the limit is 10," says Rohan. "ppm" means parts per million. "Better than needed. That's good, isn't it?"

"It's a gift," says the planner. "The customer pays for 10 and gets 8. But with 11, we can't sell the batch at all."

So planners want to be close to the limit, but never over it.

Some properties blend in a simple way. Sulphur follows the weight, so you can use a weighted average. Octane doesn't follow a straight line, so refineries use blending models for it.

> **Mini-challenge:** a tank holds 60,000 barrels of diesel with 8 ppm sulphur. The limit is 10 ppm. Someone wants to add 5,000 barrels with 60 ppm. Both have the same density. Is it possible, and what is the maximum?

<details><summary>Answer</summary>

No. (60,000 × 8 + 5,000 × 60) ÷ 65,000 = 12 ppm. For the maximum x: each new barrel is 50 ppm over the limit, and each old one is 2 ppm under. So 50x = 60,000 × 2, and x = 2,400 barrels. In practice, you stop earlier, because the measurement has an uncertainty.

</details>

## How a refinery earns money

There are two ways to look at it. One is quick and public. The other is exact and private.

### The crack spread, the quick view

"Crack" means breaking crude into products. The common **3-2-1 crack spread** assumes that three barrels of crude give two barrels of petrol and one of diesel. With story prices, petrol is at 88, diesel at 92 and the benchmark crude at 72.

1. Products: 2 × 88 + 1 × 92 = 268
2. Crude: 3 × 72 = 216
3. Difference: 268 − 216 = 52
4. For one barrel: 52 ÷ 3 = **17.33 credits**

It's useful for watching the market. But it leaves out other products. And EIA says clearly that all costs except the crude are missing.

### The margin, the exact view

Compare the last two columns. They are the same crude, once in the old file and once in the real plant. Yields are barrels of product for 100 barrels of crude. They add up to more than 100 because of the processing gain.

| | Price | Crude A | Crude B, plan | Crude B, real |
|---|---|---|---|---|
| Light products | 55 | 10 | 8 | 7 |
| Petrol | 88 | 40 | 38 | 33 |
| Jet and diesel | 92 | 42 | 40 | 36 |
| Fuel oil | 56, real B: 50 | 12 | 17 | 26 |
| **Value for each barrel** | | **86.06** | **84.16** | **79.01** |
| Crude price | | 70.00 | 64.00 | 64.00 |
| Energy, hydrogen, catalyst | | 5.00 | 6.50 | 7.50 |
| **Margin before fixed cost** | | **11.06** | **13.66** | **7.51** |

- On paper, crude B earned 2.60 credits more for each barrel. In reality it earned 3.55 less.
- More of it became fuel oil, and this fuel oil had more sulphur. So its price was lower too.
- Fixed costs, such as people and maintenance, are not in this table.

"So how cheap must crude B be?" asks Sarah.

"79.01 − 7.50 − 11.06 = 60.45," says the planner. "It must be **9.55 credits cheaper than crude A, not 6**."

"And then we're safe?"

"Only if the plant doesn't slow down. The lost barrels aren't in this sum."

### Planning: the best mix inside the limits

Every month, planners ask: which crudes, how much of each, and which products? A common tool is **linear programming**. Think of a suitcase before a flight. Each thing has a value for you and a weight, and the scale at the airport says stop. You describe the goal and the limits with simple equations, and the computer finds the best mix.

This is the small version for Bay Refinery, for one day:

- **Goal:** the highest margin
- **Limit 1:** at most 100,000 barrels of crude
- **Limit 2:** at most 135 tonnes of sulphur in the crude. This stands for the limits of the cleaning units
- **Limit 3:** at most 20,000 barrels of crude B

The code tries all steps of 1,000 barrels. A real model has thousands of equations and a special solver, but the idea is the same.

```python
def best_plan(discount, sulphur_b, value_b, sulphur_limit=135.0, crude_limit=100):
    """Volumes in thousand barrels a day, margin in thousand credits a day."""
    margin_a = 86.06 - 70 - 5.0                     # crude A: value - price - running cost
    margin_b = value_b - (70 - discount) - 7.5      # crude B
    best = None
    for b in range(0, 21):
        a = crude_limit - b
        sulphur = 0.815 * a + sulphur_b * b         # tonnes a day
        if sulphur <= sulphur_limit:
            total = margin_a * a + margin_b * b
            if best is None or total > best[0]:
                best = (round(total, 1), a, b)
    return best

print(best_plan(6, 4.336, 79.01))    # (1106.0, 100, 0)   don't buy it
print(best_plan(10, 4.336, 79.01))   # (1112.8, 85, 15)   buy it, but only 15%
```

- With the new assay and a discount of 6, the best amount of crude B is zero.
- With a discount of 10, it's 15,000 barrels a day. Then the sulphur limit stops it, not the price.

"So last month the model was wrong?" asks Rohan.

"The model was perfect," says the planner. "We asked it about an oil that was four years old."

> **Limit:** straight lines are only an approximation. Octane, tank mixing and slow units behave differently. So experienced planners check the result, and the plan needs a comparison with reality every month.

## Buying, selling and price risk

> [!NOTE]
> This part explains words and systems. It's not advice to trade.

### How crude gets its price

Most crude isn't sold for a fixed number. The contract says: **benchmark plus or minus a differential**, on certain days. In the story, the benchmark is 72. Crude A is "benchmark minus 2" and crude B is "benchmark minus 8".

Two well-known benchmark names are Brent and WTI. Even a benchmark changes over time. Since 2023, the US grade WTI Midland is one of the crudes behind the Dated Brent price from Platts. So store the name of the price source and its version, not only a number. A field with "72" and nothing else is a riddle for the next person.

### Physical and paper

- A **physical** trade moves real oil. It has a ship, a quality and a ticket.
- A **paper** trade is a contract about a price, for example a **future**. Most of them end without any oil moving.

The desk needs both. A ship may need weeks until its oil becomes diesel. In this time, the price can fall.

### A hedge with numbers

"So a **hedge** is an insurance for the price," says Rohan.

"Half of one," says Sarah. "An insurance pays on the bad days and lets you keep the good ones. A simple hedge with futures takes the good days too. If prices rise, the gain is gone."

The desk buys 600,000 barrels of crude B at 64. On the same day it sells futures for 600,000 barrels at 72. One common crude oil future, for example Brent, is for 1,000 barrels. So that's 600 contracts. Some weeks later, the benchmark is 67.

| | At the start | Later | Result for 600,000 barrels |
|---|---|---|---|
| Physical crude B | 64 (72 − 8) | 58 (67 − 9) | −3.6 million |
| Futures, sold | 72 | 67 | +3.0 million |
| **Together** | | | **−0.6 million** |

The fall of the benchmark is balanced. But the differential also moved, from −8 to −9. The future doesn't cover this. It's called **basis risk**.

### Position and exposure

"600,000 bought and 600,000 sold," says Rohan. "That's zero. Can we all go home?"

"Read the last row," says Sarah. "The risk team looks at the whole book, not at one deal."

| What | Long or short | Barrels |
|---|---|---|
| Physical crude B | Bought, long | +600,000 |
| Futures | Sold, short | −600,000 |
| **Net against the benchmark price** | | **0** |
| Open against the differential | Long | +600,000 |

A net position of zero doesn't mean zero risk. If the differential gets 1 credit worse, the desk loses 600,000 credits. So a good risk screen shows the exposure for each type of price.

> **Mini-challenge:** the desk sells only 400 futures for the 600,000 barrels. The benchmark falls by 5, and the differential stays the same. What's the result?

<details><summary>Answer</summary>

Physical: 600,000 × −5 = −3.0 million. Futures: 400,000 × +5 = +2.0 million. Together −1.0 million. The open 200,000 barrels carried the loss.

</details>

### Who may do what

Trading houses separate three groups, and your access design must do the same.

- **Front office** makes deals.
- **Middle office** checks prices, limits and risk, and doesn't report to the traders.
- **Back office** confirms, invoices and pays.

Nobody should be able to enter a deal and also approve its value. For example, a trader with a bad deal could change one price a little, and the loss would disappear from the screen. Finance systems follow the same rule, see [compliance and guardrails](#fin-compliance).

## The data behind it

"How do we identify a crude?" asks Nisha.

"By its name," says Rohan.

"Which one? I found crude B under three names in four systems."

Many entities are the same as in financial trading. The difference is the real oil: it has a place, a quality, a temperature and a ship. Most traps in the last column come from there.

| Entity | What identifies it | Typical trap |
|---|---|---|
| Crude grade | Own ID, with all names used by others | One name for a crude that has changed |
| Assay | Grade, sample date, laboratory, version | No date and no status in the planning file |
| Deal | Deal number and version | A change is typed over the old value |
| Price curve | Source, date, currency, unit, delivery month | Barrels, tonnes and gallons mixed |
| Movement | Ship or line, from, to, product | Contract, ticket and invoice show three volumes |
| Plan | Period, version, inputs used | Nobody can say which assay was used |
| Blend | Recipe, tanks, sample, certificate | The certificate isn't linked to the batch |

A deal goes through clear states. Look how late the final price comes.

```mermaid
stateDiagram-v2
  [*] --> Captured
  Captured --> Checked: limits and data complete
  Captured --> Rejected: outside limits
  Checked --> Confirmed: both sides agree
  Confirmed --> Scheduled: ship and days fixed
  Scheduled --> Delivered: ticket received
  Delivered --> Priced: final price known
  Priced --> Invoiced
  Invoiced --> Settled
  Settled --> [*]
  Rejected --> [*]
```

- **Delivered** often comes before **Priced**. The final price may be an average over several days.
- So there's a provisional invoice first, and a final one later. Your design must expect both.

This is the check that was missing. It compares each approved assay with the latest cargo samples of the same crude.

```sql
SELECT a.grade_id, a.assay_id, a.sampled_on,
       a.sulphur_pct            AS assay_sulphur,
       s.sulphur_pct            AS last_sample_sulphur
FROM   assay a
OUTER APPLY (
       SELECT TOP (1) c.sulphur_pct, c.sampled_on
       FROM   cargo_sample c
       WHERE  c.grade_id = a.grade_id
       ORDER BY c.sampled_on DESC ) s
WHERE  a.status = 'APPROVED'
  AND ( a.sampled_on < DATEADD(month, -12, SYSUTCDATETIME())
     OR ABS(a.sulphur_pct - s.sulphur_pct) > 0.3 );
```

- The limits, 12 months and 0.3 points, are choices of the business. Agree them with the planner.
- `OUTER APPLY` keeps a crude without any cargo sample. With `CROSS APPLY`, its old assay would disappear from the list.
- A small cargo sample isn't a full assay. But it shows early that the crude has changed.

## Build it

At Bay Refinery, most boxes in this diagram are products that you buy. The connections and the rules between them are yours. No box was broken in the story. One connection was missing.

```mermaid
flowchart TB
  A["Laboratory system<br/>assays and samples"] --> B["Assay service<br/>versions and approval"]
  B --> C["Planning model<br/>best crude mix"]
  D["Price data<br/>licensed sources"] --> E["Price store<br/>source, unit, date"]
  E --> C
  E --> F["ETRM system<br/>deals, position, risk"]
  C --> G["Buying decision<br/>planner and trader"]
  G --> F
  F --> H["Scheduling<br/>ships and tanks"]
  H --> I["Refinery<br/>control systems and tickets"]
  I --> J["Lakehouse<br/>plan and actual"]
  C --> J
  F --> J
  J --> K["Monthly look back<br/>why plan and reality differ"]
```

- **The assay service** is small, but it closes the hole in the story. It offers only approved versions, with their age.
- **The planning model** stores the versions of all inputs with each result.
- **The look back** is the box that people forget, because nothing stops without it. A wrong yield can then stay for years.

### The purchase as a conversation between systems

An unusual crude now needs one automatic check and one human check before the deal. Watch the assay service: it says no before it says yes.

```mermaid
sequenceDiagram
  participant T as Trader
  participant P as Planner
  participant S as Assay service
  participant M as Planning model
  participant R as Risk team
  T->>P: Crude B is offered, 6 below crude A
  P->>S: Latest approved assay?
  S-->>P: Version of 4 years ago, blocked. New sample exists
  P->>S: Approve the new version
  P->>M: Run with the new assay
  M-->>P: Best amount is zero. Buy only if 10 cheaper
  P-->>T: Our limit price and the largest amount
  T->>R: New deal inside the limits?
  R-->>T: Yes or no
```

### Decisions and when the other option is better

Only one row has no other option: the prices.

| Decision | Our choice | The other option is better when |
|---|---|---|
| ETRM system | Buy a product, change little | You trade one simple product. Then a small tool may be enough |
| Planning model | Buy the solver and the refinery model | Never build the full model yourself. Small checks around it are fine |
| Old assay | Block it in the model, a planner can release it with a reason | A warning is enough for crudes that rarely matter |
| Prices | One price store for all systems | – |
| Position updates | Events within seconds | A few updates a day are fine for a desk with few deals |

For the general way to decide between buying and building, see [build, buy or open source](#ea-build-buy).

### What to log and test

- **Log** the assay version, price version and limits behind every plan and every approval.
- **Log** price licences too. Many price sources limit who may see or store their data.
- **Test** units with a fixed set: barrels, tonnes, gallons, and different densities.
- **Test** deals with a provisional and a final price, and a correction after the invoice.
- **Test** the position with a second, simple calculation each night. It must match.
- **Test** access: a trader can't change a price curve.

## A worked example

Now we can explain the bad month. A normal month at Bay Refinery is 30 days with 100,000 barrels a day.

**Step 1. The sulphur.** The limit is 135 tonnes a day. Compare the second row with the third: the same mix, but another laboratory result.

| Mix for one day | Sulphur, tonnes | Inside the limit? |
|---|---|---|
| 100,000 barrels, only crude A | 81.5 | Yes |
| 20% crude B, old assay with 2.2% | 128.8 | Yes, so the plan said go |
| 20% crude B, real with 3.0% | 151.9 | No |
| The same mix at 88,000 barrels | 133.7 | Yes, but slower |
| 15% crude B at 100,000 barrels | 134.3 | Yes |

You can check one line yourself: 80,000 × 0.815 kg + 20,000 × 4.336 kg = 65,200 + 86,720 = 151,920 kg.

**Step 2. What the refinery did.** For the first ten days, it ran the 20% mix at 88,000 barrels a day. The next ship needed the tank, so the team wanted to use up crude B quickly. Then the planner found the better answer: 15% of crude B at the full rate. This earned about 142,000 credits a day more than the slow mix.

**Step 3. The money.** All values are margins before fixed cost, in million credits.

| | Crude A, barrels | Crude B, barrels | Margin |
|---|---|---|---|
| Only crude A | 3,000,000 | 0 | 33.18 |
| The plan | 2,400,000 | 600,000 | 34.74 |
| The real month | 2,404,000 | 476,000 | 30.16 |

So the plan promised 1.56 million more. The real month was **3.02 million lower** than with crude A alone. The loss has two parts:

- **Lost throughput:** 120,000 barrels × 11.06 = 1.33 million
- **Worse margin on crude B:** 476,000 barrels × 3.55 = 1.69 million

"That was the most expensive discount of my life," says Sarah.

**What happened next.** Sarah's desk didn't stop buying unusual crudes. That would be the wrong lesson. Three months later, crude B is offered again, now 10 below crude A. The model runs with the new assay. The desk buys 450,000 barrels, which is 15% of a month. On paper this earns about 0.2 million more than crude A alone. It's small, but this time it's real.

**On the planner's wall.** Three open points hang there. 124,000 barrels of the first cargo stayed in a tank and blocked space. The sulphur limit of 135 tonnes is one simple number for several units. And the new assay is only a snapshot too. So now each cargo gets a quick sample before the ship is unloaded.

## What goes wrong

Most of these mistakes live between two departments. Each one believes that the other has checked.

| Mistake | What you see | What to do |
|---|---|---|
| Crude chosen by price only | A saving on the deal, a loss in the plant | Compare the margin inside the limits |
| Old assay in the model | Yields and sulphur never match | Versions, age check, cargo samples |
| Lost throughput isn't counted | "The crude was fine, the plant was slow" | Put lost barrels into the result of the deal |
| Volume and mass mixed | A gain or loss that nobody can explain | Keep both, with density and temperature |
| Zero position means zero risk | A loss although all is hedged | Show the basis and time exposure too |
| Deals live in a spreadsheet first | Late position, broken limits | Capture at the moment of the deal |
| Plan and actual are never compared | The same error each month | A monthly look back with an owner |
| Traders can edit prices | A profit that isn't real | Independent price check, separate roles |

## Say it in an interview

**1. "Why can a cheaper crude reduce the profit?"**

> "Because a refinery doesn't sell crude, it sells products. A cheap crude is often heavier and has more sulphur. So it gives less petrol and diesel, and more fuel oil. It also needs more hydrogen and energy. The biggest effect can be a limit. If the sulphur units are full, the whole refinery must slow down. Then you also lose margin on the good crude. So I compare the margin of the complete mix, inside the limits, and not the price of one barrel. From the system side, I make sure that the model uses the newest approved assay."

Put your own example here: a cheap choice that became expensive because of one limit in the system.

**2. "Explain a hedge to a developer."**

> "Imagine we buy a ship of crude today. The oil becomes diesel in about five weeks. If the price falls until then, we lose money. So on the same day we sell a futures contract for the same amount. If the price falls, we lose on the oil and win on the contract. If it rises, it's the other way round. So we give up a possible gain to remove a risk. It's not perfect. Our crude has a price difference to the benchmark, and this difference can move too. The system must show that remaining risk separately."

Put your own example here: a risk that you reduced, and the part that stayed.

**3. "What is special about an ETRM system compared with a share trading system?"**

> "The deal is connected to a real thing. A share has no temperature, no ship and no quality. A cargo has all three. So a deal goes on for weeks after the trade: scheduling, loading, tickets, quality results, a provisional price and a final one. The quantity on the contract, on the ticket and on the invoice can be different, and each has a reason. I'd buy the core product, because position and risk are hard to build. I'd put my effort into clean interfaces, versions of price and quality data, and separate roles."

Put your own example here: a long business process where one record changed its state many times.

## Check your understanding

**1. Petrol is 90, diesel is 96 and crude is 75. What is the 3-2-1 crack spread?**

<details><summary>Answer</summary>

(2 × 90 + 96 − 3 × 75) ÷ 3 = (276 − 225) ÷ 3 = 17 credits for each barrel.

</details>

**2. Why do the yields in the margin table add up to more than 100?**

<details><summary>Answer</summary>

The products are lighter than the crude, so they take more space. That's the processing gain. The mass stays the same.

</details>

**3. The old assay said 2.2% sulphur, the ship had 3.0%. Why did this slow down the whole refinery?**

<details><summary>Answer</summary>

The cleaning units have a daily limit for sulphur. With 3.0%, the 20% mix needed 151.9 tonnes a day, and the limit was 135. So all crude had to run slower, also crude A.

</details>

**4. A desk has a net position of zero. Which risks can still be open?**

<details><summary>Answer</summary>

The differential can move against the benchmark. The delivery months can be different. The other company may not pay, or the quality may not match. Zero counts only for one price.

</details>

**5. Why must a trader not be able to change a price curve?**

<details><summary>Answer</summary>

The curve decides the value of the trader's own deals. If one person controls both, a loss can be hidden for a long time. So an independent group checks the prices.

</details>

## Key takeaways

- A refinery separates, converts, cleans and blends. Heavy, sour crude needs more of each step.
- The crack spread is a quick market signal. **The real margin needs your own yields and limits.**
- A cheap crude can cost twice: a lower margin, and less throughput.
- A planning model gives a perfect answer to the data that it gets. So version and date every assay.
- A hedge balances the benchmark price. The differential, time and quality stay open.
- Deals with real oil live for weeks. Expect provisional values, corrections and three different quantities.

## What next?

- Next chapter: [The data platform and digital twin](#og-data-platform), where 14 projects have 14 truths
- How the barrels were measured before they arrived: [Pipelines, terminals and custody transfer](#og-pipelines)
- Deals, orders and positions in finance: [anatomy of a trading platform](#fin-trading-anatomy)
- One trusted list for instruments, as here for crudes: [the security master](#fin-security-master)

Questions for your own team:

- Which of our models use input that somebody copies by hand?
- Who would notice first if one of these inputs was four years old?

## Sources

- US Energy Information Administration, [Inputs and outputs of refining](https://www.eia.gov/energyexplained/oil-and-petroleum-products/refining-crude-oil-inputs-and-outputs.php): processing gain in 2023
- US Energy Information Administration, [The refining process](https://www.eia.gov/energyexplained/oil-and-petroleum-products/refining-crude-oil-the-refining-process.php): distillation, cracking and other steps
- US Energy Information Administration, [Today in Energy, 21 September 2017](https://www.eia.gov/todayinenergy/detail.php?id=33012): the borders for light, heavy, sweet and sour crude
- Engineering ToolBox, [Crude oil yield structure](https://www.engineeringtoolbox.com/crude-oil-petroleum-specific-gravity-density-yield-structure-gasoil-VGO-diesel-naphtha-residue-d_1970.html): typical cut temperatures, and why they differ
- US Energy Information Administration, [3-2-1 crack spread](https://www.eia.gov/todayinenergy/includes/crackspread_explain.php): definition and limits
- S&P Global, [Dated Brent now reflects WTI Midland](https://press.spglobal.com/2023-05-02-Platts-Dated-Brent-Now-Reflects-WTI-Midland-Crude-Oil%2C-Completes-Inclusion-in-Brent-Complex), 2023
- ICE, [Brent crude futures](https://www.ice.com/products/219/Brent-Crude-Futures): contract size of 1,000 barrels
- Colorado School of Mines, [Blending optimization](https://people.mines.edu/jjechura/wp-content/uploads/sites/120/2019/02/CBEN409_11_Blending_Optimization-1.pdf), 2019: linear and non-linear blending
- All prices, yields and limits of Bay Refinery are numbers of the story.
