---
title: Ch 12 · Going live and working through downtime
track: Health Domain
date: 2026-12-24
summary: How a hospital starts a new system safely and how it cares for patients when the system stops. Safety case, hazard log, cutover, command centre, downtime boxes, recovery by clinical need, RTO and RPO by function, and the weeks of a cyber attack.
---

You write the emergency plan and save it on the server. Where else? Then the server stops, and the plan is on it. Anybody could make this mistake. After this page, you can start a hospital system safely and plan how the wards work while it's away.

## Learning objectives

After reading this page, you'll be able to:

- Explain a clinical safety case and write a line in a hazard log
- Compare four ways to go live, and plan training, super users and a command centre
- Describe what a ward needs in the first ten minutes of downtime
- Set recovery times for each function by clinical need
- Plan the typing afterwards, so that no patient gets a wrong record
- Tell a downtime of hours from an attack that takes weeks

## In short

A hospital can't close because a computer stopped. So there must always be a second way to work: a read-only copy, paper forms, a phone list and people who have practised. This second way is a part of the product, not a folder in a cupboard.

Going live and going down are the same skill. In both cases, people must do known work in an unknown way, under pressure. Prepare one well, and the other gets better too.

## The story

At 02:10, all screens at Riverside show the same grey box: *No connection*. 455 patients are in beds. 31 more are in the emergency department.

Emma, the head nurse, has night duty. "Downtime," says Emma into the ward phone. "Take the red folders."

On the third floor, a nurse opens the red folder. The form for medicines has the year 2019 at the bottom. It has no field for the time of the last dose. It names two wards that don't exist any more. There are six copies for 34 patients.

"The read-only copy," says Emma. "Computer at the end of the corridor."

The nurse goes there. The computer works. The program starts and asks for a user name and a password. Then it says: *Sign-in server not reachable.*

At 02:31, David, head of integration, calls Arjun. "The storage is down, and with it the sign-in service. We're working on it."

"How long?" asks Arjun.

"I don't know."

Behind David, somebody asks which system should come back first. The billing manager's list has billing on top, because it was written by billing.

On the third floor, the nurse stands in front of Shyam's bed. Shyam is awake. "Do I get my medicine now?" asks Shyam.

"In a minute," says the nurse in a friendly voice. The last printed list is from yesterday noon. It may be right.

In five weeks, the group wants to go live with new screens for medicines and nursing, in all four hospitals. Jennifer, who leads quality and safety, sits in the control room at three o'clock and writes one sentence on the board: "If this is how we go down, how will we go up?"

(Numbers of the story.)

## Words you need

RTO and RPO look like twins. The first is about waiting, the second is about losing.

| Word | Simple meaning |
|---|---|
| Downtime | Time when people can't use a system, planned or not |
| Hazard | A situation that could harm a patient |
| Hazard log | A living list of hazards, their risk, the controls and the owner |
| Clinical safety case | A document that argues, with evidence, that the system is safe enough for its use |
| Cutover | The change from the old way to the new one |
| Super user | A nurse, doctor or clerk with extra training who helps colleagues on the ward |
| Command centre | One room (or call) where all problems of a go-live arrive and get an owner |
| At-the-elbow support | Help from a person who stands next to you |
| Read-only copy | A second system that shows the last known data, but accepts no changes |
| Back-loading | Typing the paper records into the system afterwards |
| RTO | Recovery time objective: how long a function may be away |
| RPO | Recovery point objective: how much data, in time, may be lost |

## Show that it's safe: hazard log and safety case

Software teams have a risk list. For example: "We may finish three weeks late." A hospital also needs a list that starts from the patient: "A nurse may read an old medicine list." This is the **hazard log**.

Five steps lead to each line, as in the device standard ISO 14971:

1. What could happen to the patient?
2. Why could it happen? Look at software, people and process.
3. How bad would it be, and how likely is it?
4. What do we do against it? The best control changes the design. The weakest one is "we tell people to be careful".
5. What risk is left, and who accepts it?

