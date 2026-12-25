---
title: Ch 7 · Control systems, sensors and OT security
track: Oil and Gas Domain
date: 2026-12-24
summary: The machines that run the plant. Sensors, controllers, safety systems and historians, why they follow other rules than office IT, how to give a vendor safe remote access, and how plant data reaches Azure.
---

Could you write down every way that leads from the internet into your company, and then sign the list? In a gas plant, the same list isn't only about files. It's about valves and pumps. After this page, you can follow a value from the sensor to the cloud and use it without being misled. And you can let a vendor in without leaving a door open.

## Learning objectives

After reading this page, you'll be able to:

- Follow a value from the sensor to the control room and to the cloud
- Explain PLC, DCS, SCADA, HMI, SIS and historian in one sentence each
- Use quality flags and time stamps in your calculations
- Say why patching and access work differently in a plant
- Design zones, a DMZ and remote access for a vendor
- Draw a safe data path from a historian to Azure

## In short

**Operational technology** (OT) is the hardware and software that watches and moves real things: valves, pumps, motors. If office IT stops, people wait. If OT stops or lies, pressure can rise. So the order of goals is different: **first safety, then keeping the plant running, then secrecy.**

Most business projects need only to *read* from OT. So the best design is simple: data flows out in one direction through a buffer zone, nothing flows back in by itself, and each person who connects from outside is known, invited, limited in time and watched.

## The story

Tuesday morning, the control building of Lagoon gas plant. Pump P-207 has vibrated for two weeks. John, the operations director, has the vendor on the speaker.

"It's easy," says the vendor. "We send you a small box. You connect it to the pump controller, it has its own SIM card, and we look at the pump from our office. Fifteen minutes of work. Free of charge."

"Free of charge," repeats John, and looks at David with hope.

David leads the control systems team. "How long does the box stay?"

"Oh, you can leave it. Then we can help you at any time."

"At any time," says David. David doesn't sound happy.

Sanjay, the security engineer from NeemTree, writes a question on a paper and turns it around: *Can they also change something with it?*

David asks. There's a short pause on the line. "Technically, yes. But we wouldn't."

"John," says David, "this pump stands next to the gas dryers. The controller of the pump is on the same network as the controller of the dryers. They don't want to look at one pump. They want a door into Lagoon that never closes."

"I want a pump that doesn't vibrate," says John. "Give me another way. By Friday."

After the call, Rohan asks: "Does somebody have a box like this already?"

