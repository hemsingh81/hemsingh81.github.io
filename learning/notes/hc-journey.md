---
title: Ch 2 · One patient's way through the hospital
track: Health Domain
date: 2026-12-24
summary: From the front door to going home. Registration, triage, admission, transfer and discharge, how a hospital knows who you are, and what happens when two people share one record.
---

A parcel gets a number in the first minute, and a scanner reads it at every stop. A patient arrives in pain, says a first name, and has less than a minute at the desk. Both need the right address for the whole way. After this page, you can follow a patient from the front door to the way home, read the message of each step, and decide if two records belong to one person.

## Learning objectives

After reading this page, you'll be able to:

- Describe registration, triage, admission, transfer and discharge, with the message for each step
- Tell a duplicate, an overlay and a merge apart
- Calculate a matching score, and choose who decides in the grey zone
- Use three simple sums for beds and waiting
- Design consumers of admission events that survive repeats, disorder and corrections
- Plan patient identity for the hours when the system is down

## In short

A hospital stay is a chain of small events: the patient arrives, moves, gets orders and results, and leaves. The registration system announces each event with an **ADT message** (admission, discharge, transfer). Many other systems need these messages: laboratory, kitchen, billing, and the board that shows free beds.

The first step is the most dangerous one. A clerk has less than a minute to choose the right record out of 2.1 million. If the clerk doesn't find it and makes a new one, you get a **duplicate**. If the clerk picks the record of another person, you get an **overlay**: two people in one record.

A duplicate hides information. An overlay shows wrong information, and that's worse. So the main rule of this page is: **when you aren't sure, keep two records and ask a person.**

## The story

It's Monday, 14 December, 07:50, in the emergency department at Riverside. Eleven people are waiting. One patient holds a hand to the side, in pain, and gives a name: Radha.

The clerk types the name. The screen shows a line: *Radha, F, 1962*, with the same family name and the same postcode. The clerk clicks it. A label printer hums, and Radha gets a wristband.

At 10:30, a doctor in a clinic across the street opens a record. "Good morning, Radha. I see that you were in our emergency department today. How is the pain?"

Radha looks puzzled. "I came by bus. I've been in no hospital today."

At 11:20, head nurse Emma stands at a bed on the ward. Emma never asks "Are you Radha?", because a tired person says yes. "Please tell me your full name and your date of birth."

"Radha. The fourth of March, 1962."

Emma looks at the wristband. It says 14 March 1962. "Stop, please," Emma says to the team. "No medicine and no tests for the moment. This is the record of another person."

Ten minutes later, Dr Sarah, David and Arjun stand around one screen. David, who leads integration, scrolls through the record. "One record. Two Radhas. Since 07:50 this morning, 41 new items were written into it."

"Whose items?" asks Arjun.

"That's the problem," says David. "Some belong to the Radha upstairs. Some belong to the Radha across the street. And nine other systems already have a copy."

Rohan has an idea. "Can't we just press undo?"

"There is no undo," says Dr Sarah. "Doctors have already read it."

Both Radhas are fine. One of them needs a new blood sample and waits two hours longer for a scan. Now 41 items need an owner. (Numbers of the story.)

## Words you need

Read *duplicate* and *overlay* twice. They sound equally harmless, and one of them is the worst word in this table.

| Word | Simple meaning |
|---|---|
| ADT | Admission, discharge, transfer: the events of a stay, and the messages about them |
| Registration | Finding or creating the patient's record, and opening a visit |
| Triage | A first short check that decides who can wait and who can't |
| MRN | Medical record number: the number of the record in one organisation |
| Master patient index | The list that connects all record numbers of the same person |
| Duplicate | One person has two records |
| Overlay | Two persons share one record |
| Merge | Two records of the same person become one |
| Unmerge | A wrong merge is taken apart again |
| Bed board | The live view of all beds and their state |
| Length of stay | Days from admission to discharge |
| Boarding | An admitted patient waits in the emergency department for a free bed |
| Handover | One person or team gives the care of a patient to another |
| Downtime | The time when the main system can't be used, planned or not |

## From the front door to the way home

Follow the Radha who came to the emergency department. On the left side, registration talks all day, and the others only listen. The codes such as A04 are event types of HL7 version 2, the older message standard that most hospitals use.

