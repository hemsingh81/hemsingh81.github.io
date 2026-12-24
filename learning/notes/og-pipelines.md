---
title: Ch 9 · Pipelines, terminals and custody transfer
track: Oil and Gas Domain
date: 2026-12-24
summary: How oil and gas move from the field to the ship, and how two companies agree on one number. With temperature correction, tank gauging, loss maths, leak alarms, ship loading and the ticket data model.
---

A meter counts 30,900 barrels. The buyer pays for 30,026, and nobody complains. After this page, you can explain where the other 874 barrels went. And you can decide which gap between two meters is normal, and which one sends a patrol team onto the road.

## Learning objectives

After reading this page, you'll be able to:

- Explain how crude oil, gas and LNG move, and what the pipe itself stores
- Correct a measured volume for temperature, with a calculator
- Decide if a difference between two meters is normal or not
- Compare the main ways to detect a leak, and their limits
- Follow a cargo from nomination to bill of lading and demurrage
- Design a ticket data model that survives corrections and disputes

## In short

A pipeline has a meter at each end, and the two numbers are never equal. Oil shrinks when it cools. The pipe can hold a little more or less oil than yesterday. And each meter has a small error. So the question is not "are they equal?" but **"is the difference bigger than we can explain?"**

When oil changes its owner, the measurement is called **custody transfer**. The result is a **ticket**, which works like a receipt. Build systems that treat a ticket as evidence: keep the raw values, the correction factors and their quality flags, and never overwrite a closed one.

## The story

Monday, 07:20, in the control room at Pelican terminal. Mary, the production manager, looks at two numbers on the wall screen.

"Last week, Date Palm sent 211,900 barrels into the line," says Mary. "Pelican received 209,600."

Rohan does the sum. "2,300 barrels are missing. Is that a lot?"

"It's about 329 barrels a day," says Kavita. "Around 1.1% of the flow. A leak detection system can have trouble seeing that quickly."

"So is it a leak?" asks Rohan.

Nobody answers at once. The line is 180 kilometres long. It crosses farmland and two dry rivers.

Arjun looks at the data. "All tickets arrived. No interface failed. Our dashboard is green."

"Your dashboard tells me that the messages arrived," says Mary. "I want to know if the oil arrived."

David, the control systems lead, checks the pressure trend. "No sudden drop. But a small leak doesn't always show there."

"Maybe it's only a data problem," says Amit.

"Maybe," says Mary. "But until we know, we treat it as a possible leak. That's our procedure. The patrol team drives the line today, and the drone flies over the rivers."

Then Mary turns to Arjun. "You have the same hours as they have. Find me those barrels."

Sarah, the hydrocarbon accountant, sits down next to Arjun and opens the first ticket. "Start here," says Sarah. "Don't look at the volume. Look at the temperature."

The oil left Date Palm at exactly 100.0 °F. On every ticket. For seven days. (Numbers of the story.)

## Words you need

The first seven words belong to the meter, the next three to the pipe, and the last three to the schedule and the ship.

| Word | Simple meaning |
|---|---|
| Custody transfer | Measured oil or gas passes from one owner or carrier to another |
| Ticket | The signed record of one measured quantity, used for the invoice |
| Proving | Testing a meter against a known volume |
| Meter factor | The small correction that comes from proving, for example 1.0012 |
| Standard volume | The volume that the oil would have at an agreed temperature and pressure |
| CTL and CPL | Correction for the effect of temperature and of pressure on a liquid |
| S&W | Sediment and water in the crude, taken off the volume |
| Line fill | The oil that is inside the pipe all the time |
| Linepack | How much the pipe holds now, which changes with pressure |
| Batch and interface | A quantity of one product, and the mixed part between two products |
| Nomination | A shipper's request to move a quantity in a period |
| Bill of lading | The document that names the cargo, its quantity and who receives it |
| Demurrage | Money paid when a ship waits longer than agreed |

## How oil and gas move

Count the tickets on the way to the ship. The same oil is measured three times before it sees the sea.

