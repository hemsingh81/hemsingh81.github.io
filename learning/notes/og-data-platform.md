---
title: Ch 11 · The data platform and digital twin
track: Oil and Gas Domain
date: 2026-12-24
summary: How an energy company gets from 14 copies of the well list to one trusted source. Master data, sensor values, documents, OSDU, a digital twin without magic, where AI helps, and an honest value case with cost levers on Azure.
---

How many customers does your company have? Don't look it up. Would sales, support and finance all give the same number? After this page, you can answer such a question for the wells of an energy company. And you can build a data platform around the answer that people really use.

## Learning objectives

After reading this page, you'll be able to:

- Explain why well master data is difficult, and build a cross-reference for it
- Choose the right home for master data, sensor values, documents and 3D models
- Say in plain words what OSDU is, and when it fits
- Describe a digital twin in five levels, without magic
- Decide where AI can help and where a person must decide
- Calculate a value case and the largest cost lever of sensor data

## In short

Every project needs a list of wells. If no trusted list exists, each project makes its own copy. The copies drift apart, and after some years nobody can answer simple questions. The cure is one owner, one ID, and a table that connects all old names to it.

On this base you add sensor values, documents and models. A **digital twin** is then nothing mystic: it's a model of a real thing, connected to its data and used for a decision. **Start with one decision that somebody wants to make better. Then bring only the data that this decision needs.**

## The story

John, the operations director, has a simple question for the Monday meeting. "The well inspection budget is per well. So, how many wells do we have?"

"150 are producing," says Mary at once.

"I didn't ask how many produce. How many do we *have*?"

Emma, the drilling engineer, opens a list. "231."

"My system says 251," says James from maintenance.

"We pay insurance for 209," says someone from finance.

Everybody looks at Nisha, who will build the data platform. Nisha has collected the lists for two weeks. "I found 14 lists in 14 projects," says Nisha. "The smallest has 141 wells and the largest has 251. No two lists are equal."

"That's impossible," says John. "A well is a hole in the ground. You can count holes."

"You can't, really," says Emma slowly. "Heron 7 has one hole at the seabed. Below, it has two paths, because we drilled a second one from the side. Is that one well or two?"

"One," says Mary. "It has one wellhead."

"Two," says James. "I have two sets of steel pipe in there that can corrode."

Rohan whispers to Kavita. "So which list is wrong?"

"Maybe none," says Kavita. "Maybe they count different things and use the same word."

John closes the folder. "I need one number by Friday. And I need to know what it counts." (Numbers of the story.)

## Words you need

If you learn only three words now, take *wellbore*, *cross-reference* and *digital twin*. They carry the whole page.

| Word | Simple meaning |
|---|---|
| Master data | The basic list of things that all systems share, such as wells and equipment |
| Wellbore | One drilled path in the ground. A well can have several |
| Completion | Here: the equipment that lets a wellbore produce from the rock |
| Cross-reference | A table that connects the names in all systems to one ID |
| Golden record | The best agreed version of one thing, built from several sources |
| Time series | Values with time stamps, for example a pressure each second |
| Historian | A database for the sensor values of a plant |
| Quality flag | A mark that says if a value is good, bad or uncertain |
| OSDU | An open standard and platform for energy data |
| Lakehouse | Cheap file storage with tables and rules on top |
| Data product | A dataset with an owner, a promise and a description |
| Digital twin | A model of a real thing, connected to its data, for a decision |
| Functional location | The place where a machine does its job, also when the machine is replaced |

## Four kinds of data, four homes

"Which data is the most important?" asks Nisha.

"The sensor values," says Rohan. "There are billions of them."

"No, the smallest pile. Without the right well, your billions belong to nobody."

The data in this industry has four kinds, and each behaves differently. Follow the arrows, and you see which pile Nisha means.

```mermaid
flowchart TB
  M["Master data<br/>wells, equipment, places"]
  T["Time series<br/>pressure, flow, temperature"] --> M
  D["Documents<br/>reports, drawings, certificates"] --> M
  G["Ground data and 3D<br/>seismic, logs, models, scans"] --> M
  M --> Q["One question<br/>What do we know about Heron 7?"]
```

- Everything points to master data. If the ID is wrong, all four kinds are lost.
- So master data comes first. It's also the part that nobody shows in a demo.

