---
title: Ch 4 · HL7, FHIR and the interface engine
track: Health Domain
date: 2026-12-24
summary: How health systems talk to each other. An HL7 version 2 message read line by line, acknowledgements and replay, FHIR resources and app access, the interface engine, and tests that catch a change before Sunday night.
---

You send an email with an important question. No error comes back, so you think that somebody has read it. A week later, you're still waiting. Everybody makes this mistake once, and computers in hospitals can make it all night long. After this page, you can read their messages line by line, say what each answer really means, and give an app only the data that it needs.

## Learning objectives

After reading this page, you'll be able to:

- Read an HL7 version 2 message field by field
- Decide what a sender does after each kind of acknowledgement
- Use FHIR resources, search, bundles and profiles
- Explain how an app gets safe access with SMART on FHIR
- Choose the right job for the interface engine, and keep the wrong jobs out
- Build tests that find a breaking change before it goes live

## In short

Two worlds live side by side. **HL7 version 2** is a text format from the 1980s. It pushes a message when something happens, and it still moves most of the data inside hospitals. **FHIR** is a web standard. Apps ask for data as JSON resources over HTTPS. You'll need both for many years.

Between the systems stands the **interface engine**. It receives, checks, translates and forwards messages. The most important lesson of this page is about change. A new field at the sender must not stop a receiver. So a receiver must **ignore what it doesn't know**, and check only what it needs. And someone must notice within minutes when a queue stops.

## The story

Sunday, 02:00. The record system at Lantern Valley gets its yearly upgrade. All checks are green. The upgrade team goes home.

At 06:40, the phone of David, head of integration, rings. It's the laboratory at Riverside. "We have a blood sample from the emergency department, but the patient doesn't exist."

"Since when?" asks David.

"Since the night. We have 14 like this. We typed them in by hand."

At 06:45, David, Arjun and Kavita look at the same page. It shows 64 interfaces. 53 are green. 11 are green too, but their queues aren't empty. They hold about 2,800 messages each.

"Why are they green?" asks Arjun.

"The connection is up," says David. "Green means connected. It never meant working."

Kavita opens the first message in the first queue. It's a normal message about a new patient. The answer of the receiver is below it: *AE, unexpected field*. "It was refused at 02:03," says Kavita. "And then the engine sent it again. And again. The same message for more than four hours. Everything else waits behind it."

"What's unexpected in it?"

Kavita counts the bars. "Field 33 in the patient segment. The time of the last update. The upgrade fills it now. Yesterday it was empty."

"One field," says David.

"One harmless field," says Kavita. "It's even in the standard. But eleven of our receiving adapters were written with an old definition that ends at field 30."

John, the CIO, joins the call from home. "Did the vendor tell us?"

David finds the release notes. Page 212, one line. Nobody had read that far. (Numbers of the story.)

## Words you need

Many of these are short forms that nobody explains in a meeting. Start with ACK and FHIR. (You say FHIR like *fire*.)

| Word | Simple meaning |
|---|---|
| HL7 | The organisation that makes health data standards. People also use the name for version 2 messages |
| Segment | One line of a version 2 message, for example PID for the patient |
| Field | A part of a segment, between two bars |
| ACK | The answer to a message: accepted, error or rejected |
| MLLP | A thin wrapper that sends version 2 messages over a normal network connection |
| Interface engine | The system in the middle that translates and forwards |
| FHIR | A web standard for health data: resources, REST, JSON |
| Resource | One building block in FHIR, such as Patient or Observation |
| Bundle | A package of several resources |
| Profile | Extra rules for a resource, for one country or use |
| SMART on FHIR | The way an app signs in and gets limited access to health data |
| Scope | The exact permission of an app, for example "read results of this patient" |
| CDA | A standard for whole documents in XML, such as a discharge summary |

## Three families of standards

Each family was made for another job. The line "Weak at" is the one that a vendor won't read to you.

