---
title: Ch 10 · Quality, population health and research data
track: Health Domain
date: 2026-12-24
summary: How a hospital measures quality without fooling itself. Numerator, denominator and exclusions, risk adjustment by hand, cohorts, OMOP, small numbers, research rules and the data platform behind it.
---

A wrong number on a dashboard gets a question. A correct number gets a decision, and sometimes that's worse. After this page, you can take a quality number apart, compare two hospitals fairly, and say what the number doesn't tell you.

## Learning objectives

After reading this page, you'll be able to:

- Read a quality measure as numerator, denominator and exclusions
- Explain case mix and calculate a simple risk adjustment by hand
- Build a cohort and show how many patients each rule removes
- Protect patients and readers from small numbers
- Tell quality work and research apart, and name the rules for each
- Draw a health data platform with versioned measures

## In short

A quality measure is a contract. It says who is counted, what is counted, in which period, and who is left out. If two teams read this contract in different ways, both get a "correct" number, and the numbers don't match.

Even with one contract, you can't compare hospitals directly. A hospital that takes the sickest patients has more bad results, also when it works very well. **Risk adjustment** asks a fairer question: did this hospital have more events than we'd expect for *its* patients?

## The story

Tuesday, board meeting of Lantern Valley. On the wall is the new dashboard. Nisha, who leads data at NeemTree, built it in six weeks. It's fast, and it's beautiful.

One bar is red. "Riverside," reads John, the CIO. "18.9% of patients are back in a hospital within 30 days. Hillside has 11.2%."

Riverside is the main hospital of the group. Hillside is the smallest one. A board member turns around. "So our best hospital is our worst hospital?"

"What does Hillside do better?" asks another. "Can we send their manager to Riverside?"

Dr Sarah, the chief medical information officer, has worked at Riverside for years. "Can I ask one question first? Who is in this number?"

"All patients who left the hospital," says Nisha. "1,130 at Riverside in this quarter for these conditions."

"Also the ones who died in the hospital?"

Nisha stops. "I ... have to check."

"And patients that we sent on to another hospital the same day? And people who came back for a planned second operation?"

"I counted every new stay," says Nisha slowly.

"And then there's the bigger point," says Dr Sarah. "When Hillside has a very ill patient, an ambulance brings that patient to us."

John looks at the red bar. "I've already sent this to the newspaper people for the yearly report," says John. "They print on Friday."

(Numbers of the story.)

## Words you need

Begin with the denominator. Many quarrels about a number are really about who is in it.

| Word | Simple meaning |
|---|---|
| Quality measure | A fixed rule that turns records into a number about care |
| Denominator | Everybody who could have the event |
| Numerator | Those who had the event |
| Exclusion | A reason to leave somebody out of the count |
| Index stay | The hospital stay where the counting starts |
| Readmission | A new hospital stay soon after the last one, often within 30 days |
| Case mix | How ill, how old and how complex the patients of a hospital are |
| Risk adjustment | Comparing a result with what we'd expect for the same kind of patients |
| Cohort | A group of patients who meet the same rules in a period |
| Attribution | The rule that says which clinic or doctor a patient "belongs" to for a measure |
| Registry | A curated list of patients with one disease or treatment, followed over time |
| OMOP | A common data model for research, kept by the open community OHDSI |
| IRB | A committee that protects people in research (ethics committee) |

## What a quality measure really says

Hospitals measure for four reasons: to improve, to report, to get paid, and to learn. The same event can have different rules in each of them. For example, the bed planner counts a planned return, and the quality report doesn't. So always write the purpose next to the number.

"Which kind is mine?" asks Nisha and points to the red bar.

"An outcome," says Dr Sarah. "Everybody wants that kind, and nobody controls it alone."

There are three kinds. The last column says how each of them can fool you.

| Kind | Question | Example | Weak point |
|---|---|---|---|
| Structure | Do we have what we need? | Nurses for each bed | Says nothing about the result |
| Process | Did we do the right thing? | Share of patients whose medicine list was checked at discharge | People may tick a box |
| Outcome | Did it help the patient? | Share of patients readmitted in 30 days | Depends on many things outside the hospital |

"Then we want this number as low as possible," says John.

"I can give you zero tomorrow," says Dr Sarah. "I just don't give a bed to anybody who comes back."