Here are three lines of Jennifer's log. Severity and likelihood go from 1 to 5, on the group's own scale, and the risk is their product. Watch which of the two numbers moves.

| Hazard | Cause | Before | Control | After |
|---|---|---|---|---|
| A medicine is given twice after a downtime | Paper entry isn't in the system yet | 4 × 3 = 12 | Ward stays "not yet complete" on the screen until its paper is typed | 4 × 1 = 4 |
| A nurse reads the wrong patient's list | Two windows are open | 4 × 2 = 8 | One patient at a time, name and photo at the top | 4 × 1 = 4 |
| An order for a new form of a medicine is missed | Old printed list | 3 × 3 = 9 | Print again before the cutover, collect the old lists | 3 × 1 = 3 |

- Controls mostly make an event **less likely**. They rarely make it less bad. So the first number often stays.
- Test each control, and note the test next to it. A control without a test is a wish.
- The log lives after go-live. Each incident gets a look: was this hazard known?

A **clinical safety case** collects the argument: "We say it's safe enough for this use. Here's why. Here's the evidence. Here's what we don't know."

The public health service in England has two standards for this. One is for the maker of the software (DCB0129), and one is for the hospital that uses it (DCB0160). Both ask for a hazard log, a report and a responsible health professional. A public consultation about both ended in September 2026, so check the current version.

In the US, there's no direct copy of these two standards. But the federal **SAFER Guides** give checklists for safe use of electronic records, and one of them is about downtime.

> **Limit:** a safety case can become a paper exercise. You can see it easily: the document is ready, and no design has changed.

## Go live: four ways and their price

"All four hospitals on one Saturday," says John, the CIO. "Then it's done."

"Then all four have the same problem on the same Sunday," says Emma.

"So ward by ward?"

"And when Shyam moves from the third floor to the second, which medicine list is right?"

There's no way without risk. You only choose the problem that you can handle. So read the last column first.

| Way | How it works | Good | Difficult |
|---|---|---|---|
| Big bang | Everybody on one day | Short, no double world | One problem hits all hospitals |
| Site by site | One hospital, then the next | You learn, support can move along | Patients move between old and new systems |
| Module by module | First nursing, then medicines | Smaller changes | Staff must learn again and again, and need temporary links |
| Pilot ward first | One ward for some weeks | Real feedback early | One ward isn't a hospital: transfers cross the border |

Emma's question decides: **where does information cross the border between old and new?** Medicines and allergies must never live in two places at the same time. So medicine screens usually change for a whole hospital at once. Scheduling, for example, can move clinic by clinic.

### Before the day

A hospital go-live is mostly work with people. Even for Hillside, the smallest hospital, the sum is not small:

- 1,100 people need a 3-hour class. With 12 in a class, that's 92 classes.
- 4 rooms with 2 classes a day make 8 classes a day. So training takes 12 working days.
- Training too early is forgotten. Training too late has no reserve. So plan the 12 days inside the last four weeks, and add short practice at the workplace.
- One **super user** for about 10 colleagues on each shift, also at night. Super users need time away from their normal work. Otherwise they exist only in the plan.

Do a **dress rehearsal** too: real roles, invented patients, a full day in two hours. Let a patient arrive, get a medicine, move to another ward and go home. At Hillside, Arjun plays the patient and goes home after lunch. The screen still shows Arjun in bed 14. There's your gap between two departments.

### The day and the first weeks

Choose a quiet time. Stop changes in other systems. Move open orders and medicine plans by hand or with a checked program, and let a second person compare each one.

The **command centre** is one place with one list. Each problem gets a class:

| Class | Meaning | Answer |
|---|---|---|
| Safety | A patient could be harmed | At once, and a clinician decides on the workaround |
| Stop | A group can't work | In 15 minutes |
| Slow | Work is possible, but hard | The same day |
| Wish | "I'd like it to be ..." | Collected for later |