```mermaid
sequenceDiagram
  participant R as Registration
  participant E as Interface engine
  participant L as Laboratory
  participant B as Bed board
  participant W as Ward
  R->>E: A04 patient registered
  E->>L: patient and visit are known
  Note over R,L: triage, first orders, blood sample
  L-->>E: result
  E-->>R: result goes into the record
  R->>E: A01 admitted
  E->>B: needs a bed
  B->>W: bed 14 is ready
  R->>E: A02 moved to the ward
  E->>L: new place for results
  R->>E: A03 discharged
  E->>B: bed is free, but not clean
```

Each step has a reason and a risk. From outside, none of them looks dangerous:

1. **Registration.** The clerk finds or creates the record and opens a visit. Risk: the wrong record.
2. **Triage.** A nurse sorts by urgency. Many US hospitals use a scale with five levels. Risk: a long queue hides a person who gets worse. So staff check waiting patients again.
3. **Orders and results.** A clinician orders tests, and the results come back to the visit. Risk: the result goes to a doctor who has gone home.
4. **Admission.** A doctor decides that the patient stays. The patient needs a bed, a team and a plan. Risk: the decision is there, but no bed is.
5. **Transfer.** The patient moves to another bed, ward or hospital. Risk: the medicines, the samples or the lunch follow the old address.
6. **Discharge.** The patient leaves, with a letter, a medicines list and the next appointment. Risk: the clinic doesn't get the letter in time.

At each shift change there's also a **handover**. Rohan listens to one in the evening. "Why do you read from a form?" asks Rohan. "You know all these patients."

"After twelve hours, I know what I remember," says Emma. "The form knows what I forgot."

Emma's form is called SBAR: situation, background, assessment, recommendation. Many hospitals use it or a similar one.

### The messages that you'll meet

Nearly every hospital project meets these event codes. Read the right column first. David has a story for every line.

| Code | Event | What a consumer often gets wrong |
|---|---|---|
| A04 | Outpatient or emergency patient registered | Thinks that this patient has a bed |
| A01 | Admitted. Some systems send A06 when an emergency patient becomes an inpatient | Assumes that A04 always came first, or doesn't know A06 |
| A02 | Transferred | Loses the old place, so nobody can trace a sample |
| A03 | Discharged | Closes the visit, and then a late result arrives |
| A08 | Information updated | Reads it as a small change, but it can carry anything |
| A11, A12, A13 | Admission, transfer or discharge cancelled | Isn't handled at all |
| A40 | Two patients merged | Keeps the old number for ever |

Look at the cancelled events. For example, a discharge goes out at 10:00. At 10:20, the son calls: the car doesn't start. The patient stays one more night, and A13 follows. A system that ignores A13 now shows an empty bed with a person in it.

**An everyday comparison.** ADT messages work like the announcements at a railway station. The train itself moves on the track. The announcements tell drivers, cleaners and travellers what changed.

The comparison stops fitting here: a missed announcement costs you a train. A missed transfer message can send a result to an empty bed. So these messages need a guarantee, not only a loudspeaker.

## Who is this person?

"Why don't we use the national patient number?" asks Rohan.

"Because there isn't one," says David. "Not in the US, not for all health records. We compare names, dates, addresses and phone numbers."

The accounting office of the US Congress wrote that no single effort would solve this matching problem.

There are three ways to match, and most products mix them:

- **Exact rules:** link if the insurance number and the date of birth are the same. Easy to explain, but one typing mistake breaks it. For example, somebody swaps day and month, and 3 April becomes 4 March: no link.
- **Scores:** each field gives plus or minus points, and the sum decides. Good with typing mistakes, but needs tuning.
- **Reference data:** a vendor compares both records with address history from other sources. Helps after a move or a marriage, but raises questions about privacy, and about people who are missing in that data.

### A score that you can calculate by hand

Rohan has a simple idea. "One point for each field that agrees. The two Radhas get four of six. Not bad!"

"Then sex counts as much as the date of birth," says Nisha, who works with the data. "Half of all strangers agree with you there. But only one stranger in 10,000 has your date of birth."

So each field needs its own weight. Ask two questions. How often do two records of the **same** person agree here? How often do records of two **different** persons agree by chance?

Take the date of birth. For the same person, it agrees in 97% of cases. For two strangers, it's Nisha's one in 10,000, or 0.01%. The ratio is 0.97 ÷ 0.0001 = 9,700. We take the logarithm with base 2, so the numbers stay small: about **+13** points. If the dates differ, the same method gives **−5**.