John doesn't write that down. A fourth kind keeps you honest here: the **balancing measure**. If you want fewer readmissions, also watch emergency visits and deaths after discharge.

In the US, readmission has money behind it. The public programme Medicare compares each hospital with what is expected for its patients. It can lower the payments to hospitals with too many readmissions, by up to 3 percent. On payments of 50 million, that's up to 1.5 million. This programme covers six conditions and operations, such as heart failure, pneumonia and hip or knee replacement.

A measure for sepsis, a dangerous reaction to an infection, was added in the 2026 rules. It counts for payment only from the fiscal year 2030, which starts in October 2029.

### Read the measure like a contract

Nisha's first query knew only one box: all stays. Here are the questions that it didn't ask.

```mermaid
flowchart TB
  A["All stays that ended in the quarter"] --> B{"Did the patient die<br/>in the hospital?"}
  B -->|"yes"| X["Leave out"]
  B -->|"no"| C{"Moved to another<br/>acute hospital?"}
  C -->|"yes"| Y["The last hospital<br/>carries the stay"]
  C -->|"no"| D{"Left against<br/>medical advice?"}
  D -->|"yes"| X
  D -->|"no"| E["Denominator"]
  E --> F{"New stay in 30 days,<br/>in any hospital, not planned?"}
  F -->|"yes"| G["Numerator"]
  F -->|"no"| H["No event"]
```

- A person who died can't come back. If you count them, the number looks better than it is.
- "In any hospital" is hard. Your own system sees only your own hospitals. Insurers see all of them through claims.
- "Planned" needs its own rule, for example a list of procedures and treatments. Medicare publishes such a rule.

Real measures have more detail, and the rules change each year. Medicare, for example, also asks for a time of insurance before the stay, because the risk model needs earlier diagnoses. So use the official document of the measure and write its version next to the number.

Nisha corrects both hospitals, step by step. Each line that takes people out needs a reason that you can say aloud.

| Step | Riverside | Hillside |
|---|---|---|
| All stays in the first dashboard | 1,130 | 1,045 |
| Moved to another hospital | −55 | −20 |
| Died in the hospital | −35 | −10 |
| Left against advice | −40 | −15 |
| **Denominator** | **1,000** | **1,000** |
| All new stays in 30 days | 214 | 117 |
| Planned | −31 | −9 |
| After a stay that we left out, mostly moves | −23 | −4 |
| **Numerator** | **160** | **104** |
| Rate before | 18.9% | 11.2% |
| **Rate after** | **16.0%** | **10.4%** |

The rates are cleaner now, and Riverside still looks worse. The definition explains only a part of it.

> **Mini-challenge:** the quarter ended on 31 March. The dashboard shows it on 5 April, and March looks wonderful. Why?

<details><summary>Answer</summary>

Patients who left on 28 March have had only 8 of their 30 days. Some of them will still come back. Wait until the 30 days are over, and add some days for late data. Until then, mark the month as "not complete".

</details>

## Case mix: when the total tells the wrong story

Now Nisha splits the patients into two groups: high risk, for example many diseases at the same time, and lower risk. Cover the last line with your hand and decide who is better. Then take the hand away.

| Group | Riverside | Hillside | Who is better? |
|---|---|---|---|
| High risk | 132 of 600 = **22%** | 36 of 150 = **24%** | Riverside |
| Lower risk | 28 of 400 = **7%** | 68 of 850 = **8%** | Riverside |
| All | 160 of 1,000 = **16.0%** | 104 of 1,000 = **10.4%** | Hillside? |

"You mixed up two lines," says John. "Riverside can't be better in **both** groups and worse in the total."

"I checked it three times," says Nisha. "Look at the sizes, not at the rates. 60% of Riverside's patients have a high risk. At Hillside, it's 15%."

"So the total mostly shows who gets the difficult patients?"

"Yes. It shows where the ambulances go."

Statisticians call this **Simpson's paradox**. Nobody made a mistake in the calculation.

**An everyday example.** A teacher takes the students with the biggest problems in mathematics. The average mark of this class is lower. Nobody would say that the teacher is bad. You'd ask how much the students improved. Patients aren't students, of course, and "risk" is only an estimate from old data.

### Risk adjustment by hand

We ask: how many events would we expect at Riverside, if its patients had the average results of both hospitals together?

