---
title: Ch 9 · Telehealth, monitors and connected devices
track: Health Domain
date: 2026-12-24
summary: How care works when the patient is at home and the measurement comes from a machine. Video visits, home monitoring, bedside alarms, medical device rules, device security, and an alarm design that lets nurses work.
---

Take your phone and count the messages since this morning. How many of them really needed you? Now imagine that each one is about a patient, and you're the nurse. After this page, you can plan the way from a device at home to a person who acts, and say how many calls that person can take.

## Learning objectives

After reading this page, you'll be able to:

- Explain video visits, home monitoring and bedside monitoring, and who watches in each case
- Decide when your software may count as a medical device, and whom to ask
- Handle late, double and missing readings and wrong device clocks
- Design alarms with numbers: how many, how many useful, how many missed
- Protect old devices that you can't patch
- Draw the way from the device to the record

## In short

A connected device doesn't care for anybody. A person does. So the first question is not "how do we collect the data?" but "**who looks at it, when, and what may they do?**" If nobody can answer, more data only makes more noise.

The second question is about rules. Software that only moves and shows data is treated differently from software that raises an alarm. In many countries, the second kind can be a **medical device**, with other duties for its maker.

## The story

It's the first night of a new programme. 300 patients of Lantern Valley have a blood pressure device at home. The device sends its values through a phone app.

At 06:30 Emma, the head nurse, walks into the project room with a sheet of paper.

"Four hundred and twelve," says Emma. "That's how often the phone rang between ten and six. One nurse, one phone."

"But the system worked," says Rohan. "No errors in the log. Every message arrived."

"Yes. Some arrived three times." Emma puts the paper on the table. "One alarm every 70 seconds. At two o'clock the nurse called Raju, because no value had come for six hours. Raju was asleep. After that, Raju was not asleep."

Nobody laughs. Arjun reads the list. "How many of these needed a nurse?"

"I counted. Twelve. Three of them at night, nine could wait until morning." Emma looks tired. "And do you know what worries me? At four o'clock the nurse started to close alarms without reading them. I can't even be angry. I would do the same."

"We can raise the limit," says Amit. "Then there will be fewer."

"Then you lose some of the twelve," says Emma.

Jennifer, who is responsible for quality and safety, has been quiet until now. "I have a different question. Your program looks at a value and decides to ring. Who built that rule?"

"We did," says Amit.

"Is your company a manufacturer of medical devices?"

Amit looks at Arjun. Arjun looks at the list of 412 lines and has no answer.

(Numbers of the story.)

## Words you need

If you read only two lines, take *alarm fatigue* and *intended use*. The rest of the page stands on them.

| Word | Simple meaning |
|---|---|
| Telehealth | Care over a distance: video, phone, messages, monitoring |
| Remote patient monitoring (RPM) | A device at home sends values, and a care team looks at them |
| Vital signs | Basic body values, such as pulse, blood pressure, temperature and oxygen level |
| Telemetry | Continuous signals sent from a patient to a central screen, mostly in a hospital |
| Gateway | A box or phone that collects data from devices and sends it on |
| Alarm fatigue | People stop reacting, because most alarms don't matter |
| Actionable alarm | An alarm after which somebody must do something |
| SaMD | Software as a medical device: software with a medical purpose that isn't part of a hardware device |
| Intended use | What the maker says the product is for. The rules start from this sentence |
| UDI | Unique device identifier: a code for the model, and often also for the lot or serial number |
| Store and forward | Keep data locally while there is no network, and send it later |
| Segmentation | Splitting a network into zones, so that a problem in one zone stays there |

## Four ways to care from a distance

Four very different services share the name "telehealth". Read the last column first. It's the one that architects forget.

| Service | Where is the patient? | How often is data seen? | Who watches? |
|---|---|---|---|
| Video or phone visit | At home or at work | During the visit | One clinician, for some minutes |
| Home monitoring | At home, for weeks or months | Often once or twice a day | A nurse team, usually in office hours |
| Consumer wearable | Everywhere | All the time, but the hospital may see nothing | The patient |
| Bedside monitor and telemetry | In a hospital bed | Every second | Nurses on the unit, sometimes a central team |

