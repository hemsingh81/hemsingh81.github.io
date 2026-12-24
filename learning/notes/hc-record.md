---
title: Ch 3 · The record: notes, codes and meaning
track: Health Domain
date: 2026-12-24
summary: What is inside an electronic health record, how codes carry meaning, why none and unknown must never look the same, and how a record is corrected without losing the past.
---

Picture an old patient record: a brown paper folder, four different handwritings, a coffee ring on page two. One line is crossed out, but you can still read it. On a screen, all of this looks clean, and every line looks equally true. After this page, you can say what each part of an electronic record means and how sure it is, and you can correct it without losing the crossed-out line.

## Learning objectives

After reading this page, you'll be able to:

- Name the main parts of a health record and what each one is for
- Show "none", "unknown" and "not asked" as three different things
- Explain ICD-10, ICD-11, SNOMED CT, LOINC, RxNorm and CPT in one sentence each
- Handle units and four different times without mistakes
- Correct an entry so that the old version stays visible
- Reduce the harm of copied text in notes

## In short

A health record holds two kinds of content. **Structured data** is stored in fields, with codes: a medicines list, a test result. **Free text** is written by people: a note, a letter. Doctors need both. A computer can check an allergy only if it's in a field. A story of three weeks of pain fits only into a sentence.

The most dangerous thing in a record is often an empty field. Empty can mean "we asked, there's nothing". It can also mean "nobody asked". The rule of this page is: **store what was asked, by whom and when, and never let the screen turn "no data" into good news.** The second rule: a correction adds a new version. It never erases the old one, because somebody has already acted on it.

## The story

Asha sits on a bed at Riverside, dressed for a small planned procedure. Robert, the pharmacist, goes through the list one last time. The screen looks good. Next to "Allergies", it says in calm grey letters: *No known allergies*.

"Any questions before we start?" asks Robert.

"Only one," says Asha. "Will I get medicine A again? The last time, my arms were red for three days."

Robert puts the tablet down. "When was that?"

"At the clinic. Some years ago. I told the nurse."

"And today, did somebody ask you about allergies?"

Asha thinks. "No. Nobody."

Robert calls Dr Sarah, and Dr Sarah calls Arjun. Twenty minutes later, all three look at the same record. Another medicine is chosen, and the procedure starts one hour late. Asha is fine.

"It says *no known allergies*," says Dr Sarah. "Who wrote that?"

Rohan searches the database. "Nobody. There's no row for Asha in the allergy table."

"Then where does the sentence come from?"

Rohan finds the line in the code of the screen, and reads it aloud. "If the list is empty, show *No known allergies*." It gets quiet. "It was probably meant to be friendly," says Rohan.

"And the clinic?" asks Robert. "Asha told them."

Nisha has found it. "It's in a note from 2019. Free text. *Rash on both arms after medicine A.* It never became an allergy entry."

Dr Sarah looks at the grey letters again. "So this screen says the same thing for a patient we asked, and for a patient we forgot." Dr Sarah turns to Nisha. "How many patients see this sentence today?"

Nisha starts to count. (Numbers of the story.)

## Words you need

Look at *terminology* and *classification*. People use them as if they were the same, and they have different jobs.

| Word | Simple meaning |
|---|---|
| EHR | Electronic health record: the patient's record and the tools around it |
| Problem list | The health problems that matter now or for a long time |
| Structured data | Data in fields with a fixed meaning, that a computer can check |
| Free text | Sentences that a person wrote |
| Terminology | A list of medical meanings, each with a code |
| Classification | A set of boxes for counting and paying: each case goes into one box |
| Mapping | A table that translates codes from one list to another |
| Reference range | The values that are usual for a test, for a group of people |
| Amendment | A later change or addition to a finished entry |
| Provenance | Where a piece of data comes from: who, when, which system |
| Entered in error | A mark for an entry that never should have been there |
| Reconciliation | Comparing two lists, for example of medicines, and making one correct list |

## What is inside the record

Most records have eight parts like these, and each one can mislead you in its own way. The right column says how.

