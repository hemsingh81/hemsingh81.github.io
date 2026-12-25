---
title: Ch 7 · Privacy, consent and security
track: Health Domain
date: 2026-12-24
summary: Who may open a health record, and how you prove it later. HIPAA, GDPR and India's rules in simple words, care relationship, break-glass, audit logs, de-identification with a small sum, and ransomware from the defender's side.
---

Who opened your health record last year, and why? You probably don't know. But could your hospital tell you by tomorrow? After this page, you can design the rules, the emergency door and the log that give this answer, without stopping care. (The page explains ideas. It's not legal advice.)

## Learning objectives

After reading this page, you'll be able to:

- Explain the three main HIPAA rules in simple words, and compare them with GDPR and India's law
- Design access with roles, a care relationship and break-glass
- Say what an audit log must contain, and estimate its size
- Decide which steps follow after a wrong access
- Calculate how easy it is to find a person in "anonymous" data
- List the main defences of a hospital against ransomware

## In short

Health data is different from a credit card. You can get a new card. You can't get a new medical history. But a closed record is dangerous too, because a doctor at night must see the allergies. So the goal is not "as little access as possible". The goal is **the right access, for a reason, and always visible later**.

Three questions guide this page. Does this person have a **work reason** for this patient today? If the system isn't sure, can care **still go on**? And can we **show the patient** later who looked, when and why?

## The story

Thursday, 5 November. The phone rings in the office of Linda, the privacy officer.

"My name is Radha," says the caller. "I was at your clinic last week. Yesterday my neighbour asked me how my operation went." The voice stops for a moment. "I haven't told anybody about an operation."

Linda writes it down word by word. "Does your neighbour work for us?"

"At the front desk, I think. In another clinic."

Linda promises an answer. Then the work begins. The record system has a log. The imaging archive has a different one. The patient portal, the pharmacy, the billing and the old lab system have their own. Six logs, four kinds of user names, two time zones.

After fourteen days, Shweta from the security team has the result. "One account at the front desk opened Radha's record three times. Appointment, surgeon's note, lab results. The person had no task for this patient."

"Was it a stolen password?" asks John, the CIO.

"No. A real person, a real badge, a normal working day."

"Then why could the front desk open a surgeon's note?" asks Arjun.

Everybody looks at the table. "All staff can," says John at last. "We opened it nine years ago, after a doctor couldn't see a record in an emergency. It was safer for the patients."

"And there's more," says Shweta. "I looked at the same account for one year. Seventeen other people. Neighbours, a former teacher, a cousin."

Linda closes the folder slowly. "So I have to call eighteen people. And each of them will ask me the same question. *Why didn't you see it?*"

(Numbers of the story.)

## Words you need

Read the line *Breach* twice. It doesn't say anything about hackers.

| Word | Simple meaning |
|---|---|
| PHI | Protected health information: health data that is connected to a person, in the sense of HIPAA |
| Covered entity | A provider, health plan or clearing house that must follow HIPAA |
| Business associate | A company that works with PHI for a covered entity, for example NeemTree |
| Minimum necessary | Use and share only the data that the task needs |
| Care relationship | A recorded reason why this person works with this patient now |
| Break-glass | An emergency door: access without the usual permission, with a reason and a later review |
| Audit log | A record of who did what, to which patient's data, when and why |
| Breach | PHI was seen, used or shared in a way that the rules don't allow |
| De-identification | Removing or changing data, so that a person can't reasonably be found |
| Re-identification | Finding the person again, often with a second data source |
| Authorisation | Written permission of the patient for a special use, for example marketing |

## The rules in simple words

HIPAA is a US law from 1996 with several rules. Three of them shape your design.

- The **Privacy Rule** says who may use or share PHI, and for what. It also gives rights to patients.
- The **Security Rule** says how to protect electronic PHI. It asks for a risk analysis, and for administrative, physical and technical protection.
- The **Breach Notification Rule** says whom you must tell when something goes wrong, and how fast.

### Three things that many IT people get wrong

**"The patient must consent to everything."** No. Under HIPAA, a hospital may use PHI for **treatment, payment and operations** without asking each time. A consent box for each lab test would be wrong. Other uses, such as most marketing, need a written authorisation.