For example, a label with the wrong name is in the safety class. A label that comes out crooked is a wish.

Hillside had 212 tickets on day 1 and 38 on day 10. That's good. But look at the safety class alone, and at wards that send **no** tickets. Silence can mean that they don't use the system.

> **Mini-challenge:** on day 3, a ward has 0 tickets. The bar-code scanners there show 11 scans, and about 400 are normal. What do you think?

<details><summary>Answer</summary>

The ward has found a way around the system. Don't start with a warning. Go there and look. Perhaps the scanner doesn't reach the bed. A workaround is a message about your design.

</details>

### Late findings and late wishes before go-live

In the last days before a go-live, two things arrive: a serious problem, or "one small change". Both need a calm way to decide, because the public date pushes everybody towards yes.

A pilot with a warning light doesn't think about the timetable first. A passenger who wants one more bag doesn't change the take-off weight by asking.

**For a problem,** find out the facts first:

1. See it yourself, with the person who found it.
2. Ask: can it harm a patient or lose data?
3. Ask: would a user notice it when it happens?
4. Look for a safe workaround that tired staff can follow at night.
5. Bring options to the people who decide: go, go without this part, or move the date.

Write the risk and the choice in the hazard log.

**For a late change,** count more than the coding time. It needs tests, training, printed guides, and checks of interfaces and reports. A field with personal data also needs an owner, a reason, access rules and a time limit for keeping it.

Then answer with a date: "Not for this go-live. It can be in the first release after it." Ask what happens if it comes ten days later. A legal duty or a safety fault may justify a yes, and then you test it like any other change.

The mistake people make is to judge the size of a change by the hours to type it.


## Downtime: what a ward needs in ten minutes

Planned downtime has a date and a printed list. Unplanned downtime has neither. A third type is the most dangerous: **partial downtime**. The screens work, but the lab results stopped at 01:40. Nobody sees a grey box. So each screen needs an "as of" time, and a stopped interface needs a visible warning.

Here are the first minutes on a ward as they should be. Compare them with Emma's night.

```mermaid
sequenceDiagram
  participant W as Ward nurse
  participant C as Shift lead
  participant I as IT on duty
  participant R as Read-only copy
  W->>C: Screens are down
  C->>I: Phone call, not e-mail
  I-->>C: Downtime declared at 02:15
  C->>W: Open the downtime box
  W->>R: Sign in with the ward's sealed code
  R-->>W: Medicines, allergies, results as of 02:00
  W->>W: Print for each patient, write on paper
  C->>W: News every 30 minutes, also if nothing is new
```

- Somebody must have the **right to declare** downtime. Without a clear start, half of the ward writes on paper and the other half waits.
- The call doesn't use e-mail or internet phones, because they may be down too.
- News at fixed times lowers the stress. "Nothing new, next call at 03:00" is a good message.

### The downtime box

Each ward has a box for the first hours. It must help somebody who opens it for the first time, at night, with a phone ringing:

- Current forms for orders, medicines given, vital signs, notes and transfer. The SAFER Guide asks for enough paper for at least 8 hours.
- Wristbands and a list of **temporary patient numbers**. New patients need a number, and the numbers must not repeat between wards.
- A phone list on paper, a pen, a torch, and one page with steps.
- The sealed access code for the read-only copy. An opened seal is recorded and the code is changed.
- A date on the box and the name of a person who checks it every three months.

### The read-only copy

"I don't understand it," says David. "We tested the copy every week. It always worked."

"When?" asks Emma.

"On Tuesdays at ten."

"With everything else running."

"Yes," says David after a moment.

The SAFER Guide recommends a read-only system, ideally updated at least once an hour and tested every week. But the better question is: **what does it need to work?** At Riverside it needed the sign-in service, and this service had the same storage as the record.

