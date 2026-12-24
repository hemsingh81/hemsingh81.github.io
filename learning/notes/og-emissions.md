---
title: Ch 12 · Emissions, flaring and the energy change
track: Oil and Gas Domain
date: 2026-12-24
summary: How an oil and gas company measures and reports its emissions, and what happens when a satellite sees more than the report. With methane and flare sums, reporting rules as of December 2026, carbon storage, hydrogen and the design of an emissions data system.
---

Somebody from outside writes that your number is far too low. You open your report, and everything looks clean. So you answer: "Your measurement must be wrong." Almost anybody would do that. After this page, you know what to check before you send such an answer. And you can design a system that keeps the proof for each emission number.

## Learning objectives

After reading this page, you'll be able to:

- Explain scope 1, 2 and 3, and the trap of the company boundary
- Tell flaring, venting and leaks apart, and say where methane comes from
- Convert methane to CO2e and calculate the emissions of a flare
- Compare estimated and measured emissions, and explain a gap
- Name the main reporting rules as of December 2026, and what to check
- Design an emissions data system with evidence, versions and an audit trail

## In short

Most emission numbers are not measured. They're calculated: an activity, such as gas burned, times a factor. This is allowed and useful. But a factor describes a normal day. **The largest emissions often happen on days that aren't normal.**

Now satellites, aircraft and sensors can see some of these days. So the report and the measurement must fit together. The work of an architect is to connect plant events, sensor values and factors, and to keep the evidence for years. When a better number arrives, you publish a new version. You don't hide the old one.

## The story

Thursday, 09:10. Lisa, the environment and emissions lead, reads an email two times. Then Lisa forwards it to the team with one line: "Please come to my desk."

"This is a notification about a methane plume," says Lisa. "A satellite saw it on 14 October at 10:40. The place is our Date Palm compressor station. The estimate is 3.2 tonnes an hour, plus or minus 1.1."

Rohan opens the emissions report of October. "We have nothing on that day. I mean, almost nothing. The flare burned 180,000 cubic feet an hour, and the methane is 0.06 tonnes an hour."

"So the satellite is wrong?" asks Amit.

"That's the comfortable answer," says Lisa. "It's 50 times more than our number. Let's first ask if *we* are wrong."

Kavita looks at the plant data. "The main compressor was down that day. So the gas went to the flare. That's normal, the flare is a safety device."

"And the flare was burning?" asks Arjun.

"The report says that it burned with 98% efficiency," says Rohan.

"I didn't ask the report," says Arjun. "I ask who saw a flame."

David, the control systems lead, has said nothing until now. David scrolls through the alarm list of that night. There are 340 alarms. One line, at 02:00, says: flare pilot, no flame.

"Did your system get this signal?" asks Lisa.

Arjun checks the interface list. The flow meter of the flare is there. The flame detector isn't. (Numbers of the story.)

## Words you need

The first three words are easy to mix up. Gas is burned, released on purpose, or lost by mistake.

| Word | Simple meaning |
|---|---|
| Flaring | Burning gas at the top of a tall pipe |
| Venting | Letting gas out on purpose, without burning it |
| Fugitive emissions | Leaks that nobody planned, for example at a valve |
| Methane | The main part of natural gas, and a strong greenhouse gas |
| CO2e | All greenhouse gases, converted to the effect of CO2 |
| GWP | Global warming potential, the factor for this conversion |
| Emission factor | Typical emission for each unit of activity |
| Activity data | What happened: gas burned, hours run, number of valves |
| Combustion efficiency | The part of the gas that really burns in the flare |
| LDAR | Leak detection and repair, a programme to find and close leaks |
| Plume | A cloud of gas, seen from the ground, the air or space |
| OGMP 2.0 | A partnership with a common framework for methane reports |
| CCS | Carbon capture and storage |

## Where the emissions come from

### Three scopes

"We don't burn the fuel, our customers do," says Rohan. "Why is that in our report?"

"Because it's our oil that they burn," says Lisa. "But it gets its own box. There are three boxes, and they're called scopes."

