---
title: Ch 1 · From rock to customer
track: Oil and Gas Domain
date: 2026-12-24
summary: How oil and gas gets from the rock to the customer, who owns and does what, how the money flows, and why the simple question "who is our user" has nine answers.
---

Somebody asks you to build one screen for an oil field. Before you draw anything: who will look at it? Take ten seconds and write down one job title. After this page, you can follow a barrel from the rock to the customer, and say at each step who pays and who decides. Then look at your job title again.

## Learning objectives

After reading this page, you'll be able to:

- Explain upstream, midstream and downstream with their main plants and systems
- Describe the life of a field, from the licence to the closing down
- Tell apart the operator, the partners, the service company, the contractor and the regulator
- Compare the three common contract types between a company and a state, with a small sum
- Follow the money of one barrel, and see what a lower price changes
- Find the real user of a system by asking about decisions, not about job titles

## In short

Oil and gas is a chain. **Upstream** finds and produces, **midstream** transports and stores, and **downstream** refines and sells. Several companies often own one field together, but only one of them runs it. Around them work many service companies and contractors, and a state that owns the rock in most countries.

For software, three facts matter most. The plants live for decades. The work is remote and dangerous. And almost every number is shared by several companies with different interests. So the first question is not "which screen?". It is **"who decides what with this number, how fast, and what happens if it's wrong?"**

## The story

Monday, eight o'clock, a meeting room at Banyan Gulf Energy. NeemTree Digital has a new contract: one production dashboard for the fields Heron and Date Palm. Rohan, the junior developer, has prepared one question.

"Who exactly is our user?"

"The control room, of course," says John, the operations director. "They run the field."

"The control room has its own screens," says David, who leads the control systems. "Nobody there will look at yours. Please don't send anything back to us either."

"It's my production engineers," says Mary, the production manager. "They look at the wells every morning."

"Then I need the same number at the end of the month," says Sarah, the hydrocarbon accountant. "But the correct one. Not the one from the morning."

James needs to know which pumps to repair. Linda wants to see which safety barriers are weak today. Emma asks about the new wells. Lisa needs the gas that was burned, with proof. Robert waits until everybody has finished. "My plant isn't even built yet. But one day it must appear on your dashboard."

Rohan has written down nine names. "So we have nine users?"

"And one budget," says John. "For one screen. By spring."

Arjun looks at the list. On the way out, Arjun asks Kavita quietly: "You worked near plants before. Is it always like this?"

"No," says Kavita. "Today the partners weren't in the room."

(Numbers of the story.)

## Words you need

In the car, Rohan reads the meeting notes aloud. "The operator decides when a well is closed. So that's a person in the control room?"

"Sometimes," says Kavita. "But in that sentence, it's a company. Banyan is the operator of Heron."

Fourteen words like this one come up in almost every meeting. Read *operator* twice.

| Word | Simple meaning |
|---|---|
| Reservoir | Porous rock deep in the ground that holds oil, gas and water in tiny holes |
| Field | One or more reservoirs that are developed together, with their wells and plants |
| Barrel (bbl) | The usual unit for oil: 42 US gallons, about 159 litres |
| Upstream | Finding and producing oil and gas |
| Midstream | Moving, treating and storing it |
| Downstream | Refining it and selling the products |
| Operator | The company that runs the field every day for all owners |
| Joint venture | Several companies own one licence or field together |
| Working interest | The share of the costs that a partner pays |
| Royalty | A part of production or revenue that goes to the owner of the rock, before profit is calculated |
| Capex | Money to build or buy something that lasts for years |
| Opex | Money to run it each day |
| Lifting cost | The cost to bring one barrel to the surface, without the cost to find or build |
| Decommissioning | Closing the wells for ever, and removing or cleaning the plants |

## How a barrel travels

Rohan has made a drawing for the first presentation. It shows a platform, and under it a lake of oil.

"There's no lake," says Kavita. "Think of a hard sponge full of water. The oil sits in the rock like that, in tiny holes. When a well opens a way, pressure pushes the oil towards it."

"All of it?"

"No. You can't press rock like a sponge. A large part usually stays behind."