The four kinds also grow and change in different ways. So one store can't serve them all well.

| Kind | Size | How it changes | Good home |
|---|---|---|---|
| Master data | Small | Slowly, with approval | Relational database with history |
| Time series | Very large | Every second, late values possible | Historian on site, time series store in the cloud |
| Documents | Large | By revision | Document system, plus a search index |
| Ground data and 3D | Very large files | Rarely, new versions | Object storage with a catalogue |

**Think of it like this:** a big library has books, newspapers, maps and films. Each needs another shelf. But all share one catalogue. The comparison stops here: a book has one title, and a well can have nine names.

### What is a well?

The word has several parts. PPDM, an association for data in this industry, published shared definitions with the name "What is a Well". In simple words:

- The **well** is the parent of everything below its starting point at the surface or seabed.
- A **wellbore** is one drilled path from there to one end point.
- A **wellbore completion** is one or more open zones that produce or inject together.

Read the diagram from the top. Each new box is another thing that somebody can count.

```mermaid
erDiagram
  FIELD ||--|{ WELL : "has"
  WELL ||--|{ WELLBORE : "has paths"
  WELLBORE ||--o{ COMPLETION : "opens zones"
  WELL ||--|{ WELL_ALIAS : "is known as"
  WELL ||--o{ WELL_STATUS : "has history"
  COMPLETION ||--o{ PRODUCTION_VOLUME : "is allocated"
```

So the question "how many?" needs a second word. How many wells, wellbores or completions? Heron 7, for example, is one well with two wellbores. Production people think in completions. Integrity people think in wellbores and steel. The regulator may use another definition again.

### Equipment has the same problem

A pump has a serial number. The place where it works has a tag, such as P-101. If the pump breaks, another one takes its place. The tag stays, but the machine is new.

"P-101 is old and shakes a lot," says Rohan, with the chart open.

"P-101 is three weeks old," says James. "You're looking at the pump before it."

