---
title: Ch 4 · Building a plant, from idea to steel
track: Oil and Gas Domain
date: 2026-12-24
summary: How a gas plant is planned, designed and built by several companies, why tags, drawings and revisions decide about cost and safety, and how one register for tags and documents keeps the wrong drawing away from the steel.
---

Imagine a drawing in your hand. It shows one piece of pipe, with every size and every weld. The paper is clean, and there's a number in the corner. Would you cut steel from it? After this page, you can say what you must check first. You can also follow a plant from the first idea to finished steel, and design the register that all its companies need.

## Learning objectives

After reading this page, you'll be able to:

- Explain the stage gates of a large project, and what is decided at each one
- Compare the main contract types between owner and contractor
- Read a tag number and explain why it's the key to all plant data
- Control revisions, so that only one valid drawing reaches the site
- Calculate progress with earned hours, and see where the number can lie
- Design a tag register and a document flow for several contractors

## In short

A plant is built twice: first in documents and data, then in steel. If the documents are wrong, the steel is wrong. The project moves through **gates**. At each gate, the owner decides: go on, change, or stop. The most important gate comes before the big money, because changes on paper are cheap and changes in steel are not.

Two things hold the project's data together. The **tag** is the name of a place in the plant, for example one pump. The **revision** says which version of a drawing is valid. When many companies work at the same time, both need one register with clear rules. A shared folder isn't enough, because a folder can't say "this drawing was valid yesterday".

## The story

Tuesday morning on the building site of Lagoon Train 2. The piping crew has a problem. Two people hold the same drawing of the same pipe. The numbers in the corner are equal. The pipe isn't.

"Mine has a valve here," says one.

"Mine doesn't," says the other. "And my pipe has a thicker wall."

At nine, Robert, the commissioning manager of Train 2, stands in the site office. Next to Robert, someone has put two piles of paper on a table. "Thirty-one," says Robert. "Thirty-one drawings with the same number and two revisions. And both revisions are on my site."

"Which one is right?" asks Arjun.

"The newer one. I hope."

"We sent revision 3 two weeks ago," says the document controller of the main contractor on the phone. "With a transmittal. Your system confirmed it."

"The system confirmed it," says Robert. "And who told the crew?"

Nobody answers. Amit opens the folder of the piping subcontractor. There are 2,600 drawings in it. The folder is called "Latest". The newest file is 16 days old.

"How many pipes have we already built from the old ones?" asks Robert.

"I don't know yet," says Arjun.

"Then nobody welds until you know." Robert turns to the window. Outside, a crane stops. "One day of this crew costs more than your last invoice."

(Numbers of the story.)

## Words you need

Watch the words *revision*, *transmittal* and *IFC*. This morning's problem sits exactly between them.

| Word | Simple meaning |
|---|---|
| Owner | The company that pays for the plant and will run it, here Banyan |
| FEED | Front-end engineering design: enough design to know the cost and the risk |
| EPC | Engineering, procurement and construction, often one contract for all three |
| Tag | The unique name of a place or function in the plant, for example a pump |
| P&ID | Piping and instrumentation diagram: the main drawing that shows how all is connected |
| Isometric | A drawing of one piece of pipe with all sizes and welds |
| Spool | A piece of pipe that is made in a workshop and mounted on site |
| Line list | A table with each pipe, its fluid, size, pressure and temperature |
| Revision | A numbered version of a document |
| Transmittal | A formal delivery note for documents, with a list, a reason and a confirmation |
| IFC | Issued for construction: this version may be built |
| As-built | The document shows what was really built |
| Interface | A place where the work of two companies meets |
| Earned hours | Planned hours of the work that is really done |

## From idea to operation

A large plant takes many years. The industry cuts this time into stages, and puts a **gate** after each one. Names differ between companies, but the idea is almost always the same. Look at the dotted arrows too: a project may go back, and it may stop.

