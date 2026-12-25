---
title: Ch 6 · Medicines and decision support
track: Health Domain
date: 2026-12-24
summary: How a medicine travels from the prescription to the patient, where software can catch a mistake, and how a hospital cut its warnings from 18,000 to 3,600 a week, and checked what it had made silent.
---

"Are you sure?" asks the screen. It has asked this three times since lunch, and each time the answer was yes. What happens on the day when the answer should be no? After this page, you can measure such warnings, remove the bad ones and test the good ones. (All medicines and doses here are invented. This is not medical advice.)

## Learning objectives

After reading this page, you'll be able to:

- Describe the five steps of a medicine and name the check at each step
- Explain what the bar-code check at the bed can catch, and what it can't
- Calculate override rate, precision and the time that warnings cost
- Decide which warning may interrupt a doctor, and which one stays quiet
- Avoid the classic traps with units, decimal points and weight
- Test decision rules with must-fire and must-not-fire cases

## In short

A medicine passes five steps: **prescribe, check, prepare, give, watch**. Each step has people and a check. Software helps most when it makes the right action easy. It helps least when it only opens one more window.

**Clinical decision support** means software that gives advice at the moment of a decision. When it warns too often, people learn to click it away. This is **alert fatigue**. The cure is not more red colour. The cure is fewer warnings, better reasons, and one number that everybody watches: of 100 warnings, how many were useful?

## The story

Tuesday, late afternoon, the pharmacy at Riverside. Robert, the pharmacist, stops at one prescription. Medicine A for Asha. In Asha's record, under allergies, the second line says: medicine A, skin rash and swollen face.

Robert picks up the phone. Two minutes later the prescription is changed. Asha gets another medicine and never notices anything.

"A near miss," says Robert the next morning. "It stopped at my desk. But it should have stopped at the screen."

"It did warn," says Nisha, and opens the log. "At 15:42:10 a window opened. *Allergy: medicine A.* At 15:42:12 it was closed. Reason: *other*."

"Two seconds," says Rohan. "How can somebody ignore that?"

Dr Sarah doesn't look angry. "How many windows did this doctor see yesterday?"

Nisha counts. "Forty-one."

"And how many of them were important?"

Nobody knows. So Nisha runs the numbers for one week, for the whole group. 18,000 warnings. 94% closed without a change.

"Then we make this one bigger," says John, the CIO. "Red. Full screen. With a reason of at least twenty letters."

Emma, the head nurse, isn't convinced. "Then they'll type twenty letters, John. I've seen it. *Aaaaaaaaaa*."

Dr Sarah looks at the list on the screen. "We taught them that," says Dr Sarah. "Forty times a day we taught them that our warnings are not worth reading."

Arjun has never seen a system with 18,000 warnings and no owner. "Who may delete one of these rules?" asks Arjun.

It is very quiet in the room. (Numbers of the story.)

## Words you need

Two of these words look alike: *override rate* and *precision*. The whole chapter is about the difference.

| Word | Simple meaning |
|---|---|
| Prescription, medication order | The decision for a medicine: what, how much, how, when, how long |
| Dispense | The pharmacy checks and hands out the medicine |
| Administer | Somebody gives the medicine to the patient |
| MAR, eMAR | (Electronic) medication administration record: what was really given, and when |
| Ingredient | The active part of a medicine. Many brand names can have the same one |
| Interaction | Two medicines change each other's effect |
| CDS | Clinical decision support: advice from software at the moment of a decision |
| Override | A person sees the warning and goes on anyway |
| Override rate | Overridden warnings ÷ all warnings |
| Precision | Useful warnings ÷ all warnings |
| High-alert medicine | A medicine where a mistake is more likely to cause serious harm |
| Near miss | A mistake that was caught before it reached the patient |
| Reconciliation | Comparing all medicine lists of a patient when they move, for example at admission |

## Five steps and five checks

Look at the boxes with the dotted arrows. No two steps have the same check.