**Think of it like this.** A smoke detector rings in a house where people live. A weather station writes a value every hour, and somebody reads it later. Home monitoring is mostly a weather station. Trouble starts when patients think it's a smoke detector. The comparison stops here: a wrong weather value hurts nobody.

So tell the patient the truth at the start, in simple words: "Our team reads your values on working days between eight and five. At other times, a nurse sees only urgent alarms. If you feel ill, don't wait for us. Call the emergency number." Lantern Valley prints this on the box and shows it in the app.

### What a good video visit needs

In a video visit, you can't touch the patient. But the video is the easy part. These points cause the real problems:

1. **Identity.** Ask for name and birth date, as in the clinic. A family often shares one phone.
2. **Place.** Ask where the patient is right now. Perhaps it's a car park two towns away, and the record shows the home address. In an emergency, help must go to the right place. In the US, the place also matters for the clinician's licence.
3. **Fallback.** If the picture fails, change to a phone call. Store the number before the visit.
4. **Access.** Plan interpreters, captions and big text. Offer a phone or clinic visit to people without a good connection.
5. **Record.** The visit needs the same order, note and code as a visit in the room.

In the US, the public programme Medicare pays for many telehealth visits at home through 31 December 2027, because Congress extended the wider rules. After that date, the law must change again or parts of it end. So keep "type of visit" and "place of the patient" as data, not as code.

### Home monitoring is a service, not a gadget

The device is only one step in this loop. Count how many of the others need a person.

```mermaid
flowchart TB
  A["Clinician orders monitoring<br/>with a goal and personal limits"] --> B["Patient gets the device<br/>and a short training"]
  B --> C["Patient measures"]
  C --> D["Platform checks the data<br/>double, late, wrong clock"]
  D --> E["Nurse looks at a worklist"]
  E --> F["Call, message or visit"]
  F --> G["Clinician changes the plan<br/>or ends the monitoring"]
  G --> A
```

- The order needs an **end date**. Without it, devices stay in cupboards and still send errors.
- Limits belong to one patient. A single limit for all patients makes many useless alarms.
- If nobody has time to call or visit, don't build the platform.

In the US, billing depends on data too. For Medicare, one code needs values from at least 16 days in a 30-day period. Since 2026, a second code covers 2 to 15 days. Only one of them can be billed for a period. Check the rule each year.

So each day with a value is worth money, and it must be the patient's day. For example, 23:30 in Raju's kitchen is already tomorrow on a server that runs on UTC.

> **Mini-challenge:** in one 30-day period, 231 of the 300 patients sent values on 16 days or more, and 48 on 2 to 15 days. How many patients can't be billed with either code, and what would you do first?

<details><summary>Answer</summary>

300 − 231 − 48 = 21 patients. Don't start with billing. Call them: the device may be broken, too hard to use, or not wanted. A missing value is first a question about the patient.

</details>

## Alarms: count them before you design them

An alarm takes a person away from other work. Nobody has endless attention to give.

A review in the American Journal of Critical Care looked at 30 years of studies. In most of them, only 5 to 13 percent of monitor alarms were clinically relevant. Other authors give shares of 80 to 99 percent for alarms that are false or don't matter. The studies count differently, so take the numbers only as a direction.

Arjun and Emma sort the 412 alarms of the first night into five heaps. The smallest heap is the reason why the programme exists.

| Reason | Alarms | What it really is |
|---|---|---|
| The same message sent again | 168 | A technical fault: the phone app got no answer and sent it again |
| Old values that arrived late | 96 | Measured in the afternoon, delivered at night |
| "No data for six hours" | 84 | People sleep |
| One high value, no second one | 52 | Often movement, a cuff that sits badly, or stress |
| A person was needed | 12 | 3 at night, 9 in the morning |
| **Sum** | **412** | |

Now the maths. 12 ÷ 412 is about **3%** useful alarms. If each alarm takes only 2 minutes, the night needs 412 × 2 = 824 minutes, or 13.7 hours. The shift has 8 hours. So the design was impossible before the first patient joined.