"No," says David. Then David stops. "I believe, no." They take a torch (a small lamp) and start to open cabinets. In the third one, behind the cables, a small green light blinks. Nobody in the room knows what it is. (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Transmitter | A sensor that sends its value as a signal |
| Actuator | The part that moves a valve or a flap |
| PLC | A strong small computer that controls a machine, for example one compressor |
| DCS | Distributed control system: many controllers that run a whole plant together |
| SCADA | Watches and controls things over long distances, for example a pipeline |
| HMI | The screen where the operator sees and moves things |
| SIS | Safety instrumented system: separate from control, it stops the plant when a limit is passed |
| Historian | A database for time series that stores plant values for years |
| Scan time | How often a controller reads, calculates and writes |
| OPC UA | A common, secure standard to read plant data with names, units and quality |
| MQTT | A light way to send messages, where a broker passes them to all who listen |
| DMZ | A buffer network between two networks that don't trust each other |
| Zone and conduit | A group of equipment with the same protection need, and the controlled way between groups |

## How a plant thinks

### One loop, ten times a second

Think of a shower. Your skin feels the water, your head compares it with "nice and warm", and your hand turns the tap. You do this again and again. A controller does the same: **measure, compare, move.** (A shower has one person and a slow tap. A gas plant has thousands of such loops, and they influence each other. There the comparison ends.)

A pressure controller works like this:

1. The transmitter measures the pressure: 41.2 bar.
2. The controller compares it with the **set point**, the wanted value: 40.0 bar.
3. It calculates a new valve position and sends it to the actuator.
4. After a short time, for example 100 milliseconds, it starts again.

This **scan time** explains why control stays local. Imagine that you wait two seconds for the water after each turn of the tap. A message to a cloud region and back often needs longer than one scan, and sometimes the line is down. **The cloud can advise. It must not be a part of the loop.**

### Control and safety are two systems

The control system keeps the plant at the wanted values. The **safety instrumented system** has a boring job: it watches a few dangerous limits, and on most days nothing happens. If one is passed, it closes valves and stops machines, without asking.

They are separate on purpose. If control fails, safety must still work. Often the safety system has three sensors for one value and acts when two of them agree. So one broken sensor doesn't stop the plant, and it doesn't blind it either. How strong this protection must be is a topic of [process safety](#og-safety).

For your project this means: you may often read a copy of safety system values. You don't connect anything to it.

### PLC, DCS or SCADA?

The borders become softer each year. The size and the distance still tell you a lot.

| | Where you meet it | Typical size |
|---|---|---|
| PLC | On one machine or package, often from its vendor | Tens to thousands of signals |
| DCS | A gas plant, a refinery, a platform | Thousands to tens of thousands of signals |
| SCADA | Pipelines, wells spread over a large area | Few signals at each place, many places, weak links |

Ask one question early: *who maintains it?* A DCS belongs to David's team. A vendor package often belongs to nobody. And that's exactly where strange boxes with green lights live.

### The levels

Rohan has a laptop and a small wish: one value from a pump controller. "I'm in the same building. Can I just connect?"

"You're in the same building," says David, "but not on the same level." David takes a pen and draws the plant as a stack. People call this drawing the **Purdue model**. Rohan's laptop is in the top box. The controller is in the fifth.

```mermaid
flowchart TB
  L5["Level 4 and 5<br/>office, company systems, cloud"] --- D["Level 3.5 · DMZ<br/>copies of data, remote access gateway"]
  D --- L3["Level 3 · Site operations<br/>historian, engineering servers"]
  L3 --- L2["Level 2 · Supervision<br/>operator screens, SCADA"]
  L2 --- L1["Level 1 · Control<br/>PLC and DCS controllers"]
  L1 --- L0["Level 0 · The process<br/>sensors, valves, motors"]
  S["Safety system<br/>own zone"] --- L0
```

- Traffic goes only to the **next** level. A laptop in the office never talks to a controller directly.
- The DMZ is the only meeting point. No session goes straight through it. Rohan gets the value from a copy there, and the controller never notices.
- Modern devices that talk directly to the cloud don't fit this drawing. The levels still help you to ask: what can this device touch if someone else controls it?

> **Mini-challenge:** a sales person offers a new flow meter with its own mobile connection. The values go to the vendor's cloud, and nothing is connected to the control system. Is it a risk for the plant?

<details><summary>Answer</summary>

It's a small risk for control, because it can't move anything and touches no plant network. Three questions stay. Does it hang on a plant network for power or setup? Who owns the data? And does any person decide something important with a value that Banyan can't check? If the answers are good, this separate way can be a sensible one.

</details>

## Values that lie politely

### Quality flags

A plant value isn't only a number. With OPC UA, each value has a **time stamp** and a **status**, in short: good, uncertain or bad. Historians keep a similar flag.

If a sensor fails, the number can be 0, or the last value, or something wild. For example, a dead level sensor can show a calm 3.2 metres for a week. The flag says "bad". But many projects read only the number, because it's in the first column.

Here is one hour of pressure for a gas line:

| Time | Value | Quality |
|---|---|---|
| 10:00 | 40.0 bar | Good |
| 10:20 | 0.0 bar | Bad, the transmitter was disconnected |
| 10:35 | 44.0 bar | Good |

What is the average for this hour? Three people, three answers.

- Average of the three rows: (40 + 0 + 44) ÷ 3 = 28.0 bar. Wrong twice: time and quality are ignored.
- Weighted by time, but with the bad value: (40 × 20 + 0 × 15 + 44 × 25) ÷ 60 = 31.7 bar. Still wrong.
- Weighted by time, only good values: (40 × 20 + 44 × 25) ÷ 45 = **42.2 bar, with 75% of the hour covered**.

The last part is as important as the number. If only 10% of an hour is covered, show it as "not enough data".

This Python function does the third calculation. It returns the average and the coverage.

```python
from datetime import datetime, timedelta

def hourly_average(readings, start, end):
    """readings: sorted list of (time, value, quality); each value holds until the next one."""
    total, good_seconds = 0.0, 0.0
    for i, (time, value, quality) in enumerate(readings):
        next_time = readings[i + 1][0] if i + 1 < len(readings) else end
        seconds = (min(next_time, end) - max(time, start)).total_seconds()
        if seconds <= 0 or quality != "Good":
            continue
        total += value * seconds
        good_seconds += seconds
    coverage = good_seconds / (end - start).total_seconds()
    return (total / good_seconds if good_seconds else None), coverage
```

For the table above it returns 42.2 and 0.75. The function assumes that a value stays until the next one. That's right for many slow values. For others, a straight line between two points is better. The control engineer knows which.

### The historian doesn't keep everything

To save space, a historian often stores a value only when it changes enough. The limit is called a **deadband**. If the deadband of a pressure is 0.5 bar, a slow wave of 0.3 bar is never stored.

So a flat line has three possible reasons: nothing changed, the change was too small, or the sensor is frozen. A model can't know the difference. Ask for the deadband of each tag before you promise anything about [failure prediction](#og-maintenance).

### Two clocks

A value has the time of the source and the time of the server. If a link is down for six hours, about 78 million values can arrive late. **Use the source time for the calculation, and the arrival time for finding late data.** Store both in UTC.

And check the clocks. For example, a pump stops at 10:00, and the pressure falls at 10:01. If the clock of the pump is four minutes ahead, your chart shows the pressure falling first.

## Gas in the air: where a device may go

You plan tablets for field checks, cameras on a platform and new wireless sensors. In many parts of a plant, you can't just buy them. Gas, vapour or dust may be in the air there, and an ordinary battery or switch could light it. These parts are called **hazardous areas** (or explosive atmospheres).

An everyday example: at a petrol station, signs limit what you may do near the pumps. A plant has such places too, drawn on a map, with rules for each piece of equipment.

The plant's engineers decide the areas, not the IT team. In the IEC system for gas, the areas are called zones:

| Zone | How often an explosive gas mixture is expected |
|---|---|
| Zone 0 | All the time, for long periods or often |
| Zone 1 | Sometimes, in normal operation |
| Zone 2 | Not in normal operation, and only for a short time if it happens |

Parts of North America also use a system of classes and divisions. Ask which one the site uses.

A device for such a place carries an **Ex marking** and a certificate. In the EU, the ATEX Directive 2014/34/EU sets the rules for putting this equipment on the market. IECEx is an international certification system of the IEC. One common protection idea is **intrinsic safety**: the device keeps its energy too low to light the gas.

For your design, check five things before you promise a date:

1. In which areas will people use it, and what do the site's drawings say?
2. Does the certificate fit that area and that gas?
3. Are the battery, case, charger and accessories covered by it?
4. Which operating system version can you get on the certified model?
5. Where do people charge and repair it?

For illustration, a normal tablet costs 800 credits and a certified one 3,000. For 40 users that is 32,000 against 120,000 credits. The certified list is also short, so your app must run on those models.

The mistake people make is to test the app on an office phone and order the field devices last. Then the camera or card reader you planned isn't on the certified model. Never decide an area yourself. Ask the site's electrical or safety engineer.

## Security in a plant

### Why the office rules don't fit

Sanjay brings the office rules to the first meeting. "Five wrong passwords, and the account is locked."

"At three in the morning?" asks David. "With a red alarm, cold fingers and gloves?"

Sanjay looks at the rule again, and crosses it out for the operator screens. Neither side is careless. They protect different things.

| Topic | Office IT | OT |
|---|---|---|
| First goal | Often secrecy | Safety, then running without a stop |
| Life of a system | 3 to 5 years | 15 to 25 years are common |
| Restart after a patch | At night, nobody notices | It can mean stopping a unit that makes gas |
| Security scan of the network | Every week | Can disturb old controllers. Use passive listening first |
| Account locked after 5 wrong passwords | Good | Dangerous on an operator screen in an emergency |
| Who may restart it? | The IT team | Only operations, with a plan |

### Patching

"Just patch it" isn't a plan here. The control vendor must first approve a patch for its system. Then it's tested on a copy. Then it waits for a moment when the unit stands still, and that can be months.

So a good team works with **compensating controls**, which means other protections until the patch comes. For example, the web page of a controller has a known weakness, and nobody uses the page. The team blocks it today and patches in eight months. The steps:

1. Know each device, its version and its connections.
2. Sort weaknesses by one question: can someone reach it, and what could they move?
3. Close ways to the device: firewall rule, unused port, key switch in the run position.
4. Watch it more closely.
5. Plan the patch for the next stop, and write down who accepts the risk until then.

### Zones and conduits

The standard series **IEC 62443** gives a useful method. Put equipment with the same need for protection into a **zone**. Allow traffic between zones only through named ways, called **conduits**. Then decide for each zone how strong the attacker is that you want to stop. This is a **security level**, from 1 (mistakes and casual attempts) to 4 (attackers with large resources).

In the first talk at Lagoon, all vendor packages were in one zone with the main control system. So the weakest package decided the security of the whole plant. Why should a pump package see a dryer package? It needs one way only: status values to the control system.

> [!TIP]
> Draw the zones on the wall with the control team. Then ask for each line: "What stops working if I cut this?" Lines that nobody can explain go on a list. That list is your first security project.

### Remote access that people can live with

"We have a safe way for vendors," says David. "One form, three signatures, three days."

"My pump shakes today," says John. "On day two, I buy the box myself."

Rohan laughs. Sanjay doesn't. "John is right. A slow safe way makes people build a fast secret one."

So they design a quick one. Two people say yes, and a clock says stop.

```mermaid
sequenceDiagram
  participant V as Vendor
  participant G as Access gateway in the DMZ
  participant D as David's team
  participant O as Control room
  participant J as Jump server
  V->>G: Request: equipment, reason, time
  G->>D: Please approve
  D->>O: Is the plant in a good state for this?
  O-->>D: Yes, from 14:00 to 16:00
  D->>G: Approved, view only, 2 hours
  V->>G: Sign in as a named person, second factor
  G->>J: Open a session, record it
  J->>O: Light on the screen: vendor connected
  Note over V,O: At 16:00 the way closes by itself
```

These rules make it work:

- **Named people**, never "vendor1". Each one signs in with a second factor.
- **Off is the normal state.** Access opens for a job and closes by itself.
- **View first.** Changing something needs a second approval and often a [permit](#og-safety).
- **The control room can cut it** with one button, without asking anybody.
- **No files through the back door.** Files go through a check in the DMZ.
- **One gateway for all vendors.** Public guidance of January 2026 from the UK and partner countries recommends exactly this: one central, strong way in the DMZ, not one tunnel for each vendor.

And the best question comes before all of this: *does the vendor need a connection, or only data?*

### Two public cases

**A safety system was attacked, 2017.** Malware known as **Triton** (also Trisis or HatMan) was found after an industrial plant stopped without a plan. It was made for the controllers of a safety system. The public alert of the Canadian Centre for Cyber Security repeats the vendor's advice:

- Put safety systems on an isolated network.
- Lock the cabinets, and don't leave controllers in program mode.
- Show an alarm when the key is in program mode, and take the key out.
- Connect the engineering station only to the safety network, and check each USB stick.

The lesson for an architect: "The safety system is separate" is a claim. Check the cables, the laptops and the key.

**A pipeline stood still, 2021.** On 7 May 2021, Colonial Pipeline in the US found ransomware in its **IT** network. The company stopped the pipeline as a precaution. The restart of the whole system began on 12 May, and on 13 May the company said that all markets were getting fuel again. In the Senate, the head of the company said that the attackers probably used an old VPN profile that wasn't meant to be in use, with only one factor. The same testimony says that nobody had confirmed access to the OT network. The company paid 4.4 million US dollars.

Two lessons for a design:

- An access way that nobody uses is still an open way. **Make a list and remove.**
- Ask before the bad day: *how long can the plant run safely without the office network?* Can you still load, measure and send invoices? If nobody knows, people will stop everything, and that can be the right decision.

More on recovery is in [the morning every file had the same ending](#lock-c11).

> **Mini-challenge:** the IT team wants to use the same user directory for office and plant, so people need only one password. What do you answer?

<details><summary>Answer</summary>

Be careful. If someone takes over the office directory, they also have the plant. And if the office network is cut, operators may not be able to sign in. A common design is a separate directory for OT without trust from the office side. The gateway in the DMZ can still use company accounts with a second factor for remote access.

</details>

### When a vendor says your connection breaks support

A vendor of a control system may say that your data connection ends their support. Don't connect while this is open. The plant needs that support when something fails.

A car maker may refuse warranty after a home-made wiring change. You ask what is allowed before you cut a cable.

Turn a general "no" into exact answers:

1. Ask for the statement in writing. Is it a contract rule, a tested technical risk or a habit?
2. Say exactly what you need: which values, how often, read only.
3. Bring the vendor and the plant's control team to one meeting.
4. Ask which ways are supported: the historian, an approved interface or a one-way copy to a buffer zone.
5. Test outside the live system, and record the agreement.

The supported way may be slower or cost more. Compare that with the value of the data, and let the plant owner decide. "Read only" in your software isn't proof that nothing can be written, so ask how it's enforced.

The mistake people make is to connect quietly because "we only read". Extra requests can still load old equipment, and the next fault starts with a fight about blame.

### Cutting the link between office and plant

If attackers are in the office network, you may need to cut the way into the plant. Decide how before that night. In the middle of an attack, nobody knows what depends on the link.

A building has a plan for closing the water main: who may do it, where the valve is and what stops working.

Prepare it in calm weeks:

1. List every path between office and plant, including remote access for vendors.
2. For each, write what stops: reports, lab results, orders, sign-in, support.
3. Mark what the plant needs to run safely, and make a manual way for it.
4. Name who on duty may order the cut, without a long chain of approvals.
5. Write the exact steps, and practise them with the control team.

Operators decide if the plant keeps running or stops safely. IT doesn't decide that alone.

Plan the way back too. Reconnect only when the security team has checked the office side, and open one path at a time. Watch each one before the next.

The mistake people make is to assume that a firewall between the two is enough. Nobody has tried what happens when it's closed.


## The data behind it

A tag name such as `LAG-P207-VIB-01` isn't enough to use a value. Cover the right column with your hand and guess why each field is there.

| Field | Example | Why |
|---|---|---|
| Tag and description | LAG-P207-VIB-01, vibration at the drive end | People search by words |
| Equipment link | Pump P-207 | Connects the value with maintenance and drawings |
| Unit | mm/s | Without a unit, nobody can use the number |
| Range of the sensor | 0 to 25 | A value of 25.0 can mean "more than 25" |
| Deadband and sample rate | 0.2, 1 second | Shows what was never stored |
| Owner | David's team | Someone must answer questions |
| Zone and rule | Read only, copy in the DMZ | Security travels with the data |

An event for one value looks like this. Note the two times and the status.

```json
{
  "tag": "LAG-P207-VIB-01",
  "value": 7.4,
  "unit": "mm/s",
  "status": "Good",
  "sourceTime": "2026-05-12T10:35:00.250Z",
  "receivedTime": "2026-05-12T10:35:01.100Z",
  "sequence": 88120411
}
```

The **sequence** number shows gaps. If 88120412 is missing, you lost a value on the way. Together, tag and source time make a good key, so that a second delivery does no harm.

These are the usual traps:

- **A tag gets a new meaning.** After a change, the same tag sits on another pump. So the link between tag and equipment needs "valid from" and "valid to".
- **A unit changes.** Bar becomes kilopascal after an upgrade, and the average jumps by 100.
- **A test looks like a real event.** During a loop check, somebody sends 100% into a sensor. Mark maintenance times in the data.
- **A calculated tag looks measured.** Ask which tags are calculated in the control system, and how.

## Build it

This is the path for Lagoon. All arrows point away from the plant: it pushes data out, and nobody pulls from outside.

```mermaid
flowchart TB
  A["Controllers and packages"] --> B["OPC UA server<br/>level 2 or 3"]
  B --> C["Plant historian<br/>level 3, for the plant"]
  C --> D["Copy of the historian<br/>DMZ, read only"]
  D --> E["Edge gateway<br/>buffer, filter, names, units"]
  E -->|"outgoing connection only"| F["Event Hubs"]
  F --> G["Time series store<br/>Data Explorer or Fabric"]
  F --> H["Data lake<br/>raw copy"]
  G --> I["Dashboards, models,<br/>production, maintenance"]
  H --> I
```

- The plant's historian serves the plant. The copy serves the company. So a heavy report never slows the control room.
- The edge gateway opens the connection from inside to outside. The firewall has no rule for incoming traffic.
- One option for the edge is Azure IoT Operations, with an MQTT broker and, in its Standard edition, an OPC UA connector. A historian vendor's own cloud connector is another one, and often the quicker one if you only need a copy.

### How big is it?

Lagoon has 18,000 tags. On average, each one brings a new value every 5 seconds.

- 18,000 ÷ 5 = 3,600 values per second
- 3,600 × 86,400 seconds = about **311 million values a day**
- With about 40 bytes each, that's **12.4 GB a day** before compression

Now the link fails for 6 hours. The buffer must hold 3,600 × 21,600 = 77.8 million values, about **3.1 GB**. When the link is back, new values keep coming. If the gateway can send at three times the normal speed, two parts are free for the old data. So the backlog of 6 hours needs **3 hours**.

Test this. Pull the cable on a normal day, and watch the order, the double values and the dashboards.

### Decisions and when the other option is better

Each default is good until your site has a special need. The right column says when.

| Decision | Good default | The other option is better when |
|---|---|---|
| Direction of data | Outgoing connection through a DMZ | A **data diode**, hardware that lets data pass in one direction only, for the most critical sites |
| Read from | The historian copy | OPC UA directly, when you need fast values that the historian doesn't store |
| Message way | MQTT at the edge, Event Hubs in the cloud | Files each hour, when nobody needs data faster |
| Writing back | No write from the cloud | A recommendation to the operator, who types it in. Optimisers with writing rights live inside the plant, with limits in the controller |
| Tags | Start with 500 that a real question needs | All tags, when storage is cheap and names are clean |

A last word on writing. Somebody will ask: "The model knows the best set point, why not send it?" Answer with three questions. Who checks the limits? What happens when the value is wrong or two hours old? And who stands in front of the regulator?

**What to log and test.** Watch the time since the last value for each tag group, the share of good quality, the size of the buffer and the clock difference. Log each remote session with person, reason and recording. Test a cable cut, a full buffer, a wrong clock, a renamed tag and the cut button in the control room. And test one restore of a controller program from the backup. A backup proves nothing until somebody has restored it.

## A worked example

It's Tuesday, eleven o'clock. David, Sanjay, Arjun and Rohan have opened all cabinets of the vendor packages.

**The green light.** It's a mobile router from the vendor of the old air dryers. The contract ended three years ago. The SIM card still works.

They make a list of all ways into the plant from outside. David's register has 7. In two days they find **11**. David reads the list twice. Only the first five may stay as a way in.

| Ways | Number | Decision |
|---|---|---|
| Known, and really needed | 5 | Move to the new gateway |
| Known, but only used to look at values | 2 | Replace by a daily data file |
| Unknown, no owner, no reason | 3 | Disconnect, after a check that nothing depends on it |
| Unknown, but useful (a weather station) | 1 | Move out of the plant network |

**The pump, without any box.** Arjun asks what the vendor needs. The answer: 22 values, one per second, for the last 14 days. That is 22 × 86,400 × 14 = 26.6 million possible values. With the deadband, the historian has about 1.3 million of them. Nisha exports a file from the copy in the DMZ on Wednesday. Sanjay checks that it holds only this pump.

On Friday morning, the vendor calls. It isn't the bearing. The vibration comes each time the flow falls below 40% of the normal flow. That happened in 9 of 14 nights, because the plant takes less at night. A pump that pushes too little shakes and gets damaged.

The solution is a valve that sends a part of the flow back to the inlet earlier. David's team changes one limit in the controller, with a management of change form. No remote connection was needed.

**Three months later.** The gateway works. Vendors asked 19 times for access. In 5 cases, a data file was enough. In 14 cases, a session was opened, on average for 2.5 hours. That makes 14 × 2.5 = **35 hours**.

Before, 11 ways were open all the time. In 91 days, that's 11 × 91 × 24 = **24,024 hours**. The attack surface didn't fall because of a clever product. It fell because the doors are closed when nobody needs them.

John asks how long a vendor now waits. "On average 40 minutes," says David. "At night, two hours." John thinks. "The box would be faster." "Yes," says David. "For everybody."

**The list on David's wall.** Three points are still open. Two old packages can't work through the gateway. Their vendors must come to the site. The register is checked by hand twice a year, so a new box could blink for six months. And the vendor packages are still in one big zone. To split them, a unit must stand still, and the next chance is the shutdown next year.

## What goes wrong

Each of these started as a quick and friendly idea.

| Mistake | What you see | What to do |
|---|---|---|
| Cloud or office reads directly from controllers | Slow controllers, angry control team | Read from a copy in the DMZ |
| Only the number is stored | Averages with zeros, false alarms | Store quality and both times, show coverage |
| Active scan in the plant network | Old devices stop answering | Passive listening, tests on a copy, scan in a planned stop |
| Permanent vendor access | Many doors, no owner | One gateway, time limits, named people |
| Shared operator account for remote work | Nobody knows who changed it | Personal accounts outside, clear rules inside the control room |
| Office and plant share one directory | One attack reaches both | Separate OT directory, no trust from the office |
| Project starts with "all tags" | A lake of names that nobody understands | Start with one question, 500 tags, clean metadata |
| Backups exist, restore never tested | Days of searching after an incident | Restore one controller program and one server each year |

## Say it in an interview

**1. "What is the difference between IT and OT security?"**

> "The technology looks similar, but the damage is different. In the office, I first protect information. In a plant, I first protect people and the process, then availability, then secrecy. That changes the methods. I can't restart a controller at night, and an active scan can disturb old devices. A patch waits for the vendor's approval and a stop. So I work with zones, few controlled connections, good monitoring and a tested restore. And I involve the control team from the first day. They know what happens in the real world when a packet gets lost."

Put your own example here: a security rule from the office that didn't fit in another environment.

**2. "How do you bring plant data to Azure safely?"**

> "I read from a copy, not from the controllers. The plant historian replicates into a DMZ. An edge gateway takes the data there, adds names, units and quality, and opens an outgoing connection to Event Hubs. No rule allows incoming traffic. The gateway has a buffer, so a broken link for some hours loses nothing. Every value has its source time and its quality flag. In the cloud I keep a raw copy and a fast store for time series. Nothing writes back by itself. A recommendation goes to a person in the control room."

Put your own example here: an integration where you separated the source system from heavy readers.

**3. "A vendor asks for permanent remote access. What do you say?"**

> "I ask what they need to see. Often it's only data, and then we send a file or a stream, without any access. If they really need a session, it goes through one gateway. A named person signs in with two factors, for one job and a limited time. View only is the default. The control room sees the session and can cut it. It's recorded. I also make this way quick, because a slow safe way creates secret fast ways. Permanent access is an exception with an owner, a risk decision and an end date."

Put your own example here: an access that you removed or limited, and how you kept the work going.

## Check your understanding

**1. Why doesn't a cloud service control the pressure in a pipe?**

<details><summary>Answer</summary>

The controller works several times a second and must also work without a network. The way to the cloud is longer, and it can fail. So control stays local, and the cloud gives advice.

</details>

**2. For 30 minutes the value is 50 (good), then for 30 minutes 0 (bad). What do you show for this hour?**

<details><summary>Answer</summary>

50, with a coverage of 50%. The simple average of 25 would describe a pressure that never existed.

</details>

**3. What is the DMZ for?**

<details><summary>Answer</summary>

It's the buffer between plant and office. Data is copied there, and sessions end there. No connection goes straight from the office to a controller. If one side has a problem, you can cut there.

</details>

**4. In which network was the ransomware at Colonial Pipeline, and why did the pipeline stop?**

<details><summary>Answer</summary>

In the IT network. The company stopped the pipeline as a precaution, because it couldn't be sure about OT. A plan for running without the office network helps to make this decision calmly.

</details>

**5. A link was down for 4 hours. Your gateway sends at twice the normal speed. When is the backlog gone?**

<details><summary>Answer</summary>

One part of the speed goes to new values, one part to old ones. So 4 hours of backlog need 4 more hours. During this time, dashboards must show that the data is late.

</details>

## Key takeaways

- The order of goals in OT is **safety, running, secrecy**.
- Control and safety stay local and separate. **The cloud reads and advises.**
- A value without **quality, unit and source time** can mislead you.
- Data goes out through a **DMZ**, over an outgoing connection, from a copy.
- Remote access is **off by default**, for named people, limited and visible. First ask if data is enough.
- The door that nobody remembers is the dangerous one. Make the list, and go and look.

## What next?

You can now read the pump. The next question is what to do when the numbers say that it will fail: [maintenance, integrity and shutdowns](#og-maintenance).

Also useful:

- [Zero Trust architecture](#sec-zero-trust): the ideas behind named people and small zones
- [Data pipelines](#sd-data-pipelines): buffers, order and late data in general
- [The data platform and digital twin](#og-data-platform): what happens with the values later

Questions for your own team:

- Which access from outside do we have, and when did somebody last use each one?
- Which of our averages ignore missing or bad values without telling anybody?

## Sources

- NIST, [SP 800-82 Rev. 3, Guide to Operational Technology Security](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-82r3.pdf), 2023: OT systems, segmentation, patching and access. A [draft of Rev. 4](https://csrc.nist.gov/pubs/sp/800/82/r4/ipd) came out in September 2026. Check the current state
- NCSC, UK, with partners, [Secure connectivity principles for operational technology](https://www.ncsc.gov.uk/collection/operational-technology/secure-connectivity), January 2026: [one central access way in the DMZ](https://www.ncsc.gov.uk/collection/operational-technology/secure-connectivity/principle-3)
- Canadian Centre for Cyber Security, [Alert AL17-015](https://www.cyber.gc.ca/en/alerts-advisories/malcode-affecting-triconex-industrial-safety-controllers), December 2017: Triton and the vendor's advice
- US Senate, [hearing on the Colonial Pipeline attack](https://www.govinfo.gov/content/pkg/CHRG-117shrg46569/html/CHRG-117shrg46569.htm), June 2021: old VPN profile, one factor, precaution, payment
- US Department of Energy, [Colonial Pipeline cyber incident](https://www.energy.gov/ceser/colonial-pipeline-cyber-incident), 2021: stop on 7 May, all markets again on 13 May. US Energy Information Administration, [Today in Energy](https://www.eia.gov/todayinenergy/detail.php?id=47996), May 2021: first restart on 12 May, normal operation on 15 May
- Microsoft Learn, [What is Azure IoT Operations?](https://learn.microsoft.com/en-us/azure/iot-operations/overview-iot-operations), December 2026: MQTT broker, OPC UA, ways to the cloud
- European Commission, [ATEX equipment](https://single-market-economy.ec.europa.eu/sectors/mechanical-engineering/equipment-potentially-explosive-atmospheres-atex_en), read on 25 December 2026: Directive 2014/34/EU
- [IECEx](https://www.iecex.com/), read on 25 December 2026: certification of equipment, services and people for explosive atmospheres
- IEC 62443 is a series of paid standards. This page explains only the idea of zones, conduits and security levels.
- Lagoon's numbers, the vendor and the pump are from the story.
