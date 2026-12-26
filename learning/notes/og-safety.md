---
title: Ch 6 · Process safety and permits
track: Oil and Gas Domain
date: 2026-12-24
summary: How oil and gas plants keep big accidents away. Hazards, barriers, HAZOP and LOPA in simple words, permits, isolation and shift handover, and what software may and may never do in safety work.
---

Look up at the ceiling. Is there a smoke alarm? When did somebody last press its test button? A protection can hang there for years, look fine and do nothing. After this page, you can explain how a plant stacks its protections, tests them and opens a pipe safely. You also know which decisions your software must leave to a person.

## Learning objectives

After reading this page, you'll be able to:

- Tell personal safety and process safety apart
- Explain hazards and barriers with a bow-tie
- Calculate a small LOPA and say what a SIL is
- Describe the life of a work permit, with isolation, gas test and handover
- Decide what software may do in safety, and what it may never do
- Design an electronic permit system that also works when it is down

## In short

**Personal safety** is about falls, cuts and cars. **Process safety** is about keeping dangerous material and pressure under control. A site can have no injuries for years and still be close to a very big accident. So the two need different numbers.

No single protection is perfect. So plants use several barriers, and check them. A **permit to work** is one of these barriers: a written agreement about one job, at one place, for a limited time. **The permit doesn't make a job safe. The people, the isolation and the checks do. The permit makes sure that they talk to each other.**

## The story

Lagoon gas plant, twenty to seven in the morning. The night shift is tired, the day shift is loud, and everybody needs a permit. Linda, head of process safety, has brought Arjun and Rohan. "You want to replace our paper," says Linda. "So first look at how it works."

On the wall hang 46 permits in plastic pockets. The permit officer signs one after the other.

Permit 3107: *Replace the gasket on the 10-inch gas line, north of the dryer.* Two mechanics, all day. The line is empty. Valve V-31 is closed and keeps the gas away.

Permit 3112: *Test the movement of valve V-31.* One instrument technician, from one o'clock.

Rohan reads slowly, because everything is new. "Excuse me," says Rohan. "Is this V-31 the same V-31?"

The permit officer looks up. Then at the first pocket. Then at the second one.

It becomes very quiet.

At one o'clock, one person would open the valve. And behind this valve, two people would sit in front of an open pipe.

Linda takes both papers from the wall. "Nobody did anything wrong here," says Linda. "Look. Both are complete. Both have a risk assessment. Both have good signatures."

"Then how did it happen?" asks Arjun.

"One says *north of the dryer*. The other one says *V-31*. One was planned by the mechanics, one by the instrument team. And the pockets are sorted by number."

Rohan is pale. "And if nobody had read them?"