| Scope | What it is | Banyan example |
|---|---|---|
| 1 | From your own equipment | Gas turbines, flares, vents, leaks |
| 2 | From the energy that you buy | Electricity from the grid |
| 3 | From others, because of your business | Customers burn the fuel, suppliers make the steel |

In this industry, scope 3 is by far the largest. The US environment agency EPA uses 0.43 tonnes of CO2 for each barrel of oil that is burned. Banyan's own share of the oil is 66,000 barrels a day. So:

66,000 × 365 × 0.43 = about **10.4 million tonnes a year**

Banyan's scopes 1 and 2 together are about 0.6 million tonnes in this story. So the use of the oil makes about 17 times more. But scope 1 is what the plant team can change directly.

### The boundary trap

Banyan operates the Heron field, but owns only 60% of it. Suppose Heron emits 200,000 tonnes a year. What does Banyan report?

- **By operational control:** 200,000 tonnes, because Banyan runs the field
- **By equity share:** 200,000 × 60% = 120,000 tonnes, because that's Banyan's part

Both ways are common, and both numbers are right. A regulator often wants the whole site from the operator. An investor report may use the share. So store the full number for each site, and store the ownership with dates. Never store only the share.

### Flare, vent, leak

Gas has one wanted way through a site and three others. Look at the flare: it has two endings.

```mermaid
flowchart TB
  A["Gas from the wells"] --> B["Compressor and gas plant"]
  B --> C["Sales or fuel<br/>the wanted way"]
  B --> D["Flare<br/>burned"]
  B --> E["Vent<br/>released on purpose"]
  B --> F["Leak<br/>nobody planned it"]
  D --> G["Mostly CO2<br/>a little methane"]
  D --> H["Flame is out<br/>almost only methane"]
  E --> I["Methane"]
  F --> I
```

- A flare is a safety device. It takes gas that would otherwise be a danger. So "no flaring at all" isn't a safe goal.
- **Routine flaring** is different. It means that gas is burned every day because nobody built a way to use it. Many companies want to end this kind.
- The World Bank reported 167 billion cubic metres of flared gas worldwide in 2025, the third rise in a row.

**Think of it like this:** a flare is like the overflow of a bath. It must be there, and it should be used rarely. The comparison stops here: water in the drain is harmless, and the gas from a flare always has an effect.

## Methane sums that you can do by hand

### From methane to CO2e

Methane stays in the air for a shorter time than CO2, but it warms much more. The **GWP** says how much more, for a chosen period. The climate panel IPCC gives these values for methane from fossil sources in its sixth report:

- Over 100 years: **29.8**
- Over 20 years: **82.5**

So 10 tonnes of methane are 298 tonnes of CO2e over 100 years, or 825 over 20 years. Both are right. They answer different questions.

Many rules name their own value. Some still use 28, from an older IPCC report. Then the same 10 tonnes of methane are 280 tonnes of CO2e and not 298, although nothing changed in the plant. So the GWP is a **parameter with a name and a version**, not a number in your code.

### The sum for a flare

Three things decide the result: how much gas, what's in it, and how well it burns. Date Palm's gas has 85% methane, some heavier gases and 2% CO2.

"98% or 91%, that's almost the same," says Rohan.

"Look at the part that doesn't burn," says Lisa. "2% or 9%. That's more than four times the methane."

Here is 1 million standard cubic feet of this gas in three cases.

| | Burns with 98% | Burns with 91.1% | No flame |
|---|---|---|---|
| Methane into the air | 0.33 t | 1.45 t | 16.3 t |
| CO2 | 59.8 t | 55.7 t | 1.1 t |
| **CO2e with GWP 29.8** | **69.5 t** | **98.9 t** | **487 t** |

- 98% is the usual assumption for a good flare.
- A study in the journal Science, published in 2022, looked at US flares from the air. It found an effective value of only 91.1%, because some flares burned badly and some weren't lit.
- With 91.1%, the CO2e is about 42% higher. With no flame, it's seven times higher.