| Part | Question that it answers | Typical trap |
|---|---|---|
| Problems | What does this patient live with? | Old problems are never closed |
| Medicines | What should the patient take, and what do they really take? | "Prescribed" isn't "taken" |
| Allergies and intolerances | What must we avoid, and what happened? | Empty list shown as "none" |
| Results | What did the laboratory or the scan find? | A corrected result looks like a new one |
| Observations | Pulse, temperature, weight | Wrong unit, wrong patient |
| Orders | What did somebody ask for? | An order without a result is forgotten |
| Notes and letters | What did the clinician think, and why? | Copied text, long and old |
| Plans | What happens next, and who does it? | Nobody owns the task |

The allergy list is harder than it seems. "I'd fill it in one minute," says Rohan. "Allergic to milk. It gives me a stomach ache."

"Then we have a question already," says Robert. "An **allergy** is a reaction of the immune system. An **intolerance** is another bad reaction, for example a strong stomach ache. Patients use one word for both."

So a good entry has the substance, the reaction, how dangerous it could be, and how sure we are.

A wrong entry also has a price. If a patient is marked as allergic without a reason, doctors must avoid a medicine that would be the best one. So an allergy list needs care in both directions.

**An everyday comparison.** Think of a recipe card in a kitchen that many people use. "No nuts" is written on it. Good. If nothing is written, a careful cook asks.

The comparison stops fitting when it comes to numbers. A cook has ten guests and can ask them. A hospital computer checks thousands of orders a day, and it only sees what the field says.

## Five kinds of empty

"No value" isn't one state. For allergies there are five, and the old screen had words for only two of them.

| State | What really happened | What the screen must say |
|---|---|---|
| Known | There are entries | The list |
| Confirmed none | Somebody asked, and the answer was no | No known allergies, asked on this date |
| Not asked | Nobody asked yet | Not reviewed: ask the patient |
| Could not ask | The patient was not awake, or no common language | Unknown: could not ask, try again |
| Only in text | A note says something, the list doesn't | Not reviewed: a note may contain an allergy |

The health data standard FHIR makes the same difference. "No known allergies" is a **positive statement** with a code of its own. This is the invented patient after a nurse has asked:

```json
{
  "resourceType": "AllergyIntolerance",
  "clinicalStatus": { "coding": [{
    "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical",
    "code": "active" }] },
  "verificationStatus": { "coding": [{
    "system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
    "code": "confirmed" }] },
  "code": { "coding": [{
    "system": "http://snomed.info/sct",
    "code": "716186003",
    "display": "No known allergy" }] },
  "patient": { "reference": "Patient/example-asha" },
  "recordedDate": "2026-12-15T08:10:00-05:00"
}
```

"Fifteen lines to say *nothing*?" asks Rohan.

"Fifteen lines to say that somebody asked," says Dr Sarah.

- The resource says that a person asked and that the answer was "none". The date shows how old this answer is.
- If the server returns no resource at all, you know **nothing**. That isn't "none".
- For "not asked yet", FHIR R4 points to a list with the reason `notasked`. Not every system sends it. So agree on it with each partner.
- When a real allergy is found later, mark the "none" statement as `refuted`. Else the record says both.

The same thinking helps everywhere: smoking, pregnancy, "lives alone", "has a carer". For test results, FHIR has a field for the reason why a value is missing.

> **Mini-challenge:** a form has the question "Do you smoke?" with a checkbox. If it's ticked, the answer is yes. What's wrong, and what's the smallest repair?

<details><summary>Answer</summary>

A box without a tick means "no" or "not answered". Nobody can tell them apart later, also not in a report for ten thousand patients.

The smallest repair is three choices: yes, no, not asked. Nothing is chosen at the start, and the form stores who asked and when. For old data, treat an empty box as "unknown", never as "no".

</details>

## Codes: one meaning, many languages

A code gives a meaning one fixed name. Without codes, "heart attack", "MI" and "myocardial infarction" are three things for a computer. There are several code systems, because they have different jobs. The example codes are real. Look for type 2 diabetes: it's in the table three times, each time for another reader.

