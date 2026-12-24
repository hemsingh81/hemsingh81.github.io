---
title: Ch 5 · Labs and imaging
track: Health Domain
date: 2026-12-24
summary: How a blood test and a scan travel from order to answer, why a delivered message is not a read message, how to guarantee that a critical result reaches a person, and how to calculate storage for medical images.
---

64%. That's the chance that a healthy person gets at least one red value from 20 independent blood tests. So how does a hospital find the one red number that can't wait? And how does it know that a person has seen it? After this page, you can design a service that keeps asking until somebody says: "I have it."

## Learning objectives

After reading this page, you'll be able to:

- Follow a lab test from the order to the result, and name the identity check at each step
- Explain reference range, critical result and delta check with small sums
- Tell apart three kinds of "received": by the machine, by the record and by a person
- Describe how images are ordered, stored and read, with the DICOM levels study, series and image
- Calculate image storage for ten years and choose storage tiers
- Design a critical result service with acknowledgement and escalation

## In short

Laboratories and imaging departments answer questions from doctors. The answer has value only when the right person sees it in time. Most integration projects stop one step too early. They prove that a message **arrived**. They don't prove that somebody **took over**.

First you follow one critical blood result through a morning. Then come the images: large files, long retention and special standards. One rule is the same for both. **A result is finished when a named person has accepted it, not when a system has stored it.**

## The story

Thursday, a quarter past twelve, ward 3 West at Riverside. Emma, the head nurse, opens Geeta's record to print labels for the next blood test. A red number stands in the results list. Potassium, 6.9. Time: 07:12.

Emma calls the doctor on duty at once. Then Emma calls the lab. "Your critical result from seven o'clock. Who did you tell?"

"The system," says the lab. "It went out at 07:12. We have a green tick."

Geeta gets help within minutes and feels well the next day. But at two o'clock five people sit in a small room.

"I checked our side," says David, head of integration. "The message was sent at 07:12:04. The record system answered at 07:12:05. No errors. No queue."

"And the record system?" asks Dr Sarah.

James, head of imaging and lab IT, turns the laptop. "It worked too. The night doctor ordered the test in the emergency department. That doctor's shift ended at seven. So the system used a forwarding rule and put the result into Results Pool 14."

"Who reads pool 14?" asks Arjun.

James scrolls down. "It was made for a pilot, four years ago." A pause. "It has no members."

"So every machine did its job," says Rohan, "and for five hours not one person knew."

"Yes," says Dr Sarah. "And I don't want a new green tick. I want a name. For each critical result, who has it now, and since when?"

Arjun writes one question on the board: *What does "received" mean here?*

David looks at the board. "We have been measuring the postman," David says slowly. "Not the reader."

(Numbers of the story. Medical values here are examples, not medical advice.)

## Words you need

Start with the last line. Without an accession number, a scan has no order, and a report has no scan.

| Word | Simple meaning |
|---|---|
| Specimen | The thing that is tested: a tube of blood, a swab, a piece of tissue |
| LIS | Laboratory information system. It runs the work inside the lab |
| Reference range | The values that most healthy people have for this test |
| Critical result | A result that may mean danger now, so somebody must be told at once |
| Delta check | Comparing a new result with the last one of the same patient |
| Verify | The lab confirms the result and releases it |
| Read-back | The person on the phone repeats the result, so that both know it is right |
| Modality | A machine that makes images, such as X-ray, CT, MRI or ultrasound |
| RIS | Radiology information system. It runs orders, times and reports in imaging |
| PACS | Picture archiving and communication system. It stores and shows images |
| DICOM | The standard for medical images: file format, data fields and network messages |
| Worklist | The list of booked patients that the imaging machine loads |
| Accession number | The number that connects one order, its images and its report |

## From a tube to a number

A lab test looks simple: blood in, number out. But seven or eight hands touch it. The way has three parts: **before** the analysis, the **analysis** itself, and **after** it. Machines do the middle part very well. Most problems happen before and after, where people carry, label, wait and read.

Follow one tube down. The most important words are in the second box: "at the bed".