**Step 1: rates for both hospitals together.**

- High risk: (132 + 36) ÷ (600 + 150) = 168 ÷ 750 = 22.4%
- Lower risk: (28 + 68) ÷ (400 + 850) = 96 ÷ 1,250 = 7.68%
- All: 264 ÷ 2,000 = 13.2%

**Step 2: expected events for each hospital.**

- Riverside: 600 × 22.4% + 400 × 7.68% = 134.4 + 30.7 = **165.1**
- Hillside: 150 × 22.4% + 850 × 7.68% = 33.6 + 65.3 = **98.9**

**Step 3: observed ÷ expected.** This is called the **O/E ratio**. 1.0 means "as expected". Below 1.0 means fewer events than expected.

| | Observed | Expected | O/E | Adjusted rate = O/E × 13.2% |
|---|---|---|---|---|
| Riverside | 160 | 165.1 | 0.97 | 12.8% |
| Hillside | 104 | 98.9 | 1.05 | 13.9% |

Now Riverside looks a little better. Can Dr Sarah tell the newspaper that Riverside is the best? **No.** With 160 events, chance alone moves the number by about 25 in both directions. So Riverside's ratio could be anything from about 0.82 to 1.12. Hillside's could be from about 0.85 to 1.25. Both ranges contain 1.0.

The honest sentence is: "Both hospitals are where we'd expect them to be." It's less exciting than a red bar. But nobody loses their job because of ambulances.

Real programmes use models with many factors, such as age and earlier diagnoses. The idea stays the same.

> **Limit:** adjustment can also hide a problem. If one group of patients always gets worse care, a model can learn "worse is normal for them". Then the bad result disappears in the expected value. So show results for groups next to the adjusted number, and discuss which factors belong in the model.

## Small numbers: protect the reader and the patient

Small groups make trouble twice: once for the reader, and once for the patient.

**The number jumps.** A small unit had 8 patients, and 3 came back: 37.5%. If one patient fewer comes back, it's 25%. Nothing in the care changed. For small units, use longer periods or show the count and the range, not only a percentage.

**The person can be found.** "One patient, aged 90 or more, small town, rare disease" is not anonymous. Medicare's data policy says that a cell with a value from 1 to 10 must not be shown. A zero is allowed.

Hiding one cell isn't enough. Look at this example:

| Age group | Patients | Can we show it? |
|---|---|---|
| Under 65 | 212 | Yes |
| 65 to 84 | 341 | No, see below |
| 85 and over | 7 | No, under 11 |
| **All** | **560** | Yes |