The first three rows are 348 alarms, or 84%. **None of them needs a medical decision.** They need better software. Amit's higher limit would change nothing here.

### Four levels in place of one bell

"So we switch off the small ones," says Rohan.

"Which ones are small?" asks Emma. "An empty battery is small for me at night. For Raju it means that nobody sees the next value."

"Then the question isn't how loud it is. The question is who gets it."

Emma pushes the pen across the table. "Write that down."

So each kind of message gets its own path. Read the third column: most alarms don't disappear, they only get another address.

| Level | Example | Where it goes | Who acts |
|---|---|---|---|
| Call now | A second high value within 15 minutes, or a symptom with any value | Night phone, with escalation | Nurse on duty |
| Today | One high value that stayed alone, or a high value that arrived late | Morning worklist | Monitoring team |
| Technical | Empty battery, wrong clock, no data for three days | Ticket for the device team | Device support |
| Only store | Normal value | Record, trend chart | Nobody at once |

Three more rules make this work:

- **Every "call now" has an owner and a clock.** If nobody confirms in 5 minutes, a second person gets it.
- **Silence is also a signal.** If the app asks for a second measurement and none comes, a timer must make a task.
- **Every alarm gets an answer:** useful, not useful, technical. Without this, you can't improve the rule. Emma wants one tap for it, because nobody fills in a form at three in the morning.

> **Limit:** fewer alarms are not automatically safer. You can reach zero by switching them off. Always look at two numbers: useful alarms, and important events without an alarm.

## When does your app become a medical device?

Jennifer's question is the most expensive one in this chapter. The answer starts with the **intended use**: the sentence that says what the product is for.

A widely used definition of **software as a medical device** comes from a group of regulators, the IMDRF. In simple words: software for a medical purpose, which does this without being part of a hardware device. Software *inside* a pump or a monitor is a part of that device.

Compare the second row with the third. That step is small in code and large in law. This is the US view, not legal advice.

