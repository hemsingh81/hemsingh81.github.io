---
title: Ch 5 · Completions, commissioning and handover
track: Oil and Gas Domain
date: 2026-12-24
summary: How a finished building site becomes a plant that can run. Systems and subsystems, check sheets, punch lists, certificates and handover, the maths of progress, and the software that tells the truth about readiness.
---

Take 60 parts that don't depend on each other. Each one is ready with a chance of 98%. The chance that all 60 are ready at the same moment is only about 30%. And a gas plant has thousands of parts. After this page, you can say what is missing in such a chain and who must bring it. And you can build software that shows it honestly.

## Learning objectives

After reading this page, you'll be able to:

- Explain systems, subsystems and the way from mechanical completion to handover
- Use check sheets, punch lists and certificates with the right words
- Say who may raise, change and close a punch item, and why
- Show with numbers why "98% complete" can hide a system that can't start
- Design a data model with states, gates, signatures and audit
- Build offline work and dashboards that people in the field trust

## In short

A plant is **built by area**, because cranes and scaffolds stand in an area. But it's **started by system**, because air, power or gas flows through a system. **Completions** is the work that turns the first view into the second one. It proves, piece by piece, that everything in a system is installed, checked, documented and safe to use.

Progress in percent is an average. Readiness is not an average. One missing certificate for a relief valve stops a system that is 98% complete. So a good completions system asks: **"what stops us, who owns it, and when will it be gone?"**

## The story

Thursday, four o'clock, the site office of Lagoon Train 2. The wall shows Arjun's new dashboard. System 41, instrument air: **98% complete**. The bar is green.

"Good," says John, the operations director. "Then we have air on Monday. Without air, no control valve moves. So everything waits for this one."

Robert leads completions and commissioning. Robert doesn't look at the wall. "We don't have air on Monday."

"It says 98," says John.

"It does," says Robert. "Ask it for the relief valve on the air receiver."

Arjun clicks. The dashboard has no such button.

"The valve is there," says Robert. "It's painted, it's beautiful. But nobody can show me its test certificate. So I don't put pressure into that vessel. Not one bar."

Rohan, the junior, raises a hand. "But one paper of 1,200 is less than 0.1%."

"Yes," says Robert. "And it's 100% of the reason."

Kavita worked near plants before. Now Kavita asks quietly: "How many of the nine subsystems have a mechanical completion certificate?"

Robert holds up three fingers.

John looks at the green bar, and then at Arjun. "Who decided that this is green?"

Arjun swallows. "I did. Above 95% is green."

"And who told you 95?"