| | HL7 version 2 | CDA documents | FHIR |
|---|---|---|---|
| Style | Event message, pushed | Signed document | Resources, mostly pulled over the web |
| Looks like | Lines with bars | XML | JSON or XML |
| Good for | "This just happened", inside a hospital | A complete letter at one moment | Apps, partners, new products |
| Weak at | Every hospital uses it a little differently | Finding one value in it | Fast streams of events inside old systems |
| Where you meet it | Laboratory, admission, billing | Exchange between organisations | Patient apps, payers, new systems |

**An everyday comparison.** Version 2 is like a short printed slip that a restaurant kitchen gets for each order. Everybody in that kitchen knows the short forms. FHIR is like a menu with a web page: anyone can look up a dish by name.

The comparison stops fitting here. A kitchen can shout "what does this mean?". A receiving system can't ask. It can only accept or refuse, and somebody must read the refusal.

There's a fourth name that you'll hear: **IHE**. IHE doesn't make a new format. It writes recipes that say how to use the existing standards for one job. Examples are finding a patient's number in another system, and sharing documents between hospitals. When a partner says "we do it the IHE way", ask for the name of the profile, and for the option they use.

## Reading a version 2 message

Rohan opens the first message and closes it again. "This file is broken."

"It's fine," says Kavita. "That's a blood test. Don't read it. Count the bars."

It's a laboratory result for Asha. The patient, the numbers and the laboratory are invented, and the value is an example.

```text
MSH|^~\&|LVLAB|RIVERSIDE|EHR|LANTERN|20261214132000-0500||ORU^R01^ORU_R01|MSG000381|P|2.5.1
PID|1||LV-001530^^^LANTERN^MR||EXAMPLE^ASHA||19700101|F
OBR|1|ORD-5521|LAB-90817|GLU^Glucose^LVLAB|||20261214124000-0500
OBX|1|NM|GLU^Glucose^LVLAB||99|mg/dL|70-110|N|||F
```

Read it line by line. Each line starts with the name of its segment. A bar `|` ends a field, and a `^` separates the parts inside a field.

| Segment | What it says here |
|---|---|
| MSH, header | From the laboratory to the EHR. Type ORU^R01, a result. Message number MSG000381. P means production. Version 2.5.1 |
| PID, patient | Field 3 has the record number, the organisation that gave it, and the type MR. Then name, date of birth, sex |
| OBR, the order | Order number of the EHR, number of the laboratory, which test, and when the sample was taken |
| OBX, the value | NM means a number. Glucose, 99, mg/dL, usual range 70-110, N for normal, F for final |

Four details cause many mistakes:

1. **Counting in MSH is shifted by one.** The first bar is itself field 1. So in MSH, the version is field 12, not 11. Nearly everybody gets this wrong once.
2. **Fields can repeat.** The sign `~` separates two values. PID-3 often has several numbers. If your code takes the first one, it may take the number of another clinic.
3. **Special signs are escaped.** A real bar inside a text arrives as `\F\`. If you don't translate it back, notes look broken.
4. **Empty isn't "delete".** An empty field means "I say nothing about this". Two quotation marks, `""`, mean "delete the old value". Mix them up, and an update deletes a good phone number. Or the ward still calls the old one, a year after Asha gave it up.

> **Mini-challenge:** a message arrives with this field in PID-3: `C-77^^^NORTHCLINIC^MR~LV-001530^^^LANTERN^MR`. Which number is the record number at Lantern Valley, and how does your code find it?

<details><summary>Answer</summary>

LV-001530. The code must look at the fourth part, the organisation that gave the number. Here both numbers have the type MR, so the type alone isn't enough. The position isn't enough either, because the order can change after an upgrade.

</details>

## Acknowledge, order and replay

The receiver answers each message. Watch the left side of the diagram: how much does the record system know about the trouble?

```mermaid
sequenceDiagram
  participant S as Record system
  participant E as Interface engine
  participant L as Laboratory
  S->>E: message 1
  E->>E: store it safely
  E-->>S: AA, accepted
  E->>L: message 1, translated
  L-->>E: AA
  S->>E: message 2, with a new field
  E-->>S: AA
  E->>L: message 2
  L-->>E: AE, unexpected field
  E->>L: message 2 again
  L-->>E: AE
  Note over E,L: messages 3 to 2,800 wait behind it