"There is still the lock on the valve," says Linda. "I'd like to look at that lock now." (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Hazard | Something that can do harm, for example gas under pressure |
| Barrier | Anything that stops the harm or makes it smaller |
| Loss of containment | The material gets out of the pipe or tank |
| HAZOP | A team study: what if flow, pressure or level is not as planned? |
| LOPA | A simple sum: are there enough independent protections? |
| SIS | Safety instrumented system: separate sensors, logic and valves that bring the plant to a safe state |
| SIL | Safety integrity level: how reliable one such safety function must be |
| Permit to work | Written permission for one job, with conditions and a time limit |
| Isolation | Cutting off all energy: pressure, electricity, movement |
| Gas test | Measuring oxygen, flammable and toxic gas before and during work |
| SIMOPS | Simultaneous operations: jobs at the same time that can influence each other |
| Management of change (MOC) | A check before you change equipment, limits or procedures |
| Near miss | Something went wrong, but nobody was hurt this time |

## Two kinds of safety

Think of a restaurant kitchen. A cook can cut a finger. That happens often, and it hurts one person. A gas leak in the kitchen is rare, and it can destroy the house. Plasters don't help against gas leaks. (In a kitchen, one person sees everything. In a plant, no one does. There the comparison stops.)

Read the last row first. It says why one number can't cover both.

| | Personal safety | Process safety |
|---|---|---|
| Typical event | Fall, cut, car accident | Leak, fire, explosion |
| How often | Often, small | Rare, very big |
| Protection | Helmet, gloves, good behaviour | Good design, relief valves, maintenance, procedures |
| Number that people show | Days without an injury | Leaks, overdue safety tests, bypassed protections |

"400 days without an injury" says almost nothing about the next leak. The standard API RP 754 therefore sorts process safety numbers into **four tiers**. Tier 1 and 2 count real leaks, bigger and smaller ones. Tier 3 counts moments when a barrier was needed or failed. Tier 4 looks at the daily work, for example overdue tests. Tiers 3 and 4 warn you before something happens.

### Barriers and the bow-tie

A **bow-tie** is a drawing with the bad moment in the middle. Usually the causes are on the left and the results on the right. Here, the causes are at the top. Barriers stand before and after the bad moment.

```mermaid
flowchart TB
  A["Cause<br/>pressure control valve fails"] --> B["Barriers before<br/>pressure trip, relief valve"]
  C["Cause<br/>corrosion"] --> D["Barriers before<br/>coating, thickness checks"]
  E["Cause<br/>pipe opened under pressure"] --> F["Barriers before<br/>isolation, permit, test for zero pressure"]
  B --> G["Gas gets out of the pipe"]
  D --> G
  F --> G
  G --> H["Barriers after<br/>gas detection, emergency stop, no ignition"]
  H --> I["Result<br/>small leak, plant stops"]
  G --> J["Barriers after<br/>fire water, distance, escape routes"]
  J --> K["Result<br/>fire with less harm"]
```

- Barriers before the event make it less likely. Barriers after it make it smaller. You need both kinds, because the first kind fails one day.
- A barrier can be a thing (a relief valve), a system (a trip) or a person with a procedure (a permit). Only the last kind gets tired at five in the morning.

In the **Swiss cheese model**, each barrier is a slice of cheese with holes. A hole is a broken sensor, a tired person or an overdue test. One hole is no accident. The accident comes when the holes in all slices stand in one line.

So find the holes early. And don't let one cause make holes in several slices. For example, one box of wrong seals can weaken three valves on the same day.

## HAZOP, LOPA and SIL in simple words

### HAZOP: ask the same questions everywhere

In a **HAZOP** (hazard and operability study), a team goes through the drawings, piece by piece. Rohan may listen for a morning. "What if nothing flows?" asks the leader. "What if too much flows? What if it flows backwards?"

"Those are questions of a child," whispers Rohan.

"Yes," says Linda. "The engineer drew how it should work. Somebody must ask how it can go wrong."

Each question is a **guide word** plus a value:

| Guide word + value | The question | Possible cause | Protection today |
|---|---|---|---|
| No + flow | What if nothing flows? | Pump stops, valve closed | Low-flow alarm |
| More + pressure | What if pressure rises? | Control valve fails closed | Relief valve, trip |
| Less + temperature | What if it gets too cold? | Fast pressure drop | Special steel, heating |
| Reverse + flow | What if it flows back? | Pump stops, check valve leaks | Second check valve |

The result is a list with causes, results, protections and **recommendations**. Each recommendation needs an owner and a date. For your software, this list is a present: it says which tags matter for safety, and why. But often it's only a PDF.

### LOPA: count only what is independent

**LOPA** (layers of protection analysis) takes one bad scenario from the HAZOP and asks: do we have enough protection? You multiply how often the cause happens by the chance that each protection fails.

The values here are invented and round. A separator is a vessel that divides gas and liquid. Its pressure control valve fails closed, and the pressure rises.

| Step | Value | Why |
|---|---|---|
| The cause: control loop fails | 0.1 per year | Once in 10 years |
| Relief valve fails to open | 0.01 | One time in 100 |
| Alarm, and the operator reacts | not counted | The alarm uses the same sensor as the control loop |
| Result with today's protection | 0.1 × 0.01 = 0.001 per year | Once in 1,000 years |
| Target of the company | 0.00002 per year | Once in 50,000 years |
| Missing factor | 0.001 ÷ 0.00002 = **50** | We need one more protection |

"Why isn't the alarm counted?" asks Rohan. "The operator hears it and does something. That's a protection."

"Which sensor makes it ring?" asks Linda.

Rohan follows the line on the drawing. "The same one that controls the valve. Oh. If that sensor is broken, the control is wrong **and** the alarm is silent."

One cause removes both. If a team counts the alarm with 0.1, the missing factor becomes 5, and the plant looks much better than it is.

So the team adds a **safety instrumented function**: its own sensors, its own logic, its own valve that closes. It must work at least 49 times out of 50. So its **probability of failure on demand** (PFD) may be 1 ÷ 50 = 0.02 at most.

This is where **SIL** comes in, with the standard IEC 61511 for process plants. These are the common bands for functions that are rarely needed. Each level is ten times stronger than the one before.

| Level | Risk becomes smaller by a factor of | PFD |
|---|---|---|
| SIL 1 | 10 to 100 | 0.1 to 0.01 |
| SIL 2 | 100 to 1,000 | 0.01 to 0.001 |
| SIL 3 | 1,000 to 10,000 | 0.001 to 0.0001 |

Arjun finds the 50 in the first row and writes "SIL 1" on the order.

"Then you may get a function with a factor of 10," says Linda. "That's SIL 1 too. Write both: SIL 1, with a factor of at least 50."

**A SIL is a promise about the whole life, not a label on a box.** Take a simple function with 0.02 hidden dangerous failures a year. A common approximation is: PFD ≈ failure rate × test interval ÷ 2.

- Test every year: 0.02 × 1 ÷ 2 = 0.01. Good.
- Test every 2 years: 0.02 × 2 ÷ 2 = 0.02. Just enough.
- Test every 3 years: 0.02 × 3 ÷ 2 = **0.03**. The promise is broken, and nothing on the screen changed.

It's the smoke alarm from the top of this page. An overdue safety test isn't a small delay, it's a hole in a barrier. A dashboard of overdue tests is one of the best safety tools you can build.

> **Mini-challenge:** a team wants to add a second alarm on the same pressure sensor, with a louder sound. How much better does this make the LOPA?

<details><summary>Answer</summary>

Not at all. The alarm still depends on the sensor that can cause the problem. A new alarm needs its own sensor, a person with enough time, and a clear action.

</details>

> **Limit:** these sums are for learning. Real studies need trained people, checked data and rules for human errors. Never publish a SIL from a spreadsheet that a software team made.

## Permits, isolation and handover

### The life of a permit

A plant needs permits for non-routine and dangerous work. Common types are hot work (sparks or flames), opening a pipe, electrical work, confined space (inside a tank), digging and heavy lifting. Follow one permit, and remember the state "Suspended".

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Assessed: hazards and controls written
  Assessed --> Approved: area owner agrees
  Approved --> Live: isolation proved, gas tested, site visited
  Live --> Suspended: end of shift, alarm or changed conditions
  Suspended --> Live: checks done again
  Live --> WorkFinished: worker reports
  WorkFinished --> Closed: issuer checked the place
  Approved --> Cancelled
  Closed --> [*]
  Cancelled --> [*]
```

- **Approved is not live.** Between them, a person goes to the place, checks the isolation and tests the gas.
- **Suspended is not closed.** The pipe can still be open. This difference is a matter of life, as you'll see below.
- "Work finished" is the word of the worker. "Closed" is the check by the issuer: tools gone, covers back, plant safe.

Three roles are common. The **permit holder** does the work and knows the conditions. The **issuer** gives and takes back the permit. The **area owner** knows what else happens at this place. On a small site, issuer and area owner can be one person. But nobody may issue a permit to themselves.

### Isolation: cut off all energy

**Isolation** means that no energy can reach the place of work: no pressure, no electricity, no moving part. The usual steps are:

1. Find all energy sources, on the drawing and on site.
2. Shut them off, and empty or release what is stored.
3. **Lock** each point and hang a tag with the name on it.
4. **Prove it.** Try to start the motor. Check that the pressure is zero.
5. Only then make the permit live.
6. Remove the isolation in a controlled way, when *all* permits on it are closed.

"The valve is closed and locked," says Rohan. "So it's safe."

"The handle says that it's closed," says Linda. "What does the pipe say?"

Valves leak, and valves move. So for pressure there are three levels, from weak to strong.

| Isolation | Protection |
|---|---|
| One closed and locked valve | Weak. Only for small risks, if the rules allow it |
| Double block and bleed: two closed valves, with a drain or vent between them | Better. At the drain, you can check if the first valve leaks |
| A blind plate in the pipe, or a piece of pipe removed | Strong. Called positive isolation. To install it, you open the pipe, so this job needs a safe isolation too |

And then there's the trap from our story. **A valve with a motor or air drive has two ways to move:** the hand wheel and the drive. A lock on the hand wheel doesn't stop a signal from the control room.

Cutting the power isn't enough by itself: some valves have a spring that moves them when the air is gone. So a competent person decides how to disconnect the drive and hold the valve. Then the team proves the isolation again.

### Gas test

Before work at a dangerous place, a trained person measures the air. In the US rule for confined spaces, the order is: **first oxygen, then flammable gas, then toxic gas.** Oxygen comes first because many sensors for flammable gas need oxygen to work well.

Flammable gas is measured in percent of the **lower explosive limit** (LEL), the smallest share of gas in the air that can burn. For methane, this is about 5% of the air. If the meter shows 8% LEL, then 8% of 5% = **0.4%** of the air is methane. So "8%" on this meter isn't 8% gas. Label the unit on each screen.

A gas test is a photo, not a film. It's true for one place and one moment. For example, a clean test at eight says nothing about eleven, when somebody has opened a drain nearby. So a permit says when to test again.

### Jobs that disturb each other

**Simultaneous operations** are jobs that are safe alone and dangerous together. A welder on the upper deck and an opened pipe on the lower deck. A crane that lifts over a running pipe. Many sites use a simple table: which two kinds of work are never allowed near each other, which need a check, and which are fine.

"Near" is the difficult word. It can mean the same pipe, the same room, below, downwind, or on the same drain system. So a map alone isn't enough.

### Management of change

If somebody replaces a part by the same kind of part, it's a repair. Everything else is a **change**: another material, a higher limit, a new alarm value, a temporary hose "only until Friday". Management of change asks before: what can this do to safety, who must know, which drawings change, and when does a temporary change end?

Software changes count too. A new alarm limit can remove a barrier as well as a wrong valve can.

### What Piper Alpha taught

On 6 July 1988, the oil platform Piper Alpha in the North Sea was destroyed by explosions and fire. **167 people died.** The public inquiry led by Lord Cullen made 106 recommendations, and they changed the offshore industry.

Read what happened with the permits as if you had the night shift. What do you know, and what don't you know?

- One of two pumps was out of service for maintenance. A separate job had removed its **safety valve**. A blind flange (a metal plate) closed the opening, and it wasn't leak-tight.
- The safety valve wasn't back at the end of the day shift. There were separate permits, and suspended permits lay in another office, sorted by trade.
- The night shift knew that the pump was in maintenance. They **didn't know that the safety valve was missing**.
- In the evening, the other pump stopped. The team started the first one, and gas came out at the flange.

Other things made it far worse. The fire walls weren't built for explosions, and the fire pumps were set to manual. The inquiry looked at the whole system, not only at one shift.

For your design, four lessons stay:

1. Permits on the same equipment must **find each other**, across trades.
2. A suspended permit must be as visible as a live one, **in the control room**.
3. The handover between shifts must show open work, isolations and missing protections, and both sides must talk.
4. A paper that is filled correctly can still be blind.

> **Mini-challenge:** your system shows all *live* permits on the control room screen. Using the story above, what is missing?

<details><summary>Answer</summary>

Suspended permits. The equipment can still be open, without a safety valve or isolated. The screen should show each permit that isn't closed, plus isolations and bypassed protections, by equipment and not by trade.

</details>

## Alarms that a person can still answer

A control system can raise an alarm for almost anything, and adding one costs nearly nothing. After some years, the screen flashes all day. Then the one alarm that matters looks like all the others.

An everyday example: a car that beeps for an open door, a low washer bottle and failing brakes with the same sound. Soon the driver stops listening.

In this industry, an **alarm** has a narrow meaning: it tells an operator that something is wrong and that a response is needed in time. If nobody has to do anything, it is an event, not an alarm. The standard IEC 62682 (and ISA-18.2 in the US) describes how to manage alarms over their whole life.

The work goes in a loop:

1. **Write the rules** (the alarm philosophy): what may be an alarm, and what the priorities mean.
2. **Rationalise** each alarm: cause, result if ignored, operator's action, time to act and priority.
3. **Measure** real life: how many per hour, which ones repeat, which stay on for days.
4. **Fix the worst ones** first, and use management of change for every new limit.
5. **Control shelving.** Shelving hides an alarm for a while. It needs a reason, an end time and a visible list.

This table shows one row of the alarm list, with numbers for illustration.

| Field | Example |
|---|---|
| Tag and alarm | One tag, "level high" |
| Operator's action | The step that the plant's own procedure names |
| Time to act | 10 minutes |
| Priority | High |

A small query often finds the problem. Say a week has 7,000 alarms and 10 tags cause 4,200 of them. That is 60%. Fixing ten things helps more than a new screen.

Your software may collect and count alarms and show the worst ones. It must not change a limit, silence or shelve an alarm on its own. Don't add your warnings to the operator's alarm list without the site's alarm process.

The mistake people make is to see every new idea as one more alarm. A predictive model that "warns early" often belongs in a work list for the day team.

## The data behind it

A permit is a small document. The value is in its links. The right column holds what a first design often forgets.

| Entity | Holds | Important detail |
|---|---|---|
| Permit | Job, type, state, time window, holder, issuer | The state history is never overwritten |
| Work place | Links to tags, lines and areas | Pick from a list. Free text only as an extra |
| Isolation | Points, method, locks, proof | One isolation can protect several permits |
| Isolation point | Tag, needed position, all ways to move it | Hand wheel, motor, air, control signal |
| Gas test | Value, unit, place, time, device, tester | Device calibration date |
| Handover | Shift, open permits, isolations, bypasses | Both people confirm |
| Inhibit or bypass | Which protection is off, why, until when | Always visible until removed |

Typical traps in this data:

- **Names.** "The 10-inch line north of the dryer" and "line L-214" are the same pipe. Without a tag list, no software can find the conflict. The list of tags comes from [the project](#og-projects) and must be kept alive.
- **Time.** A conflict isn't only "same hour". A suspended job has no active hours, but the pipe is open.
- **Effect.** Two permits on one valve are often fine. They clash when one needs it closed and the other one moves it.

This query compares what each job *needs* with what another job *does*.

```sql
SELECT a.id AS permit, b.id AS other_permit, x.point_id,
       x.effect AS first_needs, y.effect AS other_does
FROM permit a
JOIN permit_point x ON x.permit_id = a.id
JOIN permit_point y ON y.point_id = x.point_id
JOIN permit b ON b.id = y.permit_id
WHERE a.id <> b.id
  AND x.effect = 'needs closed'
  AND y.effect <> 'needs closed'
  AND a.status NOT IN ('closed', 'cancelled')
  AND b.status NOT IN ('closed', 'cancelled')
  AND ('suspended' IN (a.status, b.status)
       OR (a.starts < b.ends AND b.starts < a.ends));
```

For the story, it returns one row: 3107, 3112, V-31, "needs closed", "moves". A suspended permit is always checked, without looking at the clock.

## Build it

### What software may do, and what it may never do

Agree on this list with the safety team before you draw the first screen.

| Software may | Software may never |
|---|---|
| Show permits, isolations and bypasses together | Make a permit live by itself |
| Warn about possible conflicts | Close a conflict because "it was fine last time" |
| Demand fields, people and times | Say that a place is free of gas because of a fixed sensor nearby |
| Block a step when a rule is broken | Remove an isolation, or tell a person that a lock is not needed |
| Suggest hazards from old jobs | Replace the visit to the work place |
| Keep the full history | Hide or delete an entry |

The same border holds for AI. A model can say: "In five old jobs like this one, trapped liquid was a problem. Did you think of it?" But a model that writes the complete risk assessment is dangerous in a quiet way: people start clicking "accept". So let people write first, and show suggestions second.

### The architecture

Arjun draws the new system on the wall. Linda looks at it for a while. "And if it stops at ten in the morning?"

"Then we start it again," says Arjun. "That takes some minutes."

"In these minutes, my people stand at an open pipe. What do they read?"

Arjun takes the pen again and adds the last box.

```mermaid
flowchart TB
  M["Maintenance system<br/>planned jobs"] --> P["Permit service<br/>.NET, states and rules"]
  T["Tag register<br/>equipment, lines, areas"] --> P
  C["Completions system<br/>who has control"] --> P
  P --> K["Conflict check<br/>same point, same area, same time"]
  K --> P
  P --> W["Control room board<br/>all permits that are not closed"]
  P --> F["Field tablet<br/>checks, gas test, photos"]
  P --> D["SQL database and audit log"]
  D --> S["Snapshot for emergencies<br/>printed or on a local screen"]
```

- **It runs near the site.** The permit system must work when the link to the cloud is down. One option is a local server or cluster at the plant, with a copy to Azure for reports.
- **It isn't connected to the control system for writing.** It may read a valve position as a hint. It never moves anything. See [control systems](#og-ot).
- **It has a paper way.** After each change, the system saves the snapshot of open permits and isolations, with the time on it. If it stops, no new permits start until the paper process is running. Live jobs stop or continue by a rule that Linda wrote before.
- **Alternative:** a ready permit product is often the better choice, because safety people know them. Then your work is the tags, the links and the board.

### Rules that return reasons

This C# method protects step 6 of the isolation. It says why an isolation must stay.

```csharp
public static IReadOnlyList<string> ReasonsToKeep(
    Isolation isolation, IEnumerable<Permit> permits) =>
    permits
        .Where(p => p.IsolationIds.Contains(isolation.Id))
        .Where(p => p.Status is not (PermitStatus.Closed or PermitStatus.Cancelled))
        .Select(p => $"{p.Id} is {p.Status}, holder: {p.Holder}")
        .ToList();
```

- The check uses "not closed" and not "live". So a suspended permit also keeps the isolation.
- An empty list doesn't remove anything. A person still goes to the valve.

### Warnings that people still read

If a system warns all the time, people click without reading. So measure how many warnings are right, and how many real conflicts you find. Alarm floods are a problem in software operations too, as in [the alarm that rang four thousand times](#lock-c10).

**What to log and test.** Log each state change with person, role, place and time, and each warning with the reason why it was accepted. Test with real old permits, and with Linda's worst cases: a suspended job, a valve with two ways to move, two names for one pipe, a shift change in the middle of a job. Run paper and tablet side by side at first. And train the *permit process*, not only the buttons. HSE in the UK gives the same advice.

## A worked example

Back to that morning. The first five minutes have nothing to do with software.

**Minute 0 to 5.** Linda holds both permits. 3112 gets cancelled. 3107 isn't live yet, and it stays like this until the isolation is checked.

**Minute 20.** Linda, Rohan and the area owner stand at V-31. There is a lock. It's on the **hand wheel**. The valve also has an air drive, and the air is connected. The instrument technician would have moved the valve from a small box, two metres away from the lock.

So three slices of cheese had a hole: the permit office, the isolation plan and the lock. The only thing that worked was a junior who read slowly.

**The same day.** The mechanics get a better isolation. First, the air to the drive is disconnected, the valve is locked in the closed position, and the team proves zero pressure. Only then does a blind plate go into the pipe. They start at eleven, four hours later than planned. John, the operations director, asks if four hours were necessary. Linda says: "Come and stand in front of the open pipe." John doesn't ask again.

**Three months later.** NeemTree and Banyan start the new system at Lagoon, first as a second pair of eyes next to the paper. In the first month there are 1,240 permits. The rules give 96 warnings. Linda's team looks at each one: 22 are real.

22 ÷ 96 = **23%** of the warnings are right. The officers say, politely, that this is too much noise. So Arjun's team tries two new versions on the same month.

| Version | Warnings | Real ones found | Share that is right | Missed |
|---|---|---|---|---|
| First rules | 96 | 22 of 22 | 23% | 0 |
| Strict filter | 41 | 21 of 22 | 51% | 1 |
| Better data: effect on the valve added | 58 | 22 of 22 | 38% | 0 |

The strict filter has the nicest number. Linda says no. "You removed 55 warnings, and one of them was real. Which of my people is that one?" They take the third version.

**Then they check the silence.** Linda takes 200 permits without a warning and reads them by hand. Two had a conflict that the system didn't see. In both cases, the line had no link to its valves in the tag register. So better rules wouldn't have helped. Better data did.

**What Linda still worries about.** About one permit in eight still uses free text for the place. The system doesn't know the wind, and it knows "below" only for two buildings. But one sentence worries Linda more. After half a year, an officer told Rohan: "I don't read the papers anymore. The system would tell me." So Linda now takes ten permits each week, hides the warnings and lets the officers search by themselves.

## What goes wrong

Look at the middle column: most of it looks harmless, or even good.

| Mistake | What you see | What to do |
|---|---|---|
| "Days without injury" as the only safety number | Everybody is proud, safety tests are overdue | Add leaks, overdue tests and bypasses |
| Permits sorted by trade or number | Conflicts found by luck | Sort and search by equipment and place |
| Isolation of a driven valve only at the hand wheel | The lock is on, and the valve can still move | List all ways to move each point |
| Suspended permits invisible | The next shift believes that the work is finished | Same board, same size, for all that isn't closed |
| Alarm counted as independent in the LOPA | The risk looks 10 times smaller | Check sensor, logic and power of each layer |
| Electronic permits copied from yesterday | Perfect forms, old hazards | Copy the job, never the risk answers and the gas test |
| Too many warnings | Clicked away in a second | Measure right and missed ones, improve the data first |
| Near misses punished | No reports, and a proud chart | Thank the person, fix the cause, tell what changed |

## Say it in an interview

**1. "What is the difference between personal and process safety?"**

> "Personal safety is about one person and a common risk, for example a fall. Process safety is about keeping pressure and dangerous material inside the equipment. Those events are rare, but very big. One number can't show both. A plant can have no injuries for a year while its safety valves are overdue for testing. So I ask for other numbers too: leaks, tests that are late, protections that are bypassed, and near misses. For an architect that means: connect the maintenance data with the safety function that it protects."

Put your own example here: a green number that hid a real risk in your system.

**2. "How would you design an electronic permit-to-work system?"**

> "I start with the process and the safety team, not with the screen. The core is the link between permits, equipment, isolations and time. So I need a clean tag list. The system has clear states, and approved isn't the same as live, because a person must check the place first. It shows everything that isn't closed, also suspended jobs. It finds conflicts and gives reasons, but a person decides. It must run locally if the network fails, and there's a paper way. In the first months, I measure right warnings and missed ones."

Put your own example here: an approval system where a wrong step had consequences.

**3. "Would you use AI in safety work?"**

> "Yes, in a supporting role. AI is good at reading thousands of old reports and finding similar jobs. So it can ask the team a question that they forgot. It can also find two reports about the same weak point. But it doesn't approve, it doesn't say that a place is safe, and it doesn't remove a protection. If the text comes ready, people stop thinking. So the team writes first, and the tool adds later. And we test regularly if people still find problems without it."

Put your own example here: an AI feature where you decided that a person must act.

## Check your understanding

**1. A control loop fails once in 5 years. A relief valve fails one time in 100. How often does the bad event happen, and which factor is missing for a target of once in 5,000 years?**

<details><summary>Answer</summary>

0.2 × 0.01 = 0.002 per year, so once in 500 years. The target is 0.0002. The missing factor is 10.

</details>

**2. Why isn't "SIL 1" enough as a requirement?**

<details><summary>Answer</summary>

SIL 1 covers factors from 10 to 100. In the example, the plant needs a factor of 50. So write the level and the needed factor. And say how often the function must be tested, because the factor falls when tests are late.

</details>

**3. Three permits use the same isolation. Two are closed, one is suspended. May the lock be removed?**

<details><summary>Answer</summary>

No. Suspended means that the work isn't finished. The isolation stays until all three are closed, and then a person removes it in a controlled way.

</details>

**4. What did the night shift on Piper Alpha not know?**

<details><summary>Answer</summary>

That the safety valve of the pump was removed. They knew about the maintenance of the pump. But the job on the valve had its own permit, and this information didn't reach them.

</details>

**5. Your filter makes warnings right in 51% of cases and misses one real conflict in 22. Is it better than 38% with none missed?**

<details><summary>Answer</summary>

Not for this job. A missed conflict can hurt people, and an extra warning costs a minute. For a shopping website, the answer could be different. The cost of each kind of mistake decides.

</details>

## Key takeaways

- **Personal safety and process safety** are two things and need different numbers.
- Barriers only count when they're **independent** and tested in time.
- A permit is an agreement between people. **Approved isn't live, and suspended isn't closed.**
- Isolation means all energy and all ways to move. Then you prove that it's zero.
- Software finds links, shows what is open and keeps the history. **A person decides and goes to the place.**
- In safety, look for what your system missed, not only for what it found.

## What next?

The sensors, trips and valves of this page need a system behind them: [control systems, sensors and OT security](#og-ot).

Also useful:

- [Completions, commissioning and handover](#og-completions): when control moves from one team to the next
- [Calm incident command](#sre-incident-command): roles and handover when something goes wrong in software
- [The seven gates](#aic-c10): checks around an AI agent before it may act

Questions for your own team:

- Which open item in our system is invisible, because its state is "on hold"?
- Which two of our protections depend on the same server, sensor or person?

## Sources

- Health and Safety Executive, UK, [Permit to work systems, human factors](https://www.hse.gov.uk/humanfactors/topics/ptw.htm), read in December 2026: links between permits, handover, change from paper to electronic
- Health and Safety Executive, UK, [HSG250, guidance on permit-to-work systems](https://www.hse.gov.uk/pubns/books/hsg250.htm), 2005: roles, types and parts of a permit system, and no permits to oneself
- Health and Safety Executive, UK, [HSG253, the safe isolation of plant and equipment](https://www.hse.gov.uk/pubns/books/hsg253.htm), 2006: levels of isolation, and valves with a remote drive
- SPE Journal of Petroleum Technology, [Process safety thirty years after Piper Alpha](https://jpt.spe.org/process-safety-thirty-years-after-piper-alpha-disaster), 2018: 167 people died, permits, handover, 106 recommendations
- Engineers Ireland, [Piper Alpha: what have we learned?](https://www.engineersireland.ie/Engineers-Journal/Chemical/piper-alpha-what-have-we-learned), read in December 2026: suspended permits in another office, sorted by trade, and fire pumps on manual
- OSHA, [1910.146, confined spaces](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.146): the order of the gas test
- Center for Chemical Process Safety (AIChE), [Process safety metrics, version 3.2](https://www.aiche.org/sites/default/files/docs/pages/ccps_process_safety_metrics_-_v3.2.pdf): the four tiers of API RP 754
- Pepperl+Fuchs, [Safety integrity level manual](https://files.pepperl-fuchs.com/webcat/navi/productInfo/doct/tdoct2144b_eng.pdf): the bands for PFD and risk reduction
- IEC, [IEC 62682:2022, management of alarm systems for the process industries](https://webstore.iec.ch/en/publication/65543), read on 25 December 2026: scope and edition 2.0
- The case at Lagoon, the frequencies and the targets are numbers of the story. Use the rules of your own site and country.