```mermaid
flowchart TB
  A["Doctor places the order<br/>order number"] --> B["Nurse checks the wristband,<br/>takes blood, puts the label on at the bed"]
  B --> C["Tube arrives in the lab<br/>scan: time and place"]
  C --> D["Machine measures"]
  D --> E{"Automatic checks fine?<br/>range, delta, sample quality"}
  E -- "yes" --> F["Released by rule"]
  E -- "no" --> G["Lab specialist looks,<br/>repeats or asks for a new tube"]
  G --> F
  F --> H["Result goes to the record"]
  H --> I["A person reads it and acts"]
```

- The label belongs on the tube **at the bed**, after the scan of the wristband. Labels that are printed early and used later are a well-known way to mix up two patients.
- Many normal results are released by rules, without a person. Labs call this **autoverification**.
- The last arrow has no machine behind it. That's where our story broke.

### Four numbers with one name

One test creates several numbers. For example, one tube of Geeta's blood serves five tests, and the doctor cancels one. If your model has only one number, all five are gone.

- The **order number** comes from the record system.
- The **lab number** (also called filler number or accession number) comes from the lab.
- The **specimen number** is on the tube. One tube can serve five tests, and one test can need two tubes.
- The **result line** is one value, such as potassium. A panel of tests gives many lines.

### Results change after they are sent

A result has a status. `Preliminary` means that more will come. `Final` means finished.

"So after `Final` I can close the case," says Rohan.

"After `Final` comes `Corrected`," says James. "We found a mistake after the release, and we send the right value. US lab rules want that quickly. And we must keep the original too."

"Then why do you call it final?"

"Because on most days it is."

Some tests take days. For example, a test for bacteria can send a first note on day 1 and names on day 3. The patient may already be at home. Hospitals call this **pending at discharge**, and it needs an owner too.

> **Mini-challenge:** the lab sends a value, and two hours later a corrected value for the same line. Your interface overwrites the first one. The new value is right. What is still wrong?

<details><summary>Answer</summary>

A doctor may have acted on the first value. Now the record shows no reason for that action. Keep both versions, show the newest one first, and mark it as corrected. Also tell the people who opened the first version. If the first or second value was critical, start a new alert for the new version.

</details>

## When is a result critical?

A red number raises three different questions. Architects often mix them, and then the alarm rings for the wrong one.

### Is it outside the reference range?

A **reference range** usually covers the middle 95% of healthy people. So 5% of healthy people are outside it, by definition.

Now take 20 independent tests for one healthy person. The chance that all 20 are inside is 0.95 to the power of 20, which is 36%. So the chance of at least one "abnormal" value is **64%**, the number from the top of this page. A red mark is not an alarm. If you send a push message for each red mark, people switch the messages off in a week.

The range also depends on age, sex, method and lab. So store the range **with the result**, as the lab sent it. Never look it up later in your own table.

### Is it critical?

A **critical result** (also "critical value" or "panic value") crosses a second, wider limit. The hospital writes its own list with its doctors. US lab regulation says that the lab must alert the right person immediately when a result crosses these alert values. The Joint Commission, which accredits many US hospitals, asks for a written process too. It must say what is critical, who tells whom, and how fast. Then the hospital must measure it.

So your design is a part of a duty that already exists. Ask the lab director which step counts as the lab's alert.

### Does it fit this patient?

A **delta check** compares the new value with the last one:

- Test X, yesterday: 13.1
- Test X, today: 8.9
- Delta = (8.9 − 13.1) ÷ 13.1 = **−32%**

In this example the lab's limit is 25% within three days. So the machine stops the release. There are two explanations. The patient changed, or this is **not the blood of this patient**. A new tube gives the answer. In our example, it is Shyam's blood in a tube with Raju's label. A lab specialist catches it before the result goes out.

Your bank does the same with a card payment that doesn't fit you. It may be you on holiday, or somebody else with your card. But the bank can block and wait. The lab can't wait long, because a real change is urgent.

## Three kinds of received

Arjun's question on the board has three right answers. Read the last column first: no machine can give the third proof.

| Level | Question | Proof | Who can give it |
|---|---|---|---|
| 1 · Transport | Did the message arrive? | HL7 acknowledgement `AA` | The receiving interface |
| 2 · Record | Is it stored with the right patient and order? | A read of the stored result | The record system |
| 3 · Person | Who has taken over the care for this result? | Name, role, time, "I take it" | Only a person |

Here is the message of our story, shortened. `HH` in the last line means critically high, and `F` means final.

