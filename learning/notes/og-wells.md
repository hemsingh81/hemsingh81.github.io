---
title: Ch 2 · Wells and drilling data
track: Oil and Gas Domain
date: 2026-12-24
summary: How a well is found, drilled and made safe, what drilling data means, why two depths for the same hole can both be right, and how to build a real-time feed from a rig with a weak link.
---

One hole, two documents. The first says that it's 3,100 metres deep. The second says 3,068. Both are right, and a crew that mixes them up can stop too late. After this page, you can say what a depth needs to be complete, and you can design a feed from a rig that people can trust.

## Learning objectives

After reading this page, you'll be able to:

- Explain how companies find oil, and what seismic data and logs can and can't show
- Describe how a well is drilled, with mud, casing, cement and a blowout preventer
- Explain the rule of two well barriers in simple words
- Read a daily drilling report and calculate non-productive time
- Convert depths between reference points, and find a wrong depth
- Design a real-time feed from a rig that survives a broken link

## In short

A well is drilled in steps. Each step makes a hole, protects it with a steel pipe and cement, and then goes deeper with a smaller bit. During all this time, at least two **barriers** should stand between the high pressure below and the people above.

Drilling creates two kinds of data. The **real-time stream** comes every second or every few seconds from sensors. The **daily drilling report** is written by people and explains what happened. They often disagree, because they use a different reference point, a different time or a different correction. So your system must store **value, unit, reference point, time and source** together.

## The story

Banyan drills a new appraisal well next to the Heron field. It's called HN-1. A **jack-up** rig does the work: a platform with legs that stand on the sea floor. The well is vertical.

It's 06:15. Emma, the drilling engineer, reads the daily drilling report. "Depth at 06:00: 2,940 metres." Then Emma looks at NeemTree's new real-time page. It says 2,914.

"Arjun, your page is wrong. By 26 metres."

"Or the report is wrong," says Rohan, and is sorry one second later.

"The people who wrote the report have counted each pipe that went into the hole," says Emma. "We want to stop at 2,960 and set steel pipe there. Below that comes a sand with high pressure. According to your page, I've got 46 metres left. According to the report, I've got 20."

At the speed of this morning, 20 metres are less than two hours.

"I can add 26 to every value," says Rohan. "It takes five minutes."

"Do you know why it's 26?" asks Kavita.

"No."

"Then you don't know if it's still 26 at eight o'clock."

Emma closes the page. "Until you know, I use the report. And please write on your screen that nobody should use it."

Arjun writes the sentence on the page. It's the hardest line of text in the whole project. (Numbers of the story.)

## Words you need

"They're tripping until noon," says Emma after a call with the rig. Rohan asks where the trip goes. "Out of the hole," says Emma, "and back in." So here are the words first.

| Word | Simple meaning |
|---|---|
| Rig | The machine that drills, on land, on legs in the sea, or floating |
| Bit | The tool at the bottom that breaks the rock |
| Drill string | All pipes and tools from the rig down to the bit |
| Mud | The heavy fluid that is pumped down the pipe and comes back outside it |
| Casing | Steel pipe that stays in the hole and protects it |
| Casing shoe | The lower end of a casing |
| Blowout preventer (BOP) | A set of very strong valves on top of the well |
| Kick | Fluid from the rock enters the well without a plan |
| Measured depth (MD) | Length along the hole from a reference point |
| True vertical depth (TVD) | Straight depth downwards from a reference point |
| Rate of penetration (ROP) | Drilling speed, for example 12 metres an hour |
| Tripping | Pulling the drill string out, or running it back in |
| NPT | Non-productive time: hours that were lost because of a problem |
| WITSML | An open standard for exchanging well and drilling data |

## Find the place before you drill

Nobody can see oil from above. So the first step is to reduce the uncertainty. The sources below go from cheap and broad to expensive and exact. Read the last column first: each source is silent about something.