**"Minimum necessary is for everybody."** Almost. It doesn't limit what a provider shares or asks for **to treat** a patient. A surgeon may ask another hospital for the whole history. But inside your hospital, each role still gets only what its work needs. This counts above all for billing, quality reports and the front desk.

**"HIPAA protects all health data."** No. It binds covered entities and business associates. A fitness app that a person buys alone is often outside. Then other laws apply, for example state laws and the rules of the consumer agency FTC.

Some data has stricter rules on top. Examples are records of treatment for drug or alcohol use, and state rules on mental health or on young people. A portal that shows a teenager's data to the parents needs special care. Ask the privacy officer for the list **before** you design the screens.

### What changed, as of December 2026

- **Privacy Rule:** final changes were published on 19 November 2026. Patients get access to their record within 15 calendar days, not 30. One extension of up to 30 days is possible. Law firms name July 2027 as the compliance date.
- **Security Rule:** the large update from January 2025 is still a proposal. The rule of 2013 applies. Many teams already build what the proposal asks for, such as login with a second factor.

### Three laws side by side

Lantern Valley works in the US. Its partner Tulsi Clinics works in India.

"Then we take the strictest law and use it everywhere," says Rohan.

"Which one is it?" asks Linda. "Read the row *Health data*. Then read *Tell the authority*."

Rohan reads. In the first row, the EU has extra conditions, and India has no own category. In the second, India's clock is the fastest. No column wins everywhere, so the rules must be settings for each country.

| Question | HIPAA, US | GDPR, EU | DPDP Act, India |
|---|---|---|---|
| Who is bound? | Covered entities and business associates | Nearly everybody who handles personal data | Nearly everybody who handles digital personal data |
| Health data | PHI is the subject of the law | A special category with extra conditions | Personal data like other kinds, no own category in the Act |
| Basis for care | Treatment, payment, operations | A legal basis plus a health condition, not always consent | Consent, or a listed legitimate use such as a medical emergency |
| Tell the authority | Up to 60 days for 500 or more people, else a yearly list | Within 72 hours, unless a risk is unlikely | At once, with details within 72 hours |
| Tell the people | At the latest 60 days after discovery | Without delay, if the risk is high | Without delay |
| State | In force | In force | Rules from November 2025, main duties from about May 2027 |

> **Limit:** a table like this helps you to ask good questions. It can't replace a lawyer. Laws have exceptions, and hospitals also have state laws and contracts. Write "checked by" and a date next to each rule in your design.

### You are a business associate

NeemTree sees PHI when it runs or repairs the platform. So it needs a **business associate contract** before the first real record. The contract says what NeemTree may do and how it protects the data. It also says how fast NeemTree reports a problem. And NeemTree needs the same promise from its own suppliers, for example the cloud company.

Two practical points for a team outside the US:

- HIPAA itself doesn't forbid work from another country. But many hospital contracts and some public programmes do, or ask for permission. Read this before you plan the team.
- Developers rarely need real data. Use invented test data. If support needs a real record, use a time-limited session on a protected screen, with a ticket number in the log.

## Who may open this record?

A role alone is too weak. "Nurse" says what a person can do. It doesn't say **for whom**. Look for the point in this diagram where treatment is refused. There is none.

```mermaid
sequenceDiagram
  participant U as Nurse
  participant S as Record screen
  participant P as Access service
  participant R as Care relations
  participant L as Audit log
  U->>S: Open the record of a patient
  S->>P: Person, patient, purpose
  P->>R: Is there an active relation?
  alt Relation found
    R-->>P: Same ward, since 08:00
    P-->>S: Allow
  else No relation
    P-->>S: Ask for a reason
    U->>S: Emergency, patient not yet admitted
    S->>P: Break-glass with reason
    P-->>S: Allow, mark for review
  end
  P->>L: Decision, reason, time
```

- The system never says a hard "no" to treatment. It asks, allows and writes down. But without the later **review**, the door is simply open.
- A care relationship comes from facts that already exist: admission to a ward, an appointment, a referral, membership in a team.
- It also ends. A nurse who left the ward three weeks ago has no active relation.