| System | Its job | Example | Who uses it most |
|---|---|---|---|
| SNOMED CT | Say exactly what the clinician means | 44054006, type 2 diabetes | Clinicians, through the search box |
| ICD-10-CM | Put a diagnosis into a box for bills and statistics, US version | E11.9, type 2 diabetes without complications | Coders, payers, public offices |
| ICD-11 | The new version from the World Health Organization | 5A11, type 2 diabetes | Countries that change step by step |
| LOINC | Name a test or a question exactly | 2345-7, glucose in serum or plasma | Laboratories, interfaces |
| RxNorm | Give each medicine in the US one common name and number | One number for substance, strength and form | Pharmacies, prescribing |
| CPT and HCPCS | Name a service for the bill in the US | 99213, a visit in the clinic | Billing teams |
| UCUM | Write units so that a computer understands them | mg/dL, mmol/L | All systems with results |

Three things to remember:

1. **A terminology describes, a classification counts.** SNOMED CT has very many fine meanings, with relations between them. ICD has fewer boxes, and each case must fit into one. For research and warnings you want the fine one. For a bill you need the box.
2. **LOINC is the question, the value is the answer.** "Glucose in blood plasma" is the question. "99 mg/dL" is the answer.
3. **Codes have licences and versions.** CPT belongs to the American Medical Association and needs a licence. SNOMED CT is free to use in its member countries. New versions come every year or more often, so store the version with your mapping.

ICD-11 has been in effect at the World Health Organization since January 2022. In May 2024, it counted 132 countries and areas at different stages of the change. In the US, bills for care still use ICD-10-CM as of December 2026. So a design for several countries must keep the system name next to each code.

### Mapping loses something

Rohan wants to save space. "We keep only the ICD code. If we need the SNOMED code again, we map it back."

Nisha closes a paper box and writes *fruit* on it. "What's inside, an apple or a pear?"

"How can I know? It only says *fruit*."

"And an ICD code only says the box," says Nisha.

A mapping from fine to coarse works, but you can't go back. The dotted line in this diagram is the way that doesn't exist.

```mermaid
flowchart TB
  A["Clinician writes and picks<br/>a fine clinical term"] --> B["SNOMED CT code<br/>kept in the problem list"]
  B --> C["Map to ICD-10-CM<br/>one of several possible boxes"]
  C --> D["Claim to the payer"]
  B --> E["Decision support<br/>and research"]
  C -. "no way back<br/>details are lost" .-> B
```

- Many fine terms go into one box. From the box, you can't find the fine term again.
- Sometimes one term needs two boxes, or the right box depends on age or other facts. The official US map has rules for this, and a person still confirms the result.
- So keep the **original text and the original code**, and add the mapped code. Never replace.

Local codes are the bigger daily problem. Lantern Valley's laboratories have 2,400 local test codes. For 1,920 of them there's a LOINC code, so 80%. "That sounds weak," says Arjun.

"Count results, not tests," says James, who leads laboratory IT. "The 300 most common tests make 94% of all results, and all 300 are mapped." So the team maps the rest by risk, not by alphabet.

> **Limit:** a code can be correct and still not tell the truth. A diagnosis for a bill says what was treated and paid. It can be "suspected", or the best box for a rule. If you count patients from bills, compare a sample with the notes first.

## Units and clocks

A number without a unit is a danger. A time without its meaning is another one.

**Units.** Glucose in blood is measured in mg/dL in the US, and in mmol/L in many other countries. For glucose, 1 mmol/L is about 18 mg/dL. So 5.5 mmol/L and 99 mg/dL are the same result. (Example values, not medical advice.) The factor 18 is only right for glucose. Each substance has its own.

The same trap exists with body weight. A weight of 154 pounds is 69.9 kilograms. If somebody types 154 into a field for kilograms, every calculation after it is more than two times too high. So do this:

- Store the value, the unit as a code, and the value as it was typed.
- Convert in one place, with tests, and show the unit on the screen every time.
- Check if a value is possible: compare it with the last one for the same patient.

**Four clocks.** Each result has several times, and each one answers another question.