A good copy shares nothing with the main system. It has its own computer on emergency power, a local encrypted file, local sign-in and a printer on the same cable. Test it on a bad day that you make yourself. For example, pull out the network cable and then try to print.

> **Mini-challenge:** the copy is updated every hour. The system stopped at 02:10, and the last update ran at 02:00. A nurse gave a medicine at 02:05. What does the copy show, and what must the process do?

<details><summary>Answer</summary>

The copy doesn't show the medicine from 02:05. So each nurse writes down what happened since the last copy, before the paper work starts. If a nurse isn't sure, they ask the pharmacist before the next dose. And the printed page shows "as of 02:00" in large letters.

</details>

## Recovery: first what protects patients

When systems come back, everybody wants to be first. Clinicians and IT decide the order together, on a quiet day. Two rules help:

1. **Technical need.** A record without patient identity is useless. So identity, network and the patient index come first.
2. **Clinical need.** After that, ask: "If this is missing for one more hour, who could be harmed?"

This is what the group agreed on. The times are its own choice, not a standard. Look where billing is now.

| Function | RTO | RPO | How people work until then |
|---|---|---|---|
| Allergies, current medicines (read) | 15 minutes | 1 hour | Read-only copy, printed list |
| Medicine orders and bar-code check | 4 hours | 0 | Paper, second person checks |
| Lab orders and results | 2 hours | 0 | Phone and paper for urgent results |
| Emergency department board | 1 hour | 15 minutes | Whiteboard |
| Images | 4 hours | 0 | View at the machine |
| Notes | 12 hours | 1 hour | Paper, scanned later |
| Appointments | 24 hours | 4 hours | Printed list for the next day |
| Billing | 72 hours | 24 hours | Later |
| Reports and analytics | 7 days | 24 hours | Wait |

Why does "read medicines" need 15 minutes and "order medicines" 4 hours? Because paper can replace an order. Paper can't replace knowledge that you don't have. So: **first restore the ability to read.**

US privacy law helps here. The HIPAA Security Rule asks for a contingency plan. It names backup, disaster recovery, emergency mode, tests and an analysis of which applications are critical. So this table is a part of a duty.

### After the repair: two dangerous hours

The system is back, and everybody is glad. But now two truths exist: the screen and the paper.