Think of a hotel. The cleaning team has a key for the floor of today, not for all rooms forever. In a fire, the fire team may open each door, and somebody checks the door log afterwards. The comparison stops here: a hotel guest can wait ten minutes, and a patient who is bleeding can't.

### Four layers of a decision

A role answers only the first of four questions.

| Layer | Question | Example |
|---|---|---|
| Role | What kind of work do you do? | Front desk, nurse, coder, researcher |
| Relation | Why this patient, now? | On my ward, in my appointment list |
| Purpose | What are you doing with it? | Treatment, billing, quality, research |
| Sensitivity | Does this part need extra care? | Notes on mental health, staff who are patients |

For the front desk this means: name, birth date, contact, appointment and insurance. No notes, no results. That is minimum necessary on a screen.

### Break-glass must stay rare

If break-glass is used all day, it's not an emergency door. It's a normal door with extra typing. So count it. Each use needs a real reason and a review by the head of the unit or the privacy office within a few days.

> **Mini-challenge:** after go-live, one emergency department uses break-glass 60 times a day. The manager says that the staff are too curious. What do you check first?

<details><summary>Answer</summary>

Check the data behind the care relationship. Perhaps the admission message arrives 20 minutes late, or temporary staff are missing in the team list. Then honest people have no relation at the moment when they need it. Fix the source. Only after that does a high number say something about behaviour.

</details>

## After a wrong access

Under HIPAA, access without permission is **presumed to be a breach**. The hospital can show by a risk assessment that a real problem is very unlikely. This assessment looks at four points:

1. What kind of data was it, and how easy is it to know the person?
2. Who saw it?
3. Was it really seen or taken?
4. How far was the risk reduced afterwards?

There are narrow exceptions, for example an honest mistake during normal work. Curiosity isn't one of them.

For Radha and the 17 others, the timeline looks like this:

- **5 November:** Radha calls. The clock starts, because now somebody at the hospital knows, or could know.
- **4 January 2027:** the last day for the letters to all 18 people. That is 60 days. The rule also says "without unreasonable delay", so 60 days is the limit and not the plan.
- **1 March 2027:** the last day for the yearly list to the US health department, because fewer than 500 people are affected.

This happens in real hospitals. In 2023, the US health department announced a settlement with a hospital in Washington state. 23 security guards had used their logins to look at records without a work reason. 419 people were affected. The hospital agreed to pay 240,000 dollars and to follow a plan for two years, without admitting guilt.

The system knew each of these logins. **A log that nobody reads protects nobody.**

### When patient data lands in the wrong place

Real patient data may end up on a laptop, in an email or in a test system, often with a good aim. Act fast, but don't destroy the facts that you need.

If you find a client's file on a train seat, you don't burn it. You secure it, note what happened and tell the person in charge.

Do these things on the same day:

1. **Stop the spread.** No new copies, no forwarding. Cut syncing to cloud folders, as the security team directs.
2. **Tell the privacy officer and security at once.** They lead. The legal clocks may already run.
3. **Don't delete on your own.** A deletion can remove proof of who saw what. They decide when and how.
4. **List the facts:** which data, how many patients, since when, on which devices, encrypted or not, who had access.
5. **Find the copies:** backups, downloads, tickets, chat.

Then fix the cause. Why did the developer need real data? Perhaps test data didn't show the defect. Give people a safe way: made-up data, a masked set, or a controlled place where the data stays and access is logged and ends.

Thank the person who reported it. If reporting brings blame, the next case stays hidden.

The mistake people make is to say "it's deleted now, so nothing happened". You may not be able to show that, and the duty to assess it remains.


## Patient portals and family access

A **patient portal** is a website or app where patients see their own results, notes and appointments. Very soon somebody else wants to get in: a parent, a grown-up son, a carer. This is called **proxy access** (one person acting for another). It is where many privacy mistakes start.

An everyday example: you give a neighbour a key to water your plants. That doesn't give them your post, and you want the key back later.

Under HIPAA, a **personal representative** is a person whom the law allows to make health care decisions for somebody else. The hospital generally treats this person like the patient, for the records that matter.

A parent is often the representative of a child. But there are exceptions. Some young people may consent to some care alone, and then the parent may not see it. State law differs. A hospital may also refuse a representative if it fears abuse or danger.