```text
MSH|^~\&|LAB|RIV|EHR|LV|20261112071204||ORU^R01^ORU_R01|L774120|P|2.5.1
PID|1||LV0094417^^^LV^MR||TEST^GEETA
OBR|1|ORD-55120|LAB-88213|2823-3^Potassium^LN|||20261112054000
OBX|1|NM|2823-3^Potassium^LN||6.9|mmol/L|3.5-5.1|HH|||F
```

- `OBR` holds the order number and the time when the blood was taken, 05:40.
- `OBX` holds the value, the unit, the range, the flag and the status.
- The answer `MSA|AA|L774120` says "I have accepted your message". It says nothing about a human.

One thing is missing: the place where Geeta is **now**. The message doesn't know about the move from emergency to ward 3 West at 06:50. More about these messages is in [HL7, FHIR and the interface engine](#hc-interop).

> **Limit:** a screen that was opened is not a level 3 proof. People open a list and look at one line of it. Only a clear action, such as "I take over this result", counts. Even this doesn't prove that the right treatment follows. That stays a medical task.

## Imaging, from request to report

Imaging also starts with an order and ends with an answer. But a second doctor writes this answer: the **radiologist**, who reads the images. The answer is a text report, and the images are the evidence.

Count how often somebody types the patient's name in this diagram. The answer is zero, and that's the plan.

```mermaid
sequenceDiagram
  participant E as Record system
  participant R as RIS
  participant M as Scanner
  participant P as PACS
  participant D as Radiologist
  E->>R: Order for a scan
  R->>R: Book a time, create the accession number
  M->>R: Ask for the worklist
  R-->>M: Patient, accession number, type of scan
  M->>P: Send images, DICOM
  D->>P: Open images and older studies
  D->>R: Dictate and sign the report
  R->>E: Final report, HL7
  D->>E: Urgent finding, call the doctor in charge
```

- The **worklist** matters most for safety. The scanner loads the patient's data from it. Nobody types a name on the machine.
- The **accession number** connects order, images and report. If it's lost, the images become "orphans" that no report belongs to.
- An urgent finding needs the same service as a critical lab result.

### Study, series, image

DICOM orders the images in levels. One **study** is one visit to the machine. It has one or more **series**, for example with and without contrast. Each series has many **instances**, which are mostly single images. Each level has its own worldwide unique number, called a **UID**.

- A CT study can have hundreds or thousands of images.
- Each image carries data fields (tags) for patient, time, machine and settings.
- So patient data is **inside** the file. For example, a file called `scan_001` can still carry Raju's name and birth date. Sometimes names are even burned into the picture. Think of this before you share images for research.

Older systems talk DICOM over their own network protocol. Newer ones use **DICOMweb**, which is DICOM over HTTPS. It has three main parts: search (QIDO-RS), load (WADO-RS) and store (STOW-RS).

### Findings that are not urgent, but must not get lost

A scan of the chest after a fall may show a small spot that has nothing to do with the fall. The report says "check again in six months". This is an **incidental finding**. It isn't critical today, so no alarm rings. But somebody must own it in six months. Many hospitals now keep a separate list for these findings.

> **Mini-challenge:** the emergency scanner is offline from the network. The team scans a patient and types the name by hand. Which two problems do you expect when the network is back?

<details><summary>Answer</summary>

First, there is no accession number, so the images don't connect to the order. Second, a typed name can have a mistake, so the study may land with another patient or with nobody. You need a work queue for unmatched studies, with a trained person who connects them. Never let a program match on the name alone.

</details>

## How much storage do images need?

Rohan opens the yearly plan. "X-ray is the big one, right? It's almost half of all studies."

"Of the studies, yes," says James. "Now look at the last column."