```mermaid
flowchart TB
  A["Date Palm field<br/>oil is cleaned and made stable"] --> B["Inlet meter station<br/>ticket 1"]
  B --> C["180 km crude line<br/>pumps, valves, pressure sensors"]
  C --> D["Pelican outlet meter<br/>ticket 2"]
  D --> E["Storage tanks<br/>level and temperature"]
  E --> F["Loading meter<br/>ticket 3"]
  F --> G["Ship<br/>bill of lading"]
  E --> H["Bay Refinery<br/>ticket 4"]
  I["Lagoon gas plant"] --> J["Gas export meter<br/>volume and heating value"]
  J --> K["National grid"]
```

- Oil is measured several times. Each measurement can start a discussion about money.
- Gas is usually sold by energy, not only by volume. So the gas meter station also analyses the gas.
- The field flows day and night, but ships come late. Without tanks in between, one late ship could stop the wells.

### Crude lines

Pumps push the oil, and friction slows it down. So the pressure falls along the way, and long lines have pump stations in between.

Banyan's line has an inner diameter of 12 inches. It holds about **82,600 barrels**, and it's always full. With 30,000 barrels a day, one barrel needs about 2.75 days from Date Palm to Pelican. So the oil that arrives today is not the oil that left this morning.

**Think of it like this:** a garden hose is full of water before you open the tap. The first water that comes out was already inside. The comparison has two limits. Oil shrinks when it cools, and a pipeline is under high pressure.

### One line, several products

Many product pipelines carry diesel, petrol and jet fuel one after another in the same pipe. Each quantity is a **batch**. Where two batches meet, they mix a little. This part is the **interface**. The operator finds it with a density meter and sends it to a separate tank, or blends small amounts into a product that allows it.

The order of batches is a planning problem, because jet fuel has strict quality rules.

### Gas lines and linepack

Gas can be pressed together much more than oil. So a gas pipeline is also a storage. **Linepack** is the gas inside it. When customers take more than the plant sends, the pressure falls and the linepack helps for a while.

Take a gas line of 100 km with an inner diameter of 0.489 m, at about 25 °C. The pressure falls by 5 bar.

| Average pressure, absolute | Gas inside, at standard conditions |
|---|---|
| 70 bar | about 50.6 million standard cubic feet |
| 65 bar | about 47.0 million standard cubic feet |
| Difference | about 3.6 million standard cubic feet |

Banyan sends 120 million standard cubic feet a day. So these 5 bar cover about 43 minutes of full flow. That's a long coffee break, not a night.

### LNG in a few sentences

**LNG** (liquefied natural gas) is gas cooled to about −260 °F, or −162 °C. As a liquid it takes about 600 times less space, so ships can carry it. Three things make LNG special for your systems:

- A small part evaporates all the time. This is **boil-off gas**. It must be measured, used or cooled again.
- Cargoes are sold by energy. So you need volume, density and the gas composition.
- A ship's visit is planned long before, because tanks are expensive and always limited.

## Counting a barrel so that two companies agree

You buy a balloon in a warm room and carry it outside in winter. It gets smaller, but no air is lost. Crude oil does the same, only much less. So the industry agreed on a common condition. In the US it's 60 °F and normal air pressure. Many other countries use 15 °C.

A **standard barrel** is a barrel at these conditions. Always write the reference condition next to the number.

### From the meter to the ticket

Five steps lead from the raw meter value to the paid volume. Watch step 3. It takes away the most.

1. **Indicated volume:** what the meter counted. Example: 30,900 barrels.
2. **Times the meter factor**, from proving. With 1.0012 it's 30,937.1 barrels. This is the gross observed volume.
3. **Times CTL**, for temperature. At 118 °F it's 0.97201 for this crude. Result: 30,071.2 barrels.
4. **Times CPL**, for pressure. Here it's 1.0015. Result: 30,116.3 barrels, the gross standard volume.
5. **Minus sediment and water.** With 0.3%, the **net standard volume** is 30,025.9 barrels.