So access is never just "parent: yes". Build it like this:

1. **One account for each person.** A shared password hides who read what.
2. **A link from proxy to patient**, with type, proof, start date and end date.
3. **A scope**, such as appointments only, or the whole record.
4. **Rules that change with age**, run every day.
5. **Holds on items** that need privacy, decided by clinical and legal staff.
6. **An easy way to end it**, and an audit entry for every view.

This table shows one story link, with values for illustration.

| Field | Example |
|---|---|
| Patient and proxy | Radha, and a relative |
| Basis | Radha's written permission |
| Scope | Appointments and bills |
| Ends | When Radha cancels, or after one year |

Think about the exports too. An email alert, a printed letter or an API can show what the portal screen hides. So the access rule belongs in one service that all of them call.

Use proxy links whenever another person really needs access. Don't invent the age rules yourself. Ask the privacy office for them, state by state.

The mistake people make is to set the link once and never look again. The child grows up, the parents separate, the carer leaves. A link without an end date or a review stays open for years.

## Consent as a digital object: India's example

"Consent is a checkbox," says John. "We have it on every form."

"And if a patient says no again in March?" asks Linda. "Who tells the hospital that got the data?"

John looks at the form. It has no box for March.

India has built something for this question. The Ayushman Bharat Digital Mission (**ABDM**) is a public network for health records. A person can have a voluntary 14-digit health account number, called **ABHA**. The records stay where they were made.

Here Tulsi Clinics asks another hospital for an older report of Shyam. Watch how many steps come before the first record moves.

```mermaid
sequenceDiagram
  participant T as Tulsi Clinics, asks
  participant C as Consent manager
  participant S as Shyam, phone app
  participant H as Other hospital, holds the record
  T->>C: Request with purpose, kind of data, dates, end date
  C->>S: Show the request
  S->>C: Approve or deny
  C-->>T: Signed consent record
  C-->>H: Signed consent record
  T->>C: Ask for the data with this consent
  C->>H: Request
  H->>H: Check the consent
  H-->>T: Encrypted records
```

- The consent says **what, for which purpose, for which time**, and until when it's valid.
- Shyam can take it back. Then the holder must stop sharing, and Tulsi Clinics must delete its copy.
- The consent manager passes the request, but it doesn't read the health data.

The idea is useful everywhere. A checkbox knows yes and no. A real consent is a record with a purpose, an end and a history. ABDM and the DPDP Act are separate things, so a connection to ABDM doesn't make you compliant with the Act.

## Data for research and tests

Researchers want data without names. Is that safe? HIPAA knows two ways to call data de-identified:

- **Safe Harbor:** remove 18 kinds of identifiers. Examples are names, phone numbers, record numbers, exact dates and small areas. A year may stay. Ages over 89 become "90 or older". The first three digits of a US zip code may stay only if more than 20,000 people live in that area. You also must not know a way to find the person.
- **Expert determination:** a specialist shows with statistics that the risk is very small, and writes it down.

A **limited data set** is something between. It keeps dates and towns, but needs a data use agreement. It's still PHI.

### Why removing the name is not enough

"We took the names out," says Rohan. "Only area, sex and date of birth are left. Thousands of people fit."

"Let's count them," says Shweta. Take an area with 400,000 people. Assume that they're spread evenly over 80 years of age.

| What you keep | People who share the same values |
|---|---|
| Area, sex, **year** of birth | 400,000 ÷ 80 ÷ 2 = **2,500** |
| Area, sex, **date** of birth | 2,500 ÷ 365 = about **7** |
| Town of 4,000, sex, date of birth | 4,000 ÷ 80 ÷ 365 ÷ 2 = **0.07** |

Not thousands, but seven. And in a small town, 0.07 means that such a combination almost always points to one single person. With a public list of names and birth dates, the "anonymous" row gets its name back.

Now add a diagnosis that 1 of 10,000 people has. In the group of 2,500, you expect 0.25 people. So even with only the year, a rare illness can point to one person.

### Small groups

A simple test is **k**: each combination must fit at least k rows. This export has 84 rows, and the rule is k = 5.