**Interfaces.** Messages waited in queues. Start them in the right order: first patients and moves, then orders, then results. If a result comes before its patient, it lands in an error list. More about this is in [HL7, FHIR and the interface engine](#hc-interop).

**Back-loading.** Don't type everything. Type what the next person needs for a safe decision, and scan the rest. This is the sum for the night at Riverside.

| Paper | Count | Minutes each | Total minutes |
|---|---|---|---|
| New admissions and temporary numbers | 22 | 10 | 220 |
| Orders | 310 | 3 | 930 |
| Medicines given, typed and checked | 640 | 1.5 | 960 |
| Vital signs, only the latest for each patient | 455 | 1 | 455 |
| **Sum** | | | **2,565** |

2,565 minutes are almost 43 hours of work. With 12 people, it takes about 3.6 hours. So the hospital needs 12 extra people, or a longer time with two truths. Plan this now.

Each typed line gets the time when it **happened**, the time when it was typed, and the mark "from downtime paper". For example: given at 03:10, typed at 09:55, from paper. A second person checks the medicines. The ward changes to "complete" only after that.

## The data behind it

Downtime needs data of its own. Without these four, the morning after is guesswork.

- **Downtime event:** start, end, declared by, systems, reason, planned or not.
- **Temporary patient:** temporary number, ward, name if known, and the real number after the match. The [patient index](#hc-journey) must merge them safely.
- **Paper item:** ward, patient, type, happened at, typed at, typed by, checked by.
- **Ward state:** normal, on paper, catching up, complete.

Follow one ward through the night. Most systems forget the third state.

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> OnPaper: downtime declared
  OnPaper --> CatchingUp: system back, paper not typed
  CatchingUp --> Normal: medicines checked by two people
  CatchingUp --> OnPaper: system stops again
```

- In "catching up", the screen shows a yellow line: "Medicines from 02:10 to 09:40 may be missing. Look at the paper."
- The state belongs to a ward, not to the whole hospital. A small ward may finish early.

This query shows the command centre which wards still have two truths.

```sql
SELECT w.ward_name,
       COUNT(p.item_id)                                         AS paper_items,
       SUM(CASE WHEN p.typed_at   IS NULL THEN 1 ELSE 0 END)    AS not_typed,
       SUM(CASE WHEN p.item_type = 'MEDICINE_GIVEN'
                 AND p.checked_by IS NULL THEN 1 ELSE 0 END)    AS medicines_not_checked
FROM ward w
JOIN paper_item p ON p.ward_id = w.ward_id
WHERE p.downtime_id = @downtime_id
GROUP BY w.ward_name
ORDER BY medicines_not_checked DESC;
```

**A trap with averages.** The outage at Riverside took 7.5 hours. A year has 8,760 hours. So the availability of the year is still 99.91%, and a contract with 99.9% is fulfilled. So agree on the longest single outage, too, and on the time to a working read-only copy.

## Build it

Look at the lines between the two frames. A file goes across, and never a sign-in.

```mermaid
flowchart TB
  subgraph main["Main systems"]
    A["Sign-in service"] --> B["Health record"]
    B --> C["Interface engine"]
  end
  subgraph second["Second way, shares nothing"]
    D["Downtime computers on the ward<br/>emergency power, local sign-in"]
    E["Local printer"]
    D --> E
  end
  B -->|"every 15 minutes, encrypted file"| D
  F["Watcher outside<br/>age of the file, test sign-in"] --> D
  F --> A
  B --> G["Copy that can't be changed<br/>separate account"]
  G --> H["Clean recovery area"]
```

- The watcher runs in another place. It asks each downtime computer: "How old is your file, and can I sign in?" An old file is an alarm.
- The backup lives in another account with other administrators. Nobody can delete it early. On Azure, immutable storage and separate subscriptions are one option.
- The clean recovery area is a prepared, empty environment. After an attack, you can't trust the old one.

The recovery order should be data, not a discussion. This program sorts by technical need first and by clinical need second.

```python
from graphlib import TopologicalSorter

needs = {
    "patient index and ADT": {"identity service", "network and storage"},
    "allergies and medicine list": {"patient index and ADT"},
    "medicine orders and bar-code check": {"allergies and medicine list"},
    "lab orders and results": {"patient index and ADT"},
    "imaging": {"patient index and ADT"},
    "notes": {"patient index and ADT"},
    "scheduling": {"patient index and ADT"},
    "billing": {"notes", "scheduling"},
}
harm = {   # 1 = a patient could be harmed soonest
    "allergies and medicine list": 1, "lab orders and results": 2,
    "medicine orders and bar-code check": 3, "imaging": 3, "notes": 4, "scheduling": 5, "billing": 6,
}
sorter = TopologicalSorter(needs)
sorter.prepare()
wave = 1
while sorter.is_active():
    ready = sorted(sorter.get_ready(), key=lambda name: (harm.get(name, 0), name))
    print(wave, ready)
    sorter.done(*ready)
    wave += 1
# 1 ['identity service', 'network and storage']
# 2 ['patient index and ADT']
# 3 ['allergies and medicine list', 'lab orders and results', 'imaging', 'notes', 'scheduling']
# 4 ['medicine orders and bar-code check', 'billing']
```

ADT means admission, discharge and transfer: the messages about where a patient is. A new dependency changes the data, and the order follows.

The third choice was easy after that night.

| Decision | Choice here | The other option is better when ... |
|---|---|---|
| Second data centre with automatic switch | For the record, yes | Small clinics: a cloud service and a good paper plan may be enough |
| Read-only copy on the ward | A local file on each ward | Stable sites with two separate networks can use a second web system |
| Who declares downtime | Shift lead and IT together, after 5 minutes | Known planned work, then the plan declares it |
| Change freeze before go-live | Two weeks | Security repairs always go through |

**Log** each downtime with times and reasons. **Test** the restore, not only the backup. And test the failure that nobody likes: sign-in, network names and phones down at the same moment.

### Practise it

A plan that nobody has practised is a text. The SAFER Guide recommends at least one unannounced downtime drill a year. Riverside now does a short one every quarter, on one ward, on a quiet day. No patient care is stopped. This is what they measure:

| Measure | Drill 1 | Drill 3 |
|---|---|---|
| Time until the box is open | 9 minutes | 2 minutes |
| Time until medicine lists are printed | 26 minutes | 7 minutes |
| Forms in the current version | 4 of 9 | 9 of 9 |
| People who knew who declares downtime | 5 of 14 | 13 of 14 |

## When it takes weeks: a cyber attack

A normal downtime ends in hours. An attack with ransomware, software that locks data and asks for money, can take weeks.

"We have a backup," says John. "Why not start it the same evening?"

"After a broken disk, I would," says David. "After an attack, I first need to know that nobody is still inside. Otherwise we rebuild the house and leave the visitor in the kitchen."

So the time isn't the only difference. Look at the first two lines:

| | Broken storage | Ransomware |
|---|---|---|
| Can you trust the systems? | After the repair | No, each one must be checked or rebuilt |
| Can you start the copy at once? | Yes | First ask if the attacker is still inside |
| Who is in the room? | IT and clinicians | Also security specialists, lawyers, police, insurers |
| How long is paper needed? | Hours | Weeks, so also for appointments, supplies and pay |
| What about data? | Perhaps some minutes lost | Perhaps stolen, so duties to inform people |

"On day one, everybody helps," says Emma. "On day four, somebody must find one sheet in a room full of paper." Young colleagues have never worked with paper orders. So plan a "week two" as well: extra staff, a paper archive, and fewer planned operations.

### A public case: Change Healthcare, 2024

Change Healthcare is a US company that moves claims and payments between hospitals, pharmacies and insurers. Its case shows that **your** downtime can start in another company.

- On 12 February 2024, criminals used stolen sign-in data for a remote access portal. The portal had no multi-factor authentication. The head of the parent company told this to the US Congress.
- Nine days later, on 21 February, ransomware locked systems. The company cut its connections to stop the spread.
- Claims, payments and checks of insurance stopped or slowed in large parts of the country. In a survey of the American Hospital Association in March 2024, nearly 1,000 hospitals answered. 94% reported a financial effect, and 74% reported a direct effect on patient care.
- Nearly 40% said that patients had difficulty getting care, because approvals from insurers were late.
- The company paid a ransom of 22 million US dollars. The data of about 192.7 million people was affected.

Four lessons for an architect, without blaming single people:

1. **One missing control on one door can be enough.** Check that *every* remote access asks for a second factor, also old ones and those of a bought company.
2. **A partner is a part of your system.** Put the partner on your downtime list, with a second way and a phone number. For example: "No claims for three days: who calls whom, and which clinic needs money first?"
3. **Money is a clinical topic.** A clinic that gets no payments for six weeks may close. Plan a second path for claims and a reserve.
4. **Paying doesn't bring trust back.** You still need to check, rebuild and inform.

## A worked example

Back to the night at Riverside, and to the go-live in five weeks.

**The night.** At 03:05 a technician finds a way to open the read-only copy with a local account. At 03:20 each ward has printed lists, as of 02:00. The storage comes back at 08:10. The team follows the technical order, and at 09:40 the record is open again. The downtime took 7.5 hours. Between 02:10 and 03:20, there were three near misses with medicines. In each case, a second nurse noticed it before anything was given. One of them was Shyam's. The printed list from noon was old.

**The morning.** 12 people type for almost four hours. At 13:20, the last ward is "complete".

**The week after.** Jennifer leads a review without blame. They find five causes, and none of them is a person:

| Cause | Change | Owner |
|---|---|---|
| Copy needs the same sign-in and storage | Local sign-in, local file | David |
| Forms from 2019 | One owner, a date on each form, check every three months | Emma |
| Nobody could declare downtime | Shift lead and IT, after 5 minutes | John |
| Recovery list made by billing | List by clinical need, signed by Dr Sarah | Jennifer |
| No typing plan | List of 24 trained people, 12 needed | Mary |

**The decision about the go-live.** John asks: "Do we move the date?" The team looks at the safety case. Two controls in the hazard log aren't tested: the new downtime forms and the typing process. "Then the answer is on the page," says Jennifer.

They move the start by three weeks and change the way: first Hillside, then the other three hospitals, with four weeks between them. In the rehearsal at Hillside, they switch the system off on purpose. The ward has its lists in 8 minutes.

**What happened.** Hillside went live on a Saturday. In the first week, there were 9 tickets in the safety class, and all were solved on the same day. Week 1 is the week when everybody wants the old system back:

| Measure | Before | Week 1 | Week 6 |
|---|---|---|---|
| Medicines given with a bar-code scan | 81% | 74% | 93% |
| Median time to give the morning medicines for a ward | 62 minutes | 85 minutes | 60 minutes |
| Tickets a day | – | 212 on day 1 | 6 |
| Staff who say "I can do my work" | – | 48% | 79% |

It got worse before it got better. John had told the board before the start, so nobody was surprised.

**Two open lines on Jennifer's board.** The first: 21% of the staff still say that they can't work well. Most of them are on the night shift, where fewer super users were present. For the next hospital, nights get as many super users as days. The second: the group still depends on one company for its claims. Another path is planned. Next to it, Jennifer has written "not tested".

## What goes wrong

Riverside made at least three of these mistakes in one night. Find them before you read the last column.

| Mistake | What you see | What to do |
|---|---|---|
| The second way depends on the first | The copy asks a dead server for a sign-in | Draw all dependencies, cut them in a test |
| Old forms in the box | Missing fields, guesses | Owner, date and regular check |
| Backup tested, restore never | A nice report and a long night | Restore into a clean area, measure the time |
| The first department that calls sets the recovery order | Billing before medicines | Order by patient harm, agreed on a quiet day |
| Everything is typed afterwards, or nothing | Two truths for days | Type what the next decision needs, scan the rest |
| Training too early | "I've forgotten it" on day 1 | Last four weeks, practice on the ward |
| Super users without free time | Nobody helps, hundreds of tickets | Put their hours into the staff plan |
| Success measured by the date only | "Live on time", and workarounds everywhere | Measure use, safety tickets and satisfaction |

## Say it in an interview

**1. "How do you plan downtime for a hospital system?"**

> "I start on the ward, not in the data centre. What does a nurse need in the first ten minutes? Usually that's allergies, medicines and the last results. So I build a read-only copy that shares nothing with the main system: own power, local sign-in, a printer. Next to it is a box with current forms and temporary patient numbers. Then I agree with clinicians on the recovery order, because medicines come before billing. I also plan the typing afterwards, and I test it all with short drills. A plan that nobody has tried usually fails at a small thing, like a password."

Put your own example here: an outage in your work, and which small thing made it longer.

**2. "Big bang or step by step for a new hospital system?"**

> "I look for the place where information crosses between old and new. If medicines would live in two systems, I change a whole hospital at once. Less critical parts, like scheduling, go step by step. With several hospitals, I start with a small one, learn, and move on. Each step has a gate: hazards controlled, people trained, downtime tested, interfaces checked. A clinician can say no at the gate. And I tell management before the start that work will be slower for some weeks."

Put your own example here: a go-live where you chose the way, and what you'd do differently now.

**3. "How do you decide RTO and RPO?"**

> "I don't ask for one number for the whole system. I ask for each function: who could be harmed if it's missing for one more hour, and how can people work until then? Reading the medicine list may need 15 minutes. Billing can wait three days. For RPO, I ask what can't be repeated. A given medicine must not be lost, but a report can run again. Then I check the price, because very short times cost a lot. And I look at the longest single outage, too. 99.9% a year sounds good, and it still allows almost nine hours in one night."

Put your own example here: a recovery target that you changed after you talked with real users.

## Check your understanding

**1. Why does reading medicines get a shorter RTO than ordering them?**

<details><summary>Answer</summary>

Paper can replace an order for some hours. Paper can't replace information that nobody has. So reading comes back first.

</details>

**2. The read-only copy worked, and still nobody could use it. Why?**

<details><summary>Answer</summary>

It needed the central sign-in service, which ran on the broken storage. The second way shared a weak point with the first one.

</details>

**3. 2,565 minutes of typing, and you have 6 people. How long does it take?**

<details><summary>Answer</summary>

2,565 ÷ 6 = about 428 minutes, or 7.1 hours with two truths.

</details>

**4. What is the difference between a hazard and a normal project risk?**

<details><summary>Answer</summary>

A project risk can hurt time or money. A hazard can harm a patient. It needs a clinical judgement, a tested control and a person who accepts the remaining risk.

</details>

**5. After a ransomware attack, the backup is ready. Why don't you restore at once?**

<details><summary>Answer</summary>

The attacker may still be inside, or the backup may contain the harmful software. First check, then restore into a clean area.

</details>

## Key takeaways

- Care goes on. The **second way to work** is a part of your product.
- The second way must share **nothing** with the first one: power, sign-in, network, storage.
- **First restore the ability to read**, then the ability to order.
- After the repair, two truths exist. Plan people and hours for the typing.
- A hazard log is useful when it **changes the design**.
- Partners can be the start of your downtime. Put them on the list.

## What next?

Now you can test yourself: [nine cases to decide](#hc-cases), six at Lantern Valley and three from public reports.

Related pages in other tracks:

- [Release and the first weeks live](#dl-release): the same work in other industries
- [Calm incident command](#sre-incident-command): roles and messages in the control room
- [The morning every file had the same ending](#lock-c11): ransomware from the defender's side

Questions for your own team:

- What does our emergency plan need in order to work? Would it survive a sign-in failure?
- When did we last restore a backup, and how long did it take?

## Sources

- US health IT office, [SAFER Guide 2, Contingency Planning](https://www.healthit.gov/wp-content/uploads/2025/06/SAFER-Guide-2.-Contingency-Planning-Final.pdf), 2025: paper for 8 hours, read-only copy, drills, restart of interfaces
- US government, [45 CFR 164.308](https://www.govinfo.gov/content/pkg/CFR-2021-title45-vol2/pdf/CFR-2021-title45-vol2-sec164-308.pdf): contingency plan in the HIPAA Security Rule
- England's digital regulations service, guidance on clinical risk management standards, and the national review of these standards, 2026: search for DCB0129 and DCB0160 to find the current versions
- US House of Representatives, [written testimony on the Change Healthcare attack](https://docs.house.gov/meetings/IF/IF02/20240501/117242/HHRG-118-IF02-Wstate-WittyS-20240501-U5.pdf), 1 May 2024: the way in and the nine days
- American Hospital Association, [survey on the effects](https://www.aha.org/2024-03-15-aha-survey-change-healthcare-cyberattack-significantly-disrupts-patient-care-hospitals-finances), March 2024
- HIPAA Journal, [Change Healthcare: response to the attack](https://www.hipaajournal.com/change-healthcare-responding-to-cyberattack/): ransom and 192.7 million people
- All numbers about Lantern Valley are invented. This page is no medical or legal advice.