Now add up the two Radhas. The points are rounded, and one field pulls the sum down.

| Field | Same | Different | The two Radhas |
|---|---|---|---|
| Family name | +7 | −4 | same: +7 |
| First name | +6 | −4 | same: +6 |
| Date of birth | +13 | −5 | different: −5 |
| Sex | +1 | −5 | same: +1 |
| Postcode | +5 | −3 | same: +5 |
| Phone | +11 | −2 | different: −2 |
| **Sum** | **max. 43** | | **12** |

Three zones decide what happens with the sum:

- **28 or more:** the system links the records.
- **10 to 27:** a trained person looks at both.
- **Under 10:** the records stay separate.

With 12 points, the two Radhas belong to a person's desk. The clerk's screen had shown only the name, the sex, the year and the postcode. On that screen, all visible fields agreed. **The most useful field, the full date of birth, was cut to a year to save space.** It saved six characters.

Names bring a fairness problem. Suppose that one patient in 20 is called Radha in one community, and one in 5,000 in another. Then +6 is too much for the first group and too little for the second. With the same points for all names, people of the first community get mixed up more often. Better tools give fewer points for common names. Test your error rate for different groups, not only the average.

> **Mini-challenge:** calculate two cases. Case 1: Radha moved and has a new phone. All other fields agree. Case 2: two records agree in everything except the first name. What should the system do?

<details><summary>Answer</summary>

Case 1: 7 + 6 + 13 + 1 − 3 − 2 = 22. A person looks at it. It's probably the same Radha.

Case 2: 7 − 4 + 13 + 1 + 5 + 11 = 33. That's over 28, so the system would link them. But these can be **twins**: same family name, same birthday, same address, same phone of the mother. So add a rule: same date of birth and a different first name is never linked by the machine.

</details>

## Duplicate, overlay, merge and unmerge

The first two of these words are the problems, the other two are repairs. The third line of the table shows why an overlay is worse: the doctor sees something wrong, and it looks normal.

| | Duplicate | Overlay |
|---|---|---|
| What it is | One person, two records | Two persons, one record |
| How it starts | "I can't find you, I'll make a new one" | "Here you are", but it's someone else |
| What the doctor sees | Too little: an allergy is in the other record | Wrong facts: tests of another person |
| Repair | Merge | Sort each item by hand |
| Who finds it | A nightly search for similar records | Often a patient or a nurse |

In the US, a public roadmap of 2015 set a goal of no more than 2% duplicates inside one organisation. Lantern Valley's first search found a probable partner for 126,000 of its 2.1 million records. That's **6%**.

**A merge** connects two records of the same person. One number survives, the other becomes an old name for it. The message A40 carries both: the surviving number in the patient segment (PID), and the old one in the merge segment (MRG). The old number must never be given to anybody else.

**An unmerge** is needed when the merge was wrong. It works only if you kept the origin of each item. For example, a merged list has five medicines. Which two belong to the other person? If your merge forgot where each one came from, nobody can say. So never move data without its old address.

> **Limit:** a system can't repair an overlay alone. Notes are written by people who had read the other person's data. A sentence such as "no change since last year" can be wrong, even if it's stored in the right place. So a clinician must read the unclear items, and the record must show what was moved.

## Beds and flow in three sums

A bed is the scarce thing in a hospital. Three small sums explain most talks about flow. All numbers are for Riverside, which has 520 beds.

**1. How many beds do we need?** Riverside admits 90 patients a day. They stay 5.2 days on average.

- 90 × 5.2 = **468 beds** are in use on an average day.
- 468 ÷ 520 = **90%** occupancy.

**2. How many people are in the emergency department?** It has 210 visits a day. An average visit lasts 5 hours.

- 210 × 5 ÷ 24 = about **44 patients** at any time, day and night. At noon it's many more.

**3. What does waiting cost?** 42 of the 210 patients are admitted. If each waits 4 hours for a bed:

- 42 × 4 ÷ 24 = **7 places** in the emergency department are always taken by people who should be upstairs.

These sums use one rule: *people inside = arrivals per hour × hours inside*. It's called Little's law, and you know it from queues in software.

John, the CIO, has a plan for a new wing on the table. "We need 15 more beds."

"Or 15 patients who don't wait for a letter," says Emma.