| Age band | Sex | Area | Rows | Fine with k = 5? |
|---|---|---|---|---|
| 40-49 | F | 123 | 62 | yes |
| 60-69 | F | 123 | 17 | yes |
| 70-79 | F | 123 | 4 | no |
| 80-89 | F | 123 | 1 | no |

You can join the last three bands to "60-89". Then the group has 22 rows. The data is less exact, and that is the price.

> **Limit:** k alone isn't enough. If all 22 women have the same diagnosis, I know the diagnosis of each woman in this group. I don't even need to know the row. Free text is worse: a note can say "the mayor's daughter". Never call notes de-identified only because a tool removed the names.

> **Mini-challenge:** a developer wants to copy production data to the test system and replace the names with random ones. Birth dates, visit dates and record numbers stay. Is this test data?

<details><summary>Answer</summary>

No. It's still PHI. Birth date, visit dates and record number identify people easily. The test system would need the same protection as production. It's better to use generated data. If you need real patterns, ask for a proper de-identification with a written result.

</details>

## The data behind it

The audit log is the heart of this chapter. It must answer Radha's question in minutes: *who opened my record, and why?* Here is one event, in a short form. Compare the line `careRelation` with the line `decision`.

```json
{
  "eventId": "01JC8Q4F7M",
  "time": "2026-11-03T10:14:22Z",
  "user": { "id": "u-4471", "role": "front-desk", "site": "clinic-12" },
  "patientId": "LV0093310",
  "action": "read",
  "part": "surgeon-note",
  "purpose": "treatment",
  "careRelation": "none",
  "decision": "allow",
  "rule": "legacy-all-staff",
  "device": "WS-0881",
  "sourceSystem": "record",
  "requestId": "c0a1-77"
}
```

- `part` shows what was read. "Opened the record" is too rough.
- `careRelation` and `rule` show **why** it was allowed. Here you see the old mistake: "all staff".
- There is no medical value in the event. The log itself must not become a second record.

FHIR has a resource for this, **AuditEvent**. If all six systems send this one form, the work of fourteen days becomes one query.

**How big is it?** 6,000 people work on a day, and each opens 70 records. That is 420,000 openings. Each one creates about 10 events of 1 KB:

- 420,000 × 10 × 1 KB = 4.2 GB a day
- × 365 = about 1.5 TB a year
- × 6 years = about 9.2 TB

HIPAA asks you to keep certain documents for six years, and many hospitals use the same time for audit logs. 9 TB is small for a cloud. So storage is no reason to log less.

The first two traps in this table are the same mistake. Somebody writes down a start, and nobody writes down an end.

| Record | Important fields | Trap |
|---|---|---|
| Care relation | Person, patient, source, from, to | No end date, so it grows forever |
| Role assignment | Person, role, place, from, to | Old roles stay after a job change |
| Consent or authorisation | Purpose, kind of data, end, version | Only a yes/no field |
| Break-glass use | Reason, reviewer, result | Reviewed by nobody |
| Audit event | See above | Each system uses other user names |

## Build it

The screens stay in the record system. New are the access service, one log and the review.

```mermaid
flowchart TB
  E["Record, imaging, portal,<br/>pharmacy, billing, lab"] --> A["Access service<br/>role, relation, purpose"]
  I["Entra ID<br/>person, role, second factor"] --> A
  M["Moves, appointments, teams"] --> C["Care relations"]
  C --> A
  A --> E
  E --> Q["Event Hubs<br/>audit events, one form"]
  Q --> W["Storage that can't be changed<br/>six years"]
  Q --> D["Detection<br/>openings without a relation"]
  D --> V["Review list<br/>privacy office"]
  W --> P["Report for a patient<br/>who opened my record"]
```

- Storage with a **locked** immutability policy can't be changed or deleted during its time, not even by an administrator. Azure Blob Storage has such a function.
- The people who run the platform can't delete the log. The people who read the log can't change the access rules.
- If the log service is down, treatment goes on. Events wait in a local queue, and an alarm tells operations.

### Decisions, and when the other option is better

"I've never built a door that opens when you give it a reason," says Shweta. The first row explains why this one does.