```mermaid
flowchart TB
  A["1 · Prescribe<br/>doctor"] --> B["2 · Check<br/>pharmacist"]
  B --> C["3 · Prepare<br/>pharmacy, cabinet or nurse"]
  C --> D["4 · Give<br/>nurse at the bed"]
  D --> E["5 · Watch<br/>effect, lab values, side effects"]
  E --> A
  A1["Warnings, order sets,<br/>dose limits"] -.-> A
  B1["Whole list, kidney values,<br/>doubles, allergies"] -.-> B
  C1["Scan of the product,<br/>second person for risky ones"] -.-> C
  D1["Scan of wristband<br/>and medicine"] -.-> D
  E1["Lab rules,<br/>reports of side effects"] -.-> E
```

- The circle matters. Step 5 often changes step 1. For example, a lab value from the morning changes the order at noon.
- No check is perfect. Robert caught what the screen missed. Safety comes from several checks that work in **different** ways.
- Step 3 has many forms: a ready pack, a locked cabinet on the ward, or a mixture for a drip.

An airport works in a similar way. Ticket, passport and bag are checked at different places, and a mistake must pass all of them. But at the airport, each check is the only task of a person. A nurse does it between twenty other tasks, often in a hurry.

### The five rights

Nurses learn a short list, the **five rights**: right patient, right medicine, right dose, right route, right time. **Route** means the way into the body, such as by mouth or into a vein. Many hospitals add more, for example right reason and right documentation.

For an architect, this list is a data model. Each right needs a field that a machine can compare. For example, "half a tablet, as before" is clear for a nurse who knows the patient. For a machine it's only text.

### Bar-code check at the bed

At step 4, the nurse scans the **wristband** and then the **medicine**. The system compares both with the order. This is called bar-code medication administration.

It works well when people really use it. One US hospital study from 2010 watched about 14,000 administrations. Errors that were not about timing fell from 11.5% to 6.8%, about 41% less. They did not fall to zero. In this study, some medicines were still given without a scan.

"So the scanner would have saved Asha too," says Rohan.

"No," says Robert. "The order said medicine A. The packet said medicine A. Green light." The scan compares with the order, and here the order was wrong. So it protects step 4, not step 1.

People also find ways around a slow scanner. They keep a copy of the wristband at the desk, or they scan after giving. At Lantern Valley, 93% of 20,000 daily doses are scanned. The other 7% are 1,400 doses.

"I can find out who," says Nisha.

"Find out why," says Emma. These are the reasons of one day:

- Bar code damaged or missing: 560
- Patient asleep or wristband hard to reach: 390
- Scanner empty or slow: 330
- Other: 120

Two of these four reasons are problems of IT and purchasing. A new battery helps more than a new reminder.

## Prescriptions between systems

Inside the hospital, orders and pharmacy often share one database. Outside, the prescription goes to a shop pharmacy. In the US, this uses the **NCPDP SCRIPT** standard. As of December 2026 there is a change of version: for Medicare Part D, only version 2023011 is allowed from 1 January 2028. Check your interface plan for this date.

Nearly every project builds the first line of this table. Look for the bold line, because it's often forgotten.

| Message | What it does | If it's missing |
|---|---|---|
| New | Sends the prescription | Paper or phone |
| Renewal request | The pharmacy asks for more | Phone calls and gaps |
| Change request | The pharmacy proposes something else | The doctor's list is wrong |
| **Cancel** | Stops a prescription | The patient can still collect a medicine that the doctor stopped |
| Fill status | Says if the patient collected it | The doctor thinks that the patient takes it |

Stopping a medicine in the record doesn't stop it in the shop.