Turn the sum round, and Emma is right. If each discharge happens 4 hours earlier, 90 × 4 ÷ 24 = **15 beds** are free. Nobody builds a room for that. The letter, the medicines and the transport are ready in time. Most "bed management" projects are really discharge projects.

A bed also has its own states, and the difference between them costs hours:

```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Reserved: patient on the way
  Reserved --> Occupied: transfer A02
  Reserved --> Ready: transfer cancelled
  Occupied --> Dirty: discharge A03
  Dirty --> Cleaning: cleaner starts
  Cleaning --> Ready: cleaner confirms
  Ready --> Blocked: repair or infection rule
  Blocked --> Ready
```

- "Free" in the billing sense isn't "ready". The dirty and cleaning states are often missing on the board.
- The discharge **order** and the real **leaving** are two times. For example, the order comes at 10:00, and the patient leaves at 14:30. If you mix them, the numbers look better than the ward feels.

> **Mini-challenge:** the management report says that occupancy was 88% last month, counted at midnight. Emma says: "Every day at 11:00 we're over 100%." Who is right?

<details><summary>Answer</summary>

Both. At midnight, many patients of the day have left. At 11:00, the new patients have arrived and the old ones wait for letters and transport. Show the occupancy for each hour, not only for midnight. The peak is what makes patients wait.

</details>

## A planned operation: the theatre day

Not every patient comes through the emergency department. Many come for a **planned operation**, booked weeks before. The operating theatre (the operating room) is one of the most expensive places in a hospital. Its data crosses many systems, so it is a good test of your design.

An everyday example: a wedding hall is booked in slots. If the first event starts late or somebody cancels, the whole day moves or stands empty.

One operation is called a **case**. The case record is born at booking, and it grows:

1. **Booked**: patient, planned procedure, surgeon, room, expected length.
2. **Ready**: checks done, consent recorded, equipment and possible implants requested.
3. **In the room**: the team records times such as arrival, start and end.
4. **After**: what was done, what was used, and where the patient went next.

The World Health Organization's Surgical Safety Checklist (2008) has three pauses: **sign in** before anaesthesia, **time out** before the first cut, and **sign out** before the patient leaves the room. Software may record that each pause happened. The team does the checking, aloud. A ticked box alone proves nothing.

The record also feeds other systems, as this table shows.

| From the case | Goes to |
|---|---|
| Booked time and bed need | Bed planning |
| Implant with its unique device identifier and lot | Patient record, stock, a later recall search |
| Times and items used | Billing |

A small sum shows why managers care. These numbers are for illustration. A room is staffed for 8 hours, which is 480 minutes. Cases use 300 minutes and cleaning between them uses 60. The room was busy with patients 300 ÷ 480 = **63%** of the time. One late start of 30 minutes may push the last case to another day.

So store both the planned and the real time, and the reason for a delay from a short list. Don't build a tool that only ranks surgeons by speed. Cases differ, and people will then record times to look good.

The mistake people make is to treat the schedule as a simple calendar. A case needs a room, a team, equipment and a bed at the same time. If one is missing, the slot isn't really free.

## When the system is down

"Then we write the names on paper and type them in later," says Rohan. "Where's the problem?"

"It's 03:00," says Emma. "Two people come in without papers, and neither of them can speak. What do you write?"

Rohan writes *Unknown* on the first form. Then Rohan looks at the second form for quite a long time.

People still arrive when the record system stops, and each of them needs an identity in the next minute. So identity needs a plan for paper:

1. **Prepared kits.** Each kit has a wristband, labels and forms with one number from a reserved range. Emergency at Riverside expects at most 15 arrivals an hour. For 12 hours that's 180 people, so the cupboard holds **200 kits**.
2. **Never reuse a kit number**, and never let the main system give out numbers of this range.
3. **Unknown persons** get a temporary name from a fixed list, with a number. Two unknown patients must never look the same on a list.
4. **Afterwards, search first.** Staff look for the real record and link the kit to it. Only then they type in the data, with the real time of care.