| Decision | Why here | The other option is better when |
|---|---|---|
| Ask for a reason, don't block | A blocked doctor can harm a patient | Research, billing, marketing. There a clear "no" is right |
| Relation from admission and appointments | The facts already exist | Small clinic with ten people. Role plus a monthly log review is enough |
| One central log | One question, one answer | Never leave it out. But systems keep their local logs as evidence too |
| Review by people | A rule can't see a real reason | Clear cases can go directly to a manager, for example own family |

This is the core of the access service. It's a pure function, so you can test it without a hospital.

```csharp
public record AccessRequest(string UserId, string PatientId, string Purpose,
    bool HasCareRelation, bool HasWorkTask, string? BreakGlassReason);
public record Decision(string Result, string Why, bool Review);

public static class Policy
{
    public static Decision Decide(AccessRequest r) => r switch
    {
        { Purpose: "treatment", HasCareRelation: true }
            => new("allow", "care relation is active", false),
        { Purpose: "billing" or "quality", HasWorkTask: true }
            => new("allow-limited", "open work task for this patient", false),
        { Purpose: "treatment", BreakGlassReason.Length: >= 10 }
            => new("allow", "break-glass: " + r.BreakGlassReason, true),
        { Purpose: "treatment" }
            => new("ask-reason", "no care relation found", false),
        _   => new("deny", "no work reason for this purpose", false)
    };
}
```

In the real service, the role is checked before this function. A front desk role can't use the purpose "treatment" at all.

This query finds the pattern of our story: an opening without a relation, plus a private link between two people.

```sql
SELECT o.user_id, o.patient_id, o.opened_at, l.link_type
FROM record_open o
JOIN person_link l            -- same street, same family name, same team
  ON l.user_id = o.user_id AND l.patient_id = o.patient_id
LEFT JOIN care_relation c
  ON c.user_id = o.user_id AND c.patient_id = o.patient_id
 AND o.opened_at >= c.valid_from
 AND (c.valid_to IS NULL OR o.opened_at <= c.valid_to)
WHERE c.user_id IS NULL
ORDER BY o.opened_at;
```

If two links fit, for example street and family name, the opening is listed twice. So count openings, not lines.

Be careful with `person_link`. It uses private data of employees. Agree on it with the staff department, staff representatives and lawyers, and tell the staff that it exists. Openness prevents more than secrecy.

### Ransomware, from the defender's side

**Ransomware** means that criminals lock your systems and ask for money. For a hospital this is a safety problem, because the record is gone for days or weeks.

"We have backups," says John.

"What did you restore last?" asks Shweta.

"A file. In spring."

"One file," says Shweta. "And often they steal the data before they lock it. Which backup helps then?"

US guidance treats locked PHI as a presumed breach too, unless the risk assessment shows something else.