Rohan deletes the lake. It was the best part of the drawing.

Now follow Banyan's oil and gas. Find the places where another company takes over.

```mermaid
flowchart TB
  A["Reservoir<br/>oil, gas and water in rock"] --> B["Wells<br/>Heron 40, Date Palm 110"]
  B --> C["Separation<br/>oil, gas and water go different ways"]
  C --> D["Crude line, 180 km<br/>from Date Palm"]
  C --> E["Lagoon gas plant<br/>dry the gas, take out liquids"]
  D --> F["Pelican terminal<br/>tanks and ships"]
  E --> G["National gas grid"]
  F --> H["Bay Refinery<br/>sister company"]
  F --> I["Other buyers<br/>by ship"]
  H --> J["Customers<br/>fuel and chemicals"]
```

- **Upstream** is the upper part: reservoir, wells and separation. Banyan makes most of its money here.
- **Midstream** is the pipeline, the terminal and often the gas plant. Companies draw this border differently, so ask which plants somebody means.
- **Downstream** is the refinery and the sale of products. At Banyan, another company of the same group does this.
- Water comes up too, and it has no customer. In an old field, it's often more than the oil. It must be cleaned, used again or put back into the ground.

Oil and gas also behave differently as a business. Oil can wait in a tank or on a ship. Gas is hard to store, so somebody must take it at the moment when it's produced. For example, the Lagoon gas plant stops on a Sunday night. The tanks at Pelican still have room for oil. But the oil wells may have to stop too, because their gas has nowhere to go.

## The long life of a field

A field lives longer than most software companies. Compare the years below with the age of the oldest system that you know. They're typical ranges, and real fields can be far outside them.

```mermaid
timeline
  title Life of a field, typical ranges
  Licence and exploration : 1 to 10 years : seismic survey and first wells : most ideas fail here
  Appraisal : 1 to 5 years : how big is it and does it flow
  Development : 2 to 8 years : wells and plants are built : the most money goes out
  Production : 15 to 50 years : rise, plateau, long decline : the money comes back
  Decommissioning : 1 to 15 years : close wells, remove plants : costs without income
```

- In **exploration**, the company buys knowledge. Most of the information is uncertain, and a dry well is a normal result.
- In **appraisal**, more wells show if the discovery is large enough. A clear "no" is useful here, because the big money isn't spent yet.
- In **development**, the company spends for years before the first barrel is sold.
- In **production**, output is flat for some time (the plateau) and then falls each year.
- In **decommissioning**, there is no income. The money for it must be planned many years before.

People change with the stage. Rohan learns this with a first sketch: one green light for each well or plant.

"Green means good?" asks Emma. "My next well may be dry. Is it 40% green?"

"My plant is green when the last certificate is signed," says Robert.

"Mine is green until the end of the shift," says John.

New wells are planned in probabilities, a project in dates and drawings, operations in shifts. If you use one team's words on another team's screen, people won't trust the screen.

> **Mini-challenge:** Heron has produced for 20 years. Somebody finds that the well files from the first five years exist only as scanned paper. Is that still worth money?

<details><summary>Answer</summary>

Yes. When a well is closed for ever, the engineers must know its pipes, its cement and what was left inside. If the records are missing, they must measure again, and that costs rig time. So the data must live longer than the system that created it.

</details>

## Who is who

One field has many companies on it. For example, a crane stops on a Heron platform. The crane belongs to a rental firm, the crew works for a contractor, and the platform has three owners. Who decides now? Start with the third row.

| Role | What it does | Example in the story |
|---|---|---|
| State or landowner | Owns the oil in the ground in most countries, gives licences | The ministry (not named) |
| Regulator | Checks safety, environment and measurement | Asks Lisa for proof of flaring |
| Operator | Runs the field, employs or hires the people, reports to all | Banyan, for Heron and Date Palm |
| Non-operating partner | Pays its share, gets its share, votes and audits | Coral Peak Resources, Sandgrouse Oil |
| Service company | Sells special work: drilling fluids, cementing, measurements | Runs tools in Emma's wells |
| Drilling contractor | Owns the rig and its crew, often paid by the day | Drills for Banyan, but isn't Banyan |
| Engineering and construction contractor | Designs and builds plants | Builds Lagoon Train 2 |
| Buyer | Takes the oil or gas at an agreed point | Bay Refinery, the grid |