| Source | How it works | What it tells you | What it can't tell you |
|---|---|---|---|
| Seismic survey | Sound goes into the ground, sensors record the echoes | Shapes and layers over a large area | If there really is oil |
| Exploration well | A hole into the best place | Real rock, real fluid, at one point | What is 2 kilometres away |
| Logs | Tools in the hole measure electricity, density, natural radiation and more | Rock type, holes in the rock, oil or water | How well it flows over years |
| Core | A real piece of rock is brought up | Exact measurements in the lab | More than a few metres |
| Well test | The well flows for hours or days | Pressure and flow | The whole future |

A **seismic survey** is similar to an ultrasound picture in a hospital. You send sound, you receive echoes, and a computer makes a picture. The comparison stops at the quality. The echo arrives as a *time*. To get a depth, you need the speed of sound in each layer, and that speed is only partly known.

This is the first depth problem of the page. A geologist says "the sand starts at about 2,975 metres, plus or minus 15". The plus or minus is a part of the number. If your database has only one field for depth, you've already lost information.

A discovery then needs **appraisal wells** such as HN-1. They answer the question: is it large enough to build something?

## How a well is drilled

A well isn't one long hole of the same width. It's more like a telescope: wide at the top, narrow at the bottom. The cycle below repeats three to five times in many wells.

1. **Drill.** The bit turns and cuts rock. Mud goes down through the pipe and comes back outside it.
2. **Clean.** The returning mud carries small pieces of rock, called **cuttings**. The geologist looks at them.
3. **Pull out.** At a planned depth, the crew pulls out the drill string.
4. **Run casing.** The crew lowers steel pipe into the hole.
5. **Cement.** Cement is pumped down inside the casing and up outside it. It closes the space between steel and rock.
6. **Test.** A pressure test shows if the steel holds.
7. **Go on** with a smaller bit through the bottom of the casing. After a few metres of new rock, a second test often shows if the cement and the rock at the shoe can hold.

"Why do you stop at all?" asks Rohan. "The bit turns, and the rig costs money every hour."

"Because the next layer has a higher pressure," says Emma. "It needs heavier mud. But heavy mud can break the weaker rock above. So the upper part gets steel first, and then I can make the mud heavier."

"And if you notice it 20 metres too late?"

"Then I'm in the high pressure with the light mud."

The depth at which you stop is called the **casing point**. That's why 20 metres matter to Emma.

### Mud does four jobs

Mud cools the bit, carries the cuttings, gives data, and most of all presses against the rock. This is the sum that each drilling engineer knows:

> Pressure in bar = 0.0981 × mud density in kg per litre × true vertical depth in metres

For HN-1 at 2,940 metres, measured from the rig floor:

- Mud of 1.25 kg per litre: 0.0981 × 1.25 × 2,940 = **360.5 bar**
- Fluid in the rock, which here acts like a density of 1.15: 0.0981 × 1.15 × 2,940 = **331.7 bar**
- Difference: about **29 bar** in favour of the mud

If the mud is too light, fluid enters the well. That's a **kick**. If it's too heavy, the rock breaks and mud disappears into it. Between the two limits lies the **mud window**. In some wells, it's very small. For example, a layer needs 1.40 kg per litre and breaks at 1.46. Then a small mistake in the mixing tank is already too much.

### Two barriers at all times

A **well barrier** is a closed envelope of parts that stops uncontrolled flow. The Norwegian standard NORSOK D-010 is well known for its rule: as a rule, two independent and tested barriers. Many companies outside Norway use similar rules. The first, shallow part of a well is often drilled without a blowout preventer, so other protection is needed there.

While a well is drilled, the picture usually looks like this. Ask of each box: who can prove that it works today?

```mermaid
flowchart TB
  R["High pressure in the rock"] --> P["First barrier<br/>column of heavy mud"]
  P -->|"if it fails, a kick"| S["Second barrier<br/>rock at the shoe, cement, casing,<br/>wellhead, blowout preventer"]
  S -->|"if it fails too"| B["Blowout<br/>uncontrolled flow"]
  P -.-> M["Watch: mud density,<br/>mud level in the tanks"]
  S -.-> T["Test: pressure tests,<br/>valve function tests"]
```