If you store both as one thing, the new pump inherits the vibration history of the old one. Then your model learns nonsense. So keep the place and the machine apart, and connect them with dates. More about this is in [maintenance, integrity and shutdowns](#og-maintenance).

> **Mini-challenge:** a list says that the pump at P-101 had five failures in two years. Another list says that serial number 88-412 had two. Can both be right?

<details><summary>Answer</summary>

Yes. The place P-101 had five failures. Perhaps three different pumps stood there, and only two failures belong to 88-412. The first number says something about the place, for example a bad pipe layout. The second one says something about the machine.

</details>

## Time, units and quality flags

A value without context is only a number. Three small things cause most of the trouble.

**Units.** A pressure of 60 can be bar or psi. And "bar" can be measured from zero or from the air pressure outside. Store the original value with its unit, and convert in one known place.

**Quality flags.** Rohan looks at a new chart. "This well is very calm. The pressure hasn't moved for six hours."

"A producing well always moves a little," says Mary. "Your sensor is dead."

The control system knew it. It marks each value as good, bad or uncertain, but the interface had dropped the mark. Keep the flag up to the final chart, and show gaps as gaps.

**Time.** Sensors often write UTC, reports use local time, and the production day has its own start. At Banyan, a production day runs from 06:00 to 06:00 local time. This is normal in the industry, but new developers rarely know it.

> **Mini-challenge:** a well makes 480 barrels a day at a steady rate. It stops from 22:00 on 1 November until 04:00 on 2 November. How many barrels are lost on 1 November, by calendar day and by production day?

<details><summary>Answer</summary>

480 ÷ 24 = 20 barrels an hour, and 6 hours are 120 barrels. By calendar day, only 2 hours belong to 1 November, so 40 barrels. By production day, all 6 hours do, so 120 barrels. Both reports are right, and still they don't match.

</details>

## OSDU, lakehouse and data products

### What OSDU is

For decades, each application for ground data kept its data in its own format. A project then spent months moving data between tools.

"And OSDU is the product that repairs this?" asks John.

"First it's an agreement," says Kavita. "Like the shape of a plug. When all agree on the shape, many companies can sell you things that fit."

**OSDU** is run by The Open Group, and both energy companies and vendors take part.

It has three parts that you should know:

- **Common schemas** for things such as well, wellbore and log. So two tools mean the same with one word.
- **Common APIs** for storing, searching and reading data.
- **Rules in the data:** each record carries access groups and legal tags, for example the country of origin.

In June 2026, The Open Group published **version 1.0 of the OSDU Data Platform Standard**. It describes a defined set of APIs and isn't tied to one implementation. The community also builds open platform software, with its own releases. Cloud vendors offer managed versions. On Azure, one option is Azure Data Manager for Energy.

### When it fits, and when not

Banyan finds itself in the last row.

| Situation | Better choice |
|---|---|
| Much seismic, log and well data, many specialist tools | OSDU platform |
| Mostly production numbers, maintenance and cost data | Lakehouse |
| Live values for operators | Neither. Stay with the control system and historian |
| Both ground and business questions | OSDU for ground data, lakehouse for reports, same well ID in both |
| 150 producing wells and one small data team | Start with master data and a lakehouse. Look at OSDU when a tool needs it |

> **Limit:** a standard format doesn't clean your data. If you load 14 lists into OSDU, you have 14 lists with modern APIs. The cleaning and the ownership stay your work.

### Data products

A **data product** is a dataset that somebody offers like a service. It has an owner, a description, a quality promise and a way to ask for changes. For Banyan, the first one is "Wells". It has 218 rows, and it's probably the most valuable table of the company. How to write such a promise is explained in [data and AI governance](#ea-data-ai).

## A digital twin without magic

A vendor shows a beautiful 3D plant with glowing pipes and calls it a digital twin.

"Very nice," says James. "Which of these valves needs a test this month?"

The vendor turns the plant around once more.

A 3D picture can be useful, but it isn't the point.

A **digital twin** answers a question about a real thing with current data and a model. It can have five levels, and each one is useful alone. The 3D picture is only a part of level 2.

| Level | What you get | Example at Banyan |
|---|---|---|
| 1. Structure | IDs and connections: what belongs to what | Heron 7 has two wellbores and nine valves |
| 2. Context | Documents and 3D linked to these IDs | Click a valve, see its drawing and certificate |
| 3. Live | Current sensor values on the same IDs | Pressure behind the steel pipe, now |
| 4. Model | Calculation or forecast | Expected flow compared with measured flow |
| 5. Action | The result changes something in the plant | A person approves a new pump speed |

Most value starts at levels 2 to 4. For example, a new engineer finds the right valve in minutes and not in hours. Level 5 needs strong safety work, and in many plants it stays with the control system.

**Think of it like this:** a map app is a kind of twin of the roads. It knows the network, the traffic now and a forecast. It doesn't need photos of each house. The comparison stops at the consequences: a wrong turn costs you minutes, a wrong valve can hurt people.

Three questions show quickly if a twin project is healthy:

1. Which decision becomes better, and who makes it?
2. How old may the data be for this decision?
3. Who updates the model when the plant changes?

The third question ends many projects. For example, a pipe is moved in March, and in June the twin still shows the old way. A twin that isn't updated after a change is worse than none, because people trust it. So connect it to the change process of the plant, not to a yearly project.

## AI in this industry, and where people decide

AI can help, but the work here has real pressure and real gas. So read the last column first. It never says "the model".

| Task | What AI can do | Who decides |
|---|---|---|
| Search in reports and drawings | Find the passage, show the source and revision | The engineer reads the source |
| Read old well files | Suggest depth, dates and names from scans | A data person approves samples and unclear cases |
| Drilling | Warn that the pattern looks like earlier trouble | The drilling team on the rig |
| Pump and compressor health | Say which machine looks unusual, and why | Maintenance and operations plan together |
| Production | Suggest settings for a group of wells | The production engineer |
| Safety functions | Nothing in the safety loop | The certified safety system, and trained people |

### A search that knows revisions

At Banyan, Nikhil builds a document search for engineers. It uses a language model with retrieval: the system first finds passages, then writes an answer from them. The technique is explained in [RAG fundamentals](#rag-fundamentals).

Two checks make it safe enough for daily work. May this person read the document? And is this revision still the current one?

```mermaid
sequenceDiagram
  participant E as Engineer
  participant A as Assistant
  participant R as Rights service
  participant S as Search index
  participant D as Document system
  E->>A: Which test pressure for valve HV-207?
  A->>R: What may this person read?
  R-->>A: Groups and projects
  A->>S: Search, only these groups, only current revisions
  S-->>A: Passages with document, revision and page
  A->>D: Is this revision still current?
  D-->>A: Yes, revision 4
  A-->>E: Answer, with link and revision
  E->>D: Opens the page and checks it
```

Before the start, engineers wrote 200 real questions and judged the answers. Watch the last row. A wrong answer is worse than no answer.

| Result | Round 1 | Round 2, with revision filter |
|---|---|---|
| Right, with the right source | 164 (82%) | 171 (85.5%) |
| "I can't find this" | 22 (11%) | 24 (12%) |
| Wrong | 14 (7%) | 5 (2.5%) |

"After round 1, I wanted a larger model," says Rohan.

"Nine of the 14 wrong answers quoted an old revision," says Nikhil. "The model can read. We gave it old paper."

A filter on revisions helped more than a larger model. But 5 of 200 are still wrong, so the rule stays: **no number goes into a work order without a look at the source.**

## The data behind it

The most important table is the cross-reference. It connects each name in each system to one ID, with dates and a level of trust. Take the record of Heron 7. Maintenance calls this well HRN_007, and finance calls it H-7A.

```json
{
  "wellId": "W-0007",
  "preferredName": "Heron 7",
  "field": "HERON",
  "purpose": "OIL_PRODUCER",
  "status": { "value": "PRODUCING", "since": "2019-05-02" },
  "surfaceLocation": { "x": 412880.4, "y": 268114.9, "crs": "GRID-ZONE-A" },
  "wellbores": [
    { "id": "W-0007-00", "name": "Heron 7", "status": "PLUGGED" },
    { "id": "W-0007-01", "name": "Heron 7 ST1", "status": "OPEN" }
  ],
  "aliases": [
    { "system": "maintenance", "name": "HRN_007", "match": "EXACT_RULE" },
    { "system": "finance", "name": "H-7A", "match": "CONFIRMED", "by": "Emma" }
  ],
  "version": 6,
  "validFrom": "2026-11-30T09:12:00Z"
}
```

- `wellId` has no meaning inside. Names change, fields are sold, but the ID stays.
- `crs` is the coordinate system. The same numbers in two systems can be many metres apart.
- `match` says how a name was connected. So you can find and undo a wrong link, even one from Emma.

Typical traps in this data:

- **Meaning inside the ID.** "HER-P-007" becomes wrong when the producer changes into an injector.
- **Status without a date.** You can't repeat last year's report.
- **Deleted wells.** A closed well still has steel in the ground and duties for the owner. You can delete the row, but not the steel. So keep both.
- **Planned wells in the same list.** They have no hole yet. Mark them clearly.

The next query gives John an honest answer. It counts three things with three names.

```sql
SELECT w.field,
       COUNT(DISTINCT w.well_id)                              AS wells,
       COUNT(DISTINCT b.wellbore_id)                          AS wellbores,
       COUNT(DISTINCT CASE WHEN w.status = 'PRODUCING'
                           THEN w.well_id END)                AS producing_wells
FROM   well w
JOIN   wellbore b ON b.well_id = w.well_id
WHERE  w.status <> 'PLANNED'
GROUP BY w.field;
```

## Build it

Banyan's design on Azure starts small: master data, one feed of sensor values, one document source. Look for the arrow that goes back to the start.

```mermaid
flowchart TB
  A["Source systems<br/>drilling, maintenance, finance"] --> B["Match service<br/>rules and work list"]
  B --> C["Master data, Azure SQL<br/>wells and equipment"]
  H["Site historian"] --> I["Event Hubs<br/>only needed tags"]
  I --> J["Lakehouse<br/>raw, clean, ready"]
  D["Document system"] --> K["Search index<br/>current revisions"]
  C --> J
  C --> K
  C --> L["Service Bus<br/>well changed"]
  L --> A
  J --> M["Data products<br/>reports and models"]
  M --> N["Apps and twin views"]
  K --> N
```

- The arrow back from Service Bus is the key. Source systems receive changes, so they don't need their own copy.
- The historian stays the place for operators. The cloud gets a copy for analysis.
- Data flows out of the plant network in one direction. Why this matters is explained in [control systems and OT security](#og-ot).

### Matching names with a rule, then a person

This Python code cleans well names, and it never guesses. If the field is unclear, the name goes to a person.

```python
import re

FIELDS = {"HERON": "HERON", "HRN": "HERON", "H": "HERON",
          "DATEPALM": "DATEPALM", "DP": "DATEPALM"}

def parse(name: str):
    """'HRN_007 ST1' -> ('HERON', 7, 'ST1'). None means: a person must look."""
    text = re.sub(r"[^A-Z0-9]+", " ", name.upper()).strip()
    m = re.fullmatch(r"([A-Z ]+?) ?0*(\d+) ?(ST ?\d+)?", text)
    field = FIELDS.get(m[1].replace(" ", "")) if m else None
    if field is None:
        return None
    return field, int(m[2]), (m[3] or "MAIN").replace(" ", "")

assert parse("Heron-7") == parse("HRN_007") == parse("h 07") == ("HERON", 7, "MAIN")
assert parse("Heron-7 ST1") == ("HERON", 7, "ST1")      # another wellbore, same well
assert parse("Date Palm 112") == ("DATEPALM", 112, "MAIN")
assert parse("Well 7") is None                          # which field? don't guess
assert parse("Heron 7-1") is None                       # not well 71
```

A name alone isn't proof. The service also compares the position, the drilling date and the official number. Two of three must agree before a link becomes automatic.

### The largest cost lever: sensor values

"Which sensor values do you want in the cloud?" asks Nisha.

"All of them, every second," says Rohan. "Storage is cheap."

"We have about 80,000 tags. Take 16 bytes for each value, before compression, and do the sum."

| Way | Values a day | Raw size a day |
|---|---|---|
| Everything, each second | 6.9 billion | about 111 GB |
| Only real changes, about 5% | 346 million | about 5.5 GB |

A tank at rest, for example, sends the same level 28,800 times in a night of eight hours. Historians have had an answer for decades. They store a value only when it moves more than a small limit. So ask for the change data, and agree on the limit with the engineers. For some machines, such as large compressors, you need the fast raw data. Then copy only these tags.

More cost levers:

- Keep about 90 days in a fast store and the rest in cheap files. With change data, that's only about 500 GB in the fast store.
- Stop heavy compute at night, if nobody needs it.
- Give each data product an owner who sees its monthly cost.
- Delete copies. The 14 lists also had 14 nightly jobs.

### Decisions and when the other option is better

The last row needed the longest meeting.

| Decision | Our choice | The other option is better when |
|---|---|---|
| Master data | Small own service plus work list | You already own a master data product that people use |
| One platform or several stores | Several stores, one ID | You have only one kind of data |
| Order of work | One use case at a time | A law or a sale of a field forces a complete list |
| Twin tool | Start with links and simple screens | Many connected things need a graph. One option is Azure Digital Twins |
| Who owns the well list | The business: Emma for wells, James for equipment | Never IT alone. IT can't decide what a well is |

### What to log and test

- **Log** every link between names: rule or person, date, and the old value.
- **Test** the matching with 100 known hard cases, and run them after every rule change.
- **Test** unmatched names. They must go to the work list, not disappear.
- **Measure** how many sensor values arrive with a bad flag, for each site and day.
- **Measure** usage: which data product was used by whom last month?

## A worked example

It's Friday, and John wants one number. This is how Nisha and Emma got there.

| Step | Names or wells left |
|---|---|
| All rows in 14 lists | 2,604 |
| Different spellings | 702 |
| After cleaning: case, zeros, spaces, short forms | 318 |
| After matching with official number and position | 231 |
| After a person checked the rest | **218** |

The last 13 were the interesting ones. Nine were wellbores that looked like wells. Three were planned and never drilled. One well was in the list twice, with an old coordinate system. No program could decide this alone.

John gets the number, and the words that belong to it:

| | Producing | Injecting water or gas | Closed or waiting | Wells | Wellbores |
|---|---|---|---|---|---|
| Heron | 40 | 12 | 8 | 60 | 73 |
| Date Palm | 110 | 22 | 26 | 158 | 178 |
| **Banyan** | **150** | **34** | **34** | **218** | **251** |

So Mary was right with 150 producing wells. James was right with 251, because the maintenance system counts wellbores. John's budget needs 218, plus extra work for the 33 additional wellbores.

"So you were both right," says John, "and I still had no number."

**Is the platform worth its money?** Nikhil and Nisha make an honest sum for John. The hour of an engineer costs 80 story credits.

| Benefit in a year | Sum | Credits |
|---|---|---|
| Less searching | 120 engineers × 1 hour × 44 weeks × 80, only half counted | 211,200 |
| No new copies | 4 projects × 25 days × 8 hours × 80 | 64,000 |
| No care for old copies | 14 lists × 6 days × 8 hours × 80 | 53,760 |
| **Together** | | **328,960** |
| Running cost of the platform | | −240,000 |
| **Left each year** | | **88,960** |

Building it costs 400,000 credits. So it needs about **4.5 years** to pay back. John looks at the table. "That's not a good investment."

"No," says Nisha. "Not for searching alone. Now add one decision." Mary's team compares expected and measured flow for each well, every morning. If this brings back only 30 barrels a day, at 40 credits margin, it's 30 × 365 × 40 = 438,000 credits a year. Now the platform pays back in about **nine months**.

John agrees to the first step, with one condition. The 30 barrels are a guess until Mary's team measures them. After six months, they will look at the real number together.

**After six months.** Ten of the 14 lists are switched off. The morning check brings about 22 barrels a day, not 30. That's still 321,200 credits a year.

**The last four lists.** They're still alive, because two old applications can't read from outside. Finance still says 209, because its contract with the insurer uses another definition. The difference is now written down, and that's enough.

## What the story left out: taking over a field's data

The story stops before one common case: the company buys a field, with many wells, from another operator. The new owner gets files, databases and drawings, often with different names and units. This section is about moving that information, not about running the field.

The easy mistake is to load everything in one go, or to start with the largest set, such as years of sensor history. On the first day, the people responsible need something else: the records that the site's safety and legal duties depend on. These are, for example, current well status, barrier records, open permits to work and overdue equipment checks. The operations and safety specialists decide that list. The data team doesn't.

**Plan it in waves.** This order is for illustration.

| Wave | Data | Proof before moving on |
|---|---|---|
| 1 | Records needed from day one | A named specialist has checked and accepted them |
| 2 | Production figures and partner or government reporting | Totals match the seller's last reports |
| 3 | History and documents | Counts and samples match the source |

Keep the seller's ID and name for every well next to your own ID. Record the unit and the reference point for each depth, and don't convert what you don't understand. A missing or doubtful item goes on a list with an owner. Never fill it with a guess.

Ask early how long you may still use the seller's systems, because that date shapes the plan. To see that the move works, take a sample of wells and compare the new records with the source files. Then ask the people who use them to confirm them. A loaded row isn't yet a trusted row.

## What goes wrong

Most of these mistakes have little to do with technology.

| Mistake | What you see | What to do |
|---|---|---|
| Load everything first, ask later | A full lake that nobody visits | Start with one decision and its data |
| "Well" is never defined | Every report has another total | Write down three definitions, use three names |
| A new list as copy number 15 | One more wrong list | Switch old copies off, count them in public |
| Quality flags are lost | Broken sensors look like calm wells | Carry the flag up to the chart |
| 3D first | A nice demo, no users after a month | Links and documents first, 3D where it helps |
| IT owns the definitions | Endless discussions, slow approvals | Named business owners with time for it |
| AI answers from old revisions | A wrong pressure with a nice sentence | Filter on the current revision, show the source |
| Value only as hours saved | The budget is cut next year | Add a measured operational result |

## Say it in an interview

**1. "How would you start a data platform for an energy company?"**

> "I wouldn't start with the platform. I'd start with one decision that costs money today. For example, which wells produce less than expected this morning? Then I look at what it needs: the well list, the last well test, some sensor values. The well list is usually the first real problem, because each system has its own names. So I build one ID and a cross-reference, with an owner from the business. After that I add one feed at a time. I measure two things: how many old copies are switched off, and if the decision really got better."

Put your own example here: a platform or a shared list that you started from one concrete question.

**2. "What is a digital twin?"**

> "For me it's a model of a real thing that is connected to its current data and used for a decision. It has levels. First the structure: what belongs to what. Then documents and drawings on the same IDs. Then live values. Then a calculation, for example expected flow against measured flow. Only the last level changes something in the plant, and that needs strong safety work. A 3D view can help, but it isn't the core. My first question is always who updates the twin when the plant changes. Without an answer, people will soon trust a wrong picture."

Put your own example here: a model or dashboard that had to follow changes in the real world.

**3. "When would you use OSDU?"**

> "When a company has much ground data, such as seismic, logs and wells, and many specialist tools need it. OSDU gives common schemas and APIs, and access and legal rules sit on each record. Version 1.0 of the standard came out in June 2026, so the target is more stable now. For production reports, maintenance and cost, a normal lakehouse is often simpler. Many companies need both, with the same well ID. And I'd say one thing early: the standard doesn't clean the data. If nobody owns the well list, OSDU will store the confusion very neatly."

Put your own example here: a standard that you adopted or refused, and the reason.

## Check your understanding

**1. Why were 218 wells and 251 wellbores both right answers?**

<details><summary>Answer</summary>

They count different things. A well can have several drilled paths. 33 wellbores are second or third paths of existing wells.

</details>

**2. Why shouldn't an ID contain the field or the purpose of a well?**

<details><summary>Answer</summary>

These things can change. A producer can become an injector, and a field can be sold or renamed. Then the ID says something wrong, and changing it breaks all links.

</details>

**3. A platform saves 100,000 credits a year and costs 60,000 a year to run. Building it costs 200,000. When is it paid back?**

<details><summary>Answer</summary>

It leaves 40,000 a year. 200,000 ÷ 40,000 = 5 years. That's long, so look for a use case with an operational result.

</details>

**4. The first test of the document search had 14 wrong answers. Why did a larger model not solve it?**

<details><summary>Answer</summary>

Nine of them came from old revisions in the index. The model repeated its source correctly. A filter on current revisions removed these nine.

</details>

**5. Why do you copy only changes and not all sensor values?**

<details><summary>Answer</summary>

Most values stay the same for a long time. With only 5% real changes, the raw size falls from about 111 GB to 5.5 GB a day. The needed information is still there, if the limit is agreed with the engineers.

</details>

## Key takeaways

- **Define the thing before you count it.** Well, wellbore and completion are three different numbers.
- One ID without meaning, plus a cross-reference, beats a big cleaning project.
- Rules connect most names. The last few need a person who knows the field.
- OSDU gives shared schemas and APIs for ground data. It doesn't give you clean data or owners.
- A digital twin is a connected model for a decision. It dies when nobody updates it.
- Count platform value in better decisions, and measure it after the start.

## What next?

- Next chapter: [Emissions, flaring and the energy change](#og-emissions), where a satellite checks your data
- Raw, clean and ready layers in detail: [Delta Lake and streaming pipelines](#de-delta-streaming)
- How to test a search assistant: [golden datasets](#llmops-golden-datasets)
- Where drilling data comes from: [Wells and drilling data](#og-wells)

Questions for your own team:

- Which list in our company has the most copies, and who owns the original?
- Which decision got better because of our data platform? Can we show a number?

## Sources

- The Open Group, [OSDU Data Platform Standard, version 1.0](https://www.opengroup.org/The-Open-Group-Releases-OSDU%C2%AE-Data-Platform-Standard-Version-1.0), June 2026
- The Open Group, [OSDU Forum](https://www.opengroup.org/osdu-forum/home): the community and its releases
- PPDM Association, [What is a Well, components](https://whatisawell.ppdm.org/components): well, wellbore and completion
- Microsoft, [Azure Data Manager for Energy overview](https://learn.microsoft.com/en-us/azure/energy-data-services/overview-microsoft-energy-data-services), [entitlements](https://learn.microsoft.com/en-us/azure/energy-data-services/concepts-entitlements) and [legal tags](https://learn.microsoft.com/en-us/azure/energy-data-services/how-to-manage-legal-tags): managed OSDU platform, access groups, country of origin
- Microsoft, [What is Azure Digital Twins](https://learn.microsoft.com/en-us/azure/digital-twins/overview): models and a graph of connected things
- All counts, values and test results of Banyan are numbers of the story.