### The joint venture

Few companies want to carry the whole risk of a field. So they share it. In Heron, Banyan has 60%, Coral Peak 25% and Sandgrouse 15%. An agreement between the partners, often called a **joint operating agreement**, says who runs the field and how they vote.

"Banyan has 60%," says Rohan. "Why do we have to ask the others at all?"

"Because they pay," says Sarah. "John buys a pump for Heron, for 100,000 credits. Coral Peak pays 25,000 of it and has never seen the pump. Wouldn't you ask for the bill?"

Three rules follow, and each one is a requirement for your system:

1. **The operator spends the partners' money.** Partners get bills for their share, and they have the right to audit them.
2. **Partners may see their data, but not all data.** Coral Peak may see Heron, but it has no right to see Date Palm.
3. **Shares can change.** A partner can sell its part. So a share always has a start date and an end date.

It's like a family house where one brother manages the repairs and the others pay their part. But a family can discuss the bill at dinner. In a joint venture, each right and each deadline is written down.

### Three contracts with the state

The company also needs an agreement with the state. There are three basic families. Compare the middle column first: whose oil is it? Real contracts mix the families, so always ask for the real one.

| Contract | Who owns the produced oil? | How the company earns |
|---|---|---|
| Concession (licence, tax and royalty) | The company, once it's produced | It sells the oil, then pays royalty and tax |
| Production sharing | The state and the company share it | It gets back its costs in oil, then a part of the remaining oil |
| Service contract | The state | It gets a fee, for example for each barrel or each job |

Here is a small sum with story numbers, in millions of credits for one year. Revenue is 100. The company's allowed costs are 70. Royalty is 10%.

**Concession, with 40% tax:**

- Royalty: 100 × 10% = 10
- Profit before tax: 100 − 10 − 70 = 20
- Tax: 20 × 40% = 8
- The company keeps 12. The state gets 18.

**Production sharing.** Here, cost recovery is limited to 60% of revenue. The rest is split 60% for the state and 40% for the company:

- Royalty: 10
- **Cost oil**, the part that pays back costs: at most 60. So 10 of the 70 must wait for next year.
- **Profit oil**, the part that is shared: 100 − 10 − 60 = 30. The state gets 18 and the company 12.
- The company receives 60 + 12 = 72. It spent 70. The state gets 10 + 18 = 28.

It's the same oil and the same year. But the company has 2 left and not 12, and it waits for another 10 of its costs.

Now look at it as an architect. Under production sharing, the state pays back costs. So the state audits costs, and each cost needs a licence, a contract and a document. For example, a helicopter flight that is booked on the wrong licence may not be paid back. "Which system recorded this cost, and who approved it?" is then worth real money.

> **Limit:** this is a simple model for one year. Real contracts have bonuses, sliding scales, limits by field and special taxes. Never build the rules from a general text. Take them from the contract and let finance and tax check your test cases.

## How the money flows

A barrel is sold for 70 credits. Guess first: how much is left after tax? The numbers are story numbers for all of Banyan's production, as if one concession covered it. The price isn't a market price.

| Step | Per barrel | For 90,000 barrels a day |
|---|---|---|
| Price | 70.00 | 6,300,000 |
| Royalty, 12.5% | −8.75 | −787,500 |
| Lifting cost | −14.00 | −1,260,000 |
| Transport and terminal | −3.00 | −270,000 |
| Share of the money spent on building (depreciation) | −18.00 | −1,620,000 |
| Profit before tax | 26.25 | 2,362,500 |
| Tax, 40% | −10.50 | −945,000 |
| Profit after tax | 15.75 | 1,417,500 |

Rohan stops at the line with depreciation. "So we pay 18 credits for each barrel today, for old steel?"

"No," says Sarah. "The wells and plants were paid years ago. Accounting spreads that money over the barrels. Today, no cash goes out."

What happens if the price falls to 40?