- The first barrier works all the time. The second waits until it's needed.
- The barrier is the *whole* envelope. A perfect blowout preventer doesn't help if the cement below leaks.
- When one barrier is lost, the crew stops normal work and first restores two.

Rohan offers two green lights for the page, one for each barrier.

"What makes a light green?" asks Emma.

"Somebody clicks on it?"

"Then I know that somebody can click. Show me the test: the pressure, the time and the result."

So "tested" is a data word.

The **blowout preventer** stands on top of the well. Some of its parts close around the pipe, and some can cut the pipe and close the hole.

The best early sign of a kick is simple: more mud comes back than goes in, so the level in the tanks rises. For example, 2,000 litres a minute go down and 2,100 come back. The extra 100 may come from the rock.

Trained people watch this on the rig. Your dashboard in the office isn't a barrier. The public case of Deepwater Horizon in [nine cases](#og-cases) shows how much depends on reading a test correctly.

> **Mini-challenge:** somebody proposes that NeemTree's cloud page sends the kick alarm to the rig. What do you answer?

<details><summary>Answer</summary>

No. The alarm must work on the rig, close to the sensors, without a satellite link and without the cloud. Trained people must know it, test it and act on it. The cloud page may show the same data for support and learning, and it should say that it's no alarm.

</details>

## A day on the rig, in numbers

A rig costs almost the same each hour, whether it drills or waits. So the central question is: what did we do with the 24 hours? The **daily drilling report** answers it. Here is one for HN-1. Find the longest block in which the hole didn't get one metre deeper.

| From | To | Hours | Activity | Kind |
|---|---|---|---|---|
| 06:00 | 13:30 | 7.5 | Drill from 2,786 to 2,876 m | Productive |
| 13:30 | 15:00 | 1.5 | Circulate, clean the hole | Productive |
| 15:00 | 18:30 | 3.5 | Mud pump failed, wait and repair | NPT |
| 18:30 | 00:30 | 6.0 | Drill from 2,876 to 2,910 m, harder rock | Productive |
| 00:30 | 03:30 | 3.0 | Survey, circulate, change mud density | Productive |
| 03:30 | 06:00 | 2.5 | Drill from 2,910 to 2,940 m at 12 m an hour | Productive |

- The hours add up to 24. A good system checks this before it accepts the report.
- The report day goes from 06:00 to 06:00. Other companies use midnight. This is a trap when you add up a month.
- All depths are measured from the rig floor. The header of the report says it, the table doesn't. If somebody copies only the table, this information is gone.

"Sixteen hours of drilling," says Rohan. "So a third of the day is lost?"

"Three and a half hours are lost," says Emma. "That was the pump. The rest is work, even if the bit doesn't turn."

### Non-productive time

Those lost hours have a name. **Non-productive time (NPT)** is time that is lost because of a problem: a broken pump, bad weather, a stuck pipe, waiting for a tool. After 30 days, HN-1 has 86 hours of it.

- 30 days = 720 hours
- 86 ÷ 720 = **11.9%**
- With story costs of 3,000 credits an hour for the rig and all services: 86 × 3,000 = **258,000 credits**

But be careful. NPT shows only the time that somebody calls a problem. If each pipe connection takes 14 minutes and the best crew needs 9, those 5 minutes are not in the NPT. With 30 connections, that's 2.5 hours, and nobody reports them. They're called **invisible lost time**. The real-time stream can show them, and the report can't.

NPT also has a human side. For the 3.5 hours of the pump, Amit finds two codes. The rig owner wrote "waiting for a part". Banyan wrote "pump failure".

"Which one is true?" asks Amit.

"Both," says Emma. "But the code often helps to decide who pays."