```mermaid
flowchart TB
  A["Appraise<br/>Is there a business?"] -->|"gate 1"| B["Select<br/>Which of the options?"]
  B -->|"gate 2"| C["Define<br/>FEED: scope, cost, plan"]
  C -->|"gate 3, the big decision"| D["Execute<br/>design in detail, buy, build, test"]
  D -->|"gate 4, start-up"| E["Operate<br/>run and improve"]
  C -.->|"not good enough"| B
  B -.->|"no business"| X["Stop"]
```

- In **Appraise**, a few people work with rough numbers.
- In **Select**, the team compares options and chooses one. The largest influence on the cost is here.
- In **Define**, FEED makes the chosen option clear. At the end, the owner takes the **final investment decision**.
- In **Execute**, thousands of people work, and almost all of the money is spent.
- In **Operate**, the plant earns the money back. Some companies count a check after one year as a gate too.

Why so much work before the big decision? Compare it with building a house. To move a kitchen on paper takes one evening. To move it when the walls stand takes weeks. The comparison stops at the size. In a plant, one moved pump changes pipes, cables, concrete, steel and safety studies.

> **Mini-challenge:** the project is late in Define. Somebody proposes: "Let's take the investment decision now and finish FEED during construction. We save four months." What do you ask?

<details><summary>Answer</summary>

Ask which parts of the design are still open, and what depends on them. If the open part is a fence, the risk is small. If it's the size of the main compressor, everything around it can change later in steel. Some projects overlap stages on purpose, but then with a list of open points, an owner for each and money for changes.

</details>

### Who signs what: four contract types

The contract decides who carries the risk, and this also decides who shares data willingly. Read the last column first. It tells you how easily you'll get data.

| Contract | How it's paid | Who carries the risk of higher cost | Effect on data |
|---|---|---|---|
| EPC, lump sum | One fixed price for all | Mostly the contractor | The owner sees less. Write data needs into the contract |
| Reimbursable | Real hours and cost plus a fee | Mostly the owner | The owner may look at everything, and must |
| EPCM | A fee for design and management. The owner has the contracts with the builders | Mostly the owner | Many contractors, many interfaces |
| Unit rates | A price for each metre or tonne | Shared: price with the contractor, quantity with the owner | Measured quantities must be right |

At Train 2, the main contractor has an EPC contract with a fixed price. The compressor comes from another company as a finished package. A third one does the civil work.

So "just give us your data" isn't a technical wish. With a fixed price, each extra file is work that somebody must pay for. For example, Arjun asks for the line list as a table and gets a PDF. The contract says "list", and a PDF is a list.

**What isn't written in the contract will arrive late, or as a scan.** [Contract models and change](#win-contracts) shows the same from the side of an IT supplier.

## Tags and drawings

### The tag is the name of the place

Each pump, valve, instrument and vessel gets a **tag**. This is how a typical one is built:

> `20-P-101A` = area 20 · P for pump · number 101 · A, the first of two equal pumps

For instruments, many projects use letters from the standard ISA-5.1. The first letter says what is measured, and the next letters say what the device does. So `PT` is a pressure transmitter, and `TIC` is a temperature indicator and controller. Each project has its own rules on top.

One difference is very important for your data model:

| | Tag | Equipment item |
|---|---|---|
| What is it? | The place and its job | The real thing with a serial number |
| Example | `20-P-101A`, "pump the condensate" | Pump with serial number 77-4410 |
| When does it end? | When the plant changes | When the pump is broken or replaced |
| Who needs it? | Design, operation, safety | Maintenance, warranty, spare parts |