You can follow the methane by hand. One standard cubic foot of methane weighs about 0.0192 kg. 1,000,000 × 0.85 × 0.0192 × 2% = about 326 kg.

> **Mini-challenge:** a flare burns 2 million standard cubic feet of the same gas with 98%. For one hour in 100, the flame is out, at the same flow. How large is the CO2e, compared with "always 98%"?

<details><summary>Answer</summary>

Always 98%: 2 × 69.5 = 139 tonnes. With the bad hour: 1.98 × 69.5 + 0.02 × 487 = 137.6 + 9.7 = about 147.4 tonnes. So one hour in 100 adds about 6%. For methane alone it's much more: from 0.65 to 0.97 tonnes, about 50%.

</details>

## Calculated or measured: why the numbers differ

### Two ways to know

**From below:** you count all equipment and multiply with factors. 1,200 valves times a factor, plus 40 pumps, plus the flare. This is cheap and complete on paper.

"Did somebody look at our 1,200 valves?" asks Amit.

"At other valves, years ago," says Lisa. "The factor knows the average valve. It has never met ours."

So this way doesn't see the one valve that leaks 100 times more than the average.

**From above:** you measure the whole site, with a drone, an aircraft, sensors at the fence or a satellite. This sees the unknown. But it's often only a short look, and it doesn't always tell which valve it was.

Neither is "the truth". Together they are strong. This is the main idea of **OGMP 2.0**, a partnership led by the UN environment programme. It has five reporting levels. Between level 3 and level 4, somebody has to leave the office.

| Level | In simple words |
|---|---|
| 1 | One number for a whole asset or joint venture |
| 2 | A number for each group of sources |
| 3 | Source by source, with general factors |
| 4 | Source by source, with your own measurements or specific factors |
| 5 | Level 4, compared with measurements of the whole site |

### A gap is a finding, not a failure

Last year, Date Palm made this comparison for the first time. The numbers are methane in one year, and each step found more.

| Step | Methane |
|---|---|
| General factors, level 3 | 610 t |
| Own measurements at each source, level 4 | 940 t |
| Measurement of the whole site | 1,480 t ± 350 t |
| **Gap to explain** | **540 t** |

The team searched and found two sources that weren't in the inventory. Tank hatches that didn't close well gave 150 tonnes. Hours with an unlit flare gave about 320 tonnes. So the inventory became 1,410 tonnes. The last 70 tonnes are inside the uncertainty. After this, the flare got a flame detector. But its signal went only to the control room.

### What a satellite can and can't do

- It sees **large** plumes. Small leaks at many places stay invisible.
- It passes at certain times. Clouds, wind and water make it harder.
- It gives a **rate** for one moment, not a total for the year.
- It's independent. This is why regulators, investors and journalists use it.

The UN environment programme runs an alert system named MARS. It informs governments and operators about large plumes. The UN reported in July 2026 that only 13% of these messages get an answer. So a good answer in a few days already makes a difference.

> **Mini-challenge:** a news article takes the 3.2 tonnes an hour and multiplies by 8,760 hours. It writes: "The site emits 28,000 tonnes of methane a year." What's wrong, and what would you need to answer it?

<details><summary>Answer</summary>

One look at one moment isn't a whole year. The event may last hours. You need the start and the end, for example from the flame detector, the flow meter and the alarm list. But be careful in the other direction too. "It was only a moment" also needs proof.

</details>

### Find leaks and repair them

An **LDAR** programme sends teams with special cameras that can see gas. Fixed sensors and drones help too. Leaks aren't equal: often a few large ones make most of the emission.

Example: a team finds 40 leaks with 50 kg an hour together. The four largest make 30 kg. If they're repaired on the first day, 60% of the leak rate is gone with 10% of the repairs. So the work list needs an order by size and safety, not by the date of the finding.

## Reporting rules, state of December 2026

> [!IMPORTANT]
> Rules in this area change often. This section shows the state of 24 December 2026 in simple words. It's not legal advice. Check the current text before you design for it.