If you hide only the 7, everybody can calculate it: 560 − 212 − 341 = 7. So you must hide a second cell, or make the groups bigger. Do this in the platform, not in each report. More on finding people in "anonymous" data is in [privacy, consent and security](#hc-privacy).

> **Mini-challenge:** the report shows no counts, only "readmission rate 14.3%" and "49 patients". Is the small number protected?

<details><summary>Answer</summary>

No. 14.3% of 49 is 7. A percentage plus the total gives the count back. Hide the rate as well, or use a bigger group.

</details>

## Cohorts: a group with a recipe

A **cohort** is a group of patients who meet the same rules in a time window. Quality teams, care managers and researchers all need cohorts. They must be able to build the same group again next year.

A recipe has five parts:

1. **Start event.** For example, the first time a diagnosis appears.
2. **Time before.** For example, 365 days in our data before the start. Without it, "new" may only mean "new for us".
3. **Rules to come in.** Codes, results, medicines, age.
4. **Rules to stay out.**
5. **End.** An event, a date, or the last day with data.

One diagnosis code is weak proof. A code can mean "we want to rule this out". So teams often ask for two codes on different days, or a code plus a laboratory result or a medicine. Then clinicians read a sample of records. Nisha's first cohort loses almost a third of its people at the third line. A list like this is called an **attrition table**.

| Step | Patients left |
|---|---|
| All patients in the platform | 2,100,000 |
| At least one code for the disease | 46,000 |
| Codes on two different days, or one code and a matching result | 31,400 |
| 18 years or older | 30,900 |
| At least 365 days of data before the start | 24,200 |

Dr Sarah's team reads 200 random records from the last group. In 176, the disease is real: 176 ÷ 200 = 88%. Now everybody knows the quality of the cohort. The last step also shows a **bias**: people who move often or have no regular doctor are left out, because their data is short.

### Population health: from the cohort to a call

**Population health** means caring for a whole group, also for people who don't come to the clinic. The cohort becomes a worklist: who needs a check-up that didn't happen?

The hard part is not the list. It's these three questions:

- **Attribution.** Which clinic is responsible for this patient? A patient with three doctors may be on three lists or on none.
- **Capacity.** If the list has 4,000 names and the team can make 60 calls a day, they need about 67 working days. So who comes first?
- **Fair order.** If you sort by past cost, you prefer people who used a lot of care, not people who need it most. The next chapter shows a public case about this.

## Research and registries: other rules, other models

Quality work and research may use the same tables. They follow different rules.

| | Quality work | Research |
|---|---|---|
| Main aim | Improve our own care | New knowledge that is valid for others |
| US privacy rule | Usually part of health care operations | Needs its own way: consent, a waiver from an IRB or privacy board, a limited data set with a contract, or de-identified data |
| Who agrees | Quality leader, privacy officer | Ethics committee (IRB) as well |
| Result | Better process, report to the board | Publication, new method |

If somebody says "it's only a quality project, but we'd like to publish it", stop and ask the privacy officer. The aim decides, not the tool. Ask early, because an approval after the study is usually too late.

Think also of the patients. Many are glad when their data helps others, if somebody tells them. Lisa, the patient representative at Lantern Valley, asks for one page in simple words for each project: what, why, who, how long.

A **registry** is a curated list for one disease or treatment. Trained people check the entries. So the quality is higher than in raw records, and the cost too. Many registries want a file with their own definitions each quarter. Build one export engine with rules for each registry, not twenty programs.

### OMOP: one shape for many hospitals

"Five hospitals want to join one study," says Rohan. "So they all send us their patients?"

"No. We send them our program," says Nisha. "They send back a page of totals."

"But their tables look different from ours."

That's the problem that **OMOP** solves. It gives research a common shape: the same tables and the same standard codes. One program runs in many hospitals, and only the summary leaves each building. This is called a **federated** study. In the table, don't skip the second line. It saves you from a wrong conclusion.

| OMOP table | What it holds |
|---|---|
| `person` | One row for each patient, without a name |
| `observation_period` | From when to when we can trust that events would be seen |
| `visit_occurrence` | Hospital stays and visits |
| `condition_occurrence` | Diagnoses |
| `drug_exposure` | Medicines ordered or given |
| `measurement` | Laboratory results and vital signs |

Two points matter for architects. First, OMOP keeps the original code next to the standard code. Never delete the original, because mappings get better over time. For example, a local lab code may get a more exact partner next year. Second, OMOP is for analysis. Don't use it to run a hospital, and don't expect it to answer questions about bills.

## The data behind it

The platform must be able to answer one question for each number, also after a year: **"which data, which rule, which version?"** So each version of a measure has a life. Look for an arrow that goes back. There isn't one.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Tested: test patients pass
  Tested --> Reviewed: clinician checks real records
  Reviewed --> Published: owner agrees
  Published --> Replaced: new version starts
  Published --> Stopped: measure isn't useful any more
  Replaced --> [*]
  Stopped --> [*]
```

- A published version never changes. A repair makes a new version, and both numbers stay visible.
- "Replaced" keeps the old rule. The report of last year must be repeatable.

The readmission logic fits into a few lines. This query was tested with ten invented stays. Date functions differ between databases, so change that line for yours.

```sql
WITH next_stay AS (
  SELECT s.*,
         LEAD(admitted_at) OVER (PARTITION BY patient_id ORDER BY admitted_at) AS next_admitted_at,
         LEAD(planned)     OVER (PARTITION BY patient_id ORDER BY admitted_at) AS next_planned
  FROM stay s
)
SELECT hospital,
       COUNT(*) AS denominator,
       SUM(CASE WHEN next_planned = 0
                 AND DATEDIFF(day, discharged_at, next_admitted_at) BETWEEN 0 AND 30
                THEN 1 ELSE 0 END) AS numerator
FROM next_stay
WHERE discharge_type NOT IN ('DIED', 'TRANSFER', 'AGAINST_ADVICE')
GROUP BY hospital;
```

- The next stay is searched in **all** hospitals of the group, not only in the same one.
- A transfer is left out as a start. The receiving hospital has its own row and carries the 30 days.
- This query counts all stays. For one quarter, add the date filter only in the last `WHERE`. If you filter inside `next_stay`, a return after the end of the quarter is invisible.
- The code still needs a rule for merged patients. If one person has two numbers, the readmission is invisible.

None of these traps gives you an error message. The chart only looks a little better or a little worse than the truth.

| Trap | Effect | Check |
|---|---|---|
| Duplicate patients | Readmissions disappear | Count matches before and after a merge |
| A hospital changes its lab code | A trend breaks in one week | Compare volumes for each code and week |
| Missing value counted as "normal" | The sickest look healthy | Show "unknown" as its own group |
| Time of typing used as time of event | Care looks late | Use the time when it happened |
| Copy of old notes | Old disease looks new | Prefer coded data with dates |
| Late data | The last month always looks good | Mark a period as complete or not |

## Build it

Nisha and Arjun draw the platform again. John counts the boxes. "Three copies of the same patients? I pay for that storage."

"Three readers," says Nisha. "The nurse needs the name, or there's no call. The board must never see it. And the researcher shouldn't be able to find it out."

The layers are the same as in other industries. The difference is in the names, the codes and the access.

```mermaid
flowchart TB
  A["Record, lab, imaging,<br/>claims, home devices"] --> B["Raw layer<br/>exactly as received"]
  B --> C["Clean layer<br/>one patient, one code meaning"]
  C --> D["Measures<br/>rules with versions"]
  C --> E["OMOP copy<br/>without direct identifiers"]
  C --> F["Care worklists<br/>with names"]
  D --> G["Dashboards<br/>small numbers hidden"]
  E --> H["Closed research room<br/>only checked results leave"]
  F --> I["Nurses and clinics"]
```

- Three outputs have three different rules for names. Dashboards need none. If somebody copies a worklist into a dashboard, the rule is broken in one click.
- The research room lets people work with data inside. A person checks each result before it leaves.
- On Azure, one option is a lakehouse with Delta tables in Microsoft Fabric or Azure Databricks. The layers matter more than the product.

**How does the data arrive?** Most projects use a mix: messages during the day, database copies at night, and files from insurers. A newer way is **bulk FHIR**. You ask the server for all data of a group, and it prepares files. The flow is asynchronous, like in a busy kitchen: you order, get a number and come back later.

1. Your program sends a start request for a group. The server answers `202 Accepted` with an address for the status.
2. You ask this address from time to time and respect the waiting time that the server gives.
3. When it's ready, you get a list of files. Each line in a file is one FHIR resource.
4. Next time, you ask only for changes since the last run.

Check the version of your server. Older versions allow a start with GET, and version 4 of the guide uses only POST. Also ask how deleted records are reported. If you miss them, your copy keeps patients that the hospital has corrected or merged.

Here's the adjustment from the story again, now as a program. It's short enough to explain to a board member.

```python
data = {
    "Riverside": {"high": (600, 132), "low": (400, 28)},   # (stays, readmitted)
    "Hillside":  {"high": (150, 36),  "low": (850, 68)},
}
rates = {}
for group in ("high", "low"):
    events = sum(hospital[group][1] for hospital in data.values())
    stays = sum(hospital[group][0] for hospital in data.values())
    rates[group] = events / stays
overall = 264 / 2000

for name, rows in data.items():
    observed = sum(events for _, events in rows.values())
    expected = sum(stays * rates[group] for group, (stays, _) in rows.items())
    ratio = observed / expected
    print(f"{name}: observed {observed}, expected {expected:.1f}, "
          f"ratio {ratio:.2f}, adjusted {ratio * overall:.1%}")
# Riverside: observed 160, expected 165.1, ratio 0.97, adjusted 12.8%
# Hillside: observed 104, expected 98.9, ratio 1.05, adjusted 13.9%
```

Take the last column seriously. The common choice isn't always yours.

| Decision | Common choice | The other option is better when ... |
|---|---|---|
| Where measure logic lives | One rule library, used by all reports | A one-time question that nobody will repeat |
| Own rules or a bought measure engine | Bought for official programmes, own for local questions | You have only two or three official measures |
| How fresh | Daily for quality, minutes for worklists on a ward | Research, where a fixed copy is better than fresh data |
| OMOP | Build it when a research network needs it | Your only need is dashboards |

**Test** each measure with small invented patients: died, moved, planned, day 30, day 31, two numbers for one person. **Log** the rule version, the data date and the number of rows removed at each step. If a step suddenly removes 4,000 rows and yesterday it was 40, you know where to look.

## A worked example

It's still Tuesday, and the newspaper people print on Friday.

**Tuesday evening.** John calls and takes the page out of the report. Nisha writes a short note to the board: "The number is not ready. We counted patients who should not be counted, and we compared different groups of patients. New version on Thursday."

**Wednesday.** Nisha and Jennifer, who leads quality and safety, read the official measure line by line. They write 14 test patients. The old query fails 6 of them. The new one passes all 14. The rates move from 18.9% to 16.0% and from 11.2% to 10.4%.

**Thursday morning.** Nisha adds the two risk groups. The table with both groups and the total goes to Dr Sarah. "This is the best slide I've seen this year," says Dr Sarah. "And it has no colours."

**Thursday afternoon.** The board gets one page with three lines:

1. Readmissions are 160 at Riverside and 104 at Hillside. For their patients, we expect 165 and 99.
2. Both hospitals are in the normal range. There is no "best" or "worst".
3. One group needs attention in **both** hospitals: high-risk patients, with 22.4%.

**What happened next.** The third line was the useful one. The team built a worklist: a nurse calls each high-risk patient two days after discharge. High-risk stays are 750 a quarter, so that's about 12 calls on each working day.

After two quarters, 151 of 755 high-risk patients came back: 20.0%, down from 22.4%. "Did the calls do this?" asks Rohan. "Perhaps," says Nisha. "The change is about 2.4 points, and chance alone can give a change of this size. We need more time."

**The line at the bottom.** Lantern Valley can't see stays in hospitals of other owners. A comparison with claims from Beacon Plan, a private insurer, found that about one in nine readmissions happens elsewhere. The board page now says so in one line. John would like it smaller, and Nisha would like it bigger. And the two risk groups are rough. A model with more factors is planned.

## What goes wrong

Good teams make these mistakes, too. Nisha's team made the first two in its first six weeks.

| Mistake | What you see | What to do |
|---|---|---|
| Measure built from its name only | Two reports, two numbers | Use the official document, note the version |
| Hospitals compared without case mix | The best teams look bad | Show groups, then observed against expected |
| Ranking with small differences | A new "winner" each quarter | Show a range, avoid ranks |
| Last month shown as complete | Always a nice ending of the chart | Wait for the full 30 days, mark open periods |
| Percentages of tiny groups | Jumps, and patients who can be found | Minimum size, hide a second cell |
| Rule copied into each report | Repairs reach only some reports | One library with versions and tests |
| Research started as "quality work" | Publication stops, trust is damaged | Ask about the aim in the first meeting |
| Original codes deleted after mapping | A mapping error can't be repaired | Keep the raw value for ever next to the new one |

## Say it in an interview

**1. "Two hospitals have readmission rates of 16% and 10%. What do you tell the board?"**

> "First I check the definition. Are deaths, transfers and planned stays handled in the same way? Then I look at the patients. A big hospital often takes the sickest ones. So I calculate how many events we'd expect for its patients and compare that with what we observed. I also show the uncertainty, because a small difference can be chance. In one example I know, the hospital with 16% was better in each risk group. So I'd tell the board: this number alone can't say who is better. And I'd show them where both hospitals can improve."

Put your own example here: a number that management understood in the wrong way, and how you explained it.

**2. "How do you build quality measures that people trust?"**

> "I treat a measure like a contract. There's an owner, an official text, a version and test patients. The logic lives in one library, and all dashboards use it. Each number shows the data date and the rule version, and I can repeat last year's result. For each step I log how many patients were removed. Clinicians read a sample of real records before we publish. When we find an error, we don't change the old number silently. We make a new version and explain the difference. It isn't always comfortable, but it brings trust."

Put your own example here: a metric in your company with two versions, and how you made one out of them.

**3. "What is special about data for research?"**

> "The aim is different, so the rules are different. For quality work inside the hospital, the privacy rule usually allows the use. For research, I need consent, a waiver, a limited data set with a contract, or de-identified data, and mostly an ethics committee. Technically, I'd give researchers a closed room. They work with the data inside, and somebody checks each result before it leaves. If several hospitals work together, a common model like OMOP helps. Then the program travels to the data, and the patients' data stays at home."

Put your own example here: a project where the purpose of the data changed, and which rule you applied.

## Check your understanding

**1. Why do we leave out patients who died in the hospital from a readmission rate?**

<details><summary>Answer</summary>

They can't come back. If they stay in the denominator, the rate looks better than it is. Deaths need their own measure.

</details>

**2. Riverside has 160 events and 165.1 expected. What is the O/E ratio, and what does it mean?**

<details><summary>Answer</summary>

160 ÷ 165.1 = 0.97. There were slightly fewer events than expected. But the range goes from about 0.82 to 1.12, so it's not different from "as expected".

</details>

**3. A table shows a total of 560 and hides one cell of 7. Why isn't that enough?**

<details><summary>Answer</summary>

If all other cells are visible, a reader can subtract them from the total. Hide a second cell or make the groups larger.

</details>

**4. Why does a cohort often need 365 days of data before the start?**

<details><summary>Answer</summary>

Only then can you say that a disease is new. Without this time, a patient who changed the hospital last week looks like a new case.

</details>

**5. What does observation_period in OMOP protect you from?**

<details><summary>Answer</summary>

From reading "no data" as "no illness". It says in which time we can trust that events would be seen.

</details>

## Key takeaways

- A measure is a **contract**: numerator, denominator, exclusions, period, version.
- A total can say the opposite of each group. **Look at the groups first.**
- Compare **observed with expected**, and show how much is chance.
- Small numbers are bad for statistics and dangerous for privacy.
- A cohort needs a recipe, an attrition table and a check by clinicians.
- The aim decides whether it's quality work or research. Ask at the start.

## What next?

The next chapter uses this data for prediction and text: [AI in care, done safely](#hc-ai). You'll meet sensitivity, bias between groups and a note that says too much.

Related pages in other tracks:

- [Data quality and governance](#de-quality-governance): tests and owners for data
- [Delta Lake and streaming](#de-delta-streaming): the technique behind the layers
- [Performance, NAV and portfolios](#fin-portfolio-nav): the same problem of fair comparison, in finance

Questions for your own team:

- Which number on our main dashboard has no written definition?
- Where do we compare groups that aren't alike?

## Sources

- CMS on Data.gov, [Hospital Readmissions Reduction Program](https://catalog.data.gov/dataset/hospital-readmissions-reduction-program): the six conditions and operations, the comparison with expected values; US government, [42 CFR 412.152 and 412.154](https://www.govinfo.gov/content/pkg/CFR-2023-title42-vol2/pdf/CFR-2023-title42-vol2-sec412-154.pdf): the limit of 3 percent
- Federal Register, [hospital payment rule for fiscal year 2027](https://www.federalregister.gov/documents/2026/08/04/2026-15833/medicare-program-hospital-inpatient-prospective-payment-systems-for-acute-care-hospitals-ipps-and), August 2026: the sepsis readmission measure, with planned readmissions, exclusions and 12 months of insurance before the stay
- ResDAC, [CMS cell size suppression policy](https://resdac.org/node/1506), 2024: no cells from 1 to 10
- OHDSI, [OMOP Common Data Model 5.4](https://ohdsi.github.io/CommonDataModel/cdm54.html): the tables and the observation period
- HL7, [Bulk Data Access guide, export](https://hl7.org/fhir/uv/bulkdata/en/export.html): the asynchronous flow and the versions
- US government, HIPAA Privacy Rule, [45 CFR 164.501](https://www.govinfo.gov/content/pkg/CFR-2021-title45-vol2/pdf/CFR-2021-title45-vol2-sec164-501.pdf): quality work and research; [164.512](https://www.govinfo.gov/content/pkg/CFR-2021-title45-vol2/pdf/CFR-2021-title45-vol2-sec164-512.pdf) and [164.514](https://www.govinfo.gov/content/pkg/CFR-2021-title45-vol2/pdf/CFR-2021-title45-vol2-sec164-514.pdf): waiver, limited data set
- All numbers about Lantern Valley are invented. This page is no medical or legal advice.