```

- The engine says "accepted" only after it has stored the message. Otherwise a crash loses it.
- The record system sees no problem. For the sender, everything was accepted.
- The queue keeps the order, so one bad message stops all others. Message 3 is about another patient, and it waits too.

Most systems use three answers: **AA** (accepted), **AE** (error) and **AR** (rejected). In real life, vendors use AE and AR loosely. So don't build on the letters. Ask one question: **can the same message work later?**

| Problem | Example | What the engine does |
|---|---|---|
| It will pass | Database is restarting, network is down | Send again, with longer pauses, keep the order |
| It will never pass | A field is wrong, a code is unknown | Stop after two or three tries, put it aside, tell a person |
| No answer at all | Timeout | Send again. The receiver must handle repeats |

"So we put the bad message aside, and the rest goes on," says Rohan. "Done."

"The one that you put aside says *patient admitted*," says David. "The next one says *patient moved to bed 14*. What does the receiver think?"

"Moved? Who?"

"Exactly." A good compromise is to hold back **all later messages of the same patient or visit**, and to let the other patients pass. The general theory is in [poison messages and dead-letter queues](#messaging-failures).

**Replay** means to send stored messages again, after a repair or for a new system. Three rules make it safe:

1. The receiver recognises repeats by the message number, or the result of a repeat is the same.
2. Old messages must not overwrite newer data. Compare times or sequence numbers.
3. A replay for one receiver goes only to this receiver. Nobody wants 2,800 old alarms in the emergency department.

## FHIR: health data over the web

FHIR cuts health data into **resources**: `Patient`, `Encounter`, `Observation`, `AllergyIntolerance`, `ServiceRequest` and more than a hundred others. Each one has an address on the web. This request asks for the laboratory results of one patient since 1 December, newest first.

```http
GET /fhir/Observation?patient=example-asha
    &category=laboratory
    &date=ge2026-12-01
    &_sort=-date&_count=50
Accept: application/fhir+json
```

- The answer is a **Bundle** of the type `searchset`. It holds one page and a link to the next one. Follow that link until there's no more. Many first apps forget it. For example, Asha has 63 results, the app shows 50, and there's no error.
- `ge` means "greater or equal". The search uses the time when the value was true for the patient.
- Another type of Bundle is the `transaction`: the server stores all resources in it, or none.

"Do you support FHIR?" asks an engineer of CarePetal on the phone. "Yes," says Rohan, happy about an easy question. Kavita takes the phone. "R4, read only. Which resources do you need, and which search fields?" A simple yes says almost nothing here.

**Versions.** R4 is the version that most systems use in production. R6 is still in ballot as of December 2026, so it's not finished. Don't promise it to a client.

**Profiles.** The basic FHIR rules allow nearly everything to be empty. A profile makes it useful. In the US this is **US Core**. It says which elements a system must support and which codes it should use. Version 9.0.0 is the current one, still based on R4. Your partner may run an older version, so read their capability statement, the page on which a server says what it can do.

### How an app gets access

CarePetal, a vendor of software for clinics, wants to show laboratory results in its app. The app never gets the password of the record system. It uses **SMART on FHIR**, which builds on OAuth 2. Find the step where Asha decides.

```mermaid
sequenceDiagram
  participant P as Asha
  participant A as CarePetal app
  participant Z as Sign-in service
  participant F as FHIR server
  P->>A: show my results
  A->>Z: I ask for these scopes
  Z->>P: sign in, and allow this app?
  P-->>Z: yes
  Z-->>A: code, then short-lived token with one patient
  A->>F: GET Observation with the token
  F->>F: token valid, scope fits, right patient?
  F-->>A: only results of this patient