| Time | Question | Example for one blood test |
|---|---|---|
| Happened | When was this true for the patient? | Sample taken at 12:40 |
| Recorded | When did the system learn it? | 13:20 |
| Seen | When did a clinician open it? | 13:55 |
| Corrected | When was it changed? | 15:05 |

A chart for the doctor uses the **happened** time. A question such as "what did we know at 14:00?" needs the **recorded** time. If your table has only one column called `date`, one of the two answers is wrong. Store times with their offset from world time too. In autumn, when the clocks change, the hour from 01:00 to 02:00 exists twice.

> **Mini-challenge:** a nurse measures a temperature at 09:00, during a system failure, and writes it on paper. At 11:30 somebody types it in. A warning rule asks for "three values in the last hour". What does it see at 11:35, if the system stores only one time?

<details><summary>Answer</summary>

If the system stores only 11:30, the rule thinks that the value is five minutes old. It mixes an old value with new ones, and the chart shows a jump that never happened. With two times, the rule uses 09:00 and leaves it out. The report still shows that it was typed in at 11:30.

</details>

## Corrections never erase

"Fixed," says Amit. "The wrong value is overwritten."

"A doctor read it at 14:00," says Dr Sarah. "What did that doctor see?"

Amit looks at the table. It shows only the right value. Now it seems that the doctor read a good number and made a bad decision.

In a normal app, you change the value and forget the old one. Here, someone may have acted on the old one. So an entry has a life:

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Final: author signs
  Final --> Amended: something is added or changed
  Final --> Corrected: there was a mistake
  Amended --> Amended: next version
  Corrected --> Corrected: next version
  Final --> EnteredInError: wrong patient or never true
  Amended --> EnteredInError
  Corrected --> EnteredInError