The tag is like a job in a company, and the equipment is the person who does it. People come and go, and the job stays. [Maintenance and integrity](#og-maintenance) continues with this.

Train 2 has about 48,000 tags in 212 systems.

### The documents that matter most

You don't need to design a plant. But you should know these five:

1. **Process flow diagram:** the plant on one or a few pages, with the main flows.
2. **P&ID:** the detailed map of pipes, valves and instruments. Almost all other lists come from it.
3. **Line list:** each pipe with fluid, size, pressure, temperature and material.
4. **Data sheet:** the requirements for one tag, for example a pump.
5. **Isometric:** one piece of pipe, ready for workshop and site.

A line number is a small sentence too. `8"-HC-2041-B1-H` could mean: 8 inch, hydrocarbon, line 2041, material class B1, with heat insulation. The material class is important. It says which steel and which wall are allowed for this pressure and temperature. A wrong class on a drawing isn't a typing mistake but a safety risk.

### One document, many revisions

A drawing goes through several steps. Only one state in this diagram allows you to build.

```mermaid
stateDiagram-v2
  [*] --> InWork
  InWork --> ForReview : sent to the owner
  ForReview --> InWork : comments
  ForReview --> IFC : approved, may be built
  IFC --> Superseded : a newer revision is IFC
  IFC --> AsBuilt : checked against the real plant
  AsBuilt --> [*]
  Superseded --> [*]
```

- Many projects use letters for early revisions (A, B, C) and numbers for construction (0, 1, 2, 3). Ask for the rule, don't guess it.
- Only one revision of a document can be IFC at one time. This is the rule that was broken on the site.
- **Superseded** is the dangerous state. The old drawing still looks perfect. For example, revision 2 is valid at breakfast. At noon, revision 3 is issued, and the paper in the crew's hands doesn't change its colour.

A **transmittal** moves documents from one company to another. It lists each document with its revision, says why it's sent, and asks for a confirmation. But "received" is a word with three meanings: the server has it, the document controller has it, or the crew has it. Only the third one helps.

## Interfaces and changes

### Where two companies meet

Robert draws two lines on the back of an old drawing. They almost meet.

"Here the compressor vendor ends, at this flange," says Robert. "And here the pipe of the main contractor starts, at the same flange. One drawing says 2,400 mm above the floor. The other says 2,440."

"Who made the mistake?" asks Arjun.

"Nobody. Each company did *its own* work correctly."

"It's only four centimetres."

"Steel isn't good at compromises," says Robert.

Most surprises happen at such a border between two contracts.

So each interface gets an entry in an **interface register**. Here is one. Which field do people forget most easily?

| Field | Example |
|---|---|
| Number | IF-0112 |
| Between | Compressor vendor and main contractor |
| What | Position and size of the outlet flange of the compressor |
| Who gives, who needs | Vendor gives, main contractor needs |
| Needed on | 12 May, because then the pipe is designed |
| Status | Agreed by both on 9 May, with drawing and revision |

It's the date. An answer that comes after the design is a change.

### Two kinds of change

People say "change" and mean two different things. Often you need both.

| | Management of change (MOC) | Contract variation |
|---|---|---|
| Question | Is it safe and technically right? | Who pays, and how much time does it need? |
| Who decides | Engineers and safety specialists | Owner and contractor, project leaders |
| Example | A valve with another material | The owner wants one more valve |
| If you skip it | A hidden danger | A fight about money at the end |

During design and construction, some companies have a separate process for technical changes and use the name MOC only for a running plant. Ask how your project calls it. [Process safety](#og-safety) shows MOC in operation.

> **Limit:** software can check that both processes have a signature. It can't judge if the change is safe. If an application offers a button "approve all", somebody will press it on a Friday evening.

## Progress that you can trust

A project director asks every week: "Are we 40% or 50% done?" Counting is hard, because a tonne of large pipe is quick and a tonne of thin pipe is slow. So the industry counts **earned hours**. Each piece of work gets a budget in hours. When a step is done, you earn its planned hours, no matter how long it really took.

### Fixed steps, not feelings

First, agree on the steps and their weight. This is an example for pipe:

| Step, for one spool with a budget of 100 hours | Weight | Earned in total |
|---|---|---|
| Made in the workshop | 40% | 40 hours |
| Mounted on site | 30% | 70 hours |
| Welded or bolted | 15% | 85 hours |
| Pressure tested | 10% | 95 hours |
| Cleaned, open points closed | 5% | 100 hours |

"Almost done" doesn't exist here. A mounted pipe with half of its welds has earned 70 hours, not 80. You may use finer steps, but don't use opinions.

### The sum for Train 2

Here is the main building work at the end of the month, in thousands of hours. Concrete is finished, and steel almost. So is the project half done?

| Work | Budget | Done | Earned |
|---|---|---|---|
| Concrete | 40 | 100% | 40 |
| Steel structure | 30 | 90% | 27 |
| Pipe | 100 | 45% | 45 |
| Electrical and instruments | 60 | 10% | 6 |
| Insulation and paint | 20 | 0% | 0 |
| **Sum** | **250** | | **118** |

- Progress: 118 ÷ 250 = **47.2%**
- The plan for today says 130, which is 52%
- Schedule: 118 ÷ 130 = **0.91**. Below 1 means late
- Hours really used: 131. Productivity: 118 ÷ 131 = **0.90**. Below 1 means that the work needs more hours than planned
- If this goes on: 250 ÷ 0.90 = about **278 thousand hours** at the end, not 250

"The teams worked 131 and earned 118," says Rohan. "Where are the other 13?"

"In waiting, in searching, and in doing things twice," says Robert. "Thirteen thousand hours. And look at the electrical work. It stands at 10%, and concrete alone has never started a plant."

### Where this number can lie

- **Easy work first.** Large straight pipe brings many hours quickly. Difficult connections stay open.
- **By area, not by system.** 90% in each area can mean that no single system is complete. For example, the pump in area 20 is mounted, but its cable from area 40 is missing. This is the big theme of [Chapter 5](#og-completions).
- **Rework.** If a finished spool must be cut, its hours must be taken away again. Many reports never go down. Then they're not true.
- **Documents.** "Drawing issued" isn't the same as "drawing correct".

> **Mini-challenge:** Five spools with a budget of 100 hours each are made, but not yet mounted. Then the drawing changes and they must be made again. What happens to the earned hours? What happens to the hours used?

<details><summary>Answer</summary>

Each spool had earned 40 hours. So 5 × 40 = 200 earned hours go back to zero until the new spools are made. The hours used stay, and the repair adds more. So progress falls and productivity gets worse. That's painful, but it's the truth.

</details>

## One shared picture from several companies

On a large project, the owner, the main contractor and other contractors keep their own tools. They also have different interests, set by their contracts. You rarely get one tool, so aim for one agreed picture.

Three delivery firms bring parcels to one building. You don't buy their vans. You agree one address list and one way to report "delivered".

Start small:

1. Ask what decision the picture must support, for example "can this part start?"
2. List the fewest fields for it: tag, system, status, open items, date.
3. Agree common names: one tag list and one meaning for each status. Keep a mapping table from each tool.
4. Agree how data arrives: a file or an API, how often, and what happens when it fails.
5. Show the source and age of every value.

When a company won't share, read the contract with your contract manager. Ask what it fears: extra work, blame or numbers out of context. A small list once a week is easier to accept than full access. Give something back, such as a report of errors in their data.

When two sides use the same system, keep shared facts apart from private notes. A test result is a fact for both. A company's own forecast or cost comment can stay private. Write down who owns each field and who may change it.

The mistake people make is to merge everything quietly. One wrong or surprising number, and each side returns to its own spreadsheet.

## Changing tools in the middle of a project

Someone may want to replace a working system while the project runs. The new tool may be better, and the move may still be a bad idea now.

You can buy a better oven, but not while the wedding dinner is inside the old one.

First ask what hurts. Is it the tool, the data, the process or the training? A new tool with the same bad tag list gives the same bad answers.

Then compare both paths honestly:

| Question | Why it matters |
|---|---|
| How much open work and signed proof is inside? | It must move and stay provable |
| Who is under pressure in the next months? | They must learn the new tool then |
| Can you repair the pain around the old tool? | A report or data clean-up may be enough |
| What if you stay? | Data loss or the end of support can force a move |

If you must change, move in parts. Start with work that hasn't begun, and leave nearly finished parts in the old tool. Name one home for each system at any time. Check counts and signatures after each move, and keep a way to read the old records.

The mistake people make is to count licence and import cost only. The large cost is the lost attention of the team while the work can't wait.


## The data behind it

This is the core of the model for Train 2. Look for the box RECEIPT. On Tuesday, nobody could say who had really received the drawings.

```mermaid
erDiagram
  SYSTEM ||--o{ SUBSYSTEM : "is divided into"
  SUBSYSTEM ||--o{ TAG : "contains"
  TAG ||--o{ EQUIPMENT_ITEM : "is filled by, over time"
  TAG }o--o{ DOCUMENT : "is shown on"
  DOCUMENT ||--|{ REVISION : "has"
  REVISION }o--o{ TRANSMITTAL : "is sent in"
  TRANSMITTAL ||--o{ RECEIPT : "is confirmed by"
  INTERFACE_POINT }o--o{ TAG : "touches"
  CHANGE }o--o{ REVISION : "causes"
```

- **Tag to document** is many to many. When a pump changes, this link tells you which 14 drawings need a check.
- **Receipt** has a level: server, document controller, or work place.
- **Tag to subsystem** isn't important for the builders. It's very important for start-up. So fill it early.

The database should make the main mistake impossible. This SQL allows only one IFC revision for each document.

```sql
CREATE TABLE document_revision (
  document_no   VARCHAR(40)  NOT NULL,
  revision      VARCHAR(5)   NOT NULL,
  status        VARCHAR(12)  NOT NULL
    CHECK (status IN ('IN_WORK','REVIEW','IFC','SUPERSEDED','AS_BUILT')),
  file_sha256   CHAR(64)     NOT NULL,
  issued_at     DATETIMEOFFSET NULL,
  PRIMARY KEY (document_no, revision)
);

CREATE UNIQUE INDEX one_ifc_per_document
  ON document_revision (document_no)
  WHERE status = 'IFC';
```

- The filter in the index does the work. Azure SQL and PostgreSQL can both do this.
- The fingerprint of the file (`file_sha256`) shows if two files with the same name are really equal.
- To issue revision 3, one transaction sets revision 2 to `SUPERSEDED` and revision 3 to `IFC`.

### Handover of information

At the end, the owner doesn't only get a plant. The owner also gets the information to run it: tags, equipment data, drawings, certificates, manuals. This is called **information handover**.

"Then we collect it at the end," says Rohan. "Once, and complete."

"At the end, the people who know the answers have already left," says Kavita. "Ask them while they still have a desk here."

The industry has a common specification for it, **CFIHOS**. It's a project of the producers' association IOGP. In simple words, it's a shared dictionary: names for kinds of equipment, their properties and the documents that each kind needs. It saves the work of inventing a new list for each project.

"The report says 85% for all tags," says Amit. "That's not bad."

"And for my pressure relief valves?" asks Robert.

Amit counts. Train 2 has 320 of them, and each needs 10 values. That's 3,200 values. Today 2,240 are filled.

- 2,240 ÷ 3,200 = **70%**
- So 960 values are missing, and all of them belong to safety devices.

Measure completeness by what matters, not by the average.

### Typical traps

- **Tags with small differences:** `20-P-101A`, `20P101A`, `P-20101-A`. Write one format rule and check it at the door.
- **Reused tags.** A deleted tag comes back for another device. Never use a number twice.
- **Excel in the middle.** An Excel sheet cuts leading zeros and turns some tags into dates.
- **Same revision, other content.** Somebody repairs a small mistake and doesn't raise the revision. The fingerprint finds it.
- **Lists without a source.** Three tag lists, and each team believes in its own.

## Build it

The project has at least four companies with their own systems. You can't replace them. So build a **register** in the middle: small, strict and open to all.

```mermaid
flowchart TB
  A["Main contractor<br/>document system"] --> D["Intake<br/>check number, revision, fingerprint"]
  B["Compressor vendor<br/>files and lists"] --> D
  C["Civil contractor<br/>files and lists"] --> D
  D -->|"not valid"| E["Back to sender<br/>with the reason"]
  D --> F["Register on Azure SQL<br/>tags, documents, revisions"]
  F --> G["Files<br/>Azure Blob Storage, never changed"]
  F --> H["Events<br/>revision issued, superseded"]
  H --> I["Site tablets<br/>valid drawing, also offline"]
  H --> J["Workshop<br/>stop list"]
  F --> K["Completions system<br/>tag to subsystem"]
  F --> L["Handover to operations"]
```

- The register doesn't draw and doesn't design. It knows **what is valid**.
- "Superseded" is a separate event. It goes to everybody who received the old revision.
- Files never change. A new content gets a new name, so an old link still shows the old file.
- The compressor vendor may see its own documents and the shared interfaces, and nothing else.

### Decisions and when the other option is better

The third row is the unpopular one. A blocked drawing always has an owner who is in a hurry.

| Decision | Our choice | When the other option is better |
|---|---|---|
| One shared system for all, or a register that connects? | Register. Each company keeps its system | One system, if the owner says so in the contract from day one |
| Send files or send links? | Links, plus an offline copy on tablets | Files, for a small workshop without access |
| Block a drawing with a wrong tag? | Block, with a clear reason | Accept with a warning, in an early design phase |
| Paper on site? | Allowed, with a code to scan | No paper, if tablets work everywhere, also in hot areas with gas risk |

The last row needs a note. In areas where gas can be present, normal tablets aren't allowed. Special devices exist, and they cost more. Ask the site safety people before you promise "tablets for all".

### The intake must be safe to repeat

Contractors send the same transmittal twice, or in the wrong order. This C# code handles both.

```csharp
public enum Intake { Added, AlreadyKnown, OlderThanCurrent, SameRevisionOtherFile }

public sealed record Revision(string DocumentNo, int Number, string Sha256);

public sealed class DocumentHistory
{
    private readonly SortedDictionary<int, Revision> _all = new();

    public Revision? Current => _all.Count == 0 ? null : _all.Values.Last();

    public Intake Receive(Revision r)
    {
        if (_all.TryGetValue(r.Number, out var known))
            return known.Sha256 == r.Sha256
                ? Intake.AlreadyKnown
                : Intake.SameRevisionOtherFile;   // a person must decide

        bool older = Current is { } c && r.Number < c.Number;
        _all.Add(r.Number, r);
        return older ? Intake.OlderThanCurrent : Intake.Added;
    }
}
```

- The same file twice changes nothing.
- An older revision that arrives late is stored, but it never becomes current.
- The same revision with another content is an incident, not an update.
- This short version knows only numbers. For letters, add the project's rule for the order.

**What to log and test**

- Measure the time from "issued" to "confirmed at the work place". This is the number that was missing.
- Compare the current revisions of all companies each night and report differences.
- Test: transmittal 5 arrives before transmittal 4.
- Test: a tablet was offline for three days. It must say "last check: three days ago" and not "valid".
- Keep who opened which revision, and when. After a mistake, you need the list in an hour, not in a week.

## A worked example

Back to Tuesday. No welding until we know. Arjun and Amit don't read 2,600 drawings. They compare two lists: the main contractor's register and the subcontractor's folder.

```sql
SELECT c.document_no, c.revision AS valid_rev, s.revision AS site_rev
FROM   contractor_register c
JOIN   site_folder s ON s.document_no = c.document_no
WHERE  c.status = 'IFC'
  AND  s.revision <> c.revision;
-- 31 rows
```

The query needs a second. To get both lists into the same form needs three hours. A second query looks for drawings that are in only one of the lists. It finds none. By lunch, they have 31 numbers, and the crew may weld all the other pipes again.

Then a pipe engineer goes through the 31 with the workshop:

| What happened with the pipe | Drawings |
|---|---|
| Not started yet | 9 |
| Made from the new revision | 10 |
| Made from the old revision, change has no effect on the steel | 7 |
| Made from the old revision, must be changed | 5 |
| **Sum** | **31** |

Of the five, four have a valve in the wrong place. The fifth is worse. The new revision has a thicker wall, because the pressure in this line was raised. The pressure test might find such a pipe, or it might not. "Might" isn't a word that Linda, the head of process safety, accepts.

**The cost:**

- 5 spools × 60 hours of rework = 300 hours
- At 40 story credits an hour: **12,000 credits**
- 200 earned hours are taken away from the progress report
- The line with these pipes is three days late

**The real cause.** The main contractor sent revision 3 correctly. The owner's system confirmed the transmittal automatically. But the subcontractor's folder was filled by a person, once a week, and this person was on holiday. No system knew that the folder existed.

Rohan asks: "So whose mistake is it?"

"Ask another question," says Kavita. "At which places could we have seen it? The folder, the workshop, the welder, the inspector. Four places. And none of them could check if a drawing was still valid."

**What they changed:**

1. The folder "Latest" was closed on the same day.
2. Each drawing has a code to scan. The answer is green for valid or red for superseded, with the new revision.
3. The workshop scans before it cuts, and the inspector scans before the signature.
4. When a revision is superseded, everybody who opened the old one gets a message and must confirm it.
5. The nightly comparison runs for all companies.

**After two months.** The average time from "issued" to "confirmed at the work place" fell from 9 days to 1 day. The nightly check found 6 more differences. All 6 were found before steel was cut.

**Robert's list for the next contract.** Drawings from the compressor vendor still arrive without a clean list of tags, because the contract doesn't ask for it. That's line one. Line two is about people: the code helps only if they scan it, and in the first weeks, one crew in five didn't.

## What goes wrong

On a real project, you'll meet the middle column first. The cause is one step to the left.

| Mistake | What you see | What to do |
|---|---|---|
| A shared folder is the source | Old and new drawings side by side | One register that knows the valid revision |
| "Received" means that the server has it | The crew doesn't know the change | Confirm at the work place |
| Data needs aren't in the contract | Scans at the end, no list of tags | Put formats, dates and checks into the contract |
| Tag and equipment are one row | History is lost when a pump is replaced | Two entities with a dated link |
| Progress by opinion | 90% for many months | Fixed steps with weights |
| Rework doesn't lower progress | A report that nobody on site believes | Take earned hours back |
| Handover starts at the end | Operations starts with gaps | Collect and check from the first design on |
| Interfaces without dates | Two companies wait for each other | Give, need and date in the register |

## Say it in an interview

**1. "What is special about data in a large construction project?"**

> "Several companies create the data, and each has its own system and its own contract. The plant exists first as tags and documents, and only later as steel. So two things need one common register. The first is the tag, the name of each place in the plant. The second is the valid revision of each document. I wouldn't try to replace the systems of all contractors. I'd build a strict intake and a small register in the middle, and send an event when a revision is superseded. And I'd put the data needs into the contract, because later nobody has the money or the people for it."

Put your own example here: a project with several suppliers, and the one list that all of them needed.

**2. "How do you measure progress in a fair way?"**

> "I count earned hours. Each piece of work has a budget in hours and fixed steps with a weight. A step counts only when it's finished. Then I compare earned hours with the plan and with the hours really used. That shows if we're late and if the work costs more than planned. But I know the limits. Teams can do easy work first, and a high number by area can hide that no system is complete. So close to the end, I look at systems that can start, not at percent. And if something must be made again, the progress must go down."

Put your own example here: a status report that looked better than the real situation.

**3. "How do you make sure that nobody builds from an old drawing?"**

> "I need three things. First, the register allows only one valid revision for each document, and the database enforces it. Second, when a new revision comes, everybody who has the old one gets a message and confirms it at the work place. A confirmation from a server isn't enough. Third, people can check at the moment of use, for example with a code on the paper. Offline devices must show the time of the last check. And I'd compare the lists of all companies every night, because there's always one folder that nobody told me about."

Put your own example here: a place where people used an old version, and how you found it.

## Check your understanding

**1. What does the owner decide after the Define stage?**

<details><summary>Answer</summary>

The final investment decision. The FEED work has made scope, cost, plan and risk clear enough. After this gate, most of the money is spent, and changes get expensive.

</details>

**2. Pump `20-P-101A` breaks and is replaced by a new one. What happens to the tag and to the equipment item?**

<details><summary>Answer</summary>

The tag stays, because the place and its job stay. The old item ends with a date, and a new item with another serial number begins. So the history of both is kept.

</details>

**3. A work package has a budget of 80,000 hours. 60% is done, and 60,000 hours were used. How is the productivity?**

<details><summary>Answer</summary>

Earned: 80,000 × 60% = 48,000 hours. 48,000 ÷ 60,000 = 0.80. The work needs more hours than planned. If it goes on like this, the total is 80,000 ÷ 0.80 = 100,000 hours.

</details>

**4. What is the difference between MOC and a contract variation?**

<details><summary>Answer</summary>

MOC asks if a change is safe and technically right. A contract variation asks who pays and how much time it needs. One change can need both.

</details>

**5. The same drawing number and revision arrives twice, but the fingerprint is different. What should the system do?**

<details><summary>Answer</summary>

Stop and ask a person. Somebody changed the content without a new revision. If the system takes the second file silently, two people can again have different drawings with the same label.

</details>

## Key takeaways

- A plant is built twice: first in data, then in steel. The first one decides about the second.
- Changes are cheap before the investment decision and expensive after it.
- The **tag** is the place, and the equipment is the thing that sits there. Keep them apart.
- Only one revision may be valid. The dangerous state is "superseded, but still on site".
- Count progress with fixed steps, and let it go down when work must be repeated.
- What isn't in the contract doesn't arrive in good quality. Start the information handover early.

## What next?

Next: [Chapter 5 · Completions, commissioning and handover](#og-completions). Train 2 is almost complete on the dashboard, and still the first system can't start.

Good links to other tracks:

- [Contract models and change](#win-contracts/h-change-control-that-people-accept): how to agree on a change without a fight
- [Status, risks and steering](#dl-governance/h-give-a-status-that-people-can-trust): how to give a status that people can trust
- [Schemas and migration](#messaging-schemas): the same care for versions, but between systems

Questions for your own team:

- Which folder in our project is called "latest", and who fills it?
- If a document is wrong, can we list within one hour who used it?

## Sources

- IOGP, [Engineering standards and CFIHOS](https://www.iogp.org/workstreams/engineering/standards/), read December 2026: the project for information handover
- ISA, [ISA-5.1, Instrumentation symbols and identification](https://www.isa.org/standard/isa-5-1): letters for instrument tags
- US Department of Energy workshop, West and Gibson, [Front end planning and Project Definition Rating Index](https://www.energy.gov/sites/prod/files/2018/03/f49/Front%20End%20Planning%20%28FEP%29%20and%20Project%20Definition%20Rating%20Index%20%28PDRI%29%20Gibson%20%26%20West.pdf), 2018: good planning before the big decision saves cost and time on average
- Oil & Gas Journal, [Enhanced front-end loading aims for assurance in project planning](https://www.ogj.com/home/article/17222585/enhanced-frontend-loading-aims-for-assurance-in-project-planning), 2019: stages with gates, the owner's early influence, and why a complete design package isn't yet proof
- The plant, the drawings, the hours and the costs are numbers of the story. The weights for pipe work are an example. Each project agrees its own.