So give people a field for the reason, a second opinion and a history of changes.

### What the other files contain

- **Deviation survey:** points with depth, angle and direction. From them, you calculate the path of the hole.
- **Mud log:** cuttings and gas along the depth.
- **Casing tally:** a list with the length of each pipe.
- **Well logs:** curves along the depth, often in the old formats LAS and DLIS.
- **End of well report:** the summary that people will search for in 20 years.

## Depth, the classic trap

A depth is a distance, so it needs a start. On a rig, there are several candidates. Keep Emma's 26 metres in mind while you read the last column.

| Start point | Short form | Height above sea level at HN-1 |
|---|---|---|
| Rotary table on the rig floor | RT | 24 m |
| Kelly bushing (a part just above the rotary table) | KB or RKB | About the same on this rig |
| Ground level | GL | Only on land |
| Mean sea level | MSL | 0 m |
| Lowest tide level | LAT | A little below 0 |

So the same point in the hole is 2,940 metres below the rig floor and 2,916 metres below mean sea level. Both numbers are right.

It gets worse in time. When this rig leaves, another one with another height may come back for repair work. For example, its floor is 31 metres above the sea. The steel that was set at 2,960 metres is now at 2,967, and nobody has moved it. So **the rig floor height is a part of the well's data**, with a date and a rig name.

**Six questions make a depth complete:**

1. Which unit, metres or feet?
2. Along the hole (MD) or straight down (TVD)?
3. From which start point, and how high is it?
4. Who measured it: the driller from pipe lengths, or a cable tool, the so-called logger's depth?
5. At what time, and in which time zone?
6. Is it raw, corrected or final?

In a vertical well, measured and vertical depth are almost equal. In a well that bends, they can differ by kilometres. You can add a rig floor height to a measured depth, because the first part of the hole below the rig is vertical. But you can't turn MD into TVD without the survey.

The driller's depth and the logger's depth also differ. The driller adds up the lengths of the pipes. But long steel pipe stretches under its own weight, and heat makes it longer. A difference of a few metres in a deep well surprises nobody in the field.

> **Mini-challenge:** the geologist expects the top of the high-pressure sand at 2,975 m below mean sea level. How deep is that from the rig floor? How far below the casing point of 2,960 m is it?

<details><summary>Answer</summary>

2,975 + 24 = 2,999 m from the rig floor. The casing point is 2,960 m from the rig floor. So there are 39 m between them. With the uncertainty of 15 m, it can be as little as 24 m. If you forget the rig floor, you think that there are only 15 m.

</details>

## The data behind it

Before you store depths, you need to know what they belong to. "Well" is a small word for several things.

```mermaid
erDiagram
  WELL ||--|| WELL_ORIGIN : "starts at"
  WELL ||--|{ WELLBORE : "has"
  WELLBORE ||--o{ WELLBORE : "sidetrack from"
  WELLBORE ||--o{ CASING : "is lined by"
  WELLBORE ||--o{ SURVEY_POINT : "is described by"
  WELLBORE ||--o{ COMPLETION : "produces through"
  WELL ||--o{ DEPTH_REFERENCE : "is measured from"
  WELLBORE ||--o{ DAILY_REPORT : "is reported in"
```

