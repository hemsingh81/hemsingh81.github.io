---
title: Ch 3 · Production and allocation
track: Oil and Gas Domain
date: 2026-12-24
summary: How oil is measured on its way from the well to the tank, how one total is shared between wells and partners with a full sum by hand, and how closed months are corrected without losing trust.
---

This page shows how a company knows what each well and each partner produced. The surprise for most IT people is this: nobody measures it directly all the time. It's measured once at the end and then shared backwards by rules. As an architect, you build the system that must explain each of these numbers, even years later.

## Learning objectives

After reading this page, you'll be able to:

- Follow the flow from the well through the separator to the tank and the export meter
- Explain well tests, and why they are only samples
- Do an allocation by hand, from the total back to each well
- Calculate deferment and find its reasons
- Calculate each partner's entitlement and who has taken too much
- Design a production data system with versions, audit trail and corrected closed months

## In short

Oil, gas and water come out of many wells and flow together. The total is measured well, because money depends on it. The single wells are tested only from time to time. **Allocation** shares the good total between the wells, with the tests as a guide. Then the total is shared between the partners by their contract.

Numbers change after the month is closed. A laboratory result arrives late, or a meter had a wrong setting. That's normal. It becomes a crisis only when some people have the old number, some have the new one, and nobody can see that there are two. So the main feature of a production system isn't the calculation. It's the **version**.

## The story

Thursday, ten o'clock. Mary has two letters on the desk. Both are about November and the Heron field.

"Coral Peak Resources thanks us for its share of 450,000 barrels," says Mary. "They've got 25%. So the field made 1,800,000."

"Fine," says Sarah, the hydrocarbon accountant.

"Sandgrouse Oil has 15%, and they write 267,300. So the field made 1,782,000. Same field. Same month."

"And they talk to each other," says Sarah.

"They had lunch yesterday."

The room is quiet. 18,000 barrels are missing between two letters, and Banyan is the operator that both must trust.

"Which one is right?" asks Rohan.

"The second," says Sarah. "We found a problem with a temperature on the export meter, and I corrected it on the ninth of December. Sandgrouse got its report on the tenth."

"And Coral Peak?" asks Arjun.

"On the fourth. From the same system, the same button and the same file name."

"Does the file say that it's version one?"

Sarah opens it. The file says "Heron November FINAL". Then Sarah opens the other file. It says "Heron November FINAL" too.

Mary folds the letters. "Coral Peak has asked for an audit of the last 24 months. They start on Monday. I need to show them each number and who touched it." (Numbers of the story.)

## Words you need

This table explains the words that Sarah uses every day.

| Word | Simple meaning |
|---|---|
| Separator | A large vessel in which oil, gas and water separate by weight |
| Water cut | The part of the liquid that is water, in percent |
| Well test | One well flows alone through a test separator for some hours |
| Shrinkage | Oil gets smaller at the surface, because gas leaves it |
| Standard conditions | An agreed temperature and pressure, so that volumes can be compared |
| Fiscal meter | A very exact meter where tax or ownership depends on the result |
| Theoretical production | What the well should have made, from its last test and its hours |
| Allocation factor | Measured total ÷ sum of the theoretical values |
| Deferment | Production that didn't happen now, but may happen later |
| Entitlement | The volume that a partner has the right to take |
| Lifting | Taking the oil, usually with a ship |
| Closed month | A month whose numbers are approved and used for reports and money |

## From the well to the tank

Think of a block of flats with one water meter for the whole house. At the end of the month, the bill is exact, but nobody knows who used what. So the owner measures each flat for one day and shares the bill by these samples. Allocation does the same, only backwards: from the total production to each well. The comparison stops here: wells also stop, change and mix oil with water and gas.

This diagram shows the flow and the places where something is measured.

```mermaid
flowchart TB
  W["Wells<br/>pressure, temperature, open or closed"] --> M["Manifold<br/>valves that choose the way"]
  M -->|"most wells"| P["Production separator<br/>oil, gas and water apart"]
  M -->|"one well at a time"| T["Test separator<br/>three smaller meters"]
  T --> P
  P --> O["Oil: treat, tank, export meter"]
  P --> G["Gas: compress, plant, own fuel, flare"]
  P --> H["Water: clean, put back or dispose"]
  O --> E["Fiscal meter<br/>best measurement in the field"]
```