Nobody did. (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| System | A part of the plant with one job, for example instrument air |
| Subsystem | A part of a system that can be checked, handed over and tested on its own |
| Tag | The unique name of one item in the plant, for example a valve or a sensor |
| Check sheet, ITR | A form that proves one check on one tag. ITR means inspection and test record |
| Mechanical completion (MC) | Built as designed, inspected and tested without running it; the papers prove it |
| Punch item | Something that is missing, wrong or damaged, written on a list with a category |
| Walkdown | People walk along the real pipes with the drawing and compare |
| Pre-commissioning | Cleaning, drying and first function checks, still without the real product |
| Commissioning | Running the system, first with fluids that don't burn: air, water or nitrogen |
| Ready for start-up (RFSU) | The system may receive its real product and start |
| Care, custody and control | Who looks after the system, who holds it, and who decides what happens on it |
| Dossier | The complete set of papers for one subsystem or system |
| Preservation | Keeping equipment healthy between delivery and start |

## From areas to systems

Think of a new house. The builder works by room. But you can't "switch on the kitchen". You switch on the water, the power and the heating, and each of them goes through all rooms.

A plant is the same, only bigger. The contractor works by area and by discipline: steel, piping, electrical, instruments. Often in the last third of the project, the work must turn from areas to systems. If the turn comes late, many areas look nearly finished, and no single system can start.

The comparison stops here: a house has one plumber. In Lagoon Train 2, one system can touch three contractors, five areas and four disciplines.

### How systems and subsystems are cut

**Systemisation** means drawing the borders of the systems on the P&IDs. A P&ID is the drawing that shows all pipes, equipment and instruments with their connections. People from commissioning and operations should draw them early.

A good border has three marks:

1. **You can isolate it.** There is a valve, a blind plate or an electrical breaker at the border.
2. **You can test it alone.** It has a clear function and a clear start and end.
3. **You can hand it over alone.** One list of tags, one team, one certificate.

Rohan looks at the list for System 41. "Nine subsystems, only for air?"

"Look at compressor B," says Robert. "It's the spare one. If A and B were one subsystem, the spare one would hold up the first air."

So the borders decide what can wait. Lagoon Train 2 has 212 systems and about 1,900 subsystems. Here are the nine of System 41. Read the last column first.

| Subsystem | What it is | Needed for the first air? |
|---|---|---|
| 41-01 | Air compressor A | Yes |
| 41-02 | Air compressor B, the standby | No |
| 41-03 | Air dryers and filters | Yes |
| 41-04 | Air receiver (a pressure tank) with relief valve | Yes |
| 41-05 | Control panel and signals | Yes |
| 41-06 | Air pipe to the north rack | Yes |
| 41-07 | Air pipe to the south rack | Yes |
| 41-08 | Air pipe to the process area | No |
| 41-09 | Air pipe to the storage area | No |

### Each tag belongs somewhere

Each tag gets a subsystem. "That's one afternoon of work," says Rohan. Robert holds up a hand and counts the hard cases on five fingers:

- **A pipe crosses a border.** The line has one number, but the valve in the middle is the border. So the line needs two parts, each with its own subsystem.
- **A test pack isn't a subsystem.** For the pressure test with water, the piping team groups pipes by pressure and material. One test pack can touch three subsystems. The software must link both, many to many.
- **A cable serves two systems.** Agree on one rule. A common one: the cable follows the equipment that it feeds.
- **A vendor package.** A compressor arrives as a complete unit on a steel frame, called a skid. It can have 200 tags inside, and the vendor may use its own numbers.
- **New tags after a drawing change.** Someone must place them. Until then, they appear in no progress number.

The last finger is the dangerous one. For example, a change on Tuesday adds one drain valve, and nobody gives it a subsystem. On Friday, all progress numbers look the same. **A tag without a subsystem isn't late. It's invisible.**

> **Mini-challenge:** a pressure sensor stands on the pipe of System 41. Its signal goes to the control system, which is System 90. Which system owns the sensor?

<details><summary>Answer</summary>

Usually System 41, because the air system needs the sensor to run. The input card in the cabinet belongs to System 90. The loop check must wait for both sides. Whatever you choose, write the rule down and use it for all sensors.

</details>

## The five gates from steel to operation

Follow one subsystem down to the last box. Five gates need a signature: mechanical completion, ready for commissioning, ready for start-up, the start itself and the final handover.

```mermaid
flowchart TB
  A["Construction<br/>build, inspect, pressure test"] --> B["Mechanical completion<br/>certificate per subsystem"]
  B --> C["Pre-commissioning<br/>clean, dry, loop checks, first motor runs"]
  C --> D["Ready for commissioning"]
  D --> E["Commissioning<br/>run with air, water or nitrogen"]
  E --> F["Ready for start-up<br/>certificate per system, safety review"]
  F --> G["Start-up with the real product"]
  G --> H["Performance test and final handover"]
```

- The first gates are per **subsystem**, the later ones per **system**. So eight finished subsystems can wait for the ninth.
- Nitrogen doesn't burn, but it can suffocate people. So "test fluid" never means "harmless".
- The boxes stand in a row, but the phases overlap. One subsystem is cleaned while its neighbour is still being built.
- Before the start with hydrocarbons, a **pre-start-up safety review** checks the whole picture. In the US, the process safety rule of OSHA asks for one: built as designed, procedures ready, people trained, recommendations from the hazard study solved.

> [!IMPORTANT]
> The names of phases and certificates differ. Some projects count loop checks as pre-commissioning, others as commissioning. Before you design a single screen, get the project's completions procedure and use its words.

### Check sheets: A, B and C

A **check sheet** (also ITR, or test record) proves one check on one tag.

"The motor of compressor A is bolted down and the cable is good," says Rohan. "So we're finished?"

"That's sheet A," says Robert. "Does the motor turn the right way? That's sheet B. Do we get air for three days without a break? That's sheet C."

Three kinds are a common split. Remember the third column.

| Kind | Phase | The question | Example |
|---|---|---|---|
| A | Construction | Is it built right? | Flange bolts tightened, cable insulation tested, pressure test passed |
| B | Pre-commissioning | Does each piece work? | Motor turns the right way, loop check done, pipe blown clean |
| C | Commissioning | Does the system work? | Air stays at 7 bar for 72 hours, standby compressor starts by itself |

Which sheets does a tag need? That comes from its **type**. So the software holds a matrix: tag type × phase = list of sheet templates. A pressure sensor gets a loop check, for example, and a hand valve doesn't. When a tag is created, its sheets are created too.

A sheet usually needs two people. The contractor does the check and signs. The owner's inspector, or a third party, reviews or witnesses it. An **inspection and test plan** says in advance which checks need a witness.

### Loop checks

A **loop** is the full way of one signal: from the sensor in the field, through cables and cabinets, to the screen in the control room. A **loop check** proves that this way works, and that the screen shows the right thing under the right name.

Many sensors send a current: 4 milliamperes (mA) mean 0% of the range, 20 mA mean 100%. The value on the screen is:

value = low end + (current − 4) ÷ 16 × range

Take a pressure sensor with the range 0 to 10 bar. The technician sends 12 mA into the loop. (12 − 4) ÷ 16 = 50%, so the screen must show **5 bar**.

"Why start at 4?" asks Rohan. "With 0, the sum is easier."

"Imagine that the wire breaks," says Robert. "What do you read?"

"0 mA."

"And an empty pipe gives 4. So you know at once: it's the wire, not the pressure."

A loop check also tests alarms and the movement of valves. In the standard IEC 62382, it stands between installation and cold commissioning.

### Punch lists: who may do what

During a walkdown, people write down what is missing or wrong. Each entry is a **punch item** with a category. This is Banyan's rule, and it's a common one:

| Category | Rule at Banyan | Example |
|---|---|---|
| A | Must be closed before the mechanical completion certificate | Relief valve without a test certificate |
| B | Must be closed before ready for start-up | Insulation missing on a pipe that gets hot in operation |
| C | May be closed after handover, with a date and an owner | Scratch in the paint, label missing on a spare box |

Other projects cut it in another way. In some, B must be closed before commissioning begins. In others, the letters are numbers. **So the category alone means nothing. Store the gate that it blocks.**

The rights are as important as the letters. Two rows matter most: who may close, and who may delete.

| Action | Who may do it |
|---|---|
| Raise an item | Anybody in the walkdown |
| Agree on the category | Commissioning and operations together |
| Report "work done" | The contractor who repaired it |
| Verify and close | A person of the owner's side, who saw it, and who didn't do the work |
| Lower the category, A to B | Robert and operations, with a reason. For safety items, also Linda |
| Delete | Nobody. A wrong item is closed as "not valid", with a reason |

Here is the life of one item. Look for the two ways back to "Agreed".

```mermaid
stateDiagram-v2
  [*] --> Raised
  Raised --> Agreed: category and owner set
  Raised --> NotValid: reason written
  Agreed --> WorkDone: contractor reports
  WorkDone --> Closed: owner's side verified on site
  WorkDone --> Agreed: rejected, with reason
  Closed --> Agreed: reopened
  Closed --> [*]
  NotValid --> [*]
```

- "Work done" and "Closed" are two states. If your software has only one, somebody will close their own work.
- Watch how often a category goes down near a deadline. Ten items from A to B on the day before a payment is a warning sign.

> **Mini-challenge:** the contractor's payment depends on the mechanical completion certificate. What will happen to the punch categories, and what can your software do?

<details><summary>Answer</summary>

There will be pressure to call A items B items. The software can't judge the item. But it can demand a reason and the right approvers, and keep the old value. It can also show both sides a list "category lowered in the last 14 days". The decision stays with people, but it's visible.

</details>

## Certificates, handover and the things people forget

### Care, custody and control

At each moment, exactly **one** team is responsible for a subsystem. This is called **care, custody and control**. Care means looking after it. Custody means holding it. Control means deciding who may open, start or change something.

At Banyan, control moves twice. In other projects, it moves earlier or later. Some EPC contractors keep control until after the performance test. The contract decides, and it also says who pays for damage.

| Phase | Who has control | What this means on site |
|---|---|---|
| Until mechanical completion | The contractor's construction team | Construction rules, contractor's permits |
| From there to ready for start-up | The commissioning team | A label on each border. Work only with a permit from commissioning |
| After that | Operations, with commissioning people in support until final handover | Operations gives permits, plans maintenance, answers emergencies |

"Why so strict?" asks Rohan. "We're all in one project."

"Think of a welder who comes back to finish a small thing," says Robert. "Yesterday the pipe was empty. Since this morning, it's under pressure. Who tells the welder?"

"We sent a PDF."

"To the welder?"

Rohan checks the addresses. Eleven managers, no welder. So a handover must change the **permit system**, the **labels on site** and the **maintenance plan**, all on the same day. See [process safety and permits](#og-safety).

### Exceptions

Sometimes people sign a certificate although something is open. This can be right, but then it carries an **exception list**. Each exception needs five things: what is open, why it's acceptable, a limit, an owner and a last date.

An example: "Compressor B isn't ready. Air may be produced with compressor A only. No start with hydrocarbons before B is ready. Owner: Robert."

### Temporary items

To test a plant, people add things that must leave again. These are typical ones:

- **Blind plates** (also spades or blinds) that close a pipe at a border
- **Temporary strainers** that catch dirt in front of a pump
- **Forced signals** and bypasses in the control system, so that one part can be tested without the others
- **Jumpers**, small wires that bridge a contact
- Temporary power, hoses and scaffolds

Each of them needs a number, a place, an owner and **the gate before which it must be gone**. A forgotten blind plate stops a flow. A forgotten bypass is worse. For example, somebody switches off the trip of a pump for a test in the morning. In the evening, the pump runs well, and nothing protects it.

### Preservation

Big equipment often arrives a year before it runs, and it waits on a hot, wet coast. **Preservation** keeps it healthy: turn the shaft of a motor by hand, keep the heater in a cabinet on, keep nitrogen in a vessel, change the drying salt.

Preservation tasks repeat, and they start at delivery, not at installation. Who does the task in month 9, when the equipment moves from the store to the site? If the record has a hole of three months, the vendor may reject a warranty claim.

### The dossier

The **dossier** is the proof. For mechanical completion, it usually holds the drawings with the marked border, the tag list, the A sheets, the pressure test records, the certificates of materials and instruments, the preservation log and the punch list.

The software should know from the first day which documents a subsystem needs. **A missing document is then an open item, like a missing bolt.**

### Start by start-up order, not by area

A gas plant often comes alive in this order. The part that earns the money comes last.

1. Power, control room and the control system
2. Fire water, and fire and gas detection
3. Cooling water, drains, instrument air and nitrogen
4. The flare, the tall pipe that burns gas safely, and closed drains
5. Fuel gas, and heating if the plant needs it
6. The process systems, one after the other

The order comes from two questions: what needs what, and what protects us? No hydrocarbons come in before the flare, the fire water and the gas detection work.

So the contractor's plan must follow this order **backwards**. If first gas is in October, which systems must be ready in June? Then which subsystems in April? Then which areas get the people today? If each area finishes "its easy metres" first, you get high progress and late systems.

## Why 98% lies

The dashboard on Thursday counted A sheets. Here is what stands behind the green bar. Two rows have all their sheets and still no certificate. Can you find them?

| Subsystem | A sheets | Accepted | Open | Open punch A | MC certificate |
|---|---|---|---|---|---|
| 41-01 Compressor A | 170 | 170 | 0 | 0 | Yes |
| 41-02 Compressor B | 170 | 170 | 0 | 1 | No |
| 41-03 Dryers, filters | 190 | 180 | 10 | 2 | No |
| 41-04 Air receiver | 90 | 90 | 0 | 1 | No |
| 41-05 Control panel | 210 | 202 | 8 | 2 | No |
| 41-06 North pipe | 120 | 120 | 0 | 0 | Yes |
| 41-07 South pipe | 110 | 110 | 0 | 0 | Yes |
| 41-08 Process area | 80 | 77 | 3 | 1 | No |
| 41-09 Storage area | 60 | 57 | 3 | 0 | No |
| **System 41** | **1,200** | **1,176** | **24** | **7** | **3 of 9** |

1,176 ÷ 1,200 = 98%. The number is right, and it answers the wrong question. It misleads in five ways.

**1. It counts only one kind of sheet.** System 41 also has 300 B sheets, and 126 are done. It has 40 C sheets, and none is done. Together: (1,176 + 126) ÷ 1,540 = **84.5%**.

**2. Each sheet counts the same.** Easy sheets are signed first. The 1,200 A sheets stand for 2,400 hours of work, and 2,088 hours are done. That's **87%**. The 24 open sheets need 312 hours, or 13 hours each. The done ones needed less than 2.

**3. The total is too small.** 35 tags of the compressor vendor have no subsystem yet. They need 90 more A sheets. With them: 1,176 ÷ 1,290 = **91.2%**, only for A sheets.

**4. The defects are not in the number.** Look at 41-04. All 90 sheets are accepted, so it's at 100%. And it's the reason why nobody may press the button.

**5. An average hides a chain.** A system needs *all* its parts. Remember the 60 parts from the top of this page. The chance for all of them is 0.98 × 0.98 × 0.98 and so on, 60 times. That's about **30%**.

So which number is honest? For "can we start?", only this one: 3 of the 6 subsystems for first air have a certificate. Even better is the list of the five A items on that path.

> **Limit:** percent numbers aren't useless. For money, staffing and a long trend, a weighted number is right. [Building a plant](#og-projects) shows how to weigh it. Just don't use it as a traffic light for readiness.

### Two more sums for a steering meeting

**Closing speed.** The whole Train 2 utilities area has 96 open punch B items. The team closes 12 a week. So it takes 8 weeks? No, because new walkdowns add 7 items each week. The list shrinks by 5 a week: 96 ÷ 5 = **19.2 weeks**. Always show closed *and* new.

**The wave at the end.** 1,140 of 1,900 subsystems have a mechanical completion certificate. That's 60%, and 760 are missing. The plan gives 5 months, so 152 must come each month. But the commissioning team can check and accept only 95 a month. 760 ÷ 95 = **8 months**. The contractor isn't the only limit. The receiving team is one too.

## The data behind it

Find TAG and SUBSYSTEM in this picture. They never touch each other directly, and that's on purpose.

```mermaid
erDiagram
  SYSTEM ||--|{ SUBSYSTEM : contains
  SUBSYSTEM ||--o{ TAG_PLACE : has
  TAG ||--o{ TAG_PLACE : "is placed by"
  TAG ||--o{ CHECK_SHEET : needs
  SHEET_TEMPLATE ||--o{ CHECK_SHEET : creates
  SUBSYSTEM ||--o{ PUNCH_ITEM : blocks
  SUBSYSTEM ||--o{ CERTIFICATE : earns
  CERTIFICATE ||--o{ SIGNATURE : carries
  CERTIFICATE ||--o{ EXCEPTION : lists
  SUBSYSTEM ||--o{ TEMPORARY_ITEM : holds
```

- **TAG_PLACE** is its own entity, with "valid from" and "valid to". Tags move when borders change, and an old certificate must still show its old tag list.
- A **check sheet** keeps the template version, the drawing revision and the serial number of the item. If a valve is replaced after the check, the sheet proves something about a valve that isn't there anymore.
- A **certificate** is a snapshot. It stores the list of tags, sheets and open items at the moment of signing.
- Don't store "percent complete" as a field. Calculate it, and show the rule next to it.

These traps cost the most time. The first is only about hyphens:

| Trap | What it does | Protection |
|---|---|---|
| Tag names with small differences: PT-4101, PT4101, 41-PT-101 | Sheets hang on the wrong tag | One tag register, a name rule, import with a review list |
| Two contractors, two sheet templates | Numbers can't be added | Map each template to your kinds A, B, C |
| Tags without a subsystem | Work is invisible | Show them as the first number on the page |
| Subsystem border moved after certificates | Certificate covers another scope than people think | Border change needs approval and reopens the certificate |
| "Not applicable" as a way to finish | High progress, holes in the proof | Reason and approval for each, plus a report by person |

This SQL query answers Robert's question. It lists the subsystems for first air and what blocks each one. Here, `check_sheet` is a view that adds today's subsystem.

```sql
SELECT s.id,
  (SELECT COUNT(*) FROM check_sheet c WHERE c.subsystem_id = s.id
     AND c.kind = 'A' AND c.status <> 'accepted') AS open_a_sheets,
  (SELECT COUNT(*) FROM punch p WHERE p.subsystem_id = s.id
     AND p.blocks_gate = 'MC'
     AND p.status NOT IN ('closed', 'not valid')) AS open_a_punch,
  (SELECT COUNT(*) FROM certificate m WHERE m.subsystem_id = s.id
     AND m.kind = 'MC' AND m.status = 'accepted') AS has_mc
FROM subsystem s
WHERE s.first_air = 1
ORDER BY s.id;
```

The result for Thursday, four o'clock:

```text
id     open_a_sheets  open_a_punch  has_mc
41-01              0             0       1
41-03             10             2       0
41-04              0             1       0
41-05              8             2       0
41-06              0             0       1
41-07              0             0       1
```

Five A items and 18 sheets. John can call the owners of these today. Nobody can call 98%.

## Build it

Should you build this at all? Good products exist, and a new one costs years. Usually, it's better to buy the core and build around it: the tag flow, the readiness view and the links. Your own core makes sense only for a very special way of working, or for many projects a year. See [build or buy](#ea-build-buy).

This design on Azure works for both cases. Only one box in it may change a state.

```mermaid
flowchart TB
  T["Tablets on site<br/>offline store and photos"] --> SY["Sync API<br/>accepts events, answers with conflicts"]
  EN["Tag register and documents"] --> IM["Import with a review list"]
  CO["Files from contractors and vendors"] --> IM
  SY --> CORE["Completions service<br/>.NET, states and gates"]
  IM --> CORE
  CORE --> DB["SQL database<br/>current state"]
  CORE --> AU["Audit log<br/>append only"]
  CORE --> BL["Blob storage<br/>photos and signed PDFs"]
  DB --> RD["Readiness views<br/>by system, owner, date"]
  CORE --> EV["Service Bus<br/>certificate accepted, control moved"]
  EV --> PT["Permits, maintenance,<br/>planning"]
```

- The service owns the **states and gates**. Screens and imports can only ask for a change.
- When control of a subsystem moves, an event tells the permit system and the maintenance system. An [outbox](#messaging-outbox) makes sure that the event isn't lost.

### Gates return reasons, not yes or no

A gate that only says "no" makes people call the help desk. This C# method returns the blockers. An empty list means that people may sign.

```csharp
public record Blocker(string Kind, string Reference, string Owner);

public static IReadOnlyList<Blocker> BlocksMechanicalCompletion(Subsystem s)
{
    var found = new List<Blocker>();

    found.AddRange(s.Sheets
        .Where(x => x.Kind == 'A' && x.Status != "Accepted")
        .Select(x => new Blocker("Check sheet", x.Id, x.Owner)));

    found.AddRange(s.Punch
        .Where(p => p.BlocksGate == "MC" && p.Status is not ("Closed" or "NotValid"))
        .Select(p => new Blocker("Punch item", p.Id, p.Owner)));

    found.AddRange(s.Tags
        .Where(t => !t.HasRequiredSheets)
        .Select(t => new Blocker("Tag without sheets", t.Id, "Completions team")));

    found.AddRange(s.Documents
        .Where(d => d.Required && !d.Accepted)
        .Select(d => new Blocker("Document", d.Id, d.Owner)));

    if (s.Tags.Count == 0)
        found.Add(new Blocker("No tags", s.Id, "Completions team"));

    if (!s.WalkdownSigned)
        found.Add(new Blocker("Walkdown", s.Id, "Commissioning"));

    return found;
}
```

- The punch item says which **gate** it blocks. So the code works also for a project with other letters.
- Two checks look for what is missing: tags without sheets, and a subsystem without tags. Without them, an empty subsystem looks perfect.

### Signatures and approvals

A signature is a statement by a person: "I checked this, and I answer for it." Your design must protect the meaning.

- **Bind the signature to the content.** Store a hash (a short digital fingerprint) of what the person saw. If a sheet changes later, the signature doesn't fit anymore, and the software must say so.
- **Ask again at the moment of signing.** A tablet lies on a table, and several people use it. A fresh sign-in or a PIN is a small effort for a strong proof.
- **Use the order of the procedure.** Often the disciplines sign first, commissioning last.
- **Plan for shifts and rotation.** On many sites, people work four weeks and are away for four weeks. Delegation needs a start, an end and a written yes. A shared account isn't a delegation.
- **Ask the lawyers early.** Which kind of electronic signature does the contract accept, and does any authority need paper?

### Offline tablets

Steel, distance and safety rules make bad networks. So offline is the normal case, not an error.

1. **Load a work pack.** In the morning, the tablet loads the subsystems of the day: tags, sheets, drawings, open items.
2. **Save events, not records.** "Rejected by X at 10:14, with a photo" can be merged. A whole overwritten record can't.
3. **Give each event its own ID on the tablet.** Then a second send does no harm. See [delivery and idempotency](#messaging-delivery).
4. **Never use "last one wins" for categories, closing or signatures.** If two people disagree, a person decides.
5. **Certificates only online.** For a gate, everybody must see the same state.
6. **Check the drawing revision at sync.** If the drawing changed during the day, mark the sheet for a review.

> [!WARNING]
> A normal tablet can be a source of ignition. Where flammable gas can be present, people need devices that are certified for the zone, or a permit for using them. Ask Linda's team before you order 200 tablets.

### Dashboards that tell the truth

After that Thursday, Arjun removes the green bar. "Where is my number?" asks John. "It's a list of names now," says Arjun. The new first page answers four questions.

| Question | What the page shows |
|---|---|
| What can start next, and what blocks it? | The systems in start-up order, each with its blockers by name |
| Who owns the blockers? | One list per owner, oldest first |
| Are we getting faster? | Closed and new items per week, and certificates per week |
| What don't we know? | Tags without subsystem, sheets without owner, last sync of each contractor |

- **Colour needs a rule from the business.** Green now means "certificate accepted", and nothing else.
- Each number opens the list behind it. Without the items, nobody trusts the number.
- Show the time of the data. "Contractor C: last file 9 days ago" explains many strange numbers.

**AI can help here, but not sign.** It can suggest a subsystem for a new tag, find double punch items and read serial numbers from photos. A person confirms, and the software stores who did. A model that fills check sheets by itself destroys the one thing that the system is for: proof.

**What to log and test.** Log each change of state with old value, new value, person, device time and server time. Test the gates with awkward cases: a reopened item after signing, a border change, two offline tablets on one sheet, a delegation that ended yesterday.

## A worked example

Thursday, five o'clock. John wants a date, not a lesson. Robert, Kavita and Arjun take the query result and a paper drawing.

**Step 1: make the goal smaller.** Nobody needs all of System 41 on the first day. For the first air, six subsystems are enough. Compressor B and two pipes can come later. So of 7 A items, 5 are on the path. Of 24 open A sheets, 18 are.

**Step 2: find the invisible work.** Nisha checks the 35 tags without a subsystem. 5 belong to the control panel, with 12 sheets. The other 30 belong to compressor B, so they are not on the path. So the real number is 18 + 12 = **30 open A sheets**. Robert nods. "Now I believe it."

**Step 3: count the next phase too.** The six subsystems need 210 B sheets. 126 are done, all in the three parts with a certificate. **84 are open.** Most are loop checks at the panel.

**Step 4: name the five blockers.**

| Item | Where | Owner | Solution | Closed on |
|---|---|---|---|---|
| Relief valve has no test certificate | 41-04 | Contractor's quality team | Vendor finds no record. The valve goes to the workshop and is tested | Day 5 |
| Dryer valve built in against the flow | 41-03 | Piping team | Turn it, new gaskets, new leak check | Day 6 |
| Earth connection missing | 41-03 | Electrical team | Install and measure | Day 2 |
| Cable of the low-pressure alarm is on the wrong channel | 41-05 | David's team and the contractor | Moved to the right channel, with a change record | Day 7 |
| Cable damaged at the panel | 41-05 | Electrical team | Replace the cable, test again | Day 7 |

**Step 5: close the border.** Air must not flow into parts that aren't ready. So they put three blind plates: to compressor B, to the process area and to the storage area. All three go into the register of temporary items, with owner and gate.

**What happened.** The last certificate of the path came on day 8. The remaining loop checks ran at the same time and finished on day 12. On **day 13**, a Wednesday, compressor A filled the receiver, and the first control valve moved. The green bar had promised day 4. The truth was nine days later, but everybody could plan with it.

John asks Arjun for one more thing. "Do this for all 212 systems. And put the ones that wait for *us* on top."

**What still isn't perfect.** Compressor B and the pipes 41-08 and 41-09 took five more weeks. Until then, one compressor made the air, with a written exception. Two contractors still use their own sheet templates, and Nisha's team maps them by hand. And the first list "waits for us" had 31 names from Banyan on it, with John's near the top.

## What goes wrong

Read the middle column first. Which of these have you seen yourself?

| Mistake | What you see | What to do |
|---|---|---|
| Percent used as readiness | Green systems that don't start | Show certificates and blockers, with percent only for the trend |
| Systems defined too late | Many areas at 90%, no system finished | Borders on the drawings before the site is busy, with operations at the table |
| The same person repairs and closes | Items come back in the next walkdown | Two states, two people |
| Categories fall before a deadline | Many A items become B in the last week | Reason, approvers and a visible list of changes |
| Handover only on paper | Someone works on a live system | Event to permits, labels and maintenance on the same day |
| Temporary items forgotten | A blocked pipe, or a protection that is bypassed | Register with a removal gate that really blocks |
| Dossier collected at the end | Months of searching after the start | Required documents known from day one, missing ones are open items |
| Contractor files loaded without a check | Double tags, strange jumps in progress | Review list, and a clear reject with the reason |

## Say it in an interview

**1. "What are completions, and why are they hard?"**

> "Completions turn a building site into systems that can run. The contractor builds by area, but a plant starts by system. So you cut the plant into systems and subsystems, and you prove for each one that it's built, checked and documented. The proof is check sheets, a punch list, a walkdown and a signed certificate. The hard part is the borders, the tags that nobody placed, and the many companies with their own data. And there's pressure, because money depends on certificates. So the software must make each shortcut visible."

Put your own example here: a project where the work was finished by area, and the first system was late.

**2. "Your dashboard shows 98%. The client says it's wrong. What do you do?"**

> "I first ask which decision the client wants to make. If the question is 'can we start?', then a percentage is the wrong tool. I look at five things: which check sheets are counted, whether all count the same, which tags are missing in the total, where the open defects are, and which parts are really needed for the start. Then I show the path to the first start with certificates and the names of the blockers. The new picture usually looks worse, and I say so."

Put your own example here: a nice number that you replaced with a list of blockers.

**3. "How do you design digital signatures and offline work for a site?"**

> "Offline is normal there, so the tablet takes a work pack and saves events with their own IDs. Checks and photos work without a network. But certificates are signed only online, because everybody must see the same state. A signature is bound to the content, so a later change is visible. I ask for a fresh sign-in at that moment. Closing a defect needs another person than the one who repaired it. I also check two things early: does the contract accept electronic signatures, and are the devices allowed in areas with gas?"

Put your own example here: an approval flow or an offline app, and one conflict that you solved.

## Check your understanding

**1. Why can a subsystem have all its check sheets accepted and still have no certificate?**

<details><summary>Answer</summary>

Because sheets are only one part of the proof. An open punch A item, a missing document or a missing walkdown also blocks the gate. In the story, 41-04 had 90 of 90 sheets and one relief valve without a certificate.

</details>

**2. What is the difference between commissioning and start-up?**

<details><summary>Answer</summary>

In commissioning, the system runs as a test, usually with air, water or nitrogen. At start-up, the real product comes in, for example gas. Between them is the gate "ready for start-up", with a safety review.

</details>

**3. A sensor has the range 0 to 200 degrees. The technician sends 8 mA. What must the screen show?**

<details><summary>Answer</summary>

(8 − 4) ÷ 16 = 25%. 25% of 200 is **50 degrees**.

</details>

**4. 60 punch items are open. The team closes 15 a week, and 9 new ones come each week. How long does it take?**

<details><summary>Answer</summary>

The list shrinks by 6 a week, so 10 weeks, and not 4. If the walkdowns end earlier, the new items stop and it goes faster.

</details>

**5. Why must the handover of a subsystem reach the permit system on the same day?**

<details><summary>Answer</summary>

Because the danger changes on that day. An empty pipe can now be under pressure, or a cable can be live. The team that gives permits must be the team that has control.

</details>

## Key takeaways

- A plant is built by area and **started by system**. Cut each system so that people can isolate it, test it and hand it over alone.
- The proof has three parts: **check sheets, punch list and certificate**. Names and letters differ, so read the project's procedure first.
- **Readiness isn't an average.** One A item can stop a system at 98%.
- The person who repairs doesn't close. Who lowers a category gives a reason.
- At each moment, **one team** has care, custody and control, and permits must know it.
- Good software shows blockers, owners and what is unknown. It never signs for a person.

## What next?

The plant is ready. Now it must stay safe on each shift: [process safety and permits](#og-safety).

Also useful:

- [Quality gates, acceptance and release](#dl-release): the same idea of proof, for software
- [Status, risks and steering](#dl-governance): how to say "red" early
- [Eighty systems, one Friday](#atl-c12): readiness of many systems at the same time

Questions for your own team:

- Which number on our dashboard is green because of a rule that nobody remembers?
- Can the person who does the work also close it in our tool?

## Sources

- American Petroleum Institute, [catalogue with RP 1FSC, Facilities Systems Completion Planning and Execution](https://www.api.org/-/media/Files/Publications/2023_Catalog/ExplorationProduction2023.pdf), 2023: a recommended practice for completing and handing over systems
- IEC, [IEC 62382, electrical and instrumentation loop check](https://webstore.iec.ch/en/publication/67573), 2024: where the loop check stands between installation and cold commissioning
- IEC, [IEC 62337, phases and milestones in commissioning](https://webstore.iec.ch/publication/6871), 2012: phases for electrical, instrument and control systems
- InEight, [Certificates in completions](https://learn.ineight.com/Completions/Content/11%20Certificates/1%20Certificates.htm), read in December 2026: one product's example of sheets A, B, C, gates and the order of signatures
- Project Materials, [What is a punch list?](https://www.blog.projectmaterials.com/quick-answers/epc/what-is-punch-list/), read in December 2026: a common use of the categories A, B, C
- OSHA, [Process safety management, 1910.119](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.119): the pre-start-up safety review in the US
- Banyan's numbers, rules and people are from the story. The rules for categories, certificates and control are common practice and differ between projects.