- The **well** begins at one place on the ground or sea floor.
- A **wellbore** is one path from there to one end. If the crew leaves the first path and drills a second one from the side, that's a **sidetrack**: same well, new wellbore.
- A **completion** is the equipment through which one interval produces. A wellbore can have more than one. In [Chapter 5](#og-completions), the word "completion" has a very different meaning.
- Drilling people, regulators and accountants often count differently. For this reason, the industry group PPDM published shared definitions.

### One identity for a life of 40 years

Names change, and people write them in many ways: "HN-1", "Heron North 1", "HN1ST". The regulator may have its own number. So give each well and each wellbore its own identifier that never changes and has no meaning. Keep all names in a list next to it, with source and dates.

A well also changes its state. Two of these states sound like the end, but they aren't.

```mermaid
stateDiagram-v2
  [*] --> Planned
  Planned --> Drilling : first metre drilled
  Drilling --> Suspended : stop, barriers in place
  Drilling --> Completed : ready to produce
  Drilling --> Abandoned : dry or unsafe
  Suspended --> Drilling : work continues
  Suspended --> Abandoned : closed for ever
  Completed --> Producing : first flow
  Producing --> ShutIn : valve closed
  ShutIn --> Producing : opened again
  Producing --> Abandoned : closed for ever
  ShutIn --> Abandoned : closed for ever
```

- **Suspended** and **shut in** aren't the same. A suspended well is left in a safe state for later work. A well that is shut in is closed now and may flow again soon.
- **Abandoned** doesn't mean "forgotten". It means closed for ever with tested barriers, often several cement plugs, and with records.

### A depth table that can't lie quietly

This SQL stores the start point as its own row, and each depth points to it.

```sql
CREATE TABLE depth_reference (
  depth_ref_id  INT PRIMARY KEY,
  well_id       UNIQUEIDENTIFIER NOT NULL,
  ref_type      VARCHAR(8) NOT NULL,      -- RT, KB, GL, MSL
  above_msl_m   DECIMAL(8,3) NOT NULL,    -- HN-1 rig floor: 24.000
  rig_name      NVARCHAR(80) NULL,
  valid_from    DATETIME2 NOT NULL
);

CREATE TABLE depth_reading (
  wellbore_id   UNIQUEIDENTIFIER NOT NULL,
  measured_at   DATETIMEOFFSET NOT NULL,  -- time at the sensor
  received_at   DATETIMEOFFSET NOT NULL,  -- time at our side
  source        VARCHAR(30) NOT NULL,     -- 'rig-stream', 'daily-report'
  md_m          DECIMAL(9,3) NOT NULL,
  depth_ref_id  INT NOT NULL REFERENCES depth_reference(depth_ref_id),
  revision      INT NOT NULL DEFAULT 1,
  quality       VARCHAR(12) NOT NULL,     -- 'good', 'suspect', 'estimated'
  PRIMARY KEY (wellbore_id, source, measured_at, revision)
);
```

- `NOT NULL` on `depth_ref_id` is the most important rule. A depth without a start point doesn't get in.
- Two times are stored. The gap between them shows how old the picture is.
- A correction is a new revision. The old value stays.

Units need the same care. A depth in feet that is read as metres is easy to see, because it's three times too large. A wrong unit for mud density is harder to see. So convert at the door, and keep the original value and unit.

## Build it

The rig has good computers, but the link to the shore is weak and sometimes gone. So the most important box here is the buffer.

```mermaid
flowchart TB
  subgraph RIG["On the rig"]
    A["Sensors and rig systems"] --> B["Rig data server<br/>WITSML"]
    B --> C["Edge service<br/>checks, adds time and number"]
    C --> D["Buffer on disk<br/>7 days"]
  end
  D -->|"live first, old data after"| E["Azure Event Hubs"]
  E --> F["Stream job<br/>remove doubles, convert units"]
  F --> G["Time series store"]
  H["Daily report"] --> I["Check: 24 hours,<br/>depths, reference"]
  I --> G
  G --> J["Real-time page<br/>with age of data"]
  G --> K["Compare job<br/>report against stream"]
```

- The rig always keeps its own full copy. The cloud can be away for days, and no data is lost.
- The buffer sends the newest data first. In parallel, it sends the gap from the past.
- A job compares report and stream, not a person with two windows.

**WITSML** is the common language here. Older versions send XML through a web service, and the receiver asks again and again for news. Newer versions use the Energistics Transfer Protocol (ETP), where the server sends new values by itself. On real rigs, you'll meet both. So put an adapter at the edge and use one clean format inside.

### How long does the gap take to fill?

The rig sends 60 channels, one value each second. One value with name, time and quality needs about 40 bytes.

- Live data: 60 × 40 = **2,400 bytes a second**
- The link gives this stream 128 kilobits a second = 16,000 bytes a second
- The link was down for 3 hours: 60 × 10,800 seconds × 40 bytes = **25.92 million bytes**
- Free space on the link: 16,000 − 2,400 = 13,600 bytes a second
- Time to catch up: 25,920,000 ÷ 13,600 = 1,906 seconds, about **32 minutes**

So for half an hour, new and old values arrive mixed. If your stream job expects the right order, it breaks exactly now. Sort by `measured_at`, never by arrival.

### Convert in one place

This Python code changes the start point of a depth. Its main job is to refuse a guess.

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

@dataclass(frozen=True)
class DepthRef:
    name: str
    above_msl_m: float

@dataclass(frozen=True)
class Depth:
    md_m: float
    ref: DepthRef
    measured_at: datetime

    def to(self, target: DepthRef) -> "Depth":
        shift = target.above_msl_m - self.ref.above_msl_m
        return Depth(self.md_m + shift, target, self.measured_at)

def compare(a: Depth, b: Depth, max_gap=timedelta(minutes=1)) -> float:
    if abs(a.measured_at - b.measured_at) > max_gap:
        raise ValueError("different times, get a value for the same moment")
    return a.md_m - b.to(a.ref).md_m

RT, MSL = DepthRef("RT", 24.0), DepthRef("MSL", 0.0)
six = datetime(2026, 11, 14, 6, 0, tzinfo=timezone.utc)
report = Depth(2940.0, RT, six)
stream_at_six = Depth(2916.0, MSL, six)
assert compare(report, stream_at_six) == 0

old_value = Depth(2914.0, MSL, six - timedelta(minutes=10))
try:
    compare(report, old_value)
    raise SystemExit("must not get here")
except ValueError:
    pass
```

- The first check solves the difference in the start point.
- The second check stops a comparison of two different moments.
- The shift is allowed only for measured depth where the top of the hole is vertical, or for vertical depth. Write this rule next to the code.

### Decisions and when the other option is better

Read the last row twice. It's the only one without a second good option.

| Decision | Our choice | When the other option is better |
|---|---|---|
| Send all seconds or only averages? | All seconds, the link can carry it | Averages plus events, on a very thin link |
| Newest first or strict order? | Newest first, people decide now | Strict order, if a program needs each step |
| Build the feed or buy a service? | Buy the rig side, build the checks | Build more, if you run many rigs and own data people |
| Correct the stream or keep it? | Keep raw, store the correction next to it | Never overwrite. There's no good other option here |

> **Limit:** this feed is for watching, supporting and learning. Control of the drilling and the well control alarms stay on the rig. Automation of drilling exists, but it's designed and tested close to the machine.

**What to log and test**

- Log `received_at − measured_at` for each channel. Show an alert when it grows.
- Pull the network cable for three hours in a test, and check every second afterwards.
- Send the same block twice. The number of rows must stay the same. [Delivery and idempotency](#messaging-delivery) explains why this will happen.
- Send a report with 23 hours, a depth that jumps up, and a new rig floor height.
- Make sure that a silent sensor is shown as silent, not as "still good".

## A worked example

Back to HN-1, 06:15. Rohan wanted to add 26. The team takes one hour and finds two separate causes.

**Cause 1: the start point.** The report counts from the rig floor. The rig's data server was set up to send depth below mean sea level. The height of the rig floor is 24 metres. This explains 24 of the 26 metres.

**Cause 2: the time.** 2 metres are still open. Amit looks at the two time fields. The value that Emma saw at 06:15 had been measured at 05:50, because the link was slow. The report shows the depth at 06:00. The bit drills 12 metres an hour. In the 10 minutes between them, that's 2 metres.

Now walk from one number to the other, step by step.

| Step | Metres |
|---|---|
| Page value, measured at 05:50, below sea level | 2,914 |
| Plus 10 minutes of drilling at 12 m an hour | + 2 |
| Below sea level at 06:00 | 2,916 |
| Plus height of the rig floor | + 24 |
| Below rig floor at 06:00 | **2,940** |

Now test Rohan's quick repair. At 07:00, the bit is at 2,952 metres from the rig floor. At this moment the link is 40 minutes behind. In that time, the bit drilled 8 metres. So the page shows 2,952 − 24 − 8 = 2,920. With "+26", it says 2,946. The truth is 2,952. The planned stop is at 2,960.

- The page would show 14 metres to go.
- In reality there are 8 metres, or 40 minutes.

"A constant that nobody can explain is the most expensive kind of code," says Kavita. Rohan writes it on a card.

**What happened.** The crew stopped at 2,960 metres and set the casing as planned. They used the driller's depth, as they always do, and not NeemTree's page. After three days, the page came back with three changes:

- Each depth has its full label: "2,940 m MD from rig floor (24 m above sea level)".
- The age of the value is large and visible. After 2 minutes it turns orange, after 5 minutes the number becomes grey.
- A job compares report and stream each morning for the same moment. A difference above 1 metre opens a task with a name on it.

In the first month, the job found 11 differences. Seven came from late data, three from typing mistakes in the report, and one from a corrected pipe length. All 11 were explained within a day.

**What Emma still worries about.** When a new rig arrives, somebody types in the height of its floor by hand. A wrong value would shift every depth, and the comparison would show it only the next morning. So this one number now needs two signatures.

## What goes wrong

None of these mistakes gives you an error message. That's what they have in common.

| Mistake | What you see | What to do |
|---|---|---|
| Depth without a start point | A constant difference between two systems | Store the reference with its height and date |
| Comparing arrival times | The difference changes with the link | Compare values that were measured at the same moment |
| MD used as TVD | A wrong pressure sum in a bent well | Convert only with the survey |
| Local time without a zone | A jump of some hours in the curves | Store the offset, show local rig time |
| "Well" as the only key | Sidetrack data overwrites the first path | Separate well, wellbore and completion |
| Corrected data replaces raw data | Nobody can explain an old decision | Use revisions, keep the first value |
| Last value shown as live | People act on an old number | Show the age, make old values grey |
| NPT codes used to blame | Codes become "other" | Ask for the reason, use it to learn |

## Say it in an interview

**1. "Two systems show a different depth for the same well. What do you do?"**

> "I don't choose a winner first. I ask six questions about each number. Which unit, along the hole or straight down, from which start point, who measured it, at what time, and is it corrected? In most cases both numbers are right, but they start at different points or belong to different moments. I bring both to the same reference and the same time. If a difference remains, I look for a real mistake. Until then, I tell the drilling team which value they should use, and I mark the other one clearly. I never add a constant that I can't explain."

Put your own example here: two reports that disagreed, and the definition that was behind it.

**2. "How would you design a real-time feed from an offshore rig?"**

> "I start with the weak link. The rig keeps a complete copy on disk, for example for seven days. An edge service gives each value a time and a number, so the shore can find gaps and doubles. When the link returns, the newest data goes first and the old data fills the gap in parallel. On the shore I sort by the time of the measurement and not by arrival. The page shows the age of each value. And I make one border very clear: alarms and control stay on the rig. The cloud is for support, comparison and learning."

Put your own example here: a system that had to work with a weak or broken connection.

**3. "What are the two well barriers?"**

> "It's a safety rule for wells. As a rule, there should be two independent and tested barriers between the pressure in the rock and the surface. While drilling, the first barrier is usually the column of heavy mud, which presses against the rock. The second is an envelope: the rock at the last casing shoe, cement, casing, the wellhead and the blowout preventer. If one of them is lost, the crew stops and restores it first. For software, the important word is tested. The system must show which test proved which barrier, when, and with what result. A green icon without a test is dangerous."

Put your own example here: a status in your system that needed evidence behind it.

## Check your understanding

**1. Why does a well get steel casing in several steps?**

<details><summary>Answer</summary>

Deeper layers need heavier mud. But heavy mud can break the weaker rock above. So the upper part is protected with steel and cement first. Then the crew can use heavier mud and go deeper.

</details>

**2. A rig floor is 30 m above mean sea level. A measured depth is 1,800 m from the rig floor. What is it below mean sea level?**

<details><summary>Answer</summary>

1,800 − 30 = 1,770 m. This works for measured depth, because the hole is vertical in its first part below the rig.

</details>

**3. HN-1 lost 86 hours in 30 days. Next month, it loses 54 hours in 30 days. What is the NPT now?**

<details><summary>Answer</summary>

54 ÷ 720 = 7.5%. Before, it was 11.9%. But look at the invisible lost time too, because slow normal work isn't in this number.

</details>

**4. What is the difference between a well and a wellbore?**

<details><summary>Answer</summary>

The well starts at one point on the surface or sea floor and includes everything below. A wellbore is one path from there to one end. A sidetrack creates a new wellbore in the same well.

</details>

**5. After a broken link, values arrive for 09:00, then 06:10, then 09:01. Is something wrong?**

<details><summary>Answer</summary>

No. The feed sends new data first and fills the gap at the same time. The receiver must sort by the time of the measurement and ignore doubles.

</details>

## Key takeaways

- A well is built in steps: drill, casing, cement, test, then deeper with a smaller bit.
- Two tested barriers stand between the pressure and the people. A dashboard is not one of them.
- A depth needs a unit, a path, a start point, a time, a source and a status.
- The daily report explains, and the stream measures. Compare them every day with a job.
- Design for the weak link: buffer, newest first, sort by measured time, accept doubles.
- Never repair a difference with a constant that you can't explain.

## What next?

Next: [Chapter 3 · Production and allocation](#og-production), where the well starts to earn money and two partners receive two different numbers.

Good links to other tracks:

- [Delta Lake and streaming pipelines](#de-delta-streaming): late data and corrections in a lakehouse
- [Data pipelines at scale](#sd-data-pipelines): the same questions with much larger numbers
- [Security master data](#fin-security-master): in finance, too, one thing has many identifiers

Questions for your own team:

- Which number in our system has a hidden start point, unit or time zone?
- What does our screen show when a sensor has been silent for one hour?

## Sources

- Wikipedia, [Depth in a well](https://en.wikipedia.org/wiki/Depth_in_a_well): start points, measured and vertical depth, driller's and logger's depth
- PPDM Association, [What is a Well](https://ppdm.org/ppdm/PPDM/PDC/PDM-002_What_is_a_Well.aspx): why shared definitions of well and wellbore are needed
- Offshore Norge, [presentation on NORSOK D-010](https://offshorenorge.no/globalassets/dokumenter/drift/presentasjonerarrangementer/well-integrety-workshop-2012/02-norsok-d-010-input-from-wif.pdf), 2012: well barriers in the Norwegian standard
- Energistics, [What is WITSML](https://docs.energistics.org/WITSML/WITSML_TOPICS/WITSML-000-002-0-C-sv2000.html): the purpose of the standard
- Energistics, [ETP replaces the older web services](https://docs.energistics.org/WITSML/WITSML_TOPICS/WITSML-000-012-0-C-sv2000.html): the newer way to stream data
- Norwegian Ocean Industry Authority (Havtil), [Activities Regulations, section 85, well barriers](https://www.havtil.no/en/regulations/all-acts/the-activities-regulations3/XV/85): tested barriers with sufficient independence, and restoring a failed barrier first
- US Occupational Safety and Health Administration, [Drilling ahead](https://osha.gov/etools/oil-and-gas/drilling/drilling-ahead): the work steps while drilling, and the jobs of the mud
- The well, the depths and the costs are numbers of the story.