- Royalty is now 5. Lifting and transport stay 17. So 40 − 5 − 17 = **18 credits of cash** remain for each barrel.
- After depreciation of 18, the profit is zero.
- The field still brings cash, so nobody closes it. But new projects stop.

For a supplier, this moment is important. Running systems live on, but new projects are often cut within weeks.

"At 40, bring me something that saves a helicopter flight each week," says John. "That one has a chance. Don't bring me a slide with the word *growth*."

### Old fields get expensive

Most of the lifting cost is fixed: people, helicopters, power, inspection. A helicopter doesn't get cheaper because the wells below it get weaker. Assume that 80% is fixed. At 90,000 barrels a day, the lifting cost is 1,260,000 credits a day, so 1,008,000 are fixed. The other 2.80 credits come with each barrel.

- At 81,000 barrels: (1,008,000 + 2.80 × 81,000) ÷ 81,000 = **15.24 credits** for each barrel.
- At 45,000 barrels: (1,008,000 + 2.80 × 45,000) ÷ 45,000 = **25.20 credits** for each barrel.

So a field dies slowly. Production falls, the cost of each barrel rises, and one day the two lines meet. Then the owners stop production and close the field. Good operations move that day into the future.

> **Mini-challenge:** a partner says "Banyan produces 66,000 barrels a day". Banyan's website says 90,000. Who is right?

<details><summary>Answer</summary>

Both can be right. 90,000 is **gross**: everything that Banyan operates. 66,000 is Banyan's **working interest share**: 60% of Heron's 60,000 is 36,000, plus all 30,000 of Date Palm. There's a third number, the share after royalty. Some companies call that one "net", and others call the 66,000 "net". So always ask, and write the basis next to the number.

</details>

### Reserves: the barrels that aren't produced yet

A company's value rests on oil and gas that is still in the ground. Nobody can count it. Engineers **estimate** it, and the estimate has a class. The words have strict meanings, so your system must never mix them.

An everyday example: a farmer plans next year's harvest. The crop already sold, the crop that needs a new pump and the crop on land nobody has tested are three different promises.

The industry often uses the PRMS (Petroleum Resources Management System), published by the Society of Petroleum Engineers with other societies. It sorts what can still be recovered into three groups. Stock exchange rules can have their own definitions, such as those of the US SEC.

| Group | In simple words |
|---|---|
| Reserves | Found, and a project can produce it at a profit |
| Contingent resources | Found, but something still blocks the project, such as a missing market |
| Prospective resources | Not yet found. An idea for a well |

Reserves have three levels of confidence. **1P** is proved, the careful figure. **2P** adds probable, and is often the best estimate. **3P** adds possible, the high figure. So 3P includes 2P, and 2P includes 1P. Never add the three together.

For illustration, say one field has 80 million barrels proved, 40 probable and 30 possible. Then 1P is 80, 2P is 120 and 3P is 150 million.

Each new estimate should explain the change from the last one. These numbers are for illustration too.

| Step | Million barrels (2P) |
|---|---|
| Start of the year | 120 |
| Produced during the year | −11 |
| New wells and projects | +6 |
| Revision (better or worse knowledge, price) | −4 |
| End of the year | 111 |

For your design, store each estimate with its field, date, class, level, price assumption and the person who approved it. Keep old versions. A lower oil price can move barrels out of reserves, although the rock hasn't changed.

The mistake people make is to show one column called "reserves" in a dashboard. Then somebody adds 1P of one field to 3P of another. Show the class and level next to every number.

### When the oil price falls sharply

A company earns less when the price falls, but many of its costs stay. So it often delays new spending, while it keeps running what already brings cash. A digital project with a far payback is at risk.

A family with less income keeps paying for the fridge to run. The new kitchen waits.

You can't predict the price, but you can shape the project for it on day one:

1. Cut the work into steps of a few months, each useful alone.
2. Put first the steps that save running cost or protect production.
3. Measure the value of each step, and show measured numbers apart from hopes.
4. Know your run cost: licences, cloud and the people who support it.
5. Write a stop plan: what keeps running and who owns it.

Then each budget talk has real choices: continue, slow down or stop after this step. For example, for illustration, a report that saves engineers two days each month may stay, while a large model for later is paused.