```

- **Amended** means that the entry changed after it was finished. **Corrected** means that it changed because of an error.
- **Entered in error** hides the entry from normal lists and from all checks. It stays in the database and in the audit.
- A signed note isn't edited. The author writes an addition with a new time.

A correction must also **travel**. If the laboratory corrects a value, the doctor who read the old one must hear about it. A corrected result that only replaces a number on a screen is a trap. The design for such messages is in [labs and imaging](#hc-labs-imaging).

In the US, patients may ask for an amendment of their record. For example, it says "smoker", and the patient stopped ten years ago. The hospital must answer within 60 days, with one possible extension of 30 days.

It may refuse, for example if the entry is right. Then the patient can add a written statement. Linda, the privacy officer, needs a workflow for this, not only a mailbox. [Privacy, consent and security](#hc-privacy) has more on these rights.

## The copy and paste problem

Clinicians copy yesterday's note and change a few words. A large US study looked at 104 million notes of one health system. Half of all the text, 50.1%, was copied from an earlier text about the same patient. In notes from 2015 it was 33%. In notes from 2020 it was 54%.

Why do good people do this? The record asks for the same facts every day, and time is short. The harm comes quietly. An example from Riverside, with invented content:

- The note of day 5 has 1,200 words. 980 of them are the same as on day 4, so 82%.
- One copied sentence says: "Scan planned for tomorrow." It's true on day 2. On day 5, tomorrow is still tomorrow.
- The night doctor reads it and thinks that the scan is still open.

A ban isn't a good answer. The authors of the study warn about simple bans too, because information can then get scattered over many places. Better ideas:

1. Show copied text in another colour to the reader, with a link to its origin.
2. Don't ask for data in a note that is already in a field. Insert it as a live link.
3. Mark sentences with "tomorrow" or "today" when they're copied.
4. Measure the length of notes, and ask teams what they really read.

This problem gets a new form with AI that writes notes. Then the question is no longer "who copied this?", but "did anybody say this?". That's the topic of [AI in care, done safely](#hc-ai).

## The data behind it

All rules above lead to one idea: store **statements with versions**, not facts. Look for ALLERGY_REVIEW in this small model. That's the box that was missing when Asha sat on the bed.

```mermaid
erDiagram
  PATIENT ||--o{ ALLERGY_REVIEW : "was asked"
  PATIENT ||--o{ ALLERGY : has
  PATIENT ||--o{ OBSERVATION : has
  OBSERVATION ||--|{ OBSERVATION_VERSION : "every version stays"
  ALLERGY_REVIEW {
    string outcome "none-known, has-entries, could-not-ask"
    datetime asked_at
    string asked_by
  }
  ALLERGY {
    string substance_code
    string code_system
    string status "active, refuted, entered-in-error"
  }
  OBSERVATION_VERSION {
    int version
    decimal value
    string unit
    string status
    datetime happened_at
    datetime recorded_at
  }
```

- The **review** is a row of its own. If there's no review, nobody asked. The database can now say it.
- The code and the code system are always stored together.
- A version is never updated. A correction is a new row.

This query answers the most important question after an incident: what was on the screen at 14:00?

```sql
SELECT observation_id, version, value, status
FROM (
  SELECT v.*,
         ROW_NUMBER() OVER (PARTITION BY observation_id ORDER BY version DESC) AS rn
  FROM   observation_version v
  WHERE  recorded_at <= '2026-12-14 14:00'
) x
WHERE rn = 1;
```

Take a result that was recorded at 13:20 as 6.9, and corrected at 15:05 to 4.6. The query for 14:00 returns 6.9, version 1. So the decision at 14:00 was reasonable for what people knew. Without versions, the record would show 4.6, and the doctor would look careless.

## Build it

Lantern Valley doesn't build an EHR. It builds the data layer next to it, for apps and reports. Azure is one option for it. Look at what happens to a code that the system doesn't know.

```mermaid
flowchart TB
  SRC["EHR, laboratory, clinics"] --> IN["Ingest service<br/>keeps the original message"]
  IN --> VAL["Check and translate<br/>units, codes, missing values"]
  VAL --> TERM["Terminology service<br/>code systems and maps with versions"]
  VAL -->|"cannot map"| WORK["Work list<br/>a person decides"]
  WORK --> TERM
  VAL --> ST["Azure SQL Database<br/>statements and versions"]
  ST --> API["Health data API"]
  API --> APPS["Apps and screens<br/>one shared component for empty"]
  ST --> AUD["Audit store<br/>who read, who changed"]
```

- The original message is kept. If a map was wrong, you can translate again.
- An unknown code never stops the message. The result is shown with its local name, and the code goes to a person.
- All screens use **one** component for empty values. So the sentence from the story can't come back in another app.

This is what the team decided, and when they would decide differently:

| Decision here | Why | When the other option is better |
|---|---|---|
| Relational tables with versions | Clear rules, simple questions about a past time | A ready FHIR server, if apps mainly read whole resources |
| Database keeps the history by itself (temporal tables) | Azure SQL records each old version automatically | It knows only the recorded time. The happened time stays your job |
| Central terminology service | One map, one owner, one version | One small app: a table in the app is enough |
| Warn, don't block, when "not asked" | In an emergency, care goes first | Before a planned procedure, a hard stop can be right |

This function is the repair for the screen. It's small, and it has tests for the dangerous cases.

```python
def allergy_line(allergies, review, reviewed_on):
    if allergies:
        return "ALLERGIES: " + ", ".join(allergies)
    if review == "none-known":
        return f"No known allergies (asked on {reviewed_on})"
    if review == "could-not-ask":
        return f"ALLERGIES UNKNOWN: could not ask on {reviewed_on}"
    return "ALLERGIES NOT REVIEWED: ask the patient"

assert allergy_line([], None, None) == "ALLERGIES NOT REVIEWED: ask the patient"
assert allergy_line([], "none-known", "2026-12-15").endswith("(asked on 2026-12-15)")
assert allergy_line(["medicine A"], "none-known", "2026-12-15") == "ALLERGIES: medicine A"
```

The last line of the function is the most important one. If the program doesn't know the state, it says "not reviewed". It never falls back to good news.

**What to log and test:**

- Log each read and each change with person, role, patient and reason. A read is an event too.
- Test each screen with an empty record, and let a nurse read aloud what it says.
- Test a corrected result from start to end: value, status, time, and a message to the reader.
- Count unmapped codes and unknown units every day. A sudden jump means that a source changed.

## A worked example

Nisha counts the 500,000 patients who were seen in the last 12 months. The old screen showed "No known allergies" for everybody without an entry in the list. This is what was behind it, and what changed in 12 weeks.

| Group | Before | After 12 weeks |
|---|---|---|
| Known allergy in the list | 118,000 | 129,000 |
| Asked, and the answer was no | 246,000 | 311,000 |
| Not asked | 97,000 | 41,000 |
| Could not ask | 9,000 | 8,000 |
| Only in free text | 30,000 | 11,000 |
| **All** | **500,000** | **500,000** |

Follow the sums:

- The old screen showed the friendly sentence to 246 + 97 + 9 + 30 = **382** thousand patients.
- For 97 + 9 + 30 = **136** thousand of them, nobody had confirmed it. That's 136 ÷ 382 = **35.6%**.
- So more than one in three of these sentences had no basis.

Nisha reads the last number aloud. John, the CIO, asks how long a new screen would take. "The new screen can wait," says Dr Sarah. "The sentence can't."

**What the team did:**

1. In week 1, they changed the text on the screen. This took one day of work and three days of tests.
2. Nurses now ask at the first contact of each visit. One question takes about 30 seconds.
3. For the 30,000 patients with something in a note, a search found the sentences. A pharmacist or a nurse checked each one with the patient. The machine never wrote an allergy into the list alone.

After 12 weeks, the unconfirmed group went from 136,000 to 41 + 8 + 11 = **60 thousand**. That means 76,000 patients were asked. At 30 seconds each, this is about 633 hours of work, spread over all wards and clinics.

And 11,000 patients now have an allergy in the list that the old screen had shown as "none". Asha is one of them.

**What they still argue about.** When is an answer too old? After one year, says Nisha. At each visit, says Robert. For now, the screen shows the date, and the reader decides. Emergency patients who can't speak stay "could not ask", and that's right. And the partner app of CarePetal showed the old sentence for two more weeks. It had its own copy of the text, and nobody had thought of it.

## What goes wrong

Most of these mistakes make a record look better than it is. That's why nobody complains about them.

| Mistake | What you see | What to do |
|---|---|---|
| Empty list shown as "none" | Calm screen, no basis | Store the review, and show its date |
| Checkbox for yes, nothing for no | Reports with far too many "no" | Three choices, nothing chosen at the start |
| Mapped code replaces the original | Old mistakes can't be repaired | Keep the original text, code, system and version |
| Unit is only in the column name | 154 kilograms for a light person | Store the unit with each value, check if it's possible |
| One date column | Charts with jumps after a downtime | Keep happened and recorded apart |
| Correction overwrites the value | Nobody can explain an old decision | New version, old one stays, readers get a message |
| Problems are never closed | A list with 60 lines that nobody reads | Review the list at fixed moments, with one owner |

## Say it in an interview

**1. "What's special about health data compared with other business data?"**

> "A health record holds statements, not facts. Somebody said something at a certain time, and it can be corrected later. So I store who, when it happened, when it was recorded, and every version. The second special thing is missing data. No allergy entry can mean that we asked, or that we forgot. These two must look different on the screen. The third is meaning. The same test has other names and other units in each laboratory, so I need codes, maps and an owner for them. And I keep the original message, because my map can be wrong too."

Put your own example here: a system where an empty field was read as "no" or "zero".

**2. "When would you use SNOMED CT, ICD-10 and LOINC?"**

> "They have different jobs. SNOMED CT describes what the clinician means in detail, so I use it for the problem list and for warnings. ICD-10 puts a case into a box for bills and statistics. LOINC names the test, and the result value is separate. I map from the detailed code to the box, but never back, because details are lost. I always store the code system and its version next to the code. In a project I start with the most common tests, not with all of them. A few hundred tests usually make most of the volume."

Put your own example here: a mapping between two systems, and what you did with the values that didn't fit.

**3. "A result was corrected after a doctor had used it. What must your system do?"**

> "First, it keeps both versions with their times. Then anybody can see what was known when the decision was made. Second, it tells the people who saw the old value, because a new number on a screen is easy to miss. Third, it marks the new version as corrected, so that charts and rules use it. If the result belonged to another patient, it's marked as entered in error in the wrong record. It disappears from normal lists, but not from the audit. I test this path from the laboratory to the doctor's screen, because it's rare, and rare paths break quietly."

Put your own example here: a correction that had to reach people who had already used the old number.

## Check your understanding

**1. The allergy table has no row for a patient. What do you know?**

<details><summary>Answer</summary>

Nothing. Maybe nobody asked. Only a stored review with the outcome "none known" tells you that somebody asked.

</details>

**2. Why is it wrong to map ICD-10 back to SNOMED CT?**

<details><summary>Answer</summary>

Many detailed terms go into one ICD box. From the box alone, you can't tell which detailed term it was. You would invent precision.

</details>

**3. A glucose result comes as 6.0 mmol/L. What is it in mg/dL?**

<details><summary>Answer</summary>

6.0 × 18 = about 108 mg/dL. The factor is only right for glucose. (Example value, not medical advice.)

</details>

**4. Which time do you use for a chart of the patient, and which for "what did we know at 14:00"?**

<details><summary>Answer</summary>

The chart uses the time when it happened, for example when the sample was taken. The question about 14:00 needs the time when each version was recorded.

</details>

**5. What does "entered in error" do with an entry?**

<details><summary>Answer</summary>

It takes the entry out of normal lists and checks, because it was never true for this patient. The entry stays in the database and in the audit.

</details>

## Key takeaways

- A record holds **statements**, with an author, a time and versions.
- "None", "unknown" and "not asked" are **different states**. Store the asking.
- SNOMED CT describes, ICD counts, LOINC names the question.
- Keep the **original** code, text and unit. Mapping loses details.
- Keep the time when it **happened** apart from the time when it was **recorded**.
- A correction adds a version and **informs the reader**. It erases nothing.

## What next?

- Next chapter: [HL7, FHIR and the interface engine](#hc-interop), where one new field stops 11 interfaces.
- To keep versions and events of data in general, see [event sourcing](#arch-event-driven/h-event-sourcing).
- A story in which the wrong person got a right result: [the neighbour's report](#lock-c04).
- An AI guard that was too strict with a doctor: [the guard that blocked the doctor](#aic-c13).

Questions for your own team:

- Where does our software turn "no data" into a friendly sentence?
- Can we show what a user saw on a screen at 14:00 last Tuesday?

## Sources

- HL7, [FHIR R4 AllergyIntolerance](https://hl7.org/fhir/R4/allergyintolerance.html): "no known allergies" as a statement with a code, and the reason for a list that nobody asked about
- HL7, [US Core AllergyIntolerance](https://www.hl7.org/fhir/us/core/StructureDefinition-us-core-allergyintolerance.html): code 716186003 with the status confirmed
- HL7, [FHIR R4 Observation](https://hl7.org/fhir/R4/observation.html): status, times and the reason for missing data
- National Library of Medicine, US, [SNOMED CT to ICD-10-CM map](https://www.nlm.nih.gov/research/umls/mapping_projects/snomedct_to_icd10cm.html): why one-to-one maps aren't always possible
- World Health Organization, [ICD-11](https://www.who.int/standards/classifications/classification-of-diseases): in effect since January 2022, 132 countries and areas at different stages in May 2024
- CDC, [ICD-10-CM files](https://www.cdc.gov/nchs/icd/comprehensive-listing-of-icd-10-cm-files.htm), 2026: the US codes for care from October 2026 to September 2027
- Steinkamp and others, JAMA Network Open, [Prevalence and Sources of Duplicate Information in the Electronic Medical Record](https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2796664), 2022: copied text in 104 million notes
- US regulation, [45 CFR 164.526](https://www.law.cornell.edu/cfr/text/45/164.526): the patient's right to ask for an amendment
- Lantern Valley, all persons, results and counts are invented for this course.