- **Make entry hard:** a second factor for all remote access, quick updates for systems on the internet, no shared admin accounts.
- **Limit the spread:** separate networks for medical devices, offices and servers. Old devices get their own zone.
- **Keep copies that can't be changed:** backups in a separate account, with another login. Test the restore of a **whole** system, not of John's one file.
- **See it early:** alarms for mass reads, mass exports and disabled protection.
- **Practise without IT:** paper forms, a read-only copy, a list of what comes back first. This is the subject of [going live and downtime](#hc-golive).

And Shweta's last question? No backup brings stolen data back. So a limit on what one account can read is also a ransomware defence.

## A worked example

**Step 1 · The first evening.** Linda and Shweta block the account for all records outside its clinic. They save the six logs, so that nothing is deleted. The manager and the staff department take over the talk with the employee. IT doesn't judge people.

**Step 2 · The assessment.** Sensitive data, really seen, and told to others. The risk isn't low. So it's a breach for 18 people. The letters go out on 24 November, day 19.

**Step 3 · Remove the old rule.** The team looks at who used the right "all staff". The front desk of all 38 clinics gets a new screen with five fields. It takes three weeks. No clinic loses a function that it needs.

**Step 4 · Care relations.** The access service starts in one hospital. In the first month there are 1,900 break-glass uses. Shweta wants to write to all users. Nisha looks at the data first and finds the reason: moves between wards arrive only each hour. David changes this to immediate messages. In the third month there are 240 uses. The reviewers need about 5 minutes each, so 20 hours a month.

**Step 5 · Detection.** Now the numbers for all openings:

- 420,000 openings a day, 0.5% without a relation: **2,100**. Nobody can review 2,100 a day.
- With a second sign, such as the same street or family name: **36 a day**.
- 36 × 10 minutes = 6 hours of work a day for the privacy office.
- In one month: 1,080 checked cases, 18 confirmed. That is 1.7%.

Is 1.7% bad? The other 98% had a harmless reason, for example a call for a colleague. So the first step is always a neutral question to the manager. It's never an accusation.

**Step 6 · The answer for patients.** Lisa, the patient representative, now gets a report in ten minutes. It shows names of units, dates and purpose. Before, it took fourteen days.

**Linda's list.** Three points are on it. The old lab system can't send audit events, so it's checked by hand. Two of the 18 people had asked for no letters to their home, because the family would see them. HIPAA asks for a written notice, and a phone call alone isn't enough. So Linda uses the other address that they gave. And the detection finds only links that it knows. A person who looks up a new friend stays invisible, until somebody asks.

## What goes wrong

The first two rows look like opposites. Both end with an access that nobody can explain.

| Mistake | What you see | What to do |
|---|---|---|
| "All staff may read all" | Easy work, and nobody can explain an access | Role plus care relationship |
| A hard block in treatment | Shared logins and paper copies | Ask, allow, review |
| Break-glass is never reviewed | It becomes the normal way | Count it, review it, fix the cause |
| Logs exist, but nobody looks | A patient finds the problem first | Daily list with few, good cases |
| The log contains medical values | A second record without protection | Log the part and the action, not the content |
| Real data in test systems | Weak protection for real people | Generated data, or a proper de-identification |
| "We removed the names, so it's anonymous" | A person is found with a birth date and a town | Calculate group sizes, ask an expert |
| No contract with a new supplier | PHI goes out before the paper is signed | Contract first, technical access second |

## Say it in an interview

**1. "How would you design access to patient records?"**

> "I combine three things: role, care relationship and purpose. The role says what kind of data somebody needs. The relationship says why this patient, now. I take it from facts that exist already, such as admissions, appointments and teams. For treatment, I never use a hard no. If there's no relation, the system asks for a reason, opens the record and marks it for review. For other purposes, such as billing or research, a clear no is fine. And I measure break-glass. If it's used too often, my data about relations is late or wrong, and I fix that first."

Put your own example here: a permission model that was too open or too strict, and what people did because of it.

**2. "What must be in an audit log for health data?"**

> "It must answer the patient's question: who looked at my data, when, and why? So I need the person, the role, the patient, the action, the part of the record, the time, the purpose, and the rule that allowed it. All systems must send the same form, with the same user identity. I keep medical values out of it. Nobody may change it, not even an administrator, so I use storage with an immutability policy. The size is rarely a problem. The harder part is that somebody looks at it each day. So I build a short list of good cases, not a huge dashboard."

Put your own example here: an investigation where the log had the answer, or where one field was missing.

**3. "The researchers say that the data is anonymous. What do you ask?"**

> "I ask which fields are left, and how many people share the same combination. Birth date, sex and a small town are often enough to find one person, even without a name. Then I ask who gets the data and what else they have, because a second source can bring the name back. Under HIPAA there are two accepted ways: remove the 18 identifiers, or let an expert show that the risk is very small. I'm careful with free text and rare illnesses. If we can't be sure, we treat it as personal data and keep the protection."

Put your own example here: a data export where you asked for fewer or less exact fields.

## Check your understanding

**1. A nurse from another ward opens a record for treatment. There is no care relationship. What should the system do?**

<details><summary>Answer</summary>

Ask for a reason, allow the access, write it down and mark it for review. A hard block could delay care. If this happens often, check if the data about wards and teams is late.

</details>

**2. Does HIPAA need the patient's consent for each blood test that the hospital does?**

<details><summary>Answer</summary>

No. Treatment, payment and operations are allowed without a separate permission each time. Other uses, for example most marketing, need a written authorisation.

</details>

**3. A town has 4,000 people. Why is sex plus date of birth a risk there?**

<details><summary>Answer</summary>

4,000 ÷ 80 years ÷ 365 days ÷ 2 = 0.07 people for each combination. So a row almost always belongs to one single person. A public list can bring the name back.

</details>

**4. Why does one list with 36 cases a day help more than one with 2,100?**

<details><summary>Answer</summary>

People can really look at 36 cases, in about six hours. With 2,100, nobody looks at any of them carefully. A second sign, such as the same street, makes the list short and better.

</details>

**5. Criminals locked the servers, and the restore from backup worked. Is everything fine?**

<details><summary>Answer</summary>

No. The data may have been stolen before it was locked. You need an investigation, a risk assessment, and probably letters to the patients. Backups help with availability, not with confidentiality.

</details>

## Key takeaways

- Most wrong access uses a **valid login**. So ask for a work reason, not only for a password.
- For treatment: **ask, allow, log, review**. For other purposes, a clear no is fine.
- An audit log needs the **why**: relation, purpose and rule. And a person who reads the list.
- Under HIPAA, wrong access is presumed to be a breach. **60 days** is the limit, not the plan.
- Without a name isn't anonymous. Calculate how many people share the same values.
- Backups don't undo a theft. Limit how much one account can read.

## What next?

Next: [money, coding and claims](#hc-claims), where the same data travels to the insurer.

Go deeper on this site:

- [The neighbour's report](#lock-c04): the same kind of problem, seen from the software side
- [Entra ID and authorisation models](#sec-entra-authz): roles, groups and rules in detail
- [The morning every file had the same ending](#lock-c11): a ransomware case for defenders

Questions for your own team:

- If a customer asks today who saw their data, how many days do we need?
- Which "temporary" right for everybody still exists?

## Sources

- US regulation, [45 CFR 164.514](https://www.law.cornell.edu/cfr/text/45/164.514): minimum necessary, de-identification, limited data set
- US regulation, [45 CFR 164.402](https://www.law.cornell.edu/cfr/text/45/164.402), [164.404](https://www.law.cornell.edu/cfr/text/45/164.404) and [164.408](https://www.law.cornell.edu/cfr/text/45/164.408): breach, four factors, 60 days, yearly list
- US regulation, [45 CFR 164.502](https://www.law.cornell.edu/cfr/text/45/164.502), paragraph (g), read on 25 December 2026: personal representatives, minors and the abuse exception
- US regulation, [45 CFR 164.506](https://www.law.cornell.edu/cfr/text/45/164.506): treatment, payment and operations
- Morgan Lewis, [Privacy Rule changes](https://www.morganlewis.com/pubs/2026/11/hhs-finalizes-hipaa-privacy-rule-changes-to-promote-patient-access-and-care-coordination), November 2026: access within 15 days, compliance in July 2027
- Policy and Compliance, [Security Rule update status](https://policyandcompliance.com/articles/hipaa-security-rule-update-status/), 2026: still a proposal
- US Department of Health and Human Services, [settlement on snooping by security guards](https://www.hhs.gov/about/news/2023/06/15/snooping-medical-records-by-hospital-security-guards-leads-240-000-hipaa-settlement.html), June 2023, and HIPAA Journal, [report on the same case](https://www.hipaajournal.com/washington-hospital-security-guard-snooping-240000-hipaa-penalty/)
- Arnall Golden Gregory, [US guidance on ransomware](https://www.agg.com/news-insights/publications/ocr-issues-new-guidance-on-ransomware-and-hipaa-07-19-2016/), 2016: a presumed breach, unless a risk assessment shows a low probability
- EU, [GDPR Article 9](https://gdpr-info.eu/art-9-gdpr/) and [Article 33](https://gdpr-info.eu/art-33-gdpr/): health data, 72 hours
- Government of India, [DPDP Rules 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), and [Rule 7 on breaches](https://www.dpdpa.com/dpdparules/rule7.html)
- Government of India, [ABHA background](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jul/doc202676912801.pdf), 2026: 14 digits, no central store, consent that can be taken back
- ABDM guides for developers, unofficial copy: [consents](https://kiranma72.github.io/abdm-docs/3-milestone2/understanding-consents) and [the way of the data](https://kiranma72.github.io/abdm-docs/3-milestone2/request-health-records/index.html). Check the current official version before you build
- All hospital numbers and people are part of the story.