- The **test separator** is shared. One well uses it for some hours, then the next one.
- The **export meter** is the best oil measurement. Ownership and tax depend on it.
- Gas also needs an account: sold, used as fuel, put back into the rock, or burned. [Emissions](#og-emissions) needs the same numbers.
- Water isn't waste in the data. A rising water cut is the first sign that a well gets old.

### Why a volume needs conditions

Oil gets larger when it's warm, and gas gets much larger when the pressure falls. So "100 barrels" means nothing without temperature and pressure. The industry converts all volumes to **standard conditions**. For oil, many countries use 60 °F or 15 °C, at normal air pressure. The two are close, but not equal.

The conversion for temperature depends on the kind of oil. A rough value for a normal crude is 0.083% for each degree Celsius. For 30 degrees, that's about 2.5%. Remember this number, because it solves today's story.

### How good are the measurements?

This table compares three levels of quality. The values for well tests come from the measurement guidelines of the UK regulator.

| Measurement | How good | Used for |
|---|---|---|
| Fiscal or custody meter | The best in the field, checked against a reference | Money, tax, ownership |
| Test separator, in good condition | 2 to 4% uncertainty on liquids, 2 to 5% on gas | Sharing between wells |
| Test separator, difficult conditions | Often above 5% on liquids, 10 to 15% on gas | The same, but with care |

A well test is a photo, not a film. Between two tests, the system assumes that the well behaves as before. So the older the photo, the larger the error.

Some wells have a **multiphase meter** that measures oil, gas and water together all the time. Others have a **virtual meter**, a model that estimates the flow from pressure and temperature. Both help to see changes early. They still need tests to stay honest.

## Allocation by hand

This is the sum behind most production numbers. We use gathering station 3 at Date Palm, on one day, with four wells. All volumes are already at standard conditions, so shrinkage is included.

### Step 1: what should each well have made?

Take the last well test, remove the water, and count only the hours in which the well was open.

> Theoretical oil = liquid rate × (1 − water cut) × hours open ÷ 24

| Well | Test, liquid a day | Water cut | Oil at full day | Hours open | Theoretical oil |
|---|---|---|---|---|---|
| DP-07 | 600 | 25% | 450 | 24 | 450 |
| DP-12 | 500 | 40% | 300 | 24 | 300 |
| DP-19 | 800 | 10% | 720 | 18 | 540 |
| DP-33 | 300 | 30% | 210 | 24 | 210 |
| **Sum** | | | **1,680** | | **1,500** |

### Step 2: what did the station really make?

The station has a tank. So production isn't the same as delivery.

> Production = delivered + closing stock − opening stock

- Delivered into the pipeline: 1,500 barrels
- Tank in the morning: 620. Tank at the end: 560
- Production = 1,500 + 560 − 620 = **1,440 barrels**

The station delivered 1,500, but 60 of them were produced yesterday.

### Step 3: share the difference

- Allocation factor = 1,440 ÷ 1,500 = **0.96**

Each well gets its theoretical value times 0.96:

| Well | Theoretical | Allocated |
|---|---|---|
| DP-07 | 450 | 432.0 |
| DP-12 | 300 | 288.0 |
| DP-19 | 540 | 518.4 |
| DP-33 | 210 | 201.6 |
| **Sum** | **1,500** | **1,440.0** |

The sum fits the measured total again. This is the first law of allocation: **nothing may appear, and nothing may disappear.**

### What the factor tells you

The factor is a health check. The UK guidelines call it perhaps the most valuable number to judge the well test system. The further it's from 1, the more doubt you should have. The same document says that factors in practice are often between 0.85 and 0.90. One common reason: a test runs on a good day, and normal days are worse.

A factor of 1.00 every day is suspicious too. Then somebody may calculate the tests backwards from the total.

> **Mini-challenge:** DP-12's last test is five months old. A new test shows a water cut of 50% in place of 40%. The measured total stays 1,440. What does DP-07 get now?

<details><summary>Answer</summary>

DP-12 now has 250 barrels of theoretical oil, not 300. The sum is 1,450, and the factor is 1,440 ÷ 1,450 = 0.9931. DP-07 gets 450 × 0.9931 = 446.9 barrels in place of 432.0. Nothing changed at DP-07. One old test on another well took 14.9 barrels a day away from it. If the wells have different owners, that's money.

</details>

> **Limit:** this is the simplest method. Real fields add gas and water, several stations, different oil qualities, gas lift and own use. If different owners share a plant, the rules are written in a contract. Follow the contract, even if you know a "better" formula.

## Losses with a reason

Mary doesn't only ask "how much?". Mary asks "how much could it have been?". This is where the business value sits.

For station 3, the wells could have made 1,680 barrels on a full day. They made 1,440. So 240 are missing:

- DP-19 was closed for 6 hours: 720 × 6 ÷ 24 = **180 barrels**, reason known
- The other **60 barrels**: the gap between tests and measurement, reason not known

> Production efficiency = actual ÷ potential = 1,440 ÷ 1,680 = **85.7%**

Companies calculate these numbers in slightly different ways. Some use allocated values for the lost barrels as well. Write your rule next to the number.

### A list of reasons that people really use

This table shows a short list. Six groups are enough for the first level.

| Group | Example | Who can act |
|---|---|---|
| Well | Sand, pump in the well failed, high water cut | Well and production engineers |
| Plant | Compressor trip, separator cleaning | Maintenance, operations |
| Planned work | Inspection, shutdown, well test | Planners |
| Export | Pipeline or terminal can't take the oil | Midstream, trading |
| Other party | Power or gas plant of another company | Contract manager |
| Weather and safety | Storm, stop for a safety check | Operations |

Two rules make the list useful. First, one loss has one main reason, so the sums don't count twice. Second, "unknown" is allowed for two days and then needs an answer. If "other" is the largest group, your list is wrong, not your people.

**Deferred isn't lost.** The oil from DP-19 stays in the rock and comes later. But later can mean ten years later, and the plant has a limit each day. So deferment has a real cost, though it's less than the full price.

## Day, month, partner

The same oil is counted three times, each time with another purpose. This table shows the three views.

| View | When | Quality | Used for |
|---|---|---|---|
| Morning number | Each day at 07:00 | Estimate from sensors | Decide what to repair today |
| Daily allocation | After one or two days | Checked, can change | Compare with the plan |
| Monthly allocation | In the first days of the next month | Approved and closed | Partners, tax, regulator, finance |

Don't try to make the three numbers equal. Make the **difference explainable**. A good screen says: "Morning estimate 60,400. Closed 59,400. Difference 1,000: laboratory 150, meter correction 850."

### Entitlement: who may take how much?

Heron's shares are 60% for Banyan, 25% for Coral Peak and 15% for Sandgrouse. The oil goes to ships, and one ship takes several hundred thousand barrels. So a partner can't take exactly its share each month. There's always somebody who has taken too much and somebody who has taken too little.

This is Coral Peak's account for November with the corrected total:

| Coral Peak, November | Barrels |
|---|---|
| Balance from October (not yet taken) | + 30,000 |
| Entitlement: 25% of 1,782,000 | + 445,500 |
| One ship | − 500,000 |
| **Balance at the end** | **− 24,500** |

The minus means **overlift**: Coral Peak has taken more than its share and must take less later. If it's positive, we say **underlift**. It works like a bank account, and it needs the same care: no row is ever deleted. [Double-entry ledgers](#fin-ledger) shows the pattern.

A mistake in the month's total now moves through everything: entitlement, balance, the next ship, royalty and tax. That's why a silent correction is dangerous.

## The data behind it

The most important word in this model is "run". An **allocation run** is one calculation, with its inputs, its rules and its result.

```mermaid
erDiagram
  WELL ||--o{ WELL_TEST : "is tested by"
  WELL ||--o{ WELL_DAY : "has hours and status"
  METER ||--o{ METER_DAY : "measures"
  ALLOCATION_RUN ||--|{ ALLOCATED_VOLUME : "creates"
  ALLOCATION_RUN }o--|| RULE_SET : "uses"
  ALLOCATION_RUN ||--o{ RUN_INPUT : "has frozen inputs"
  ALLOCATION_RUN ||--o{ APPROVAL : "is approved by"
  ALLOCATION_RUN ||--o{ PUBLICATION : "is sent as"
  PARTNER ||--o{ PUBLICATION : "receives"
```

- **Run input** points to the exact version of each meter day and each test. Without this, you can't repeat an old calculation.
- **Rule set** has its own version. The formula may change after a contract change.
- **Publication** says who received which run, and when. This table was missing at Banyan.

A run moves through clear states:

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Checked : sums fit, tests in date
  Checked --> Approved : second person signs
  Approved --> Published : sent to partners
  Published --> Superseded : a new run is published
  Draft --> Cancelled : wrong input
  Superseded --> [*]
```

- "Published" can never go back to "Draft". A repair is a new run with a new number.
- "Superseded" means that a newer run took its place. The old one stays readable.

### Two kinds of time

A production system needs two time questions: *When did the oil flow?* and *When did we know it?* This query answers the auditor's typical question: "What did you believe on the fifth of December?"

```sql
SELECT TOP (1) r.run_id, r.version_no, r.published_at, r.reason
FROM   allocation_run r
WHERE  r.field_id = 'HERON'
  AND  r.production_month = '2026-11-01'
  AND  r.published_at <  '2026-12-06'   -- all of 5 December
ORDER BY r.published_at DESC;
-- gives version 1, published on 4 December
```

- Leave out the condition on `published_at`, and you get the number that is valid now.
- `reason` can't be empty from version 2 on.
- For exchange with partners, the industry has the standard **PRODML** from Energistics. Many partners still want a spreadsheet. The version must be in both.

### Typical traps

- **Flags get lost.** A sensor says "bad value, fallback used", and the interface copies only the number.
- **Test in the wrong place.** A well test is typed in for the wrong well. The factor jumps on that day.
- **Production day.** The field's day may go from 06:00 to 06:00, and the finance day from midnight.
- **Decimal places.** 1,440 ÷ 1,500 is easy. With real numbers, the rounded shares don't add up to the total.
- **Negative stock change.** A tank that was measured by hand at two different times creates or removes oil.

## Build it

Many companies buy a product for production accounting. That's often right, because the rules are many and well known. The architect's work is around it: inputs, flags, versions, access and proof.

```mermaid
flowchart TB
  A["Historian copy<br/>meters, pressures, flags"] --> B["Daily intake<br/>unit, day, quality checks"]
  C["Laboratory<br/>density, water"] --> B
  D["Field app<br/>well tests, tank levels, hours"] --> B
  B --> E["Input store<br/>versions, never overwritten"]
  E --> F["Allocation engine<br/>product or own code"]
  F --> G["Run store<br/>Azure SQL, versions"]
  G --> H["Approval<br/>second person"]
  H --> I["Publish service<br/>one way out"]
  I --> J["Partner portal and files"]
  I --> K["Finance, tax, emissions"]
  E -.->|"input changed after closing"| L["Change alert<br/>to the accountant"]
```

- There's only **one way out**. Nobody sends a file by hand from a private folder.
- If an input changes after the month was closed, the system doesn't change the month. It tells a person.
- Finance and emissions get the same run as the partners, with the same version.

### Decisions and when the other option is better

| Decision | Our choice | When the other option is better |
|---|---|---|
| Reopen the month, or book the correction in the next month? | Reopen above a limit that the partners agreed | Next month, for small changes, if the agreement says so |
| Buy or build the engine? | Buy the engine, build intake and publishing | Build, for a few wells with simple rules |
| Calculate in the cloud or on site? | Cloud. The monthly work can wait an hour | On site, if the platform needs its own daily result offline |
| Who approves? | Two people: accountant and production manager | One person, for the daily estimate only |

### The engine in a few lines

This Python code allocates a total to wells and handles the rounding. It uses whole barrels for the published result.

```python
from decimal import Decimal, ROUND_FLOOR

def allocate(measured: int, theoretical: dict[str, Decimal]) -> dict[str, int]:
    total = sum(theoretical.values())
    if total <= 0:
        raise ValueError("no theoretical production, a person must decide")
    exact = {w: measured * t / total for w, t in theoretical.items()}
    result = {w: int(v.to_integral_value(ROUND_FLOOR)) for w, v in exact.items()}
    rest = measured - sum(result.values())
    # the wells with the largest cut-off part get one barrel each
    order = sorted(exact, key=lambda w: (result[w] - exact[w], w))
    for w in order[:rest]:
        result[w] += 1
    return result

wells = {"DP-07": Decimal(450), "DP-12": Decimal(300),
         "DP-19": Decimal(540), "DP-33": Decimal(210)}
got = allocate(1440, wells)
assert got == {"DP-07": 432, "DP-12": 288, "DP-19": 518, "DP-33": 202}
assert sum(got.values()) == 1440
```

- The last line is the most important test. Run it for every day and every product.
- The rounding rule is fixed, so the same input always gives the same output.
- If the total is zero, the code stops. It doesn't invent an answer.

**What to log and test**

- Repeat a closed month from its frozen inputs. The result must be equal to the last barrel.
- Test a day where all wells were closed, but the tank still delivered.
- Send a bad quality flag through the complete way. It must arrive on the accountant's screen.
- Log each download by a partner with run, version, person and time.
- Watch the allocation factor as a time series. A jump is an alert, even inside the normal range.

## A worked example

Now the 18,000 barrels. Sarah, Nisha and Arjun go backwards from version 2.

**What happened at the meter.** From 9 to 20 November, the temperature sensor at Heron's export meter was broken. The flow computer did what it was configured to do. It used a fixed fallback value of 25 °C. The real oil had about 55 °C.

Warm oil is larger. When you convert it to standard conditions, you must make the volume smaller. With 25 °C, the conversion was too small, so the reported volume was too high.

| Step | Sum | Barrels |
|---|---|---|
| Reported for 12 days | 12 × 60,000 | 720,000 |
| Temperature error | 30 °C × 0.083% for each degree | about 2.5% |
| Too much | 720,000 × 2.5% | 18,000 |
| Correct for 12 days | 720,000 − 18,000 | 702,000 |
| November, version 1 | 30 × 60,000 | 1,800,000 |
| November, version 2 | 1,800,000 − 18,000 | **1,782,000** |

**Why nobody saw it.** The flow computer did set a flag: "temperature: fallback". The historian stored it. But NeemTree's first interface copied only name, time and value. The flag stopped there, for twelve days.

"So it was our bug," says Amit.

"It was a missing question," says Kavita. "Nobody had asked what the flow computer does when a sensor dies."

**What it means for the partners.** This table compares both versions. At the story price of 70 credits, the difference for Coral Peak is 315,000 credits.

| Partner | Share | Version 1 | Version 2 | Difference |
|---|---|---|---|---|
| Banyan | 60% | 1,080,000 | 1,069,200 | −10,800 |
| Coral Peak | 25% | 450,000 | 445,500 | −4,500 |
| Sandgrouse | 15% | 270,000 | 267,300 | −2,700 |
| **Heron** | 100% | **1,800,000** | **1,782,000** | **−18,000** |

Nobody stole anything, and no oil disappeared. Oil that was never there was written down.

**What they did**, in this order:

1. The same day, Mary called both partners. One message, both versions, one reason.
2. Coral Peak received version 2 and a page with the table above.
3. The team checked 24 months for other days with a fallback flag. The historian still had them all. They found one more case: 6 hours in March, with an effect of 90 barrels. That was below the agreed limit of 0.1% of a month, so it was booked in the next open month.
4. Files now carry run number, version, time and status. The word "final" is gone.
5. A new version sends a message to each partner who received the old one.

**What happened with the audit.** Coral Peak's auditors came on Monday. They asked for ten days, chosen by them. For nine days, the team could repeat the calculation exactly. For one day, an old well test had been overwritten in a spreadsheet, and only the new value was left. The auditors wrote it down as a finding. They also wrote that the correction itself was handled openly.

**What still isn't perfect.** The 55 °C is an estimate from a sensor nearby. So the correction itself has an uncertainty, and the report says so. And each partner's own system still needs a person who types in the new version.

> **Mini-challenge:** Coral Peak took a ship with 500,000 barrels in November and had 30,000 barrels open from October. What was its balance with version 1, and what is it with version 2?

<details><summary>Answer</summary>

Version 1: 30,000 + 450,000 − 500,000 = −20,000. Version 2: 30,000 + 445,500 − 500,000 = −24,500. So Coral Peak's overlift is 4,500 barrels larger than it believed. That can change the plan for the next ship.

</details>

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| A file is called "final" | Two final files with different numbers | Use run number, version and status |
| Quality flags are dropped | A clean curve that is wrong | Treat the flag as a part of the value |
| Old well tests | The factor drifts, wells get wrong shares | Show the age of each test, plan new tests |
| Correction by overwriting | The audit can't repeat a month | New run, frozen inputs, a reason |
| Only some partners are informed | Two numbers for one month | Send each new version to all who got the old one |
| Reason "other" for losses | Nobody can act | Few groups, one owner, an answer in two days |
| Rounding without a rule | Shares don't add up to the total | Fixed rule, and a test on the sum |
| Morning estimate used for money | Long talks about "the real number" | Label it as an estimate, everywhere |

## Say it in an interview

**1. "What is production allocation?"**

> "Many wells flow together into one plant. The total at the end is measured well, because money depends on it. Single wells are only tested from time to time. So we calculate what each well should have made, from its last test and its open hours. Then we compare the sum with the measured total. The relation is the allocation factor. Each well gets its value times this factor, so the sum fits the total again. The factor is also a health sign. If it moves away from one, I look for old tests, wrong hours or a meter problem before I trust the numbers."

Put your own example here: a total in your system that is shared backwards, for example cloud costs between teams.

**2. "A number changes after the month is closed. How do you handle it?"**

> "I expect it, because laboratory results and meter checks come late. The closed month stays as it is. A correction is a new run with its own version, frozen inputs, a reason and a second approval. The system knows who received the old version, and all of them get the new one. The partners agree before on a limit. Small changes go into the next month, and larger ones reopen the month. What I never do is overwrite. In an audit, I must be able to show what we believed on a certain day, and why."

Put your own example here: a report that was corrected after it was sent, and what you changed later.

**3. "How do you protect data quality from the sensor to the report?"**

> "I treat the quality flag as a part of the value. A number without its flag isn't complete. In one case that I studied, a temperature sensor failed, and the flow computer used a fixed value. It set a flag, but the interface dropped it. The volume was 2.5% too high for twelve days. So I test flags from end to end, not only numbers. I also ask what each device does when an input dies. And I watch simple balances: what comes in must go out or stay in the tank."

Put your own example here: a default value that looked like a real one.

## Check your understanding

**1. A station delivers 2,000 barrels. The tank had 500 in the morning and 650 at the end. What was produced?**

<details><summary>Answer</summary>

2,000 + 650 − 500 = 2,150 barrels. Production is higher than delivery, because the tank was filled by 150.

</details>

**2. The theoretical sum is 5,000 barrels and the measured production 4,500. What does a well with 800 theoretical barrels get?**

<details><summary>Answer</summary>

The factor is 4,500 ÷ 5,000 = 0.90. The well gets 800 × 0.90 = 720 barrels.

</details>

**3. Why is an allocation factor of exactly 1.00 every day not a good sign?**

<details><summary>Answer</summary>

Tests and meters always have some uncertainty. If the factor is always 1.00, somebody may adjust the tests to fit the total. Then the factor can't warn you any more.

</details>

**4. What is the difference between entitlement and lifting?**

<details><summary>Answer</summary>

Entitlement is the volume that a partner has the right to take. Lifting is what it really took, for example with a ship. The difference is the overlift or underlift balance.

</details>

**5. Which table was missing at Banyan, and what does it do?**

<details><summary>Answer</summary>

The publication table. It stores which partner received which run, in which version and when. With it, a new version can reach everybody who has the old one.

</details>

## Key takeaways

- The total is measured well, the single wells only from time to time. Allocation connects the two.
- Production = delivered + closing stock − opening stock.
- The allocation factor shares the difference and also warns you.
- Deferred oil isn't lost oil, but each loss needs one reason and one owner.
- A correction is a **new version** with a reason, and it goes to everybody who has the old one.
- A quality flag is a part of the value. If you drop it, you create a clean wrong number.

## What next?

Next: [Chapter 4 · Building a plant](#og-projects), where the paper is as important as the steel.

Good links to other tracks:

- [Double-entry accounting and immutable ledgers](#fin-ledger): corrections without deleting
- [The dual-write trap and the outbox](#messaging-outbox): how to publish a new version and never forget to tell anybody
- [Data contracts and data quality](#de-quality-governance): flags and checks between teams

Questions for your own team:

- Can we show today what we reported six months ago, with the inputs of that day?
- What does our interface do with a quality flag that it doesn't know?

## Sources

- North Sea Transition Authority (then OGA), UK, [Measurement guidelines](https://www.nstauthority.co.uk/media/6235/oga-metering-guidelines-2019_revised_dec-19.pdf), January 2020: uncertainty of test separators, factors between 0.85 and 0.90, and the factor as a sign of quality
- API, [MPMS Chapter 20.1, Allocation measurement](https://shop.standards.ie/en-ie/standards/api-mpm-ch20-1-1993-96381_saig_api_api_2630622): the standard for this topic, here only as a reference. The link shows the 1993 edition, so check for the current one
- Emerson, [A practical approach to continuous liquid allocation measurement](https://www.emerson.com/documents/automation/a-practical-approach-to-continuous-liquid-allocation-measurement-en-7630154.pdf), 2018: theoretical production, water cut and shrinkage
- Energistics, [the family of data standards](https://docs.energistics.org/CTA/CTA_TOPICS/CTA-000-002-0-C-sv2100.html): PRODML for production data
- The wells, volumes, prices and shares are numbers of the story. The value for the temperature effect is a rough one. Real systems use standard tables for each kind of oil.