The same kits help on a normal day, when one person arrives unconscious and without papers. [Going live and working through downtime](#hc-golive) has the full plan.

## The data behind it

The rule "keep the origin" needs a model in which nothing depends on a single patient number. The right column shows how each part goes wrong in practice.

| Entity | Identity | Trap |
|---|---|---|
| Person | Internal number that nobody sees or types | Used as the MRN, and then it can't change |
| Record number (MRN) | Number **plus** the organisation that gave it | Two clinics both have a number 417 |
| Link | Record number → person, with source, score, time and who decided | Overwritten, so the history is gone |
| Encounter | Visit number plus organisation | Results are attached only to the patient |
| Location stay | Encounter, bed, from, to | Only the current bed is stored |
| Event | Message ID, type, time it happened, time it was recorded | Only one of the two times |

The links are a table of their own. A merge adds a row and ends another one. This query finds the person who a record number belongs to now, also after a merge:

```sql
SELECT l.person_id
FROM   record_link l
WHERE  l.issuer    = 'RIVERSIDE'
  AND  l.record_no = 'LV-000417'
  AND  l.valid_to IS NULL;      -- the past links stay in the table
```

In FHIR, the old patient resource has a link of the type `replaced-by` to the new one. FHIR R4 doesn't say how a server must merge data. So ask each vendor what really happens, and test it.

One more trap decides our story. Orders, results and notes belong to an **encounter**. Allergies, long-term problems and the medicines list belong to the **patient**. After an overlay, you can sort the first group by the visit number. The second group has no visit number to help you.

## Build it

Lantern Valley needs one place that decides who is who, and event consumers that can live with corrections. In the design below, with Azure as one option, look for the arrow "identity changed". First designs often forget it.

```mermaid
flowchart TB
  REG["Registration in the EHR"] -->|"ADT messages"| ENG["Interface engine<br/>checks, gives a sequence number"]
  ENG --> IDX["Patient index, .NET<br/>score, links, review list"]
  IDX --> REV["Review desk<br/>decides the grey zone"]
  REV --> IDX
  IDX --> BUS["Azure Service Bus topic<br/>session = encounter"]
  BUS --> BED["Bed board"]
  BUS --> LAB["Laboratory adapter"]
  BUS --> APP["Patient app"]
  BUS --> LAKE["Event store for reports"]
  IDX -->|"identity changed"| BUS
```

- The index stands **before** the topic. So each consumer gets the same answer about the person. If the laboratory and the bed board each match on their own, you soon have two answers.
- A merge or a move is an event like any other: "identity changed". Each consumer must say how it reacts.
- The session keeps the events of one encounter in order. Different encounters run in parallel, so one stuck stay doesn't stop the hospital.

Each of these four decisions has a case where the other way is better:

| Decision here | Why | When the other option is better |
|---|---|---|
| Session for each encounter, not each patient | Orders and moves need order inside one visit | If a consumer keeps a patient summary, use the patient as key |
| Own index next to the EHR | Clinics and partners have other systems | One EHR for all sites: use its built-in index |
| Event carries the full current state | A consumer that missed one event heals itself | Large or very private data: send only the ID and let consumers ask |
| People decide the grey zone | A wrong link can hurt someone | Research data without names can accept a machine decision |

This consumer shows the two checks that every ADT reader needs. It ignores repeats, and it ignores old news.

```csharp
public async Task HandleAsync(EncounterEvent e, CareDb db, CancellationToken ct)
{
    if (await db.Inbox.AnyAsync(x => x.MessageId == e.MessageId, ct))
        return;                                     // a repeat, already done

    var stay = await db.Stays.FindAsync([e.EncounterId], ct);
    if (stay is null)
    {
        stay = new Stay(e.EncounterId);             // A01 can arrive without A04
        db.Stays.Add(stay);
    }

    if (e.Sequence > stay.LastSequence)             // old news must not win
        stay.Apply(e.PatientId, e.Status, e.Location, e.Sequence);

    db.Inbox.Add(new InboxItem(e.MessageId));
    await db.SaveChangesAsync(ct);                  // both changes, or none
}
```

- HL7 version 2 messages have no reliable version number. So the engine numbers them in the order of arrival from each source.
- A cancel event is a normal event with the corrected state. It gets a higher number, so it wins.
- The score itself is 15 lines of code. The hard work is the review desk. The theory of repeats and order is in [delivery, ordering and idempotency](#messaging-delivery).

**What to log and test:**

- Log each link with score, field results, rule version and the person who decided.
- Test with difficult pairs: twins, father and son with the same name, a changed family name, day and month swapped, a missing phone.
- Send the same test day twice, and once in a mixed order. The bed board must look the same.
- Measure wrong links and missed links apart. One average number hides the dangerous one.

## A worked example

Back to Monday. The team works in this order, and they write down each step.

**Step 1: stop the damage (11:25).** Both patients get a warning on the record: "Identity under review". No new orders go out from it. The care itself goes on: urgent orders are written on paper, with a checked name and date of birth. Emma's team identifies the Radha upstairs by asking, and by a photo card. Radha gets a new wristband with the right record, LV-000982. The first blood sample had the wrong label, so it can't be used. A new one is taken.

**Step 2: sort the 41 items.** The visit number helps, but not everywhere.

| Group | Items | How they were sorted |
|---|---|---|
| Visit in the emergency department | 27 | Belong to the Radha upstairs, moved with the visit |
| Visit in the clinic | 9 | Belong to the Radha across the street, stay |
| Without a visit number | 5 | Two allergy entries, two changes in the medicines list, one problem: a doctor asks both patients |
| **All** | **41** | |

The machine could sort 36 of 41, about 88%. The five others were the most important ones.

**Step 3: tell the others.** Nine systems had a copy. The engine sends a message for the moved visit (in HL7 version 2, event A45) to all of them. Six systems handle it. Three don't know this event, so David's team corrects them by hand. That list of three is a finding of its own.

**Step 4: find the cause.** The clerk made a click that the screen invited. The search result showed the birth **year** only. So the team changes the screen, not the clerk:

- The search shows the full date of birth, the last visit and, if the patient agreed, a photo.
- The clerk must type the date of birth that the patient says. The screen doesn't show it first.
- If the score is under 28, a yellow box asks for one more question.

**The result after three months.** Registration takes 12 seconds longer. With 210 visits a day, that's 42 minutes a day at the emergency desk. Overlays that somebody noticed fell from 9 a month to 2 a month in the whole group. The review desk works through about 60 pairs a day. At 4 minutes for each pair, that's 4 hours of work, so John pays for half a job more.

**The list on David's wall.** It has three lines. One: "Overlays that somebody noticed" isn't the same as "overlays", and nobody knows the true number. Two: three systems still can't move a visit, and they need an update from their vendors. Three: 126,000 records with a possible partner are about 63,000 pairs. At 60 pairs a day, that's about three years of work. Under line three, somebody has written: "Buy more coffee."

## What goes wrong

Start with the middle column. If you've seen one of these in your own project, that line is for you.

| Mistake | What you see | What to do |
|---|---|---|
| Staff ask "Are you Radha?" | A tired patient says yes to another name | Ask for name and full date of birth, compare with the band |
| Room number used as identity | After a transfer, the wrong tray arrives | At least two identifiers of the person, never the place |
| Merge copies data without its origin | A wrong merge can't be undone | Keep the old number on each item, for ever |
| Cancel events are ignored | Patients "in bed" who went home yesterday | Treat A11 to A13 as normal events, and test them |
| System waits for A04 before A01 | Direct admissions are missing | Create the visit from any first event |
| Matching tuned only for the average | One community has far more mix-ups | Measure errors by group and by name frequency |
| Downtime numbers typed as new patients | A wave of duplicates after each downtime | Search first, then link the kit number |

## Say it in an interview

**1. "How would you design patient matching?"**

> "I start with the cost of the two mistakes. A missed match hides information. A wrong match shows one person's data to another, and that's worse. So I use a score with three zones. Very sure pairs are linked by the system, clear strangers stay apart, and the middle goes to a trained person. I add hard rules, for example for twins. Each link has a source, a score, a time and an owner, and it can be reversed. I test with difficult pairs, and I check the error rate for different groups. And I look at the front desk screen, because many mix-ups start with a click there."

Put your own example here: a customer or product matching project, and how you handled the unsure cases.

**2. "What is ADT, and how would you use it in an event-driven design?"**

> "ADT means admission, discharge, transfer. It's the stream of events about where a patient is, and most hospital systems depend on it. I put an engine and a patient index in front, so all consumers get the same person. Then I publish events to a topic, with the encounter as the key for the order. Consumers must handle repeats, late events and cancellations, because hospitals correct themselves all day. I don't assume that every stay starts with a registration message. And I treat a merge as a first-class event. If a consumer can't handle a merge, I want to know that before we go live."

Put your own example here: an event stream where corrections or repeats surprised your team.

**3. "A hospital wants an app for bed management. Where do you begin?"**

> "I begin with the flow, not with the app. At a hospital with 520 beds and 90 admissions a day, a discharge four hours earlier frees about 15 beds. So I follow three discharges for a day and look at what they wait for: a letter, medicines, transport, cleaning. Then I check the data. Does the system know when the patient really left, and when the bed was clean? Often only the order time is stored. The first release makes these times visible for the ward. A forecast comes later, when people trust the board."

Put your own example here: a project where the real delay was in another place than the client thought.

## Check your understanding

**1. What's the difference between a duplicate and an overlay?**

<details><summary>Answer</summary>

A duplicate is one person with two records, so information is missing. An overlay is two persons in one record, so wrong information is shown. The overlay is more dangerous and harder to repair.

</details>

**2. Two records agree in family name, first name, sex and date of birth. The postcode and the phone are different. What's the score, and what happens?**

<details><summary>Answer</summary>

7 + 6 + 1 + 13 − 3 − 2 = 22. It's in the middle zone, so a trained person decides.

</details>

**3. A hospital admits 60 patients a day, and they stay 4 days on average. It has 300 beds. What's the occupancy?**

<details><summary>Answer</summary>

60 × 4 = 240 beds in use. 240 ÷ 300 = 80%.

</details>

**4. Why could the visit number not sort all 41 items?**

<details><summary>Answer</summary>

Allergies, problems and the medicines list belong to the patient, not to a visit. Five items had no visit number. A doctor had to ask both patients.

</details>

**5. A discharge is cancelled at 14:00. What must your system be able to do?**

<details><summary>Answer</summary>

It must take the cancel event (A13), open the stay again, and show the bed as occupied. If the old discharge message arrives again later, it must not win.

</details>

## Key takeaways

- **ADT events** tell the whole hospital where a patient is. Most systems depend on them.
- A duplicate hides facts. An **overlay shows wrong facts**. When unsure, don't link.
- A score needs **three zones**, and a person with time for the middle one.
- Keep the **origin of every item**. Without it, no merge can be undone.
- Ask patients to **say** their name and date of birth. Don't offer it to them.
- Beds in use = admissions a day × days of stay. Earlier discharges free beds without building.

## What next?

- Next chapter: [the record, its notes, codes and meaning](#hc-record), where an empty field looks like good news.
- For the messages line by line, see [HL7, FHIR and the interface engine](#hc-interop).
- For events, topics and stores of events, see [event-driven architecture](#arch-event-driven).
- The same "which number is the real one" problem in finance: [security master data](#fin-security-master).

Questions for your own team:

- Can we undo a wrong merge in our own customer data today?
- Which of our consumers would break if an event is cancelled or comes twice?

## Sources

- GAO, [Health Information Technology: Approaches and Challenges to Electronically Matching Patients' Records](https://www.gao.gov/products/gao-19-197), 2019: how matching works, and that no single effort solves it
- US health IT office, [Nationwide Interoperability Roadmap 1.0](https://oncprojectracking.healthit.gov/wiki/download/attachments/9700980/nationwide-interoperability-roadmap-final-version-1.0.pdf?api=v2), 2015: the goal of no more than 2% duplicates inside one organisation
- US health IT office, [SAFER Guides](https://www.healthit.gov/safer/), 2025: practices for patient identification and for downtime
- Joint Commission, [National Patient Safety Goals, office-based surgery](https://digitalassets.jointcommission.org/api/public/content/c43581935938431cbd2016ab8cb20fca), January 2026: at least two identifiers, and the room number isn't one
- HL7 Europe, [HL7 version 2.5, chapter 3](https://www.hl7.eu/HL7v2x/v25/std25/ch03.html) and [event A45](https://hl7.eu/refactored/msgADT_A45.html): the ADT events, and moving a visit to another record
- IHE, [Patient Identity Management, ITI-30](https://profiles.ihe.net/ITI/TF/Volume2/ITI-30.html): the merge event A40 and what a receiver does
- HL7, [FHIR R4 Patient](https://hl7.org/fhir/R4/patient.html): the links between patient resources, and no fixed rule for merging
- World Health Organization, [New checklist to help make surgery safer](https://www.who.int/news/item/24-06-2008-new-checklist-to-help-make-surgery-safer), 2008, read on 25 December 2026: the three phases
- Lantern Valley, all persons, weights and counts are invented for this course. The scoring method is general practice.