**One medicine, many codes.** The product on the shelf has a package code, in the US the **NDC**. The meaning, "ingredient, strength, form", has an **RxNorm** code. Rules should work on ingredients and meanings. Bar codes work on packages. For example, packs of 20 and of 100 have two package codes and one meaning. So you need a mapping, and it changes each month. More about codes is in [the record](#hc-record).

**Several lists of the truth.** What was ordered, collected, given, and what the patient really takes at home are four different lists. When a patient arrives or leaves, somebody must compare them. This is **reconciliation**. It's one of the hardest screens in health care, so give it design time.

> **Mini-challenge:** a doctor stops medicine B on Monday. On Friday the patient comes back and still takes it. Nobody made a typing mistake. Where do you look?

<details><summary>Answer</summary>

First, check if a cancel message exists between the record and the shop pharmacy, and if the pharmacy accepted it. Then look at automatic refills. Last, look at the patient's paper list: did the discharge letter show "stopped" clearly? It's often a missing message plus an unclear list.

</details>

## Why people click warnings away

94% sounds terrible. But it isn't unusual. A review from 2006 found that doctors overrode between 49% and 96% of medicine warnings. The authors also said that overriding is often the right decision.

That is the key. **A high override rate doesn't prove that doctors are careless. It often proves that the rules are bad.**

### Measure the use, not the clicks

"94% ignored," says John. "Our doctors are careless."

"The log shows clicks, John," says Dr Sarah. "It doesn't show who was right."

So Robert, Dr Sarah and a second pharmacist review 400 random warnings by hand. For each one they ask: *should this have changed something for this patient?*

| Of 400 warnings | Accepted | Overridden | All |
|---|---|---|---|
| Useful | 20 | 28 | 48 |
| Not useful | 4 | 348 | 352 |
| All | 24 | 376 | 400 |

Now you can calculate three numbers:

- **Override rate** = 376 ÷ 400 = 94%.
- **Precision** = 48 ÷ 400 = 12%. Only one warning in eight is useful.
- **Useful but overridden** = 28 ÷ 400 = 7%. For 18,000 warnings, that is about **1,260 a week**. This is the dangerous group.

And the careless doctors? 348 of 376 overrides were right. That is 93%. The doctors read the system better than the system read the patients.

### What it costs

One warning takes about 9 seconds. 18,000 × 9 seconds = 45 hours a week. That's more than one full-time doctor who only closes windows. The bigger cost is invisible: the trust is gone.

### Where they come from

Which rule would you repair first? Guess before you read the last column.

| Rule | Warnings | Accepted | Rate |
|---|---|---|---|
| Same medicine or group twice | 6,300 | 126 | 2% |
| Small or medium interaction | 5,400 | 108 | 2% |
| Allergy | 3,000 | 240 | 8% |
| Dose limit | 1,500 | 276 | 18% |
| Severe interaction | 900 | 270 | 30% |
| Other | 900 | 60 | 7% |
| **All** | **18,000** | **1,080** | **6%** |

Two kinds of rules make 65% of the noise. Many allergy warnings are weak too. The list mixes real allergies with **intolerance**, such as a bad stomach. "Medicine A, rash and swollen face" looks the same as "medicine C, felt sick".

> **Limit:** never use the acceptance rate alone to switch a rule off. A rule may fire five times a year and be right each time. And a rule can be ignored because its text is bad, not because its advice is bad. A person with medical knowledge must look at cases.

## Better warnings, fewer windows

People in this field use a short guide, the **five rights of decision support**: right information, right person, right form, right channel, right moment. A window at the end is only one form, and it is the most expensive one.

There are four levels. Choose the lowest one that still protects the patient.

| Level | How it looks | Good for |
|---|---|---|
| 1 · Make the right thing easy | Prepared order sets, good default values | Most cases. No warning needed |
| 2 · Show it quietly | A line next to the order, with a reason | Small interactions, intolerance |
| 3 · Interrupt | A window with a better choice as a button | Real allergy, severe interaction, high dose |
| 4 · Stop | Not possible without a second person | Very few, agreed by the hospital's committee |

A good interrupting warning answers four questions in one look:

1. **What** is the problem? "Recorded allergy to ingredient A: swollen face, 2024."
2. **Why** for this patient, and where does this come from?
3. **What else** can I do? One click to a safer choice.
4. **What if** I go on? Short, real reasons to choose from.

One way to connect such advice to a record system is the **CDS Hooks** standard. The record system calls your service at a moment such as `order-select` or `order-sign`. Your service sends back **cards** with text, a source and a suggestion. This is one card, shortened.

```json
{
  "cards": [{
    "summary": "Recorded allergy to ingredient A (swollen face, 2024)",
    "indicator": "critical",
    "detail": "Medicine A contains ingredient A. No later safe use is on record.",
    "source": { "label": "Lantern Valley medicine rules, version 41, rule ALG-1" },
    "suggestions": [{ "label": "Replace with an agreed alternative", "isRecommended": true }],
    "selectionBehavior": "at-most-one",
    "overrideReasons": [
      { "code": "tolerated", "display": "Patient has taken it since without a problem" },
      { "code": "wrong-entry", "display": "The allergy entry is wrong" }
    ]
  }]
}
```

- `source` shows the rule and its version, so a doctor can check it.
- The reason "the allergy entry is wrong" is the most useful one. It creates a task to repair the record. The same warning doesn't come back forever.

**Is this a medical device?** In the US, the FDA revised its guidance on decision support in January 2026. One central point: a health care professional must be able to check the basis of the advice, and not depend only on the software. Some functions are outside the device rules, and others are inside. Ask a regulatory specialist early. See also [AI in care, done safely](#hc-ai).

### Risky medicines and the second check

A **high-alert medicine** is not wrong more often. But a mistake has a heavier result. Safety organisations such as ISMP publish lists. Typical groups are insulin, strong pain medicines, blood thinners and concentrated salts. Each hospital makes its own list.

For some of them, two people check **independently**. The second person must calculate again, without seeing the first number. If your screen shows "Dose 3 mL, correct? Yes / No", it's not a second check. It's a signature. So the screen should ask the second person for the number and then compare.

Use this for few medicines. A second check for everything becomes a habit without thinking.

## Units, decimal points and weight

A dot of one pixel can change a dose by factor 10. Read the first column of this table like somebody at the end of a night shift. All values here are examples.

| Trap | What can happen | What your system does |
|---|---|---|
| `1.0 mg` | The point is missed: 10 mg | Never show a zero at the end: `1 mg` |
| `.5 mg` | The point is missed: 5 mg | Always show the zero in front: `0.5 mg` |
| `U` for units | Read as 0 or 4 | Write `units` |
| mg and mcg | Factor 1,000 | Full words for small units, never convert silently |
| Pounds and kilograms | Factor 2.2 | Store and show kilograms only |
| Look-alike names | Wrong line in a list | Show ingredient, form and strength, start the search at 5 letters |

**A weight example.** A child weighs 44 pounds. That is 44 ÷ 2.2 = 20 kg. Somebody types 44 into the kilogram field. A rule of "1 mg for each kg" gives 44 mg in place of 20 mg. That's 2.2 times too much, and each later step looks correct. A simple check helps: compare the new weight with the last one and with the age.

**A volume example.** The order says 30 mg. The bottle has 10 mg in each mL. So 30 ÷ 10 = 3 mL. If another bottle with 100 mg in each mL is on the shelf, 3 mL would be 300 mg. That is why the scan must check the **strength**, not only the name.

In code, never pass a bare number. Use a type with value and unit. Refuse to compare mg with mL. And use decimal types, not floating point.

> **Mini-challenge:** your interface receives the dose as text: "0,5 mg". In some countries the comma is a decimal point. In the US it separates thousands. What do you do?

<details><summary>Answer</summary>

Don't guess. Reject the message or put it into a queue for a person. Then fix the source: value and unit as separate fields, with one agreed number format in the contract. Add this case to the contract tests. A silent guess can be wrong by a factor of 10.

</details>

## When software may have played a part

A patient gets, or nearly gets, the wrong medicine, and someone says the system did it. On the first day you don't know the cause. You have two duties: stop it happening again, and keep the facts.

After a near miss at a crossing, you first make the crossing safe. You don't wash away the tyre marks.

Work in this order:

1. Check that the patient is cared for. That's the clinicians' job.
2. Ask if others could meet the same problem now. If so, the clinical lead chooses a safe stop or a manual check.
3. Save evidence before changing anything: the order, the messages, logs, versions, settings and the screen as the user saw it.
4. Report it through the hospital's safety process.
5. Talk to the people involved, without blame.
6. Build a timeline: what each person saw, and what each system did.

Then ask why the mistake was easy to make. "Wrong click" is where the study starts. Perhaps two medicines with similar names sat side by side, the unit was hidden, or a warning was lost among many.

Choose fixes that don't depend on memory. Removing a confusing option is stronger than a new warning, and a warning is often stronger than one more training slide.

The mistake people make is to defend the software with "it worked as designed". The design is one of the things under study.


## The data behind it

The most important idea: order, dispense and administration are **different facts**. For example, one order for ten days, three times a day, leads to thirty administrations. So each fact has its own box in the diagram, with its FHIR name.

```mermaid
erDiagram
  PATIENT ||--o{ ALLERGY_INTOLERANCE : has
  PATIENT ||--o{ MEDICATION_REQUEST : gets
  MEDICATION_REQUEST ||--o{ MEDICATION_DISPENSE : leads_to
  MEDICATION_REQUEST ||--o{ MEDICATION_ADMINISTRATION : leads_to
  MEDICATION_REQUEST ||--o{ ALERT_LOG : triggers
  RULE_VERSION ||--o{ ALERT_LOG : explains
  PATIENT ||--o{ MEDICATION_STATEMENT : reports
```

- `MEDICATION_STATEMENT` is what the patient says they take. It can differ from all other lists.
- An allergy record needs: ingredient, kind (allergy or intolerance), reaction, how sure, who said it, and when.
- "No known allergy" is a real entry. An empty list means that nobody asked. Your rule must treat them differently.
- The alert log needs the rule **version**. Without it, you can't explain a warning from last March.

States are a second trap. An order can be `draft`, `active`, `on-hold`, `stopped`, `completed` or `entered-in-error`. If your duplicate rule also counts stopped orders, you create the noise of our story.

This query is the start of each review meeting. Overrides under three seconds show that nobody read the text.

```sql
SELECT rule_id,
       COUNT(*) AS shown,
       ROUND(100.0 * SUM(CASE WHEN action = 'override' THEN 1 ELSE 0 END) / COUNT(*), 1) AS override_pct,
       ROUND(100.0 * SUM(CASE WHEN action = 'override' AND seconds_open < 3
                              THEN 1 ELSE 0 END) / COUNT(*), 1) AS fast_override_pct
FROM alert_log
WHERE shown_at >= '2026-11-02' AND shown_at < '2026-11-09'
GROUP BY rule_id
ORDER BY shown DESC;
```

## Build it

Most hospitals buy the medicine knowledge (interactions, dose limits) from a specialist company. They don't write it. Your work is around it: patient facts, filters, form, log and change process. In the diagram, follow the way back from the log to the rules. Without it, the noise returns.

```mermaid
flowchart TB
  E["Record system<br/>order screen"] --> H["Decision service<br/>.NET API, CDS Hooks"]
  H --> F["Patient facts<br/>allergies, weight, lab values, active orders"]
  H --> K["Medicine knowledge<br/>bought, monthly update"]
  H --> P["Hospital rules<br/>level, filters, owner, version"]
  H --> E
  H --> L["Alert log"]
  L --> D["Weekly report<br/>precision, overrides, time"]
  D --> C["Medicine committee<br/>doctors, pharmacists, nurses"]
  C --> P
  S["Silent test run<br/>replays real orders"] --> P
```

- The **committee** answers Arjun's question. Each rule has an owner, and the committee may change or delete it.
- The knowledge and the hospital's rules are separate. So a monthly update doesn't destroy your filters.
- If the decision service is slow or down, ordering must still work. The screen says clearly "medicine checks are not available". The pharmacy then knows that its own check is more important.

### Decisions, and when the other option is better

The third row starts the longest discussions: what if the check is too slow?

| Decision | Why here | The other option is better when |
|---|---|---|
| Buy the knowledge | Thousands of medicines, new facts each month | A small local rule, for example your own order set |
| Rules outside the record system | One place for log, tests and versions | The built-in rules are good and easy to change. Then use them |
| Answer in under 500 ms, else go on | A blocked order screen is also dangerous | Level 4 rules. They may wait and then ask the pharmacy |
| Suppress an answer for the same stay | The doctor already decided | The dose or a lab value changed. Then ask again |

The old allergy rule knew only yes and no. The new one returns a level.

```python
from dataclasses import dataclass, field

@dataclass
class Patient:
    allergies: dict                      # ingredient -> "allergy" or "intolerance"
    tolerated: set = field(default_factory=set)

def check_allergy(ingredients: set, p: Patient) -> tuple[str, str]:
    """Returns (level, reason). Only 'interrupt' opens a window."""
    quiet = ("none", "")
    for ing in sorted(ingredients):
        kind = p.allergies.get(ing)
        if kind == "allergy" and ing not in p.tolerated:
            return "interrupt", f"recorded allergy to {ing}"
        if kind:
            quiet = ("inline", f"{kind} to {ing} is on record")
    return quiet

asha = Patient({"ingredient-a": "allergy", "ingredient-b": "intolerance"})
assert check_allergy({"ingredient-a"}, asha)[0] == "interrupt"       # must fire
assert check_allergy({"ingredient-b"}, asha)[0] == "inline"          # must not interrupt
assert check_allergy({"ingredient-b", "ingredient-a"}, asha)[0] == "interrupt"
assert check_allergy({"ingredient-c"}, asha)[0] == "none"
```

The third test matters. A medicine can have two ingredients. The quiet finding must not hide the loud one.

> **Limit:** this short version compares only the same ingredient. A real rule also checks related medicine groups. And it needs a third answer, "nobody asked about allergies", because `none` must not look like "safe".

### How to test rules

"The test is easy," says Rohan. "I order medicine A for Asha. The window opens. So the rule works."

"Now order something that's no problem," says Robert.

In the test system, Rohan orders a medicine that Asha stopped last year. "Same medicine twice," says the old rule for doubles, in a big window.

"So you've tested the window," says Robert. "Not the rule." So the team now has five steps:

1. **Must-fire cases.** For each rule, 5-10 cases where a warning is needed. If one fails, the release stops.
2. **Must-not-fire cases.** Cases from the review where the warning was noise, for example an order that was stopped. Without this list, the noise comes back.
3. **Silent run.** The new version runs next to the old one on real orders, but shows nothing. Compare the difference before you switch it on.
4. **Pharmacist review of removed warnings.** Look at a sample of what is now quiet.
5. **After each knowledge update**, run steps 1 to 3 again.

This is the same idea as a [golden data set](#llmops-golden-datasets) for AI systems.

**What to log.** Rule, version, level, the facts that were used, action, reason, seconds, and the later result of the order. Log who saw it, but use this for rules and not to rank doctors. If people fear the log, they stop giving honest reasons.

## A worked example

**Step 1 · Look at the noise.** The committee meets for one hour each week. Nisha brings the top rules with ten real cases each. The committee decides four things:

1. A duplicate interrupts only when both orders are active. They must have the same ingredient, or belong to a risky group, such as two blood thinners. The rest is shown quietly.
2. Small and medium interactions never interrupt. They stand next to the order.
3. Allergies are split from intolerances. For three weeks, pharmacists clean the list when a patient is admitted.
4. An answered warning doesn't return during the same stay, if nothing important changed.

**Step 2 · Silent run.** For two weeks the new rules run without showing anything. All 140 must-fire cases pass, and Asha's case is number 1 of the list.

**Step 3 · Compare a week before and after.**

| Rule | Before | After | Accepted after |
|---|---|---|---|
| Same medicine or group twice | 6,300 | 500 | 150 |
| Small or medium interaction | 5,400 | 0 | – |
| Allergy | 3,000 | 900 | 350 |
| Dose limit | 1,500 | 1,100 | 460 |
| Severe interaction | 900 | 700 | 330 |
| Other | 900 | 400 | 114 |
| **All** | **18,000** | **3,600** | **1,404 (39%)** |

That's 80% fewer windows. The override rate went from 94% to 61%.

**Step 4 · Review 400 cases again.** The clicks are not enough, so the same three people look at 400 new warnings.

| Of 400 warnings, new rules | Accepted | Overridden | All |
|---|---|---|---|
| Useful | 148 | 32 | 180 |
| Not useful | 8 | 212 | 220 |
| All | 156 | 244 | 400 |

- Precision: 180 ÷ 400 = **45%**, before 12%.
- Useful but overridden: 32 ÷ 400 × 3,600 = **288 a week**, before 1,260.
- Useful advice that was followed: 148 ÷ 400 × 3,600 = **1,332 a week**, before 900.
- Time: 14 seconds each, because people now read them. 3,600 × 14 seconds = 14 hours, before 45.

**The honest part.** Kavita calculates one more line. Before, 12% of 18,000 were useful: 2,160. Now it's 45% of 3,600: 1,620. So **540 useful warnings a week no longer interrupt anybody**. Are they lost?

The team checks 200 of these quiet cases. In most of them the pharmacist changed the order later, or the quiet line was enough. In three cases, one rule was filtered too hard. The committee brings this rule back to level 3. Fewer warnings are a trade, not a gift. You must look at what you removed.

**Two notes on Robert's wall.** The first one says *61%*, because so many warnings are still overridden. For severe interactions, this can be right: the doctor knows the risk and watches the patient. The second one says *38 clinics*. The allergy list is clean only for patients who were in hospital. In the clinics, the old entries still wait.

> **Limit:** these numbers show better warnings. They don't prove that patients had less harm. For that, you need reports of near misses and side effects over a long time, and somebody who studies them properly.

## What goes wrong

John knows the fourth row well. It was John's first idea.

| Mistake | What you see | What to do |
|---|---|---|
| A new rule for each incident | More warnings each year, less attention | Each new rule needs an owner and a review date |
| Success is "number of warnings" | A nice chart, and nobody reads them | Measure precision and time |
| Intolerance is stored as allergy | Many allergy windows without a reason | Store kind, reaction and source |
| The bigger, redder window | Faster clicks, invented reasons | Fewer windows, a better choice as a button |
| Knowledge update goes live untested | A jump in warnings on the first of the month | Silent run and must-fire cases for each update |
| Bare numbers without units | Factor 10, 1,000 or 2.2 | One type for value and unit, kilograms only |
| Stopped medicines are not cancelled outside | The patient still collects them | Cancel message, and watch for missing answers |
| Low scan rate is blamed on nurses | Work around the scanner, hidden data | Ask for reasons, fix labels and batteries first |

## Say it in an interview

**1. "94% of the alerts are ignored. What do you do?"**

> "I don't start with the doctors. I start with a sample. Two or three clinical experts look at some hundred warnings and tell me which ones were useful. Usually only a small part is. Then I sort by rule, because a few rules make most of the noise. With the medical committee, we remove, soften or repair them. Before the change goes live, it runs silently next to the old version, with cases that must fire. Afterwards I measure precision, useful warnings that were overridden, and time. And I also check a sample of the warnings that we removed. That's the part that many teams forget."

Put your own example here: monitoring or business alerts that everybody ignored, and how you reduced them.

**2. "How would you design the bar-code check at the bed?"**

> "The nurse scans the wristband and the medicine, and the system compares patient, medicine, strength, route and time with the active order. It must answer in less than a second, and it must work when the network is weak. I'd watch the scan rate, with the reasons for each missed scan. Low rates often come from bad labels or empty batteries, so I ask people and don't blame them. I'm also clear about the limit. The scan compares with the order. If the order is wrong, the scan can't see it. That needs a check earlier."

Put your own example here: a control that people went around, and what the real reason was.

**3. "How do you test rules that affect patients?"**

> "I keep two lists for each rule: cases that must fire and cases that must not fire. Clinical people own these cases, not the developers. Each change runs against both lists. Then the new version runs silently on real orders, and we compare every difference with the old version. A pharmacist looks at the important ones. The release has a way back, and the rule version is stored in the log. After an update of the bought knowledge, we do it again. For me, the monthly update is the most dangerous release, because nobody calls it a release."

Put your own example here: a data or configuration change that behaved like a code change.

## Check your understanding

**1. The scan at the bed was correct, but the medicine was wrong for the patient. How is this possible?**

<details><summary>Answer</summary>

The scan compares the medicine with the order. If the order is wrong, both match. The mistake had to be caught at step 1 or 2.

</details>

**2. In a sample of 200 warnings, 30 are useful, and 18 of these were overridden. What are the precision and the dangerous part?**

<details><summary>Answer</summary>

Precision is 30 ÷ 200 = 15%. Useful but overridden is 18 ÷ 200 = 9%. With 10,000 warnings a week, that would be about 900.

</details>

**3. Why is a high override rate alone no proof of careless doctors?**

<details><summary>Answer</summary>

Many warnings don't fit the patient, so overriding is the right action. In our sample, 348 of 376 overrides were right. You need a review of cases to see the difference.

</details>

**4. Why do you separate allergy from intolerance?**

<details><summary>Answer</summary>

An allergy can be dangerous and may interrupt the doctor. An intolerance is an unwanted effect that the doctor may accept. If both open the same window, people stop reading, and the real allergy is lost.

</details>

**5. The second person sees "3 mL, correct?" and clicks yes. Why isn't this an independent check?**

<details><summary>Answer</summary>

The person sees the answer first and only confirms it. An independent check means to calculate again and enter the own number. Then the system compares both.

</details>

## Key takeaways

- A medicine has five steps. Good safety uses **different** checks at different steps.
- **Precision** is the number to watch: useful warnings ÷ all warnings.
- Interrupt only for serious things with a clear action. Show the rest quietly.
- Every rule needs an owner, a version, a source and a review date.
- Values need units, a zero in front and never a zero at the end. Weight is in **kilograms only**.
- When you remove warnings, check a sample of what is now silent.

## What next?

Next: [privacy, consent and security](#hc-privacy). Who may see all this data, and who looked at it without a reason?

Go deeper on this site:

- [The alarm that rang four thousand times](#lock-c10): alert fatigue in a security team
- [Golden data sets](#llmops-golden-datasets): the same test idea for AI
- [SLIs, SLOs and error budgets](#sre-slos): fewer and better alerts for operations

Questions for your own team:

- Which of our warnings had no useful result in the last three months?
- Who may delete a rule, and when did it last happen?

## Sources

- van der Sijs and others, [Overriding of drug safety alerts](https://pubmed.ncbi.nlm.nih.gov/16357358/), JAMIA 2006: 49% to 96% overridden, often justified
- Poon and others, [Effect of bar-code technology on the safety of medication administration](https://pubmed.ncbi.nlm.nih.gov/20445181/), NEJM 2010: 11.5% to 6.8% in one US hospital
- ISMP, [Error-prone abbreviations, symbols and dose designations](https://online.ecri.org/hubfs/ISMP/Resources/ISMP_ErrorProneAbbreviation_List.pdf), 2024: zeros, units and names
- US Federal Register, [Part D and health IT standards](https://www.govinfo.gov/content/pkg/FR-2024-06-17/html/2024-12842.htm), June 2024: SCRIPT version 2023011 only, from 1 January 2028 for Part D
- CDS Hooks, [community site](https://cds-hooks.org/), read 2026: hooks and cards
- FDA, [Clinical decision support software](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software), January 2026: the professional must be able to check the basis
- All hospital numbers, medicines, doses and rules are numbers of the story.