"So we lost 874 barrels?" asks Rohan.

"We never had them," says Sarah. "Warm oil takes more space. We sell oil, not space."

"And the last step?"

"That's water and dirt. Try to put that on an invoice."

> **Limit:** real tickets follow the exact order, tables and rounding rules of the contract and its measurement standard. Never ship your own formula for invoices. Use a tested library or the certified flow computer, and compare results with it.

### The temperature sum by hand

Do this sum once with a calculator, and CTL is no longer a mystery. Our crude has 36 °API and a temperature of 118 °F. API gravity is a number for density, and a higher number means a lighter oil.

1. Density at 60 °F: 141.5 ÷ (131.5 + 36) = 0.8448. Times 999.0 gives about 844 kg/m³.
2. Expansion for each degree: 341.0957 ÷ 844² = 0.000479.
3. Temperature difference: 118 − 60 = 58 °F.
4. 0.000479 × 58 = 0.0278. So the oil is about 2.8% bigger than at 60 °F.
5. With the small second-order part of the formula, CTL is **0.97201**.

A quick rule for this crude: **10 °F more means about 0.5% more volume.** On 30,000 barrels a day, that's about 145 barrels. A temperature sensor with an error of 1 °F costs about 14 barrels every day.

### Proving a meter

A meter wears out, and wax can build up inside it. So operators test it against a **prover**. This is often a pipe section with an exactly known volume. A ball or piston moves through it, and the meter must count the same volume. The result is a new meter factor.

One run isn't enough. A US rule for oil from federal land asks for five runs in a row that agree within 0.05%. After proving, the new factor counts from a certain ticket on. A big change needs a check of the older tickets too. For example, the factor jumps on a Thursday. Was Wednesday's ticket still right?

### Measuring in a tank

A tank is also a measuring device. A radar on the roof measures the distance to the oil. A calibration table, the **strapping table**, turns the level into a volume.

"The radar is wrong by 3 millimetres," says Amit. "That's two coins. Who cares?"

"Our biggest tank has a diameter of 60 m," says Sarah. "One millimetre of level is 2.83 m³, or about **18 barrels**."

Amit takes the calculator. "So my two coins are 53 barrels."

"Now you care," says Sarah.

The real sum also needs the temperature at several heights, the water at the bottom, and the weight of a floating roof. And the tank must stand still during the reading.

> **Mini-challenge:** a tank with a diameter of 60 m shows 4 mm less than yesterday. All valves were closed. The oil cooled down during the night. Did somebody steal 71 barrels?

<details><summary>Answer</summary>

Probably not. Cool oil needs less space, so the level falls although the quantity is the same. Convert both readings to standard volume first. If a difference is still there, check the water level, the valves and the gauge.

</details>

## When is a difference a leak?

Every pipeline has a difference between "in" and "out". The names vary between companies: loss and gain, over and short, or unaccounted oil. The basic sum:

> **Left over = in − out − change of the oil inside the line**

All three numbers must be standard volumes for the **same** period. Then compare the result with the uncertainty of the meters.

### The uncertainty band

Suppose each meter station is good to ±0.25% for a weekly total. That's a story number and includes temperature and proving. For Banyan's week:

- Inlet: 0.25% of about 210,000 = 525 barrels
- Outlet: 0.25% of 209,600 = 524 barrels
- Together: √(525² + 524²) = about **742 barrels**

You don't simply add the two errors, because they're independent. Think of two dice: a double six happens, but not often. So a weekly difference of up to about 742 barrels can come from the meters alone. The number 2,300 is far outside.

But "inside the band" doesn't mean "no problem". There are two kinds of error:

- **Random errors** go up and down. Over many days they partly cancel each other.
- **Systematic errors** always go in the same direction. They don't cancel. A bathroom scale that shows one kilo too much does it every morning. A wrong meter factor does the same.

So watch the **running total**, not only the single week. If each day is a little short, always in the same direction, something is wrong. It can be a meter, a small leak or theft.