| Your software ... | Direction in the US | Why |
|---|---|---|
| plans visits, sends bills | Usually no device | Administration |
| only moves, stores, converts or shows device data | Usually no device function | US law takes this out, and FDA describes it in its guidance on device data systems |
| raises alarms, or sorts patients by urgency for active monitoring | Device function | FDA names this directly |
| encourages sport and good sleep | Often "general wellness" | Low risk, and no diagnosis or treatment. FDA revised this guidance in January 2026 |
| measures a finding on a medical image | Device | It analyses an image for diagnosis |
| shows a doctor a guideline with its reasons | May be outside, if all conditions are met | See the decision support part in [AI in care](#hc-ai) |

"It was one *if*," says Amit. "One line of code."

"Before that line, you moved values," says Jennifer. "After it, you rang a bell."

### Risk classes in simple words

More possible harm means more proof. The US uses classes I, II and III. The EU uses I, IIa, IIb and III. In the EU, software that helps with decisions about diagnosis or treatment is generally class IIa or higher. A change of these EU rules was under discussion in 2026, so check the current text.

The IMDRF idea asks two questions. How serious is the patient's situation, and how much does the decision depend on the software? For example, a program that chooses the treatment in a critical situation is in category IV.

| Situation | Software treats or diagnoses | Software drives the next step | Software only informs |
|---|---|---|---|
| Critical | IV | III | II |
| Serious | III | II | I |
| Not serious | II | I | I |

These categories help you to think. They aren't the legal classes of a country.

### Standards that an architect should know

Device makers use these names often:

- **ISO 13485**: the quality system of the maker. Since February 2026, the US quality rule refers directly to it.
- **ISO 14971**: risk management. You list hazards, estimate how bad and how likely the harm is, reduce the risk, and check what is left.
- **IEC 62304**: the life cycle of medical software. Each software part gets a safety class A, B or C. Class C means that death or serious injury is possible, so it needs the most proof. The page with the help texts is probably class A. A new edition is in work.
- **IEC 62366-1**: usability. Can real users work safely with it under stress?
- **IEC 60601-1-8**: alarms on medical electrical equipment, with high, medium and low priority.

Agile work is possible with them. You still need requirements, risk controls, tests and releases that point to each other. For example, the ticket for the 15-minute rule links to its risk, its test and its release.

> **Mini-challenge:** the marketing team wants to change one sentence on the web page. Old: "Keep a diary of your values." New: "We warn you before your blood pressure becomes dangerous." The code stays the same. Does anything change?

<details><summary>Answer</summary>

Yes, possibly everything. The new sentence is a medical promise, so the intended use has changed. The product may now be a medical device. That's why web pages, app store texts and sales slides need the same review as code.

</details>

## Old devices in the hospital network

A hospital has thousands of connected things: monitors, pumps, scanners, lab machines, beds. James, who leads imaging and lab IT, had a list with 6,300 devices. A passive scan of the network found 7,940. "That can't be right," said James, and ran it again. It was right. 1,640 devices were unknown to the people who must protect them. One of them was a coffee machine.

Why are they hard to protect?

- They live 10 to 15 years, often longer than their operating system gets updates.
- The hospital mostly can't patch them alone. The maker must test and release the change.
- You can't scan them like a laptop. An active scan can disturb some old devices.
- You can't just switch one off, because a patient may be connected to it.

The order of these steps matters, because you can't separate a device that you don't know:

1. **Know what you have.** Use passive discovery and connect it with the maintenance system. Each device needs an owner.
2. **Separate.** A pump talks to its server and to nothing else. Block the internet, mail and office computers.
3. **Control remote access.** Each vendor gets a personal account, a second factor, a time window and a log. No shared password.
4. **Ask before you buy.** Ask for the maker's security form (MDS2), a list of software parts (SBOM), the end date of support and a plan for updates.
5. **Plan the failure.** What does the nurse do when this device must leave the network today? Write it down and practise it.

US law now asks makers of new connected devices for a plan for weaknesses and for a software list. FDA described this in its guidance of February 2026. The old ones remain your work.

> [!CAUTION]
> Never start with "block everything" on a clinical network. First watch the traffic, then write the rules, then test them with the clinical engineers on one unit.

Steps 2 and 3 follow the idea of [zero trust](#sec-zero-trust): standing inside the building is no reason for trust.

## The data behind it

A reading looks simple: a number and a time. Then somebody asks whose number it was. Look for the box that connects a patient with a device.

```mermaid
erDiagram
  PATIENT ||--o{ MONITORING_PLAN : "has"
  MONITORING_PLAN ||--o{ PERSONAL_LIMIT : "sets"
  DEVICE ||--o{ DEVICE_ASSIGNMENT : "is given in"
  PATIENT ||--o{ DEVICE_ASSIGNMENT : "receives"
  DEVICE ||--o{ READING : "produces"
  READING ||--o| ALARM : "may raise"
  ALARM ||--o{ ALARM_ACTION : "is answered by"
```

- The device never belongs to a patient for ever. The **assignment** has a start and an end.
- A reading points to the device. The patient comes from the assignment at the moment of measuring.
- An alarm has its own life: raised, seen, accepted, closed, with a reason.

**Trap 1: the device goes to the next patient.** Shyam returns the device, and Asha gets it two days later. The phone in Shyam's drawer still has three old values and sends them now. With the *current* owner, they land in Asha's record. This query uses the time of the measurement.

```sql
SELECT r.reading_id, a.patient_id
FROM reading r
JOIN device_assignment a
  ON  a.device_id = r.device_id
  AND r.measured_at >= a.valid_from
  AND (a.valid_to IS NULL OR r.measured_at < a.valid_to);
-- readings without a match go to a check list, never to a guess
```

**Trap 2: three different times.** Store the time of measuring, the time of arrival, and the time when a person saw it. Trends use the first one. Delays use the difference.

**Trap 3: the device clock is wrong.** Compare it with the server clock at each contact. For example, the device says 13:12, and the server says 19:12. So a value from 07:05 was really measured at 13:05. Keep the original time and the correction.

**Trap 4: a gap is not a zero.** "No value", "device not worn", "battery empty" and "value 0" are four different facts. Draw a gap in the chart as a gap. A line across it invents data.

**Trap 5: a different way to measure.** A cuff on the arm and an estimate from a watch are not the same. Without the method next to the value, the chart jumps on the day when Geeta buys a watch.

In FHIR, the modern exchange format for health data, a value is an `Observation` and the machine is a `Device`. This shortened, invented example uses pulse.

```json
{
  "resourceType": "Observation",
  "status": "final",
  "code": { "coding": [{ "system": "http://loinc.org", "code": "8867-4", "display": "Heart rate" }] },
  "subject": { "reference": "Patient/example-geeta" },
  "device": { "reference": "Device/example-home-0147" },
  "effectiveDateTime": "2026-11-03T07:05:00-06:00",
  "issued": "2026-11-03T13:06:12Z",
  "valueQuantity": { "value": 72, "unit": "beats/min", "system": "http://unitsofmeasure.org", "code": "/min" }
}
```

`effectiveDateTime` is the measurement, and `issued` is the moment when this version became available. More about FHIR is in [HL7, FHIR and the interface engine](#hc-interop).

### How much data a monitored bed makes

A bedside monitor can send a signal many times each second. A short sum shows if storage is a problem, and which questions matter more.

A tap that drips looks harmless. Count the drops for a year and you know which bucket you need.

Multiply in this order: values each second, bytes each value, signals, beds, seconds in a day. All inputs below are for illustration.

| Step | Sum | Result |
|---|---|---|
| One signal, one second | 125 values × 2 bytes | 250 bytes |
| One signal, one day | 250 × 86,400 | 21.6 MB |
| 40 beds, 3 signals | 21.6 MB × 120 | about 2.6 GB a day |
| One year | 2.6 GB × 365 | about 950 GB |

Real messages also carry names, times and codes, so measure a sample.

Then ask who needs which data, and for how long:

- **Live alarms** need every value at once, near the bed. They must not depend on a distant service.
- **Review after an event** may need the full signal for a short period around it.
- **The patient record** needs checked values at set times, not every point.
- **Research** needs its own legal basis and its own copy.

So you can keep raw data for days, keep the parts around events longer, and store summaries. Clinicians, legal staff and record rules decide the periods, not the storage team.

The mistake people make is to keep everything forever because disks are cheap. The cost is also search, backup, access control and the harm of a leak.


## Build it

"Can't we just repair our alarm code?" asks Amit. "It's nearly ready."

"You can," says Jennifer. "Then your company is probably a maker of medical devices. With a quality system, a risk file and an audit. For one *if*."

Amit closes the laptop. The design now separates two jobs. Transport stays with the team: receive, clean, store, show. The medical rule that rings a bell moves to a vendor product, made and cleared for this purpose.

```mermaid
flowchart TB
  A["Home device"] --> B["Phone app or home gateway<br/>keeps data without network"]
  M["Bedside monitors"] --> N["Edge server in the hospital"]
  B --> C["Entry point<br/>identity for each device"]
  N --> C
  C --> D["Clean<br/>double, late, clock, who"]
  D --> E["Store of raw values"]
  D --> F["Alarm product<br/>regulated component"]
  F --> G["Worklist and night phone"]
  G --> H["Health record<br/>only confirmed values"]
  E --> I["Trends and reports"]
```

- The entry point can be Azure IoT Hub, with one certificate for each device. For phone apps, an API with sign-in is often simpler.
- The edge server keeps working when the line to the cloud is cut. **Alarms at the bed never depend on the cloud.**
- The record doesn't get every second of data. Many hospitals store one value per interval, checked by a nurse.

"Why don't we send everything to the record?" asks Rohan. Arjun does the sum. One signal with 250 values a second, at 2 bytes each, makes 43 MB a day. For 60 beds with 4 signals each, it's about 10 GB a day. A platform can store this, but no nurse can read it.

The last column says when Lantern Valley's choice would be wrong.

| Decision | Lantern Valley's choice | The other option is better when ... |
|---|---|---|
| Alarm rules | Bought, regulated product | You want to be a device maker, with the quality system for it |
| Values from home | Arrive in minutes, not seconds | The patient is watched live, for example in a hospital-at-home service |
| Device types | Three supported models | Research needs many types, and somebody can check quality |
| Patient's own phone | Allowed, with a loan phone for others | The app needs fixed settings, for example no battery saving |

The order of the questions matters: double message, symptom, clock. The team replays stored readings with this program and compares the result with the vendor product. The limit is an invented number. A real rule also needs a lower limit.

```python
from dataclasses import dataclass
from datetime import datetime, timedelta

LATE = timedelta(hours=2)
REPEAT_WINDOW = timedelta(minutes=15)

@dataclass(frozen=True)
class Reading:
    message_id: str          # made by the device or phone app, never changes on resend
    measured_at: datetime    # UTC, after the clock correction
    received_at: datetime    # UTC, set by our server
    value: int
    symptom: bool = False    # the patient answered yes to a symptom question

def decide(r, seen, previous, limit):
    if r.message_id in seen:
        return "DUPLICATE"
    seen.add(r.message_id)
    if r.symptom:
        return "CALL_NOW"            # first, with any value and any clock
    if r.measured_at > r.received_at + timedelta(minutes=5):
        return "CHECK_DEVICE"        # a reading from the future: the clock is wrong
    high = r.value >= limit
    if r.received_at - r.measured_at > LATE:
        return "MORNING_LIST" if high else "STORE"
    if not high:
        return "STORE"
    if previous and previous.value >= limit and \
       timedelta(0) < r.measured_at - previous.measured_at <= REPEAT_WINDOW:
        return "CALL_NOW"
    return "ASK_REPEAT"              # and start a 15 minute timer

t = datetime(2026, 11, 3, 22, 0)
minutes = lambda n: timedelta(minutes=n)
seen = set()
first = Reading("a1", t, t + minutes(1), 130)
assert decide(first, seen, None, 120) == "ASK_REPEAT"
assert decide(first, seen, None, 120) == "DUPLICATE"
assert decide(Reading("a2", t + minutes(9), t + minutes(10), 128), seen, first, 120) == "CALL_NOW"
assert decide(Reading("a3", t, t + minutes(300), 130), seen, None, 120) == "MORNING_LIST"
assert decide(Reading("a4", t + minutes(60), t, 130), seen, None, 120) == "CHECK_DEVICE"
assert decide(Reading("a5", t, t, 100, symptom=True), seen, None, 120) == "CALL_NOW"
```

- The message number is made **at the source**. A number made by the server can't find a double message.
- In production, `seen` is a unique key in the database, saved in the same transaction as the reading. More is in [delivery guarantees](#messaging-delivery).
- A wrong clock never hides a high value: `CHECK_DEVICE` also creates a task for the same day.

**Log** each step with the device, the message, the rule version and the times. **Test** with replayed nights, with a cut network, with a phone in flight mode and with a changed time zone. Also test the call itself: does the night phone ring when the main phone system is down?

## A worked example

Arjun's team needs five weeks for the change. Until then, a second nurse helps at night.

**Step 1: repair the technical faults.** The app now gives each reading a fixed number. The entry point answers at once, and the double messages end. Late values don't ring as new ones. The "no data" rule waits three days and goes to the device team.

**Step 2: decide who owns the medical rule.** Dr Sarah and Emma write the rule for each patient group. The vendor product runs it. Jennifer writes one page with the intended use, the owner of the limits and the date of the next review.

**Step 3: replay before switching.** They replay the stored readings of 28 nights with the old and the new rules. Two nurses and Dr Sarah had marked 120 events where a call in the same night was right. Look at the third row. The old rules win it.

| Measure, 28 nights | Old rules | New rules |
|---|---|---|
| Alarms on the night phone | 11,200 | 140 |
| Alarms for each night | 400 | 5 |
| Important events with a call in the night | 120 of 120 | 117 of 120 |
| Useful alarms | 120 ÷ 11,200 = 1.1% | 117 ÷ 140 = 83.6% |

The new rules find 97.5% of the important events (117 ÷ 120). On paper, the old rules find 100%. In real life nobody can handle 400 calls, so that 100% was never real.

**Step 4: look at the three missed ones.** In all three cases, the app asked for a second measurement and none came. So the values waited for the morning list. Now a timer makes a call when no second value arrives in 15 minutes. With this change, a new replay finds all 120. It also adds 9 calls, so there are 149 alarms, or 5.3 a night. Useful: 120 ÷ 149, about 81%.

**What happened.** The new version started with 50 patients, then with all 300. In the first four weeks, the night phone rang about five times a night. Raju now sleeps, and sent a friendly message about it. At ten in the morning.

**What still isn't perfect.** The replay uses the same 28 nights that helped to find the rule, so real life will be a little worse. 21 patients send almost nothing. And only two thirds of the 1,640 unknown devices have an owner now. All three points are on the list of the monthly safety meeting.

## What goes wrong

Most of these mistakes look harmless at first. The fifth one looks like a normal ticket.

| Mistake | What you see | What to do |
|---|---|---|
| Nobody planned who watches | Values arrive, nobody calls | Agree on hours, team and worklist before the first device |
| One limit for all patients | Many alarms, little meaning | Personal limits, set by a clinician and reviewed |
| Server time used as measuring time | Wrong trends after each network gap | Store both times and a clock correction |
| Current owner used for old values | Values in the wrong record | Match by assignment and measuring time |
| Alarm rule written "as a small feature" | A legal question after go-live | Check the intended use first, with a specialist |
| Alarms sent only through the cloud | Silence when the line is cut | Alarms near the patient work alone |
| Device list made once a year | Unknown devices in the network | Passive discovery every day, an owner for each device |
| Only the number of alarms is reported | "80% fewer alarms", and nobody asks about missed events | Always report useful and missed together |

## Say it in an interview

**1. "How would you design home monitoring for a hospital?"**

> "I start with the people, not with the device. Who looks at the values, at what time, and what may they do? Then I design four paths: call now, today, technical and only store. For the data, I need a fixed message number, the time of measuring, the time of arrival and the assignment of the device to the patient. The phone keeps data when there is no network. I'd keep the medical alarm rule in a regulated product, because an alarm is usually a device function. Before go-live I replay old data and count two things: useful alarms and missed events. Then I start with a small group."

Put your own example here: a system where you reduced alarms, and how you checked that nothing important was lost.

**2. "When does software become a medical device?"**

> "It depends on the intended use, so on what we say it's for. Moving, storing and showing data is usually fine in the US. When the software raises alarms, analyses an image or tells somebody what the diagnosis is, it's probably a device. The EU has its own rule for software, and many decision tools are class two a or higher there. I don't decide this alone. I write one clear sentence about the purpose and ask a regulatory specialist early. It changes the plan, the team and the documents. I also watch marketing texts, because one new promise can change the answer."

Put your own example here: a feature that you changed or stopped because of a rule.

**3. "How do you secure devices that you can't patch?"**

> "First I need to know them, so I use passive discovery and give each device an owner. Then I put them into small network zones. A pump talks to its server and to nothing else. Vendors get remote access with a personal account, a second factor and a time window, and we record it. When we buy new devices, I ask for the list of software parts and the end of support. And I plan with nurses what happens if we must disconnect a device today. I never block traffic blindly, because a patient may be connected to it."

Put your own example here: an old system that you protected without changing it.

## Check your understanding

**1. Why did a higher limit not solve the problem of the first night?**

<details><summary>Answer</summary>

348 of 412 alarms were double, late or "no data" messages. The limit has no effect on them. A higher limit would only hide some of the 12 cases that needed a person.

</details>

**2. A system has 140 alarms, and 117 of them are useful. There were 120 important events. Which two numbers do you report?**

<details><summary>Answer</summary>

Useful alarms: 117 ÷ 140 = 83.6%. Events found: 117 ÷ 120 = 97.5%. One number alone can hide a problem.

</details>

**3. Shyam's old values arrive after the device has moved to Asha. How do you find the right patient?**

<details><summary>Answer</summary>

Use the assignment that was valid at the time of measuring, not the current one. If there's no match, a person checks it.

</details>

**4. Your platform shows values from bedside monitors on a big screen. A user asks to sort patients by urgency. Why do you stop and think?**

<details><summary>Answer</summary>

Showing data is usually no device function in the US. Sorting patients by urgency for active monitoring is one. The request can change the legal position of the whole product.

</details>

**5. Why do bedside alarms not run through the cloud?**

<details><summary>Answer</summary>

The network can fail. An alarm must work near the patient without outside help.

</details>

## Key takeaways

- Ask first **who watches, when, and what they may do**. Then build.
- Most alarms of the first night were **software faults**, not medical events.
- Report **useful alarms and missed events** together, always.
- Store the time of measuring, the time of arrival and the assignment of the device.
- Moving data and **raising an alarm** are different things for the regulator. Ask early.
- Protect old devices with a complete list, small zones and controlled access.

## What next?

The next chapter looks at many patients at once: [quality, population health and research data](#hc-analytics). There, a correct number leads to a wrong conclusion.

Related pages in other tracks:

- [The alarm that rang four thousand times](#lock-c10): too many alarms, from the security side
- [Delivery guarantees in messaging](#messaging-delivery): why double messages are normal
- [Resilience in system design](#sd-resilience): what works when the network doesn't

Questions for your own team:

- Which of our alarms got no reaction last week, and why do we still send them?
- Which sentence on our web page promises more than our product may do?

## Sources

- FDA, [Medical Device Data Systems guidance](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/medical-device-data-systems-medical-image-storage-devices-and-medical-image-communications-devices), 2022, and [question 5 of the software guide](https://www.fda.gov/medical-devices/digital-health-center-excellence/step-5-software-function-intended-transferring-storing-converting-formats-or-displaying-data-and): moving and showing data, alarms as a device function
- IMDRF, [risk categorization framework for software as a medical device](https://imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-140918-samd-framework-risk-categorization-141013.pdf), 2014: the table with categories I to IV
- FDA, [General Wellness: Policy for Low Risk Devices](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/general-wellness-policy-low-risk-devices), revised January 2026
- FDA, [Cybersecurity in Medical Devices](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/cybersecurity-medical-devices-quality-management-system-considerations-and-content-premarket), February 2026, and [questions and answers](https://www.fda.gov/medical-devices/digital-health-center-excellence/cybersecurity-medical-devices-frequently-asked-questions-faqs): plan for weaknesses, software list
- FDA, [Quality Management System Regulation](https://www.fda.gov/medical-devices/quality-management-system-regulation-qmsr/quality-management-system-regulation-frequently-asked-questions), 2026: the link to ISO 13485
- European Commission, [guidance on classification of software, revision 1](https://health.ec.europa.eu/latest-updates/update-mdcg-2019-11-rev1-qualification-and-classification-software-regulation-eu-2017745-and-2025-06-17_en), 2025: EU classes for software
- IEC, [62304](https://webstore.iec.ch/en/publication/22794), [62366-1](https://webstore.iec.ch/publication/67220) and [60601-1-8](https://webstore.iec.ch/publication/2598): scope of the standards; Johner Institute, [software safety classes](https://blog.johner-institute.com/iec-62304-medical-software/safety-class-iec-62304/): A, B and C
- AACN, [most alarms are not clinically relevant](https://www.aacn.org/newsroom/ajcc-article-most-alarms-are-not-clinically-relevant): the 5 to 13 percent; AHRQ, [monitor alert and alarm fatigue](https://psnet.ahrq.gov/perspective/reducing-safety-hazards-monitor-alert-and-alarm-fatigue): the higher estimates of false alarms
- Federal Register, [Medicare physician payment rule for 2027](https://www.federalregister.gov/documents/2026/11/09/2026-22743/medicare-and-medicaid-programs-cy-2027-payment-policies-under-the-physician-fee-schedule-and-other), November 2026: telehealth until the end of 2027
- Federal Register, [Medicare physician payment rule for 2026](https://www.federalregister.gov/documents/2025/11/05/2025-19787/medicare-and-medicaid-programs-cy-2026-payment-policies-under-the-physician-fee-schedule-and-other), November 2025: codes for 2 to 15 and for 16 to 30 days
- All numbers about Lantern Valley are invented. This page is no medical or legal advice.