The dates in the last column will get old first.

| Rule | What it asks, in short | State |
|---|---|---|
| OGMP 2.0 | Voluntary. Better levels over time, up to level 5 | Active |
| EU methane regulation 2024/1787 | Measure, report, find and repair leaks. Importers must show equal measurement and reporting | In force, but dates moved on 18 December 2026. Importers show the first proof by 31 May 2030, not from 1 January 2027. It covers contracts made or renewed since 4 August 2024 |
| US rules on methane from 2024 | Leak checks, limits for equipment, flares and vents | In force. Many deadlines moved to 22 January 2027. Two small technical changes became final in April 2026. Larger changes were proposed on 29 October 2026, not final |
| US waste emissions charge | A fee for methane above a limit | Delayed to 2034 |
| US greenhouse gas reporting | Yearly reports of large sites | Still applies. EPA proposed in September 2025 to stop or suspend large parts, not final. Reports for 2025 are now due by 10 March 2027 |

"Which of these dates do I put into the project plan?" asks Amit.

"All of them," says Lisa. "With a pencil."

The dates move, but three things are stable, and your design can trust them:

1. **More measurement** and less trust in general factors.
2. **Evidence** for each number: who, when, how, with which device. For example, a photo of the burning flare with its time and place.
3. **The chain of buyers.** For contracts under the EU rule, a gas seller outside the EU will be asked for its data too.

So don't build a system for one form. Build a store of events, measurements and calculations. Each report is then a view on it.

## The energy change: what stays useful

The industry is changing, and people see its speed differently. This page doesn't judge that. For your career, one question matters: which skills move to the new fields?

**Carbon capture and storage (CCS)** takes CO2 from a plant, presses it together and stores it deep in the ground. It needs wells, pipelines, ground models and monitoring for decades. One million tonnes a year means about 2,740 tonnes every day. In the US, such wells have their own class, named Class VI, with rules for construction, testing, monitoring and closing.

Two technical points show that it isn't simply "gas backwards":