Safety and legal duties don't stop with the price. Work that they need stays on the list.

The mistake people make is one large delivery at the end. If it's cancelled at 70%, nobody gets anything, and the money is gone.


## Long-lived, remote and dangerous

These three facts explain most of the technical rules that surprise software people. The table adds three more. Read the last column as your first list of requirements.

| Fact | What it means on site | What it means for software |
|---|---|---|
| Long-lived | Plants run for 30 years or more, control systems for 15 or 20 | Open formats, export, data that survives three systems |
| Remote | Platforms, deserts, weak links, people on two-week shifts | Work offline, send late data, no "just call the user" |
| Dangerous | High pressure, gas that burns, heavy loads | Software gives information. It never replaces a safety barrier |
| Shared | Partners, contractors and the state use the same numbers | Access by contract, versions, audit trail |
| Measured, not counted | Each volume has an uncertainty | Store unit, conditions, quality and method with the value |
| Regulated | Evidence is needed years later | Keep the original, the change and the reason |

A web shop can release a mistake on Tuesday and repair it on Wednesday. Here, some mistakes can't be repaired, so people ask for proof before they change something. The industry learned this from bad accidents, as [process safety](#og-safety) shows.

## The data behind it

Sooner or later, somebody tells you: "We have about 300 applications." Don't ask for the list. Ask for the stage, because each stage has its own main systems.

| Stage | Typical systems | Main data |
|---|---|---|
| Exploration and reservoir | Seismic interpretation, reservoir model, well logs | Large files, versions of models, uncertainty |
| Drilling | Well planning, daily drilling report, real-time feed | Depth, time, cost, events |
| Production | Control system, historian, production accounting | Time series, well tests, monthly volumes |
| Projects | Document control, 3D model, planning, completions system | Tags, drawings, progress, certificates |
| Maintenance and integrity | Enterprise maintenance system, inspection database | Equipment, work orders, wall thickness |
| Midstream | Pipeline control, scheduling, terminal, ticket system | Batches, meters, tank levels, bills of lading |
| Downstream and trading | Refinery planning, blending, lab, trading and risk system | Qualities, plans, contracts, positions |
| Across all | Finance system, joint venture accounting, documents, HR | Costs, shares, contracts |

A **historian** is a database that is built for sensor values over time. You'll meet it in [control systems and security](#og-ot).

### The few things that all systems share

Behind these systems there's a small group of shared things. Each one needs one owner and one identity. For example, "Heron" in the finance system must be the same Heron as in the maintenance system.

```mermaid
erDiagram
  LICENCE ||--o{ FIELD : "covers"
  LICENCE ||--o{ INTEREST : "is shared by"
  COMPANY ||--o{ INTEREST : "holds"
  FIELD ||--o{ FACILITY : "has"
  FIELD ||--o{ WELL : "has"
  WELL }o--|| FACILITY : "flows to"
  FACILITY ||--o{ EQUIPMENT : "contains"
  WELL ||--o{ VOLUME : "produces"
```

- **Licence and field aren't the same.** One reservoir can lie under two licences. Then the owners often agree to develop it as one unit.
- **Interest belongs to the licence and has dates.** Don't store "Coral Peak 25%" as a column in the field table.
- **A well can change the facility** it flows to. So this link needs dates too. Otherwise last year's oil moves with the well.
- **Volume needs a basis.** Oil, gas or water? Gross or share? Measured or estimated?

This query gives each partner's share of one month. It takes the share that was valid on each day, not the share of today.

```sql
SELECT i.company_id,
       SUM(v.oil_bbl * i.share_pct / 100.0) AS share_bbl
FROM   daily_volume v
JOIN   field f    ON f.field_id = v.field_id
JOIN   interest i ON i.licence_id = f.licence_id
                 AND v.production_date >= i.valid_from
                 AND v.production_date <  i.valid_to
WHERE  v.field_id = 'HERON'
  AND  v.production_date >= '2026-11-01'
  AND  v.production_date <  '2026-12-01'
GROUP BY i.company_id;
```