> **Mini-challenge:** one day has a difference of 90 barrels, with 30,000 barrels moved. The band for a day is about ±106. The next six days are also 90 barrels short. Is all well?

<details><summary>Answer</summary>

Each day is inside its band. The week is 630 barrels short, which is also inside ±742. But seven days in the same direction are not random. Prove the meters, check the temperature sensors, and inform the people who own the leak procedure.

</details>

### Ways to find a leak

"Which method is the best one?" asks Rohan.

"For which leak?" asks David. "A big break shows in the pressure at once. A small one can hide there for days."

"So we need two methods?"

"More. And the farmers along the line have our phone number."

Read the last column first. Every method is blind somewhere.

| Method | How it works | Good at | Weak at |
|---|---|---|---|
| Volume balance | In minus out minus change in the line | Small leaks, after hours or days | Fast answers, exact place |
| Pressure and flow monitoring | Alarm on a quick drop or change | Sudden big breaks | Small leaks, start and stop of pumps |
| Pressure wave | A sudden leak sends a wave, and sensors time it | Fast, gives a place | Slow growing leaks |
| Real-time model | A physical model compares expected and measured values | Changing conditions, gives a place | Needs good data and care |
| Fibre cable, vapour sensors | Hear or smell the leak from outside | Small leaks near the sensor | Cost on long old lines |
| Patrol, drones, people nearby | Someone sees or smells it | Finds what software misses | Not all the time |

In the US, federal rules tie software-based leak detection for liquid lines to a standard, **API RP 1130**. It covers the operation, testing and records of these systems, and the training of controllers. A second one, API RP 1175, covers the whole leak detection programme.

### An alarm is a decision for people

A leak alarm asks a controller to act in minutes. Look at the lower branch: nobody is sure, and the line stops anyway. The exact steps are always in the operator's own procedure.

```mermaid
sequenceDiagram
  participant L as Leak detection
  participant C as Controller
  participant M as Shift manager
  participant F as Field patrol
  L->>C: Imbalance above limit, with the reason
  C->>C: Check pumps, valves, sensor quality
  alt Clear normal cause in the time limit
    C->>M: Cause written down, alarm closed
  else No clear cause
    C->>C: Stop pumps, close valves
    C->>M: Possible leak
    M->>F: Check the section
    F-->>M: What was found
  end
```

- The controller has a fixed time to find a normal cause. When the time is over, the line stops.
- The right to stop the line must be written down. A controller who first has to call the boss loses the minutes that count.
- The software shows the reason and the data quality. It doesn't close the alarm alone.