- CO2 with water forms an acid that attacks steel. So dry gas and the right materials matter.
- Old wells in the same area are possible leak paths. So the old well list from [the data platform](#og-data-platform) suddenly becomes safety data.

**Hydrogen** burns without CO2. But today most of it is made from natural gas, and this process emits CO2. It can be made with that CO2 captured, or with clean electricity and water. It leaks easily, and it can make some steels brittle. So its climate effect depends on the whole chain.

You know most of the left column from earlier chapters. The right column is what you'd have to learn.

| You know this from oil and gas | In CCS and hydrogen | What's new |
|---|---|---|
| Well integrity | Storage wells, old wells nearby | Proof for decades after closing |
| Pipeline balance and leak detection | CO2 and hydrogen lines | Other physics, other materials |
| Custody transfer and tickets | Certified tonnes stored | The product is a proof, not a fuel |
| Emission factors and evidence | Carbon intensity of each kilogram | Data from suppliers and the grid, hour by hour |
| Process safety | High pressure CO2, hydrogen fire risk | New hazard studies, new procedures |

> **Limit:** none of these is a simple answer for everything. CCS has high costs and few large sites, compared with total emissions. Hydrogen loses energy at each step. When a client asks you, speak about the case, the numbers and the risks. Leave the belief to them.

## The data behind it

An emission number is the end of a chain. If one link is missing, the number can't be defended. The last column shows where the chain usually breaks.

| Entity | What it holds | Typical trap |
|---|---|---|
| Source | One flare, turbine, tank or valve group, with place and dates | A new source isn't added after a change in the plant |
| Activity | Gas flow, fuel, hours, from meters | The quality flag is dropped |
| Event | A thing that wasn't normal: unlit flare, vent, leak | It's in the shift book, not in the system |
| Factor | Value, unit, source, version, valid from | It lives inside a spreadsheet formula |
| Measurement | Method, device, rate, uncertainty, time | The uncertainty is thrown away |
| Calculation run | Inputs, method, result, version | Nobody can repeat last year's number |
| Evidence | Photo, certificate, log, notification | A link to somebody's laptop |

An event, such as an unlit flare or a plume notification, goes through clear states. Look for the arrow that goes back.

```mermaid
stateDiagram-v2
  [*] --> Reported: sensor, person or satellite
  Reported --> UnderReview: owner named
  UnderReview --> Confirmed: cause and duration known
  UnderReview --> NotOurs: other site, with proof
  Confirmed --> Fixed: source is safe again
  Fixed --> Calculated: tonnes with method and version
  Calculated --> Approved: environment lead signs
  Approved --> Restated: better data arrives
  Restated --> Approved
  Approved --> [*]
  NotOurs --> [*]
```

- **NotOurs** needs proof too. "We didn't see anything" isn't proof.
- **Restated** is a normal state, not a shame. The report keeps both versions with a reason.

This query finds the hours that Date Palm missed. There is flow to the flare, but no confirmed flame.

```sql
SELECT f.source_id, f.hour_utc, f.flow_scf,
       p.flame_state, p.quality
FROM   flare_flow_hour f
LEFT JOIN pilot_flame_hour p
       ON  p.source_id = f.source_id
       AND p.hour_utc  = f.hour_utc
WHERE  f.flow_scf > 0
  AND ( p.flame_state IS NULL
     OR p.flame_state <> 'LIT'
     OR p.quality IS NULL
     OR p.quality <> 'GOOD' )
ORDER BY f.source_id, f.hour_utc;
```

- `LEFT JOIN` is important. A missing signal is a finding, not a "yes".
- The result goes to a person. A flame detector can fail too, so a camera or an operator should confirm.

## Build it

Banyan's emissions system uses the data platform that already exists. Two boxes matter most. The factor library knows the normal days, and the event service knows the bad ones.

```mermaid
flowchart TB
  A["Plant data<br/>flow, flame, fuel"] --> E["Lakehouse<br/>clean hourly values with flags"]
  B["Leak surveys<br/>camera, drone, aircraft"] --> F["Event service<br/>states, owner, evidence"]
  C["Outside messages<br/>satellite notification"] --> F
  E --> D["Rules<br/>flow without flame"]
  D --> F
  G["Factor library<br/>versions and sources"] --> H["Calculation runs<br/>repeatable, versioned"]
  E --> H
  F --> H
  H --> I["Approval<br/>environment lead"]
  I --> J["Reports<br/>one view for each rule"]
  F --> K["Locked evidence store"]
  H --> K
```

- **Safety first:** the alarm for the operator stays in the control system. This platform only learns from it.
- **The factor library** is separate from the code. A change of GWP is a data change with an approval.
- **The evidence store** can use storage that blocks changes for a fixed period. One option is immutable Blob Storage.

### The calculation

In this Python code for one flare period, the efficiency isn't a fixed number. It comes from the flame state.

```python
CH4_KG_PER_SCF = 0.01918      # at 60 F and 14.696 psia
CO2_KG_PER_SCF = 0.0526       # one mole of carbon burned, for each scf of gas

def flare(scf: float, methane: float, carbon: float, co2_in_gas: float,
          efficiency: float, gwp: float) -> dict:
    """Tonnes for one flare period. efficiency 0.98 = lit, 0.0 = no flame."""
    ch4 = scf * methane * CH4_KG_PER_SCF * (1 - efficiency) / 1000
    co2 = scf * (carbon * efficiency + co2_in_gas) * CO2_KG_PER_SCF / 1000
    return {"ch4": round(ch4, 1), "co2": round(co2, 1), "co2e": round(co2 + ch4 * gwp)}

gas = dict(methane=0.85, carbon=1.14, co2_in_gas=0.02, gwp=29.8)
hours, rate = 19, 180_000
print(flare(hours * rate, efficiency=0.98, **gas))  # {'ch4': 1.1, 'co2': 204.6, 'co2e': 238}
print(flare(hours * rate, efficiency=0.0, **gas))   # {'ch4': 55.8, 'co2': 3.6, 'co2e': 1665}
```

- `carbon` is the number of carbon atoms for each gas molecule. Heavier gases have more than one, so 1.14 is higher than 0.85.
- The code counts CO2 only for the carbon that burned. So the fossil GWP of 29.8 counts no carbon twice. If your CO2 factor assumes that all carbon burns, the GHG Protocol asks for the non-fossil value, 27.0.
- The gas analysis changes with time. Store which analysis was used for which day.

### When a message comes from outside

Banyan now wants to send a first answer within three working days. Look at the order: the site comes first, the data second.

```mermaid
sequenceDiagram
  participant S as Outside sender
  participant L as Environment lead
  participant P as Event service
  participant O as Site operations
  participant T as Lakehouse
  S->>L: Plume, place, time, rate
  L->>P: Open an event with the original message
  P->>O: Is it still going on? Make it safe first
  P->>T: Flow, flame, pressure, wind for that day
  T-->>P: Hours with flow and no flame
  O-->>P: Cause, photo, repair
  P-->>L: Draft with duration and tonnes
  L-->>S: Answer with cause, duration and fix
```

### Decisions and when the other option is better

One small site needs much less than this.

| Decision | Our choice | The other option is better when |
|---|---|---|
| Buy or build | Buy the calculation and report product, build the plant connection | You have one small site. Then a checked spreadsheet with versions can be enough |
| Time step | Hourly for flares, daily for fuel | A rule or a large unit needs minutes |
| Old reports | New version with a reason | Small changes under an agreed limit wait for the yearly update |
| Boundary | Full site plus ownership table | – |
| AI | Suggest a cause from alarms and shift notes | Never let it fill missing data without a mark |

### What to log and test

- **Log** each calculation with input versions, factor versions and the person who approved it.
- **Test** with a fixed set of gases and known results, for example the table above.
- **Test** a missing flame signal, a stuck flow meter and a gas analysis that arrives late.
- **Test** the change of ownership in the middle of a year.
- **Measure** the days from notification to answer, and the share of hours with good data.

## A worked example

Now we can solve the case of 14 October. Lisa's team puts the pieces on one time line.

1. 02:00: strong wind. The small pilot flame goes out. The alarm comes, between 339 others.
2. 02:00 to 21:00: gas flows to the flare without a flame, for **19 hours**.
3. 10:40: the satellite passes.
4. 21:00: the repair team returns from the compressor and lights the flare again.

**Does the satellite fit?** The gas flow was 180,000 standard cubic feet an hour with 85% methane.

180,000 × 0.85 × 0.0192 kg = about 2,940 kg, so **2.9 tonnes an hour**.

The satellite said 3.2 ± 1.1. So its range goes from 2.1 to 4.3 tonnes. The two numbers agree.

"So the satellite was right," says Amit.

"Yes," says Lisa. "And our report was very tidy."

**What does the report need?** For these 19 hours, the gas is the same in both columns. Only the flame is different.

| | First report, 98% | Corrected, no flame |
|---|---|---|
| Gas to the flare | 3.42 million scf | 3.42 million scf |
| Methane | 1.1 t | 55.8 t |
| CO2 | 204.6 t | 3.6 t |
| **CO2e** | **238 t** | **1,665 t** |

So 19 hours added 1,427 tonnes of CO2e that nobody knew about. The methane was 50 times higher than reported.

**What happened.** Lisa answered the sender after two days, with the cause, the duration and the fix. October was reported again as version 2. Then the team ran the query on the whole year. It found five more periods without a confirmed flame. In two of them, the detector was broken and the camera showed a good flame. The other three were real.

**What changed in the plant.** This is more important than the report. Linda, head of process safety, saw a second problem. A cloud of gas that doesn't burn can also be a danger for people. So the pilot alarm got a higher priority and an automatic way to light the flame again. The long alarm list became a project of its own.

**On Lisa's list for next year.** The gas analysis was three weeks old, so the methane part could differ by some percent. A second flare has no flame detector yet. And 98% for the normal hours stays an assumption until the team measures it.

## What goes wrong

The first line is the story of 14 October. The others make less noise, so they live longer.

| Mistake | What you see | What to do |
|---|---|---|
| Fixed 98% for each hour | A calm report, a plume in the news | Take the flame state into the calculation |
| Factors hidden in spreadsheets | Two teams, two results | One factor library with versions |
| Only the equity share is stored | You can't answer the regulator | Store the full site, and ownership with dates |
| GWP mixed between reports | Numbers jump, although nothing changed | Name the GWP and its source next to each result |
| Satellite rate times 8,760 hours | A shocking and wrong yearly number | Find start and end of the event |
| Uncertainty is deleted | False precision, endless arguments | Keep plus and minus with each measurement |
| Report first, plant later | Nice PDF, same leaks | Send each finding to the repair list first |
| System built for one form | A rebuild with each new rule | Store events and runs, make reports as views |

## Say it in an interview

**1. "A satellite reports a methane plume at your client's site. What do you do?"**

> "First, the site checks if it's still going on and makes it safe. Then I collect facts for that hour: flow to the flare, flame signal, vents, maintenance and wind. I calculate our own rate and compare it with the satellite, including its uncertainty. If they fit, I need the duration, because the satellite gives only one moment. Then we answer with cause, duration and fix, and we publish a new version of the report. I wouldn't start with 'the satellite is wrong'. It can be wrong, but I need the same evidence to say that as to say the opposite."

Put your own example here: an outside signal that showed a hole in your own data.

**2. "What is the difference between scope 1, 2 and 3?"**

> "Scope 1 is what comes out of our own equipment: turbines, flares, vents and leaks. Scope 2 is the energy that we buy, mostly electricity. Scope 3 is everything before and after us, and for an oil company it's mainly the customers who burn the fuel. That's the largest part, but the company controls it only indirectly. In the data model, I take care of the boundary. If we operate a field and own 60%, some reports need the full number and others the share. So I store the full value and the ownership separately."

Put your own example here: a report where two groups used different boundaries.

**3. "How do you design a system when the rules keep changing?"**

> "I separate what is stable from what moves. Events, measurements, gas analyses and equipment are stable facts. Factors, methods and report forms move. So the facts are stored once, with time, quality and evidence. Factors live in a library with versions. Each calculation is a run that I can repeat. And each report is a view, so a new rule means a new view and perhaps a new factor set. I also ask a specialist to own the interpretation of the rule. My team builds it, but we shouldn't decide alone what a law means."

Put your own example here: a system that survived a change of rules, or one that didn't.

## Check your understanding

**1. A site releases 4 tonnes of methane. How much CO2e is it over 100 years, with the fossil value of the sixth IPCC report?**

<details><summary>Answer</summary>

4 × 29.8 = 119.2 tonnes of CO2e. If the rule asks for GWP 28, it's 112 tonnes. So always name the value.

</details>

**2. Why is an unlit flare worse for the climate than a burning one?**

<details><summary>Answer</summary>

Burning turns most methane into CO2. Without a flame, the methane goes into the air directly. For the gas in the story, the CO2e is about seven times higher.

</details>

**3. What is the difference between level 4 and level 5 in OGMP 2.0?**

<details><summary>Answer</summary>

Level 4 looks at each source with specific data or measurements. Level 5 also compares this sum with a measurement of the whole site. So it can find sources that nobody had on the list.

</details>

**4. Banyan operates a site with 50,000 tonnes and owns 60% of it. Which two numbers can be right?**

<details><summary>Answer</summary>

50,000 tonnes by operational control, and 30,000 tonnes by equity share. The report must say which way it uses.

</details>

**5. Why does the SQL query use a LEFT JOIN for the flame signal?**

<details><summary>Answer</summary>

Hours without any flame signal must also appear. With a normal join, they disappear, and missing data looks like good data.

</details>

## Key takeaways

- Emission numbers are mostly calculated. **Factors describe normal days, and big events aren't normal.**
- Methane needs a GWP with a name, a period and a version.
- Compare the sum of the sources with a look at the whole site. The gap shows what you don't know.
- A satellite gives a rate at one moment. Your plant data gives the duration.
- Store facts, factors, runs and evidence separately. Reports are only views.
- The skills of wells, pipelines, safety and evidence stay useful in carbon storage and hydrogen.

## What next?

- Next chapter: [Nine cases to decide](#og-cases)
- Why the flame signal stayed in the control system: [Control systems and OT security](#og-ot)
- When something serious happens and many teams must act: [incident command](#sre-incident-command)
- Evidence and rules in another industry: [compliance and guardrails](#fin-compliance)

Questions for your own team:

- Which of our numbers uses a fixed factor, although a sensor could tell us more?
- If somebody outside doubts our number tomorrow, how long do we need to show the evidence?

## Sources

- GHG Protocol, [Global warming potential values](https://ghgprotocol.org/sites/default/files/2024-08/Global-Warming-Potential-Values%20%28August%202024%29.pdf), 2024: IPCC values for methane over 100 years, and when to use the fossil value
- GHG Management Institute, [IPCC AR6 methane GWP tables](https://ghginstitute.org/ipcc-ar6-methane-gwp-tables/): a copy of table 7.15 of the sixth IPCC report, with methane over 20 and 100 years
- Stanford, [Inefficient and unlit natural gas flares](https://eao.stanford.edu/publications/journal-articles/inefficient-and-unlit-natural-gas-flares-both-emit-large-quantities), study in Science, 2022: effective 91.1%
- US EPA, [Greenhouse gas equivalencies, calculations](https://www.epa.gov/energy/ghg-equivalencies-calculator-calculations-and-references): 0.43 tonnes of CO2 for each barrel
- World Bank, [Global gas flaring rises](https://www.worldbank.org/en/news/press-release/2026/06/23/global-gas-flaring-rises-energy-security), June 2026: 167 billion cubic metres in 2025
- Environmental Defense Fund, [OGMP 2.0 investor guide](https://library.edf.org/AssetLink/u23x33dmu43k1go68j14r6b0pb6pa7dc.pdf): the five reporting levels
- UN News, [story on methane alerts](https://news.un.org/en/story/2026/07/1168007), July 2026: who gets the MARS messages, and the 13% with an answer
- European Union, [Regulation 2026/2825](https://eur-lex.europa.eu/eli/reg/2026/2825/oj/eng), 18 December 2026: the new dates for importers
- Reed Smith, [EU methane regulation and importers](https://www.reedsmith.com/articles/eu-methane-regulation-application-lng-coal-mine-operators-importers/), 2024: the original duties and the old dates
- National Law Review, [EPA extends certain compliance deadlines](https://natlawreview.com/article/epa-extends-certain-compliance-deadlines-oil-and-natural-gas-clean-air-act), 2025: the deadlines of 22 January 2027
- US EPA, [2026 actions on oil and natural gas](https://www.epa.gov/controlling-air-pollution-oil-and-natural-gas-operations/2026-actions-reduce-burden-oil-and-natural): the final changes of April and the open proposal of October 2026
- US Code, [42 USC 7436](https://www.law.cornell.edu/uscode/text/42/7436): the waste emissions charge starts with emissions of 2034
- US EPA, [Rulemaking notices for greenhouse gas reporting](https://www.epa.gov/ghgreporting/rulemaking-notices-ghg-reporting): the proposal of 2025 and the new deadline for 2025 data
- US EPA, [Class VI wells](https://epa.gov/uic/class-vi-wells-permitted-epa): rules for CO2 storage wells
- US Energy Information Administration, [Production of hydrogen](https://www.eia.gov/energyexplained/hydrogen/production-of-hydrogen.php): in the US, nearly all commercial hydrogen comes from natural gas
- All values of Banyan are numbers of the story.