(Sizes are averages after compression without loss. They're story numbers: measure your own.)

| Kind | Studies a year | MB for each study | TB a year |
|---|---|---|---|
| X-ray | 260,000 | 20 | 5.2 |
| CT | 110,000 | 200 | 22.0 |
| MRI | 45,000 | 120 | 5.4 |
| Ultrasound | 90,000 | 150 | 13.5 |
| Breast imaging, with 3D | 40,000 | 450 | 18.0 |
| **All** | **545,000** | | **64.1** |

X-ray needs only 8% of the storage. So plan from size, not from the number of patients.

**Ten years.** Without growth: 64.1 × 10 = 641 TB. With 8% growth a year, it is about 929 TB. A second copy in another region doubles it to about 1,857 TB.

**Retention.** How long you must keep images depends on the kind of image, the state or country, and the age of the patient. One US example: a mammography facility keeps the images for at least 5 years. If the patient has no later images there, it's at least 10 years. For children, many rules are longer. Ask the records manager, and make the retention period a **setting**, not a constant in code.

### Storage tiers

Old images are rarely opened. At Lantern Valley, 85% of the opened studies are younger than one year. So the team compares two plans for 641 TB. The story price is 1 credit for each TB a month in the hot tier, 0.5 in the cool one and 0.1 in the archive.

- **All hot:** 641 × 1 = 641 credits a month.
- **Tiered:** year 1 hot, 64.1 × 1 = 64.1. Years 2 to 4 cool, 192.3 × 0.5 = 96.2. Years 5 to 10 archive, 384.6 × 0.1 = 38.5. Together about **199** credits, which is 69% less.

Rohan likes the second plan. Dr Sarah has one question. "It's three in the morning, and I need an old scan to compare. How long do I wait?"

Arjun looks it up. Azure's archive tier is **offline**. Getting a file back can take up to 15 hours. "For a planned visit, we load the study the evening before," says Arjun. "That's called **prefetching**."

"Emergencies don't book the evening before," says Dr Sarah.

So Dr Sarah decides that the last seven years stay in online tiers. Only older studies go to the archive, and only as a second copy. The saving is smaller, and nobody waits at night. Azure's "cold" tier is also online, and often a better home for old images.

> **Limit:** this sum has only the storage price. Reading from cool and cold tiers costs extra, and there are minimum storage times. If a research team reads all old images each month, the "cheap" tier becomes the expensive one.

## Devices at the bedside

**Point-of-care testing** means that a small device gives the result next to the patient, for example a blood sugar meter.

"I love them," says Emma. "The answer is there before the lab picks up the phone."

"I see a small lab in each corridor," says James, "and no lab people in it."

So the system must do what the lab people do elsewhere:

- **Who and whom:** the device should scan the wristband and the badge of the user. Without this, you get values without a patient.
- **When:** the device may be offline for hours and then send 40 results at once. Keep two times: measured and received. Sort by *measured*.
- **Clock:** a wrong device clock puts the value into the wrong hour. Compare the clock at each connection.
- **Same test, other method:** a bedside value and a lab value can differ a little. Don't draw them as one line in a chart without a mark.
- **Quality:** devices need regular control tests. A device that missed its control test should be blocked by the system, not by a paper note that falls off.

Connected monitors at home have their own chapter: [telehealth and connected devices](#hc-devices).

## The data behind it

The core has two groups: the clinical facts, and the **handling** of a critical result. Keep them separate. The value belongs to the lab. The question "who has it now?" belongs to your service.

Read the last line first. Most systems have a place for every fact, but none for this question.

| Record | Key | FHIR resource | Trap |
|---|---|---|---|
| Order | Order number | ServiceRequest | One order, several specimens |
| Specimen | Specimen number | Specimen | Taken time is not received time |
| Report | Lab or accession number | DiagnosticReport | Status changes after "final" |
| Result line | Report + code + version | Observation | Value without unit or range |
| Imaging study | Study UID | ImagingStudy | Images without an order |
| Critical handling | Result line + version | Task, Communication | Missing in most systems |

The handling record has clear states. Every way through it ends with a person.

```mermaid
stateDiagram-v2
  [*] --> Detected
  Detected --> OwnerTold: owner found from the current location
  Detected --> NoOwner: nobody on duty for this place
  NoOwner --> PhoneCall: at once
  OwnerTold --> Accepted: a person takes over
  OwnerTold --> BackupTold: 10 minutes
  BackupTold --> Accepted
  BackupTold --> PhoneCall: 20 minutes
  PhoneCall --> Accepted: name and read-back written down
  PhoneCall --> Supervisor: 30 minutes
  Supervisor --> Accepted
  Accepted --> [*]
```

- `NoOwner` is a state of its own. In the old system it was invisible, and that was the real fault.
- `Accepted` always has a person, a role and a time.
- The minutes come from the hospital's policy. Keep them as settings with a version.

This query gives Jennifer, who leads quality and safety, the weekly picture for each ward.

```sql
SELECT location,
       COUNT(*) AS critical,
       SUM(CASE WHEN acknowledged_at IS NULL THEN 1 ELSE 0 END) AS still_open,
       ROUND(100.0 * SUM(CASE WHEN DATEDIFF(second, verified_at, acknowledged_at) <= 1800
                              THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_in_30_min
FROM critical_result
WHERE verified_at >= '2026-11-09' AND verified_at < '2026-11-16'
GROUP BY location
ORDER BY pct_in_30_min;
```

An open result counts as "not in 30 minutes", because its difference is empty. A query that ignores open rows makes the worst ward look good.

## Build it

The normal way of results into the record stays as it is. New are the critical result service, and a checker that doesn't trust it.

```mermaid
flowchart TB
  L["Lab system and RIS"] --> I["Interface engine"]
  I --> R["Record system<br/>normal way, all results"]
  I --> Q["Service Bus topic<br/>critical results only"]
  Q --> C["Critical result service<br/>.NET, state in SQL"]
  A["Patient moves, ADT events"] --> O["Owner lookup<br/>place, team, duty plan"]
  O --> C
  C --> N["Message to phone and record"]
  N --> P["Nurse or doctor<br/>takes over"]
  P --> C
  C --> T["Phone list for the lab"]
  W["Checker, every 5 minutes<br/>lab list against service list"] --> C
  L --> W
```

- The **owner lookup** asks where the patient is now and who is on duty there. It doesn't ask who placed the order.
- The **checker** takes its list directly from the lab system. So it also finds results that never came through the engine.
- If the service is down, the lab sees this at once and uses the phone. The phone list is for every day, not only for a disaster.

### Decisions, and when the other option is better

"A queue, a service and a checker," says David. "Why not a phone and a list?"

"With ten critical results a week, I'd take the phone," says Arjun. "You have 180 a day."

Read the right column too. It may describe your hospital.

| Decision | Why here | The other option is better when |
|---|---|---|
| Own service for the handling | The record system can't show "no owner" | Your record system already does acceptance and escalation. Then set it up and test it |
| Owner from the current location | Patients move, shifts change | Clinic patients. There the ordering doctor stays the owner, with a named cover for nights and holidays |
| Message queue with retry | A short failure must not lose a result | You have ten critical results a week. Then use the phone and a list |
| Two separate proofs, engine and checker | One silent fault can't hide | Never leave it out for critical results |
| Phone message without the value | Lock screens are read by others | A hospital app with login may show it |

The timer can be a scheduled message in Service Bus, or a durable workflow. "And if a restart loses the timer?" asks Rohan. Then nobody is called, and nobody notices. So each minute, a small job also reads all open rows and calculates the next step from the time. The function below has no hidden state, so it's easy to test.

```csharp
public enum Step { NotifyOwner, NotifyBackup, PhoneCall, Supervisor, Done }

public sealed class CriticalResult(string resultKey, int version, DateTimeOffset verifiedAt)
{
    public string Key => $"{resultKey}/v{version}";      // one alert for each version
    public string? AcknowledgedBy { get; private set; }
    public DateTimeOffset? AcknowledgedAt { get; private set; }

    public Step NextStep(DateTimeOffset now, bool hasOwner)
    {
        if (AcknowledgedAt is not null) return Step.Done;
        return (now - verifiedAt).TotalMinutes switch
        {
            >= 30            => Step.Supervisor,
            _ when !hasOwner => Step.PhoneCall,          // nobody on duty: call at once
            >= 20            => Step.PhoneCall,
            >= 10            => Step.NotifyBackup,
            _                => Step.NotifyOwner
        };
    }

    // "Delivered" and "opened" never call this method. Only a named person does.
    public bool Acknowledge(string personId, bool acceptsCare, DateTimeOffset now)
    {
        if (AcknowledgedAt is not null || string.IsNullOrEmpty(personId) || !acceptsCare)
            return false;
        (AcknowledgedBy, AcknowledgedAt) = (personId, now);
        return true;
    }
}
```

- The key has a version, so a repeated message creates no second alert. But a corrected value does.
- The clock starts when the lab **verified** the result, not when your service got it. So a slow interface doesn't hide.

**What to log and test.** Log each step with result key, target person or team, channel and time. Don't put the value or the name into technical logs. Test at least these cases:

1. The patient moves between order and result, like Geeta.
2. The shift changes one minute before the result.
3. The place has no owner in the duty plan.
4. The same message comes twice.
5. The lab corrects a critical value to a normal one.
6. The message channel is down.

For images, you can store DICOM files in your PACS, in a vendor-neutral archive, or in a cloud service. One option on Azure is the DICOM service in Azure Health Data Services, which speaks DICOMweb. Keep a fast local cache at each hospital. A CT study of 200 MB needs 16 seconds on a line with 100 megabits each second, and the emergency room feels every one of them.

## A worked example

**Step 1 · Look at the past.** Nisha loads 30 days of critical results from the lab system. There are 180 a day, so 5,400. For each one, Nisha looks for the first human action in the record.

| Time until a person acted | Before | After three months |
|---|---|---|
| Within 30 minutes | 4,968 (92%) | 5,319 (98.5%) |
| 30 to 60 minutes | 324 (6%) | 76 (1.4%) |
| More than 60 minutes | 108 (2%) | 5 (0.1%) |
| All | 5,400 | 5,400 |

92% sounds good. But 108 results in a month means more than three a day. Of these 108, 41 went into pools without members. There were nine such pools.

**Step 2 · Fix the simple thing today.** David and James close the nine pools the same evening. One has the name "Test, delete on Friday". It doesn't say which Friday. Each remaining pool needs an owner and at least two members. A daily report shows pools that break this rule. This takes two hours and no new software.

**Step 3 · Build the service.** The critical result service starts on two wards, together with phone calls. After four weeks without a missed result, the other wards follow.

**Step 4 · Play the story again.** The team repeats Geeta's morning in the test system:

1. 07:12, the result is verified. The patient is in 3 West since 06:50.
2. 07:12, the owner lookup finds the day nurse of 3 West, and the message goes out.
3. 07:22, nobody has answered. The doctor on duty gets it too.
4. 07:24, the doctor takes over. **12 minutes**, in place of 5 hours and 3 minutes.

**How good is the chain?** Assume that each step misses 8% of the messages. Three steps in a row miss 0.08 × 0.08 × 0.08 = 0.05%. For 5,400 results, that is about 3 a month. The team is happy with this number, until Kavita asks one question. "What if the Wi-Fi is down?"

> **Limit:** you may multiply chances only when the steps fail independently. Phone app, record and pager can share one network. Then one fault stops all three. The last step must use something different: a landline phone and a person in the lab with a list.

**What still isn't perfect.** Five results a month still take more than an hour. Most are for clinic patients who went home before the evening result. They need a separate duty plan. And nurses say that 11% of the messages concern patients with a known, stable value. The doctors now discuss a rule for repeated results. The software team doesn't decide this.

## What goes wrong

None of these eight mistakes shows an error message. That's why they live so long.

| Mistake | What you see | What to do |
|---|---|---|
| Only the transport is monitored | All green, and a result nobody has read | Measure the time until a person accepts |
| The result follows the doctor who ordered | It waits for somebody who went home | Use the current place and the duty plan |
| Mailboxes and pools without members | Results disappear without an error | Daily check: each pool has an owner and members |
| Every abnormal value sends a message | People switch the messages off | Only the hospital's critical list interrupts |
| Corrected results overwrite old ones | Nobody can explain an earlier decision | Keep versions, alert again when needed |
| Names are typed on the scanner | Images without an order, or with the wrong patient | Worklist always, and a queue for unmatched studies |
| All old images go to an offline archive | A doctor waits hours in an emergency | Online tiers for clinical use, prefetch for visits |
| Device results use the arrival time | The order of values in the chart is wrong | Store measured time and received time |

## Say it in an interview

**1. "How do you guarantee that a critical result reaches somebody?"**

> "First I define what 'reaches' means. I separate three levels: the message arrived, the record stored it, and a named person took over. Only the third one closes the case. The design has an owner lookup, based on where the patient is now and who is on duty. If nobody accepts in ten minutes, the next person gets it. After twenty minutes, the lab calls by phone. A separate checker compares the lab's list with our list, so a silent fault is found. And I measure the time to acceptance for each ward. The medical limits and the minutes come from the hospital, not from us."

Put your own example here: a system where all messages were delivered, but the work was not done.

**2. "What is special about medical images for an architect?"**

> "Three things. The size, the identity and the time. One CT study can have hundreds of images, so I calculate storage from study types, not from patients. Identity comes from the worklist and the accession number. If somebody types a name on the machine, we get images without an order. And images live for many years, with rules that depend on the country and the patient's age. So I use storage tiers, but I check how fast old images must come back. An offline archive can be fine for a second copy. It's wrong for an emergency at night."

Put your own example here: a storage plan where the cheapest tier was not the best choice.

**3. "All interfaces are green, but doctors complain about missing results. What do you do?"**

> "I believe the doctors first, and I take one real case. I follow it by hand from the lab to the screen: order number, patient, place, time, inbox. Often the technical part is fine, and the result went to a person or a mailbox that nobody reads. Then I look for more cases of the same kind with a query. I fix the simple cause on the same day. After that I change what we monitor. We don't only count messages. We count results without an owner, and we show that number to the head of each ward."

Put your own example here: a time when a user's complaint was right and your dashboard was wrong.

## Check your understanding

**1. The interface engine got `AA` from the record system. What do you know, and what don't you know?**

<details><summary>Answer</summary>

You know that the receiving system accepted the message. You don't know if it's stored with the right order, or if a person has seen it. For a critical result, you need the third level: a named person who takes over.

</details>

**2. A healthy person has 20 independent tests. Why is one red value no surprise?**

<details><summary>Answer</summary>

The range covers about 95% of healthy people. The chance that all 20 are inside is 0.95 to the power of 20, about 36%. So in 64% of the cases at least one value is outside.

</details>

**3. A delta check stops a result. What are the two main explanations?**

<details><summary>Answer</summary>

The patient really changed, or the tube belongs to another patient. The lab looks at the sample and often asks for a new tube. Don't let the software decide which one is true.

</details>

**4. Why does the clock start at "verified" and not at "received by our service"?**

<details><summary>Answer</summary>

If the interface is slow, the lost time would be invisible. The patient waits from the moment when the result is known. So the measurement must include your own delay.

</details>

**5. Archive storage would save 69%. Why did Dr Sarah not accept the full plan?**

<details><summary>Answer</summary>

The archive tier is offline, and getting a file back can take up to 15 hours. For planned visits, prefetching helps. For an emergency it doesn't. So the clinical copy stays in online tiers.

</details>

## Key takeaways

- **Delivered is not read.** A critical result is closed only when a named person accepts it.
- The owner of a result is found from the patient's **current place** and the duty plan.
- Outside the range is common. Critical is rare. Only critical results may interrupt people.
- Identity is checked at the bed, on the tube and through the worklist. **Never by typing a name.**
- Keep every version of a result, with unit, range and two times.
- Plan image storage from study size, and test **how fast** an old image comes back.

## What next?

Next: [medicines and decision support](#hc-medication), where too many warnings are the problem, not too few.

Go deeper on this site:

- [Poison messages and dead-letter queues](#messaging-failures): queues that nobody reads, in general IT
- [The alarm that rang four thousand times](#lock-c10): what too many alarms do to people
- [Event-driven architecture](#arch-event-driven): how patient moves can feed many systems

Questions for your own team:

- Which of our mailboxes, queues or groups have no owner today?
- For our most urgent message: who has it now, and how would we know?

## Sources

- US regulation, [42 CFR 493.1291, test report](https://www.govinfo.gov/content/pkg/CFR-2024-title42-vol5/xml/CFR-2024-title42-vol5-sec493-1291.xml), edition of 2024: alert values must be reported immediately, corrected reports, keeping the original
- Joint Commission, [National Performance Goals for hospitals](https://digitalassets.jointcommission.org/api/public/content/9ca80055182b4274842a5780a94f2c82), from January 2026, NPG.01.02.01: a written process for critical results, and measuring the time
- US regulation, [21 CFR 900.12](https://www.law.cornell.edu/cfr/text/21/900.12): keeping mammography images for 5 or 10 years
- Microsoft Learn, [Access tiers for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview), November 2026: online and offline tiers, up to 15 hours to get a file back
- Microsoft Learn, [DICOM service overview](https://learn.microsoft.com/en-us/azure/healthcare-apis/dicom/overview), 2025: DICOMweb storage on Azure
- DICOM, [the current standard](https://www.dicomstandard.org/current): study, series, instance, worklist and web services
- All hospital numbers, sizes, prices and minutes are numbers of the story.