A system that alarms too often is dangerous too. For example, an alarm that rings at every pump start soon gets a nickname, but no answer. Security teams know this too, see [the alarm that rang four thousand times](#lock-c10).

## Schedules, ships and waiting time

A pipeline sells transport. Several companies may use one line, so there is a monthly or daily game of requests and answers.

1. A **shipper** sends a nomination: how much, which quality, which days, from where to where.
2. The operator checks all requests against the capacity. If it's too much, the contract says how to share it. For example, three shippers want 20,000 barrels a day each, but the line carries 45,000.
3. The operator confirms and publishes the schedule.
4. Flow starts, and the plan changes during the period.
5. After the period, the operator compares the plan with the measured volumes. The rest is an **imbalance**, settled in oil or in money.

Gas works in shorter steps, often days or even hours. So a nightly batch job is too slow for it.

### Loading a ship

Pelican loads 600,000 barrels for a buyer. Follow the cargo down to "Measured". There the way splits, because two parties have measured the same oil.

```mermaid
stateDiagram-v2
  [*] --> Planned
  Planned --> Confirmed: loading days agreed
  Confirmed --> ShipReady: notice of readiness
  ShipReady --> Loading: berth free and ship checked
  Loading --> Measured: valves closed
  Measured --> Documented: bill of lading signed
  Documented --> Invoiced
  Invoiced --> Settled
  Measured --> Disputed: shore and ship differ
  Disputed --> Documented: letter of protest sent
  Settled --> [*]
```

- The **laycan** is the agreed window of days when the ship may arrive.
- The **notice of readiness** says "we are here and ready". In many contracts, the clock starts from this notice, sometimes with some free hours.
- An independent inspector often measures, takes samples and seals them. So neither side has to trust the other.

**Shore and ship.** The terminal measures 600,000 barrels. The ship measures 598,500 in its own tanks. Ships have their own calibration errors. So the ship compares its figures with the shore figures of earlier voyages. The average ratio is the **vessel experience factor**. A common guideline asks for at least five valid voyages. For this ship the factor is 0.9980.

598,500 ÷ 0.9980 = about 599,700 barrels. So the real difference is only 300 barrels, or 0.05%. In practice, the shore figure is often the one on the bill of lading. A larger difference often leads to a letter of protest, which keeps the right to discuss it later. If the gap is very large, the master of the ship may refuse to sign.

**Demurrage.** The contract gives 36 hours to load. The ship needed 47 hours from the start of the clock. Three hours of storm don't count in this contract.

- Time that counts: 47 − 3 = 44 hours
- Too long: 44 − 36 = 8 hours
- Rate: 60,000 credits a day
- Demurrage: 8 ÷ 24 × 60,000 = **20,000 credits**

"Who says that the storm lasted three hours?" asks Rohan.

"The port," says Sarah. "It's in the **statement of facts**. Every time stamp in this sum needs a source, and an email isn't one."

## The data behind it

The ticket is the heart of this domain. Each trap in the last column has cost somebody a weekend.

| Entity | What identifies it | Typical trap |
|---|---|---|
| Measurement point | A stable ID, not the tag name | The meter is replaced, and history mixes two devices |
| Meter and prover | Serial number and place, with dates | The factor is stored without "valid from" |
| Ticket | Number from the source, version, point | A correction overwrites the first version |
| Quality analysis | Sample ID, laboratory, time of sampling | The result arrives after the ticket is closed |
| Movement | From, to, product, period | One movement has several tickets |
| Nomination | Shipper, contract, period, version | Plan and actual are kept in one row |
| Cargo | Voyage and terminal reference | Local time and UTC are mixed |

Here is one ticket as an event. Look at the temperature: the value is there, and so is its origin.

```json
{
  "ticketNo": "DP-2026-11-17-01",
  "version": 1,
  "point": "DATEPALM-INLET-1",
  "periodStart": "2026-11-17T03:00:00Z",
  "periodEnd": "2026-11-18T03:00:00Z",
  "indicatedBbl": 30900.0,
  "meterFactor": { "value": 1.0012, "provingRun": "PR-0881" },
  "temperature": { "value": 100.0, "unit": "degF", "source": "FALLBACK" },
  "apiGravity60": 36.0,
  "ctl": 0.98074,
  "cpl": 1.0015,
  "sedimentWaterPct": 0.3,
  "netStandardBbl": 30295.6,
  "reference": "60 degF, 14.696 psia",
  "status": "CLOSED"
}
```

- `source` can be `LIVE`, `FALLBACK` or `MANUAL`. This one word decides if the number can be trusted.
- The factors are stored with the result. So anybody can repeat the sum in five years.
- A correction creates version 2 with a reason. Version 1 stays. The idea is the same as in [an immutable ledger](#fin-ledger).

A **flow computer** is the small certified computer at the meter. When a temperature sensor fails, many of them continue with a last good value or a fixed fallback value. That's sensible, because the oil still flows. But the flag must travel with the ticket.

This query finds tickets that need a person before they close:

```sql
SELECT ticket_no, version, point_id,
       temperature_f, temperature_source
FROM   ticket
WHERE  period_end >= DATEADD(day, -7, SYSUTCDATETIME())
  AND  is_latest_version = 1
  AND  status <> 'CLOSED'
  AND ( temperature_source IS NULL
     OR temperature_source <> 'LIVE'
     OR ABS(meter_factor - previous_meter_factor) > 0.0025
     OR sample_result_id IS NULL );
```

The `IS NULL` line matters. In SQL, an empty source is not "different from LIVE", so without this line a lost flag stays invisible.

## Build it

In Banyan's first design, the measurement stays in the field. The cloud gets copies and does the comparison.

```mermaid
flowchart TB
  A["Flow computers<br/>and tank gauges"] --> B["Control system<br/>and leak detection"]
  A --> C["Site gateway<br/>stores and forwards"]
  C --> D["Event Hubs<br/>raw events with flags"]
  D --> E["Ticket service, .NET<br/>checks, versions, states"]
  E --> F["Azure SQL<br/>tickets and factors"]
  E --> G["Service Bus<br/>ticket closed or corrected"]
  G --> H["Balance service<br/>band and running total"]
  G --> I["Accounting<br/>and invoices"]
  J["Scheduling<br/>nominations and cargoes"] --> H
  H --> K["Work list for people<br/>with reason and owner"]
```

- Leak detection stays next to the control system. It must work when the cloud link is down.
- The raw event is stored before any check. If a rule was wrong for a month, you can calculate that month again.
- The balance service creates work for a person. It doesn't correct tickets.

### Decisions and when the other option is better

| Decision | Our choice | The other option is better when |
|---|---|---|
| Who calculates the net volume? | The certified flow computer. We recalculate only to check | You have old sites without one, and the contract allows a central calculation |
| Corrections | New version plus reason | Never. Overwriting a closed ticket is not an option |
| Buy or build ticketing | Buy the measurement package, build the integration and the work list | You have very few points and simple contracts |
| Leak detection | Specialist product near the control system | Your cloud analysis can be a second, slower look, never the first line |

Tickets can arrive twice or late. So check for duplicates by ticket number and version, as in [delivery, ordering and idempotency](#messaging-delivery).

### The calculation as a check

This Python code gives a second opinion on the tickets. It never writes an invoice.

```python
from math import exp, sqrt

def ctl(api: float, temp_f: float) -> float:
    """Volume factor to 60 F for crude oil. Teaching version, not the full standard."""
    density = 141.5 / (131.5 + api) * 999.016      # kg/m3 at 60 F
    alpha = 341.0957 / density ** 2                # expansion per degree F
    dt = temp_f - 60
    return round(exp(-alpha * dt * (1 + 0.8 * alpha * dt)), 5)

def balance(v_in, v_out, fill_change, u_in, u_out):
    """Returns the difference that is left, the band, and if a person must look."""
    left = v_in - v_out - fill_change
    band = sqrt((v_in * u_in) ** 2 + (v_out * u_out) ** 2)
    return round(left), round(band), abs(left) > band

hot = 216_062                                      # week, barrels at line temperature
print(balance(hot * ctl(36, 100), 209_600, 0, 0.0025, 0.0025))   # (2301, 745, True)
print(balance(hot * ctl(36, 118), 209_600, 95, 0.0025, 0.0025))  # (319, 742, False)
```

- The first line uses the fallback temperature. The second one uses the real one, and the change in the line.
- The oil is the same. Only the inputs are better.

### What to log and test

- **Log** each ticket version, the source of each input, and who closed it.
- **Alert** when an input isn't live for more than one hour, not only when a message is missing.
- **Test** with known tickets from the flow computer. Your result must match within the agreed rounding.
- **Test** late lab results, two corrections in a row, and a meter change in the middle of a day.

## A worked example

Back to Monday. Arjun, Sarah and David go through three causes.

**1. The temperature.** The sensor at Date Palm failed eight days ago. The flow computer changed to its fallback of 100 °F and raised a flag. The integration dropped this flag, because the ticket table had no column for it. A second sensor on the same pipe shows that the oil was really at 118 °F.

The meter counted 216,062 barrels in the week at line temperature. To keep the sum short, meter factor, pressure and water are already included.

| | CTL | Standard barrels |
|---|---|---|
| With the fallback, 100 °F | 0.98074 | 211,900 |
| With the real value, 118 °F | 0.97201 | 210,014 |
| **Counted too much** | | **1,886** |

So 1,886 of the 2,300 barrels never existed.

"We're looking for hot air?" asks Rohan.

"For hot oil," says Sarah. "And 414 barrels are still missing. Go on."

**2. The oil inside the line.** The average pressure in the line was about 220 psi higher at the end of the week. Oil is pressed together only a little. The factor for this crude is about 0.0000052 for each psi. So 82,600 × 0.0000052 × 220 = about **95 barrels** stayed inside.

**3. The rest.** Now the number on the screen shrinks, line by line.

| Step | Barrels |
|---|---|
| Difference on the screen | 2,300 |
| Temperature fallback | −1,886 |
| More oil in the line | −95 |
| **Left over** | **319** |
| Band of the two meters | ±742 |

At 15:40 the patrol reports no sign of oil, and the drone sees nothing at the rivers. In the evening the line stands closed for four hours, and the pressure holds. Mary closes the case, not the software. The sum alone was not enough.

**What the team changes.** The seven tickets get a version 2 with the real temperature. The flag becomes a required field. A ticket with a fallback value can't close without a person. And the dashboard now has two lights: "messages arrived" and "values can be trusted".

**The same hole, twice.** In [Chapter 3](#og-production), Heron's meter lost its flag too. So this isn't one bad interface. It's a missing rule: test every interface with a bad flag.

**Two weeks later.** Sarah notices that the rest is always on the same side: around 300 barrels short each week. At the next proving, the outlet meter factor moves from 1.0008 to 1.0020. That's 0.12%, or about 251 barrels in that week. Only 68 barrels remain.

**What still isn't perfect.** Nobody knows when the outlet meter began to drift. Which older tickets to correct is a question for the contract, not for the software. And a leak smaller than the band could still hide in the numbers. So the patrols continue.

## What goes wrong

The first line was Banyan's Monday. The other seven are still waiting for somebody.

| Mistake | What you see | What to do |
|---|---|---|
| Quality flags dropped in the interface | Clean values that are wrong | Make the source of each value a required field |
| Observed and standard volumes mixed | Losses that follow the seasons | Put the reference condition into the column name or type |
| 60 °F and 15 °C mixed | A small constant difference | Convert in one place, with a named method |
| Different periods at the two ends | A plus one day, a minus the next | Agree one cut-off time for both points |
| Only single days are checked | A small drift stays for months | Chart the running total |
| Closed tickets are overwritten | Partner and operator have different papers | New version, reason and message to all receivers |
| Leak alarms closed as "bad data" | A real leak is found late | Time limit, stop rule, written cause |
| Ship times typed from emails | Long demurrage disputes | Capture events with time zone and source |

## Say it in an interview

**1. "Two meters on a pipeline show different numbers. What do you do?"**

> "First I ask if somebody treats it as a possible leak, because safety comes before the data. Then I make the numbers comparable. Same period, same reference temperature, and the change of the oil inside the line. After that I compare the rest with the uncertainty of both meters. If each is good to a quarter of a percent, a week of 210,000 barrels has a band of about 740. A rest outside the band needs a cause. A rest inside the band can still be a drift, so I look at the running total. And I check the quality flags. A sensor with a fallback value can create barrels that never existed."

Put your own example here: two systems with different totals, and how you found the real cause.

**2. "What is custody transfer, and what does it mean for your design?"**

> "It's the point where oil or gas passes from one party to another, and the measured number becomes money. So I treat the ticket as evidence. I keep the raw value, every factor and the source of each input. A closed ticket is never changed. A correction is a new version with a reason, and everybody who got the first one gets the second. I leave the official calculation to the certified flow computer or a tested library. My service repeats it as a check. Then an audit in five years can follow one barrel from the meter to the invoice."

Put your own example here: a record that had to stand in an audit, and how you kept its history.

**3. "Would you put leak detection in the cloud?"**

> "Not the first line of defence. The controller needs an answer in minutes, also when the link is down. So the main system stays near the control system, and it follows the operator's procedure. The cloud can be a second look. It has more history, so it can find slow drifts over weeks or compare several lines. The software may show the reason and the data quality, but it may not close a leak alarm alone. A person decides, and that person must have the right to stop the line."

Put your own example here: a function that you kept close to the user or the machine, and why.

## Check your understanding

**1. Why does a buyer pay for fewer barrels than the meter counted?**

<details><summary>Answer</summary>

The oil was warm, so it took more space than at 60 °F. The volume is converted to standard conditions, and sediment and water are taken off. In the example, 30,900 counted barrels became 30,026.

</details>

**2. A crude with 0.0479% expansion for each °F is 20 °F warmer than the ticket says. The ticket is for 50,000 barrels. How large is the error, about?**

<details><summary>Answer</summary>

20 × 0.0479% = 0.958%. On 50,000 barrels that's about 480 barrels too much on the ticket.

</details>

**3. Why don't you add the two meter errors directly?**

<details><summary>Answer</summary>

They're independent, so they rarely are at their worst in the same direction together. You square them, add them and take the root. This works for independent errors only.

</details>

**4. What is linepack, and why does it matter more for gas?**

<details><summary>Answer</summary>

It's how much the pipe holds at the moment. Gas can be pressed together a lot, so a change of pressure stores or releases much gas. For oil the effect is small, but you still need it in the balance.

</details>

**5. A ship used 50 hours, the contract allows 36, and 2 hours don't count. The rate is 48,000 credits a day. How much demurrage?**

<details><summary>Answer</summary>

50 − 2 = 48 hours count. 48 − 36 = 12 hours are too long. 12 ÷ 24 × 48,000 = 24,000 credits.

</details>

## Key takeaways

- Two meters never agree exactly. Compare the difference with **what the meters can know**.
- Convert first: same period, same reference temperature, and the change inside the line.
- A ticket is evidence. Keep inputs, factors, sources and all versions.
- **A fallback value is not a measurement.** Its flag must travel with it.
- The running total shows drifts that single days hide.
- Software helps to explain a leak alarm. People decide, and they may stop the line.

## What next?

- Next chapter: [Refining, blending and trading](#og-refining), where the barrels from Pelican become fuel
- How volumes are shared between wells and partners: [Production and allocation](#og-production)
- The same idea with money: [double-entry and immutable ledgers](#fin-ledger)

Questions for your own team:

- Which of our input values can be a fallback or a manual value, and does the receiver know it?
- Which of our totals do we compare only day by day, and never as a running total?

## Sources

- US Bureau of Land Management rule, [43 CFR 3174.11](https://www.law.cornell.edu/cfr/text/43/3174.11): proving of oil meters on federal leases, with runs that agree within 0.05%
- ASTM, [D1250 guide to the petroleum measurement tables](https://store.astm.org/d1250-08r13e01.html), version of 2013, a newer one exists: temperature and pressure correction, shared with the API measurement manual
- US federal rule, [49 CFR 195.444](https://www.law.cornell.edu/cfr/text/49/195.444): software-based leak detection must follow API RP 1130
- API, [API enhances pipeline safety with two updated standards](https://www.api.org/news-policy-and-issues/news/2022/04/28/api-enhances-pipeline-safety-with-two-updated-standards), 2022: RP 1130 and RP 1175
- US Energy Information Administration, [Liquefied natural gas](https://www.eia.gov/energyexplained/natural-gas/liquefied-natural-gas.php): temperature of LNG and the factor of about 600
- UK P&I Club, [Carefully to Carry, chapter 18](https://ukpandi.com/fileadmin/uploads/ukpandi/Documents/uk-p-i-club/carefully-to-carry/2023/UKPI_Carefully_to_Carry_2023_18.pdf), 2023: the shore figure on the bill of lading, protest, and the ship's experience factor
- Oil & Gas Journal, [Vessel experience factor issues clarified](https://ogj.com/pipelines-transportation/tankers/article/17214379/vessel-experience-factor-issues-clarified): how the factor is calculated, with at least five voyages
- All volumes, rates and factors of Banyan are numbers of the story.