- `valid_to` is the first day on which the share is no longer valid. For the current share, use a date far in the future.
- If a partner sells its share on the 15th, the query is still right.
- Test that the shares of each licence add up to 100 on every day.
- The unit is in the column name. This small habit prevents many mistakes.

> **Limit:** this query is good for a quick look. The legal number for a partner comes from the monthly allocation, with its corrections. [Chapter 3](#og-production) shows why.

## Build it

Arjun doesn't start with a screen. Arjun starts with a table of decisions, and then draws the smallest platform that serves them. Look for an arrow back into the plant.

```mermaid
flowchart TB
  subgraph PLANT["Plant side, owned by David"]
    A["Control system"] --> B["Historian"]
    B --> C["Copy in a protected zone"]
  end
  C -->|"one way, read only"| D["Azure Event Hubs"]
  E["Business systems<br/>maintenance, reports, finance"] --> F["Integration jobs"]
  D --> G["Data store<br/>raw, checked, ready"]
  F --> G
  G --> H["Shared list<br/>fields, wells, interests"]
  H --> I["Production view<br/>first product"]
  G --> J["Month-end data<br/>for accounting"]
  I --> K["Microsoft Entra ID<br/>access by role and licence"]
```

- Data leaves the plant side in one direction. The platform has no way to control anything. David looked at this arrow before anything else.
- The shared list comes early. Without it, each product invents its own well names.
- The morning view and the month-end data use the same source, but they are two products with two promises.
- Access follows the licence, because a partner may see one field and not the other.

### Four decisions and when the other option is better

No choice here is right everywhere. The last column says when we'd change ours.

| Decision | Our choice | When the other option is better |
|---|---|---|
| One dashboard or several small products? | Several, on shared data | One screen, if one team makes one kind of decision |
| Buy or build production accounting? | Buy, and integrate | Build only small parts that are really special to the contract |
| Central cloud or on site? | Cloud for hours and longer | On site, if people must work when the link is down |
| Seconds or minutes? | One value a minute is enough here | Seconds, for [drilling](#og-wells) and for fault analysis |

Many of these systems exist as mature products, so the main skill is to connect them. [Build or buy](#ea-build-buy) shows how to compare in a fair way.

### Put the meaning into the code

The most dangerous bug in this industry isn't a crash. It's a correct number with the wrong meaning. For example, 60,000 and 36,000 can both be called "Heron today". This Python code refuses to add two volumes that don't have the same basis.

```python
from dataclasses import dataclass
from decimal import Decimal

@dataclass(frozen=True)
class OilVolume:
    bbl: Decimal
    basis: str      # "gross" or "working_interest"
    status: str     # "estimate" or "closed"

    def __add__(self, other: "OilVolume") -> "OilVolume":
        if (self.basis, self.status) != (other.basis, other.status):
            raise ValueError(f"cannot add {self.basis}/{self.status} "
                             f"to {other.basis}/{other.status}")
        return OilVolume(self.bbl + other.bbl, self.basis, self.status)

def share(gross: OilVolume, percent: Decimal) -> OilVolume:
    if gross.basis != "gross":
        raise ValueError("a share is taken from a gross volume")
    return OilVolume(gross.bbl * percent / 100, "working_interest", gross.status)

heron = OilVolume(Decimal(60000), "gross", "estimate")
date_palm = OilVolume(Decimal(30000), "gross", "estimate")
banyan = share(heron, Decimal(60)) + share(date_palm, Decimal(100))
assert banyan.bbl == 66000
```

- The type carries the meaning, so a wrong sum stops in a test and not in a board meeting.
- `Decimal` avoids small rounding surprises when money follows from the number.
- Add the unit in the same way if you also work with cubic metres.

**What to log and test**

- Log who opened which licence's data. A partner audit may ask for it.
- Show the age of the data on each screen: "last value 07:42".
- Test with a well that changed its facility, and with a partner that sold its share.
- Test the screen with a slow link and with no link.
- Ask one real user from each group to explain a number on the screen. If the explanation is wrong, the screen is wrong.

## A worked example

Back to the nine names. Arjun and Kavita meet each person for 45 minutes. They don't ask for wishes. They ask four questions:

1. What did you decide yesterday?
2. Which number did you need for it?
3. How soon did you need it?
4. What happens if the number is wrong?

After one week, the nine answers fall into five groups by speed. Only one of the five becomes the first product.

| Speed | Who | Decision | What NeemTree does |
|---|---|---|---|
| Seconds | Control room (John's answer, David's screens) | Open, close, stop | Nothing. The control system does this |
| Hours | Mary, James, Emma | Which well or pump first today? | First product: a morning view of losses |
| Shift to day | Linda | May this work start, are the barriers healthy? | Show a link. The permit system stays the source |
| Month | Sarah, Lisa | What do we report and pay? | Same source, own closed numbers with versions |
| Project life | Robert | Is this system ready to hand over? | Not now. But Train 2 must use the same names |

Rohan looks at the first row. "So the first user that John named gets nothing from us?"

"The control room gets something," says Kavita. "We don't disturb it."

**What is the first product worth?** Arjun takes one real type of event. A gas compressor at Heron trips, and 4,800 barrels a day can't flow. That's 200 barrels an hour. Today, the team needs about 6 hours to see which wells are affected and to change the plan. With the morning view and an alert, the team expects 2 hours.

- Saved for each event: 4 hours × 200 = **800 barrels**.
- At 70 credits: 56,000 credits of revenue, for all partners.
- Banyan's 60%: **33,600 credits**.
- With six such events a year: 201,600 credits for Banyan, before royalty and tax.

Mary corrects one word. "You wrote *lost*. Most of this oil isn't lost. It stays in the rock, and we produce it later. We say **deferred**." So the real gain is smaller. Money today is worth more than the same money in ten years, but it isn't 100% of the price. Arjun changes the word and shows a range in place of one number.

**What happened.** John didn't get one screen for everybody. John got a first product for Mary's team after ten weeks. It answers one question: "Where did we lose production in the last 24 hours, and who acts?" Sarah got a promise in writing: the morning number is an estimate, and the closed month is a different number with a version. David signed the data flow, because it goes only one way.

**What still isn't perfect.** Emma's wells aren't in the first release. James must still copy the pump number into the maintenance system by hand. And nobody has asked the partners yet. In [Chapter 3](#og-production), they ask first.

## What goes wrong

Rohan has put this table on the wall above the desk. The first row comes from Rohan's own notes.

| Mistake | What you see | What to do |
|---|---|---|
| "The operator" is read as a person | Requirements for the wrong user | Ask: operator company or control room operator? |
| Gross and share are mixed | Two reports, both "correct" | Write the basis next to each number |
| One dashboard for all | Everybody opens it once | Start with one decision and one team |
| Deferred oil is counted as lost oil | A value case that nobody in finance believes | Say deferred, and show a range |
| Partners are forgotten | A late demand for access and audit | Ask for the joint operating agreement in week one |
| Shares have no dates | Old months change after a sale of a share | Store from and to dates |
| A new screen for the control room | David stops the project | Read only, and stay out of the control loop |
| Plan for five years | The export is missing when the vendor leaves | Plan for data that lives 30 years or more |

## Say it in an interview

**1. "Explain the oil and gas value chain to me."**

> "I think of three parts. Upstream finds and produces oil and gas from wells. Midstream moves, treats and stores it, with pipelines, gas plants and terminals. Downstream refines it and sells the products. The three parts think differently. Upstream lives with uncertainty under the ground and with very long investments. Midstream lives from reliable transport and exact measurement at each handover. Downstream lives from the margin between crude and products. For an architect, the important places are the borders. There the owner of the product changes, and so a meter, a contract and a trusted number are needed."

Put your own example here: a system you worked on, its place in the chain, and the next system behind it.

**2. "What is the difference between an operator and a partner?"**

> "The operator runs the field for all owners. It hires the people, plans the wells, spends the money and reports. The other partners pay their share of the cost and get their share of the production. They also vote on large decisions and may audit the operator. For my design, this has three effects. Access must follow the licence, not only the job role. Shares need start and end dates, because partners buy and sell them. And a number that goes to a partner needs a version and a source, because one day somebody will check it."

Put your own example here: a shared system where different companies were allowed to see different data.

**3. "How do you find the right users in a company like this?"**

> "I don't ask for wishes first. I ask what people decided yesterday, which number they needed, how fast, and what happens if it's wrong. Then I group the answers by speed. Seconds belong to the control system, and I stay out of it. Hours are good for operations, maintenance and drilling. The month belongs to accounting and reporting, and it needs closed numbers. After that I choose one team and one decision for the first release. I tell the others what comes later, and why. That's more honest than one screen for everybody."

Put your own example here: a project where the first named user wasn't the real one.

## Check your understanding

**1. Why can a problem in a gas plant stop oil production?**

<details><summary>Answer</summary>

Oil wells usually produce gas together with the oil. Gas is hard to store. If the plant can't take it, the gas has nowhere to go, and burning it is limited. So the wells must produce less or stop.

</details>

**2. The price is 40 credits. Royalty is 12.5%, lifting and transport cost 17. How much cash remains for each barrel before tax?**

<details><summary>Answer</summary>

Royalty is 5 credits. 40 − 5 − 17 = 18 credits. If depreciation is also 18, the profit is zero, but the field still brings cash.

</details>

**3. What is the difference between cost oil and profit oil?**

<details><summary>Answer</summary>

Both belong to production sharing. Cost oil is the part of the production that pays back the company's allowed costs, often with a limit. Profit oil is what remains. The state and the company share it by an agreed rule.

</details>

**4. Why does the cost of each barrel rise in an old field?**

<details><summary>Answer</summary>

Most of the running cost is fixed. People, power, transport and inspection cost almost the same when production falls. So the same cost is carried by fewer barrels.

</details>

**5. Mary corrects "lost" to "deferred". Why does it matter for a value case?**

<details><summary>Answer</summary>

Deferred oil stays in the rock and is often produced later. So the company loses time value and not the full price. A value case with the full price is too high, and finance will notice it.

</details>

## Key takeaways

- The chain has three parts: upstream produces, midstream moves and stores, downstream refines and sells.
- One field has several owners, but one **operator** who runs it with everybody's money.
- Concession, production sharing and service contracts decide who owns the oil and who audits the costs.
- Most lifting cost is fixed, so old fields get expensive for each barrel.
- Always write the basis next to a number: gross or share, estimate or closed.
- Find the user through the **decision**, its speed and the harm of a wrong number.

## What next?

Next: [Chapter 2 · Wells and drilling data](#og-wells), where two systems disagree about the depth of the same well by 26 metres.

Good links to other tracks:

- [Twelve types of client](#dl-clients): how to work with people who want different things
- [Double-entry accounting and ledgers](#fin-ledger): the same care for numbers that several parties share
- [Threat modelling](#sec-threat-modeling): a method for the borders between companies and zones

Questions for your own team:

- Which number in our system is used by two groups at different speeds?
- Can we say for each number on the main screen if it's gross or share, estimate or closed?

## Sources

- US Energy Information Administration, [Lifting costs, glossary](https://www.eia.gov/tools/glossary/index.php?id=Lifting+costs): the meaning of lifting cost
- US Energy Information Administration, [Refining crude oil: inputs and outputs](https://www.eia.gov/energyexplained/oil-and-petroleum-products/refining-crude-oil-inputs-and-outputs.php): the 42-gallon barrel
- United Nations, Committee of Experts on Tax, [Production sharing contracts](https://financing.desa.un.org/sites/default/files/2020-10/CRP51_%20Extractive_PSC_10-10-2020.pdf), 2020: cost oil and profit oil
- University of California, Davis, [Oil and gas service contracts around the world: a review](https://itspubs.ucdavis.edu/download_pdf.php?id=1968): service contracts compared with other types
- Society of Petroleum Engineers, [Petroleum reserves and resources definitions](https://spe.org/industry/reserves/): the PRMS classes. Not opened for this page: check the current edition
- US regulation, [17 CFR 210.4-10](https://www.law.cornell.edu/cfr/text/17/210.4-10), read on 25 December 2026: the SEC's definitions of proved, probable and possible reserves
- The companies, prices, shares and contract terms are numbers of the story. The ranges of years are general practice and differ from field to field.