```

- A **scope** names who, what and which action. `patient/Observation.rs` means: read and search observations of the one patient in the token.
- The letters are c, r, u, d, s: create, read, update, delete, search. They stand in this order.
- `user/` follows the rights of a clinician. `system/` is for a service without a person. Ask twice before you give `system/*.rs` to anybody. At Lantern Valley, it can open 2.1 million records.
- The server must check the patient on **each** request. For example, Asha's token with the number of another patient must get a no.

> **Mini-challenge:** a wellness app asks for `patient/*.cruds` and says: "We only show the pulse curve." What do you answer?

<details><summary>Answer</summary>

The scope lets the app read, change and delete everything of this patient. For a pulse curve, it needs read and search of observations only: `patient/Observation.rs`. The scope can be limited further to vital signs, if the server supports it. If the app can't explain a wide scope, that's a warning about the vendor.

</details>

### Documents and mass data

**CDA** is still common for summaries at discharge and between organisations. A CDA file has a part for people to read and a part for machines. The two can differ. For example, the text says that a medicine was stopped, and the coded list still has it. When you import one, show the readable part, and take over single entries only after a person checked them.

**Bulk data** is the FHIR way for large exports, for example all results of 50,000 members. You start the export, the server works in the background, and later you download files with one resource per line. Use it for [quality and research data](#hc-analytics). Don't use normal search for this, because millions of page requests will hurt the live system.

## The interface engine

Without a middle, 12 systems could need up to 12 × 11 = 132 one-way connections. With an engine, each system has one line in and one line out: 24. That's why nearly every hospital has one.

An engine should do these jobs:

- **Receive and store** the original message before anything else
- **Check** the few things that it really needs
- **Translate** formats and codes, with tables that have an owner
- **Route** the message to the right receivers
- **Show** the state of each queue, and allow replay

It should not do these jobs:

- **Medical decisions.** A rule such as "if the value is high, call the ward" needs clinical owners, tests and an audit. Don't hide it in a translation script.
- **Be the only place that knows the truth.** The engine moves data. It isn't the database for reports.
- **Collect secret logic.** If only David knows why route 37 cuts a field, the hospital has a problem on David's first holiday.

"Why *does* it cut the field?" asks Arjun.

David thinks for a while. "There was a reason," says David. "I remember that it was a good one."

> **Limit:** an engine makes connections cheap, and that's also its weakness. After ten years there are hundreds of small scripts, and each one was a good idea on its day. Treat them like code: source control, reviews, tests and a yearly clean-up.

### Sharing is also a duty

In the US, a rule against **information blocking** applies to three groups: health care providers, developers of certified health software, and networks for health data exchange. They must not hold back electronic health information without a good reason. The reasons are written down as exceptions, for example privacy, security, or a risk of harm.

As of December 2026, these exceptions still apply without a change. A new rule of October 2026 made the certification of health software lighter, but left this part for later. For you this means: "We don't open the API, because the data is ours" is a risky sentence. Ask the legal team early, and write down each refusal with its reason. This isn't legal advice.

## Use the record system or build beside it

A ward asks for a new function. You can set it up inside the record system, use a tool made by its maker, or build your own beside it. Start with what's already there.

You can add a shelf in your kitchen or build a second kitchen in the garden. The second one needs its own water, power and cleaning.

The record system already knows the patient, the user, the rights and the audit trail. A separate app must get all of these, stay in step and be supported day and night.

The table helps you choose.

| Build beside it when | Stay inside when |
|---|---|
| The work crosses several organisations or systems | It's part of one user's normal screen |
| The vendor can't do it, and you've tested that | A setting or a form does it |
| It gives value that you must own and change often | It's a common need of many hospitals |

If you build beside it, plan these from the start:

- one sign-in, and the same patient opens in both places;
- a clear home for each fact, so two systems don't disagree;
- supported interfaces, such as FHIR or messages, not direct database writes;
- what staff do when your part is down;
- who retests it after each upgrade of the record system.

A SMART on FHIR app can give a middle way: your screen, opened from the record system.

The mistake people make is to compare only the build cost. Running a second clinical system for years costs far more than the first version.


## The data behind it

An interface landscape needs its own data. Without it, nobody can answer the question of that Sunday: what breaks if this field changes? Six things are enough to answer it.

| Entity | What to store | Trap |
|---|---|---|
| Interface | Sender, receiver, owner on both sides, message types | The owner left the company two years ago |
| Contract | Fields that the receiver really uses, with examples | A 200-page document that nobody checks |
| Message | Number, type, patient, visit, time, original text | Only the translated version is kept |
| Delivery | Message, receiver, state, tries, last answer | "Sent" is counted as "received" |
| Code map | Local code, standard code, version, owner | A change without a date |
| Change | What, when, which interfaces are touched | Lives in a mail |

Each delivery has a state. The state "held" is the one that was missing in the story: the message waits, because an earlier message of the same patient was put aside.

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Sent
  Sent --> Delivered: accepted
  Sent --> Waiting: short problem, try again
  Sent --> SetAside: will never pass
  Waiting --> Held: same patient has a message set aside
  SetAside --> Waiting: repaired by a person
  Held --> Waiting: the way is free
  Delivered --> [*]
```

This query is the best alarm that an interface team can have. It measures the **age** of the oldest waiting message, not the state of the connection.

```sql
SELECT   interface_id,
         MIN(received_at) AS oldest_waiting,
         COUNT(*)         AS waiting
FROM     delivery
WHERE    state IN ('waiting', 'held', 'set-aside')
GROUP BY interface_id
HAVING   MIN(received_at) < DATEADD(minute, -5, SYSUTCDATETIME());
```

A queue with 500 messages can be healthy, if it moves. A queue with one message from 02:03 isn't.

## Build it

Lantern Valley keeps its engine for version 2 and adds a FHIR side for apps and partners. Azure is one option for it. Follow the CarePetal app through the diagram: it never touches a hospital system.

```mermaid
flowchart TB
  SYS["Hospital systems<br/>version 2 messages"] --> ENG["Interface engine<br/>store, check, route"]
  ENG --> OLD["Laboratory, pharmacy, billing<br/>version 2"]
  ENG --> BUS["Azure Service Bus<br/>session = patient or visit"]
  BUS --> MAP["Mapping service, .NET or Python<br/>code tables, tests"]
  MAP --> FH["FHIR service<br/>Azure Health Data Services"]
  MAP -->|"no map"| WL["Work list for people"]
  APP["CarePetal app"] --> GW["API gateway<br/>limits, versions"]
  GW --> FH
  IDP["Sign-in service<br/>scopes and consent"] --> GW
  ENG --> MON["Azure Monitor<br/>age of the oldest message"]
```

- Inside the hospital, version 2 stays. It works, and the devices speak it.
- The FHIR side is fed by events. Apps never ask the old systems directly.
- The FHIR service in Azure Health Data Services is one managed option. The older product "Azure API for FHIR" was retired on 30 September 2026, so check which one a client means. The service can also convert version 2 to FHIR with templates, but Microsoft says that the default ones aren't meant for production.

Each decision has a case where the other way wins:

| Decision here | Why | When the other option is better |
|---|---|---|
| Managed FHIR service | The team is small, standard search is enough | Very special searches or rules: your own store with a FHIR layer |
| Copy of the data for apps | Protects the record system, one place for rights | If the EHR's own FHIR API has all you need, don't copy |
| Mapping in code with tests | Reviews, versions, fast checks | Simple routes: the visual tool of the engine is fine |
| Refuse only what we really need | New fields don't stop us | Orders for medicines: check strictly, a person repairs |

This Python function maps the message from above to a FHIR `Observation`. It reads only the fields that it needs. The most important line is the last one of `field`: extra fields don't matter.

```python
STATUS = {"P": "preliminary", "F": "final", "C": "corrected"}
LOINC = {("LVLAB", "GLU"): ("2345-7", "Glucose, serum or plasma")}

def field(segment, n):
    parts = segment.split("|")
    return parts[n] if n < len(parts) else ""      # extra or missing fields are fine

def to_observation(message):
    rows = [s for s in message.replace("\n", "\r").split("\r") if s]
    pid = next(s for s in rows if s.startswith("PID"))
    obx = next(s for s in rows if s.startswith("OBX"))
    ids = [cx.split("^") for cx in field(pid, 3).split("~")]
    mrn = next(cx[0] for cx in ids if len(cx) > 4 and cx[3] == "LANTERN" and cx[4] == "MR")
    local, _, system = (field(obx, 3).split("^") + ["", ""])[:3]
    if (system, local) not in LOINC:
        raise ValueError(f"no mapping for {system}/{local}")
    code, name = LOINC[(system, local)]
    unit = field(obx, 6)
    return {
        "resourceType": "Observation",
        "status": STATUS[field(obx, 11)],
        "category": [{"coding": [{"code": "laboratory",
            "system": "http://terminology.hl7.org/CodeSystem/observation-category"}]}],
        "code": {"coding": [{"system": "http://loinc.org", "code": code, "display": name}]},
        "subject": {"identifier": {"system": "urn:example:lantern-mrn", "value": mrn}},
        "valueQuantity": {"value": float(field(obx, 5)), "unit": unit,
                          "system": "http://unitsofmeasure.org", "code": unit},
    }
```

The next tests are more important than the function. The second one is the Sunday of the story, in four lines.

```python
def test_result_is_mapped():
    obs = to_observation(MSG)
    assert obs["status"] == "final"
    assert obs["valueQuantity"]["value"] == 99.0

def test_new_fields_and_segments_do_not_stop_us():
    longer = MSG.replace("19700101|F", "19700101|F" + "|" * 25 + "20261212")   # fills PID-33
    longer += "\nZLV|1|new"
    assert to_observation(longer) == to_observation(MSG)

def test_the_right_number_is_taken():
    two = MSG.replace("LV-001530", "C-77^^^NORTHCLINIC^MR~LV-001530")
    assert to_observation(two)["subject"]["identifier"]["value"] == "LV-001530"
```

Without the category, the search from above wouldn't find this result. A real mapper also links the result to the `Patient` resource and fills the time of the sample from OBR-7. Else a search by patient and date misses it. It handles several OBX lines, text values, results without a number and escaped signs too. A tested library for version 2 helps with the signs. The code table and the tests stay yours.

**What to log and test:**

- Log the message number on each step, so that you can follow one message through all systems. Don't log the content in normal logs, because it's health data.
- Keep a **contract test pack** for each interface: about 40 real-looking, invented messages with the expected result.
- Run the pack against the test system of the sender **before** each upgrade.
- Test the bad day too: receiver down for an hour, a message twice, a message in the wrong order.

## A worked example

Here's the Sunday again. The longest gap is between the first refusal and the first phone call.

| Time | What happens |
|---|---|
| 02:00 | The upgrade is finished |
| 02:03 | First refusal. The queue of 11 interfaces stops |
| 06:40 | The laboratory calls. Each queue holds about 2,800 messages |
| 07:05 | Kavita finds the cause, field PID-33 |
| 07:40 | A filter in the engine removes this field for the 11 routes. The queues start to move |
| 07:52 | All queues are empty |

**The numbers.** On a Sunday night, the record system sends about 600 patient messages an hour, so 10 a minute.

- Until 06:40, that's about 280 minutes × 10 = **2,800** messages for each interface, and 11 × 2,800 = 30,800 in total.
- Until 07:40, it's about 340 minutes × 10 = **3,400** for each one, and 37,400 in total.
- A receiver takes 5 messages a second. During this time, new ones still arrive. So the queue shrinks by about 290 a minute, and 3,400 ÷ 290 = about **12 minutes**.

Of the 64 interfaces, 23 receive patient messages. 12 of them had no problem, because they ignored the new field. So the same change was harmless for 12 receivers and stopped 11. **The difference was in the receivers, not in the message.**

**After the technical repair, people had work.** The laboratory had typed in 14 patients by hand. When the queues emptied, these 14 existed twice. The team merged them one by one, as in [the chapter about identity](#hc-journey). No result was lost. Some results came two hours late, and the emergency doctors had phoned for them.

**What the team changed:**

1. The 11 adapters now ignore unknown fields and segments. The filter from Sunday was removed after two weeks.
2. The alarm looks at the age of the oldest message. The limit is 5 minutes. On that Sunday, it would have called at 02:08, not at 06:40.
3. A test pack of 64 × 40 = 2,560 messages runs before each change. It takes six minutes.
4. The green light on the page now means "messages are moving".
5. The laboratory got a printed card: whom to call after the second unknown patient, not after the fourteenth.

**What happened next time.** Before the next upgrade, the test pack found 3 interfaces that would have failed. They were repaired two weeks before the date.

**What keeps David awake.** The pack knows only the cases that somebody thought of. Two partner companies don't allow tests against their systems, so for these two David's team watches the queue during the night. And the release notes still have more than 200 pages. Nikhil tries a language model that reads them and marks changes in messages. A person checks the list. But the model has one advantage: it does get to page 212.

## What goes wrong

The first three lines together make the Sunday of this chapter. The other four are still waiting for their own.

| Mistake | What you see | What to do |
|---|---|---|
| Receiver refuses unknown fields | An upgrade stops the queue | Ignore what you don't know, check what you need |
| Green means "connected" | Hours of silence, then a phone call | Alarm on the age of the oldest message |
| Endless retry of a bad message | One message blocks thousands | Two or three tries, then set aside, hold the same patient |
| Code takes the first number in PID-3 | Results land in a wrong record | Look for the organisation and the type |
| First page of a FHIR search is taken as all | Old results are missing in the app | Follow the next link, test with 500 results |
| Wide scopes "for later" | One stolen token opens everything | Smallest scope, short life, yearly review |
| "They use FHIR, so it's easy" | Two systems, two profiles, other codes | Ask for version, profile, search fields and sample data |

## Say it in an interview

**1. "What's the difference between HL7 version 2 and FHIR, and when do you use which?"**

> "Version 2 is an event message. The sender pushes a line of text when something happens, and it's still the normal way inside hospitals. FHIR is a web API with resources such as patient and observation, and apps ask for what they need. I don't replace version 2 only because it's old. I keep it between the hospital systems, and I build a FHIR layer from these events for apps and partners. The format is the easy part. The real work is in codes, identities and missing values. So I ask each partner for the version, the profile and ten sample messages before I give an estimate."

Put your own example here: an integration where an old and a new way of talking had to live together.

**2. "An interface stops after an upgrade. How do you react, and how do you prevent it?"**

> "First I look at what's waiting and since when, and I ask the ward and the laboratory what they need right now. Then I read the first refused message, because the others are only waiting behind it. If the same message can never pass, I stop the retry, repair the translation, and replay in order for this receiver only. After that, I look for data that people typed in by hand. To prevent it, receivers ignore unknown fields, and we run a pack of sample messages before each upgrade. The alarm measures the age of the oldest message, because a connected line can still deliver nothing."

Put your own example here: an incident where a small change stopped a large flow.

**3. "How do you give a partner's app access to patient data?"**

> "I use SMART on FHIR, which builds on OAuth 2. The app is registered, the patient signs in with us and sees what the app wants. The app gets a short-lived token for this one patient with small scopes, for example read and search of observations. The server checks the token, the scope and the patient on each call. A gateway limits the number of calls, and each access is written to an audit log. Before that comes the human part: who is the vendor, what do they do with the data, is there a contract? And I plan the end: how does a patient take the access back?"

Put your own example here: an API that you opened for a partner, and the limits that you set.

## Check your understanding

**1. In a PID segment, how do you find the right record number if there are several?**

<details><summary>Answer</summary>

Look at the organisation that gave the number and at the type. Never use the position alone. The order can change.

</details>

**2. What does an empty field mean in a version 2 update, and what do two quotation marks mean?**

<details><summary>Answer</summary>

Empty means "I say nothing about this", so the old value stays. Two quotation marks mean "delete the old value".

</details>

**3. A receiver answers AE. What's the question that you ask first?**

<details><summary>Answer</summary>

Can the same message work later? If yes, send it again with pauses. If no, set it aside, hold the later messages of the same patient, and tell a person.

</details>

**4. What does the scope `patient/Observation.rs` allow?**

<details><summary>Answer</summary>

Reading and searching observations of the one patient in the token. It allows no writing and no other resources.

</details>

**5. A queue has 400 waiting messages. Is that a problem?**

<details><summary>Answer</summary>

You can't tell from the number. If the oldest message is 20 seconds old, the queue moves and it's fine. If the oldest one is four hours old, it's a problem, also with only one message.

</details>

## Key takeaways

- Version 2 **pushes events**, FHIR **answers questions**. You'll need both.
- A good receiver **ignores what it doesn't know** and checks what it needs.
- Ask of each error: **can the same message work later?**
- Watch the **age of the oldest message**, not the connection.
- A token isn't enough. Check scope and patient on **every** call.
- Run a **pack of sample messages** before each upgrade.

## What next?

- Next chapter: [labs and imaging](#hc-labs-imaging), where a critical result waits for five hours.
- For safe and breaking changes in general, see [the tolerant reader](#messaging-schemas/h-the-tolerant-reader).
- For repeats and order, see [delivery, ordering and idempotency](#messaging-delivery).
- For a bank with eighty systems and one Friday, see [this Atlas chapter](#atl-c12).

Questions for your own team:

- For which of our interfaces would we notice a stop in five minutes, and for which only after a phone call?
- Do our receivers refuse a message because of a field that they don't even use?

## Sources

- HL7 terminology, [acknowledgment codes](https://terminology.hl7.org/en/CodeSystem-v2-0008.html): AA, AE, AR
- HL7 Europe, [HL7 version 2.5, chapter 3](https://www.hl7.eu/HL7v2x/v25/std25/ch03.html): the patient segment and field PID-33
- IHE, [HL7 profiling conventions](https://profiles.ihe.net/ITI/TF/Volume2/ch-C.html): an empty field changes nothing, two quotation marks delete the value
- Health Intersections, [Understanding v2 acknowledgements](https://www.healthintersections.com.au/2014/03/11/understanding-v2-acknowledgements.html), 2014: how AE and AR are used in practice, and when to send again
- HL7, [FHIR R6 ballot introduction](https://hl7.org/fhir/6.0.0-ballot5/ballot-intro.html), 2026: R6 isn't finished
- HL7, [US Core 9.0.0](https://hl7.org/fhir/us/core/) and [Bulk Data Access 4.0.0](https://hl7.org/fhir/uv/bulkdata/): current versions, both based on R4
- HL7, [SMART App Launch 2.2: scopes](https://hl7.org/fhir/smart-app-launch/scopes-and-launch-context.html): how scopes are written
- US health IT office, [Information blocking](https://healthit.gov/information-blocking/): definition, three groups, exceptions
- Reed Smith, [ONC finalizes HTI-5](https://www.reedsmith.com/our-insights/blogs/health-industry-washington-watch/102o6vt/onc-finalizes-hti-5-de-regulating-less-than-anticipated-and-punting-on-informati/), 2026: certification is lighter, the exceptions stay
- Microsoft Learn, [migration FAQ](https://learn.microsoft.com/en-us/azure/healthcare-apis/fhir/migration-faq) and [convert data](https://learn.microsoft.com/en-us/azure/healthcare-apis/fhir/convert-data-overview), 2026: the retired service and the templates
- Lantern Valley, all persons, messages and counts are invented for this course.
