---
title: Ch 1 · Who is who in health care
track: Health Domain
date: 2026-12-24
summary: Patients, providers, payers, regulators and suppliers, and how money and work flow between them. Arjun looks for the customer of a hospital app and finds five of them.
---

Think of your last visit to a doctor, and count on your fingers. Who booked it? Who decided what to do? Who paid, and who read the letter afterwards? Most people start with two and need more fingers in the end. After this page, you can tell all these people apart, follow the money between them, and give each one the right place in your design.

## Learning objectives

After reading this page, you'll be able to:

- Name the five sides of health care and say what each one wants
- Tell the patient, the policy holder, the guarantor and the user of an app apart
- Follow the money of one scan, with a small sum
- Compare how the US, the UK and India pay for care, in a fair way
- Explain fee for service and value-based care, and what each one rewards
- Build a role model that sends health information to the right person

## In short

In a shop, one person chooses, pays, receives and complains. In health care, these are often **four or five different people or companies**. A patient receives the care. A doctor chooses it. A payer pays for most of it. An employer or the state gives the money to the payer. A family member books the visit on the phone.

So a system with one table called `customer` will send something private to the wrong person. The repair is a simple model: **one person, many roles, each role with a start and an end**. The second lesson is about time. Doctors and nurses work in short, broken minutes. Software that costs them time will be avoided, even if the managers bought it.

## The story

Arjun is proud of the drawing. It's the first week at Lantern Valley Health. The app will let people book scans, and it has one clean box in the middle: **Customer**.

Dr Sarah, the chief medical information officer, looks at it for a while. Dr Sarah is a doctor and also speaks for the clinical staff in IT questions. "Nice. Who is the customer?"

"The patient," says Arjun.

"Let's take a test case. Geeta needs a scan of the knee. Who booked it?"

Rohan reads from the screen. "Raju. The son. It's Raju's account."

"Who decided that Geeta needs it?"

"The doctor at the clinic."

"Who pays?"

"Beacon Plan. The insurer." Rohan scrolls. "But the policy belongs to Shyam, the husband. It comes from Shyam's employer."

"And who bought this app?"

"You did," says Arjun slowly. "The hospital."

"So we have five customers," says Dr Sarah. "Now press the button. Tell the customer that the result is ready."

Rohan presses it. The test message goes out. It says: *The result of the knee scan is ready. Open it here.* It arrives in one test mailbox.

"Whose mailbox is that?" asks Dr Sarah.

Rohan checks it twice. "Shyam's. The email address came with the insurance data."

The data is invented, so no real person is affected. But Divya, who leads the product at NeemTree, writes down one sentence: "We tell the husband before we tell the patient."

"In many families that's fine," says Dr Sarah. "In some families it's the one thing that must never happen. Your drawing can't see the difference."

Arjun picks up the pen again, and looks at the box in the middle. (Numbers of the story.)

## Words you need

Look for *subscriber* and *guarantor* first. No shop needs these two words, and no hospital works without them.

| Word | Simple meaning |
|---|---|
| Patient | The person who receives care |
| Provider | A person or an organisation that gives care: a doctor, a nurse, a clinic, a hospital |
| Payer | The one who pays the provider: an insurer or a public programme |
| Member | A person who is covered by a health plan |
| Subscriber | The person who holds the policy. Family members are covered through this person |
| Guarantor | The person who must pay what the payer doesn't pay |
| Referral | One provider sends a patient to another provider |
| Encounter | One contact between a patient and a provider: a visit, a call or a hospital stay |
| Inpatient | A patient who is formally admitted, usually for one night or more |
| Outpatient | A patient who comes for a visit and goes home |
| Allowed amount | The highest price that a plan accepts for a service, by contract |
| Deductible | The part that a member pays first each year, before the plan pays |
| Coinsurance | The percentage that a member pays after the deductible |
| Capitation | A fixed payment for each member for a period, for an agreed set of care |

## Five sides around one patient

Five groups take part in almost every health care process. Read the last column first. In meetings, people say what they want, but they argue because of what they fear.

| Side | Who it is | Wants | Fears |
|---|---|---|---|
| Patient and family | Patient, parent, carer, legal representative | To get well, to understand, to pay a fair amount | Being forgotten between two places |
| Provider | Clinic, hospital, doctor, nurse, laboratory, pharmacy | Good care, a safe day, money to stay open | A mistake that hurts a patient, lost time |
| Payer | Private insurer, public programme, sometimes the employer | The right care at a cost that can be planned | Unneeded or false claims |
| Regulator | Public offices that make and check rules | Safety, fairness, privacy | Harm that nobody saw |
| Supplier | Makers of medicines, devices and software | To sell and to stay approved | A recall or a wrong use |

Now follow the money in the US. It starts at the top, a long way from the patient.

```mermaid
flowchart TB
  E["Employer or public programme<br/>gives the money"] -->|"premium or tax"| P["Payer<br/>Beacon Plan, Medicare, Medicaid"]
  P -->|"pays claims"| V["Provider<br/>Lantern Valley Health"]
  V -->|"sends claims"| P
  V -->|"care"| T["Patient"]
  T -->|"own share"| V
  R["Regulators<br/>rules and checks"] -.-> V
  R -.-> P
  S["Suppliers<br/>medicines, devices, software"] --> V
```

- The patient receives the care, but most of the money takes another way. So the patient often can't tell you what a visit costs.
- The provider and the payer have a contract. It fixes the prices, and it often says which services need permission first. If a booking skips this step, the money may never come.
- In the US, some regulators are also payers. The office for Medicare and Medicaid (CMS) pays for care and writes rules.

Rohan looks at the arrows for a while. "It's like a school. The child learns, the parents choose, the state or the parents pay, and an office checks the quality. Nobody builds one record called 'customer' for all of them."

"Good, up to one point," says Dr Sarah. "A school year can be planned. We must also take the person who arrives at three in the morning, awake or not, with or without papers."

"Without papers?" Rohan looks at the new registration form. "The insurance number is a required field."

"I know," says Dr Sarah. "We'll come back to that form."

### The words that surprise IT people

Rohan has made a first report about one small clinic. "13 providers," Rohan reads. "That's a lot of doctors for three rooms."

"Twelve," says Dr Sarah. "Number 13 is the clinic itself."

- **Provider** can be one doctor or the whole hospital. Always ask: person or organisation?
- **The payer isn't always the one who carries the risk.** Many large US employers pay the claims from their own money. The insurer then only runs the administration.
- **The policy holder may see the bill.** Payers send an explanation of benefits, a letter about what was paid. It often goes to the subscriber. For example, an adult daughter visits a clinic, and the letter with its name lies on her parents' kitchen table.

> **Mini-challenge:** a girl of 15 visits a clinic. The mother holds the insurance. The father, who lives in another house, pays the rest of the bill. An aunt brings the girl to the visit. Name the patient, the subscriber and the guarantor. Who may read the notes?

<details><summary>Answer</summary>

The girl is the patient, the mother is the subscriber, and the father is the guarantor. The aunt is a contact for this visit.

Who may read the notes can't be answered from these roles. In the US, parents often may see the record of a child, but the law of the state can protect some visits of teenagers. So the right to read is its own piece of data, with a rule behind it. It never follows from "who pays".

</details>

## Levels of care

A patient moves between levels of care, and at each border information can get lost. Ask at each line of the table: who tells the next one?

| Level | What happens there | Example at Lantern Valley |
|---|---|---|
| Primary care | First contact, long-term conditions, prevention | Most of the 38 clinics |
| Secondary care | Specialists, usually after a referral | Scans, planned operations |
| Tertiary care | Very special care for few patients | Some units at Riverside |
| Emergency care | Open all hours, the order is by urgency | Emergency department at Riverside, 210 visits a day |
| Care after the hospital | Rehabilitation, nursing at home | Partner organisations |
| Long-term care | Help for months or years | Nursing homes outside the group |

Two rules help you with designs:

1. **Care is planned or unplanned.** Planned care is a calendar problem. Unplanned care is a queue problem, and the queue is sorted by urgency, not by arrival.
2. **The risk is highest at the borders.** For example, a patient goes home on Friday with a new list of medicines. The clinic gets it a week later. Until then, everybody there works with the old list.

Now back to Rohan's form. "May it at least ask for the insurance number first?" asks Rohan.

"It may ask. It may never make a patient wait for the answer," says Dr Sarah. "In the US, that's the law for hospitals with an emergency department that take part in Medicare. We must examine a person who asks for help, and we must stabilise an emergency. Insurance and the ability to pay don't matter."

Rohan deletes the little red star next to the field, and adds a choice: *not known yet*. A registration screen must never block or delay the care.

## How the money flows

Take Geeta's scan. The hospital has a list price, but the payer has a contract. This is the sum in story credits:

1. The hospital charges **1,000**. This is the list price.
2. Beacon Plan allows **620** by contract. The other 380 are written off. In this contract, nobody may ask Geeta for them.
3. Geeta still has **150** of the yearly deductible to pay.
4. The rest is 620 − 150 = 470. Geeta pays a coinsurance of 20% of it: **94**.
5. So Geeta pays 150 + 94 = **244**. Beacon Plan pays 620 − 244 = **376**.

Check it: 244 + 376 + 380 = 1,000. "And who lost the 380?" asks Rohan. "Nobody ever had them," says Mary, the head of billing. "But if you don't store them, no report on money will ever be right." The way of the claim is a chapter of its own: [coding, claims and denials](#hc-claims).

### Three countries, side by side

No country has a perfect system. Each one chose who carries the risk. If you have only one minute, read the last line: it says what you'd have to build. The table is short, so it can't show every exception.

| | US | UK | India |
|---|---|---|---|
| Main idea | Many payers: employers, private plans, public programmes | Tax-funded public health service for the people who live there | A mix: public hospitals, public cover for poorer families, a large private sector |
| Who pays most | In 2025: private insurance about 31%, Medicare 21%, Medicaid with the children's programme 19% | In 2025: government about 81% (provisional) | In 2021-22: government about 48% |
| Paid directly by people | About 10% | About 14% | About 39% |
| First contact | Primary care, or directly a specialist, depending on the plan | Family doctor, who refers to the hospital | Often a private clinic or a public hospital, the patient chooses |
| What it does well | Fast access to new treatment for insured people | No bill for most care | Many low-cost clinics, a strong digital start |
| Where it hurts | Complex bills, gaps in cover | Waiting lists | Cost for families, big differences between places |
| What software must do | Eligibility, prior permission, claims, denials | Referrals, waiting lists, one patient number | Cash, insurance and public cover at one desk, many languages |

The yearly numbers count things in slightly different ways. Use them to see the pattern, not to make a ranking.

Arjun learns the last column on a video call with **Tulsi Clinics** in Rajasthan, Lantern Valley's partner in India. Usha works at the front desk there and tries the new form.

"My first patient today paid in cash," says Usha. "Where do I click?"

Arjun looks for the place. There isn't one. The form wants the number of a plan.

"The second had private insurance, that works. The third needs a hospital stay and has an Ayushman card." This public cover, PM-JAY, pays for hospital care without cash, up to 5 lakh rupees for a family and year. So a form built only for US claims failed with patient number one.

### Paid for work, or paid for results

There are two basic ways to pay a provider.

- **Fee for service:** each visit, test and operation is paid. More work brings more money, needed or not. For example, three short visits can pay better than one good long one.
- **Value-based care:** a part of the money depends on results and total cost. A provider group keeps a share of the saving, if the quality is good. With capitation, it gets a fixed sum for each member.

"So everybody wants value-based care," says Divya. "It's clearly better."

"Then look at our heart programme," says Mary. "Nurses call patients with a long-term heart condition every week. That avoids 40 hospital stays a year."

"But that's wonderful!"

"It is. Now read the first line." (Story numbers, in credits.)

| | Credits |
|---|---|
| The hospital loses payment: 40 stays × 900 | −36,000 |
| It also saves the direct cost: 40 stays × 500 | +20,000 |
| Cost of the programme | −10,000 |
| **Result with fee for service** | **−26,000** |
| Share of the payer's saving: 50% of 36,000 | +18,000 |
| **Result with a value-based contract** | **−8,000** |
| The free beds are used by waiting patients: 40 × 400 | +16,000 |
| **Result with contract and full beds** | **+8,000** |

- With fee for service, a hospital loses money when it keeps people healthy.
- A shared saving helps, but here it still leaves a hole of 8,000.
- The programme pays for itself only if other patients need the beds.

This is why your client may say "yes" to a good idea and still not buy it. Value-based care needs other data too: lists of members, risk scores and quality measures. You'll find them in [quality and population health](#hc-analytics).

> **Limit:** the table shows one programme in one year. It leaves out the most important result: 40 times, a person didn't need a hospital bed. A good business case shows both, the health result and the money, and never hides one behind the other.

## A day on the ward

Emma is head nurse on a ward at Riverside with 28 beds. Shifts last 12 hours. Today Rohan may follow the team for a normal morning, with paper, a pen and one task: make a mark each time that one nurse signs in.

- **06:45** Handover. The night team tells the day team what changed. This takes 15 to 30 minutes, with a printed list and a pen. "Why paper?" asks Rohan. "Paper never asks for my password," says Emma.
- **07:15** First round: signs such as pulse and blood pressure, medicines, pain, washing. At 08:00, Rohan has ten marks.
- **08:30** Doctors' round. Decisions fall fast. Orders are entered at the bed or at a computer in the corridor. Two doctors wait for the same computer.
- **10:00** Results arrive. Some patients can go home, so letters, medicines and transport must be ready. One patient sits on the bed in a winter coat. Only the letter is missing.
- **11:30** The first new patients arrive from the emergency department. The beds aren't free yet. The winter coat is still there.
- **All day** phones, call bells, families, and a system that asks for the password.

At noon, Rohan sits down for the first time and counts 27 marks. "When does your team have time to learn a new system?"

"When do we have time for lunch?" asks Emma.

Behind this morning stand nine systems. Look at the right column: almost every one has other people in it, and Emma's team waits for most of them.

| System | What it does | Main users |
|---|---|---|
| EHR (electronic health record) | The patient's record, orders, notes, medicines list | Doctors, nurses |
| Registration and scheduling | Who is here, where, when | Front desk, bed managers |
| Laboratory system | Samples, analysers, results | Laboratory staff |
| Radiology system and image archive (PACS) | Appointments for scans, reports, images | Radiology staff |
| Pharmacy system | Checks, stock, preparing medicines | Pharmacists |
| Billing and claims | Codes, bills, payments | Mary's billing team |
| Interface engine | Moves messages between all of them | David's integration team |
| Portal and apps | Booking, results, messages for patients | Patients, families |
| Data warehouse | Reports, quality, planning | Managers, researchers |

In many US hospitals, one vendor delivers a large part of this list. At Lantern Valley, 64 interfaces still connect the EHR with everything else. [Chapter 4](#hc-interop) is about them.

### Why good software fails here

Most failed projects had working code. They failed for other reasons:

- **Seconds become hours.** A nurse on Emma's ward logs in 60 times a shift. At 25 seconds each, that's 25 minutes. With a badge it takes 5 seconds, so 5 minutes. With 300 nurses on duty, the difference is 100 hours of nursing time on every shift.
- **The buyer never used it.** Nobody watched a night shift before the contract.
- **Work moves to the wrong person.** A new form saves the billing team an hour. It costs each doctor four minutes for each patient.
- **There's no quiet time.** A hospital has no weekend window. "We update on Sunday night" means that somebody treats patients without a system.

So the first task of an architect is simple. Do what Rohan did, but for a full shift: stand on a ward, ask, and count. The [UI and UX review](#dl-ux-review) shows the method.

> **Mini-challenge:** a new screen asks three more questions at each admission. It takes 40 seconds. Riverside has 90 admissions a day. How much time is that in a year? What do you ask before you agree?

<details><summary>Answer</summary>

90 × 40 seconds = 3,600 seconds, so one hour a day and about 365 hours a year.

Ask who uses the answers, and what they decide with them. Ask if the data is already somewhere else. If a question has no reader, leave it out. If it prevents harm, one hour a day is a good price.

</details>

## Which doctor is it? The list of clinicians

You have a master index for patients. You also need one for the people who give care. An order, a result and a claim each name a clinician. If the name points to the wrong person, a result reaches nobody or a claim is refused.

An everyday example: a taxi company keeps one card for each driver. It shows the licence, which cars they may drive and until when.

Four ideas sound the same but aren't:

| Idea | The question it answers |
|---|---|
| Identifier | Who is this? In the US, the NPI (National Provider Identifier), ten digits |
| Licence | May this person practise in this state? |
| Privileges | What may they do in **this** hospital? |
| Payer enrolment | Will this insurer pay for their work? |

An NPI is only a number. It carries no information about the person, and it isn't a licence. People get one, and organisations get their own. **Credentialing** is the work of checking a clinician's training, licence and history before they may practise here. It's repeated later.

The data usually flows like this:

1. Staff collect documents and check them with the original sources.
2. A committee approves privileges, with an end date.
3. A provider master sends the person to the record system, the on-call list and billing.
4. A job warns before something expires.
5. When somebody leaves, results and messages get a new owner.

For illustration, take one new doctor at a Lantern Valley clinic. The doctor starts on 1 March, but one insurer finishes enrolment on 1 May. For two months, claims to that insurer may be refused or held. Software can't shorten the insurer's work. It can start the task in December and show what is missing.

Store every role with start and end dates, and never delete a person. An old note must still show who wrote it. Keep licences and identity papers where few people can read them.

The mistake people make is to use the login name as the doctor's identity. The same person then exists three times, with three spellings. One provider master, with a map to each system's local code, avoids that.

## The data behind it

Arjun's first drawing stored roles as if they were persons. These nine things must stay apart. The right column names the matching FHIR resource. FHIR is the common web standard for health data, and [Chapter 4](#hc-interop) explains it.

| Thing | What it answers | In FHIR |
|---|---|---|
| Person as patient | Who receives care? | `Patient` |
| Related person | Who is the mother, son or carer? | `RelatedPerson` |
| Clinician | Which human being gave care? | `Practitioner` |
| Clinician in a job | In which role, at which place? | `PractitionerRole` |
| Organisation | Which hospital, clinic or payer? | `Organization` |
| Coverage | Which plan covers whom, through which subscriber? | `Coverage` |
| Account | Who pays the rest of the bill? | `Account` with a guarantor |
| Encounter | Which visit or stay? | `Encounter` |
| Permission | Who may see or do what, from when to when? | `Consent`, or your own access rules |

Four rules keep this model healthy:

1. **A role has a start and an end.** Raju may help Geeta today. Next year it may be someone else.
2. **One human being can hold many roles.** A nurse at Riverside is also a patient at Riverside. The two views must never mix.
3. **Contact data belongs to a person and has a source.** An address from the insurance file isn't an address that the patient gave you.
4. **"May pay" and "may see" are two different rights.** Never derive one from the other. For example, Shyam pays, and Raju may read.

A representative is a person who may act or read for the patient. This right has one way in and two ways out. Many systems build only the way in.

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Active: proof checked
  Requested --> Refused: no proof or patient says no
  Active --> Suspended: question or conflict
  Suspended --> Active: checked again
  Active --> Ended: end date, age limit or patient's wish
  Suspended --> Ended: right is gone
  Refused --> [*]
  Ended --> [*]
```

- An ended right is never deleted. Somebody may ask later why Raju could read a result in March.
- "Suspended" lets staff stop access fast in a family conflict, without a decision about who is right.
- Children grow up. On a certain birthday, the parents' access must change. The rule depends on the place, so keep it as data.

## Build it

The app needs one place that knows persons and roles, and one place that decides who gets a message. The services can run on Azure or somewhere else. Look at what the notification service must do before it sends anything.

```mermaid
flowchart TB
  EHR["EHR<br/>patients, visits, orders"] --> FH["Health data API<br/>FHIR resources"]
  PAY["Payer data<br/>coverage and subscriber"] --> FH
  FH --> RO["Role service, .NET<br/>persons, roles, dates"]
  DESK["Front desk<br/>checks proof of right"] --> RO
  APP["Patient app"] --> GW["API gateway<br/>sign-in and limits"]
  GW --> RO
  EV["Event: result released"] --> NO["Notification service<br/>asks who may know"]
  NO --> RO
  NO --> MSG["Message without health content<br/>please sign in"]
  RO --> AU["Audit log<br/>who, why, which rule"]
```

- The EHR stays the master for patients. The role service stores only what the EHR can't say.
- The notification service never picks an address itself. It asks the role service.
- The message contains no health information. It only says that something new is there.

Each of these decisions can be right the other way round. The last column says when.

| Decision here | Why | When the other option is better |
|---|---|---|
| Own role service | The EHR's proxy access didn't cover the new app | If all apps are from the EHR vendor, use its proxy function |
| Message without content | Mailboxes are shared in families | A reminder with time and place is fine, if the patient chose it |
| Fail closed: no clear right, no message | A wrong message can't be called back | For urgent clinical news a human being calls, never only an app |
| Separate sign-in for each person | The log shows who really read it | For care at home, a shared tablet with short sessions can be needed |

This query answers "who may get the notice for this booking". It uses neither the booker nor the subscriber.

```sql
SELECT b.id, r.person_id AS send_result_notice_to
FROM   booking b
JOIN   notice_right r ON r.patient_id = b.patient_id
WHERE  b.id = 5012                      -- Geeta's booking
  AND  r.status = 'active'              -- not requested, suspended or ended
  AND  r.valid_from <= DATE('2026-12-24')
  AND (r.valid_to IS NULL OR r.valid_to > DATE('2026-12-24'));
```

- It returns two rows: Geeta, and Raju, who has a right since March.
- Shyam isn't in the result. Shyam pays for the policy, and that gives no right to read.

This small function splits a bill as in Geeta's case. It's a good first test for your data model, because the three parts must always add up to the charge.

```python
def who_pays(charge, allowed, deductible_left, coinsurance):
    """Split one bill. All amounts in story credits."""
    deductible = min(allowed, deductible_left)
    share = (allowed - deductible) * coinsurance
    patient = deductible + share
    return {"patient": patient, "plan": allowed - patient, "written_off": charge - allowed}

print(who_pays(1000, 620, 150, 0.20))
# {'patient': 244.0, 'plan': 376.0, 'written_off': 380}
```

Real plans have more rules, such as a yearly maximum. In production, use a decimal type for money.

**What to log and test:**

- Log each message with the role, the rule and its version, not with the health content.
- Test with families, not with single persons: a child with two homes, a married couple with one mailbox, a nurse who is also a patient.
- Test the end of a right. The day after the end date, the access must be gone.
- Count the messages that couldn't be sent, and give the list to a person each morning.

## A worked example

Arjun's team doesn't argue about opinions. They take 1,000 invented bookings that have the same mix as the real ones, and they count.

| Who booked? | Bookings |
|---|---|
| The patient | 640 |
| A family member | 210 |
| Clinic staff | 150 |
| **All** | **1,000** |

In 380 of the 1,000 bookings, the subscriber isn't the patient. Now they test three simple rules for "the customer".

| Rule | Message goes to somebody else than the patient |
|---|---|
| Customer = subscriber | 380 of 1,000, so 38% |
| Customer = the one who booked | 210 + 150 = 360 of 1,000, so 36% |
| Customer = the patient, always | 0, but children and patients who need help get nothing useful |

The first drawing used the first rule. More than one message in three would go to another person. The third rule looks safe, but Lisa, the patient representative, stops it. "Geeta asked Raju to help. For Geeta, a message that only Geeta can open is a closed door."

So they build the roles. The same 1,000 bookings now give this result:

- **932** messages go to the patient.
- **46** go to a representative with a checked right, for example a parent of a small child.
- **22** go to nobody. They land on a work list, because the right isn't clear. A person at the front desk calls the patient.
- 932 + 46 + 22 = 1,000.

**What happened next.** The box called "Customer" disappeared from the drawing. It became five boxes with names that Dr Sarah's team uses every day. The release moved by three weeks. John, the CIO, asked why. Divya showed the number 380 and the sentence from the first day. John signed the new date.

**What still isn't perfect.** For each 1,000 bookings, the 22 unclear cases cost the front desk about two hours. Some patients don't understand why the clinic asks for a proof again. And the payer's own letters still go to Shyam. That's outside of Lantern Valley's system. In the US, patients can ask a plan to write to another address, and Lisa's team now tells them so.

## What goes wrong

On the day it was made, each of these mistakes looked like the quick way. The middle column tells you how to recognise it later.

| Mistake | What you see | What to do |
|---|---|---|
| One table called "customer" | Private news goes to the payer's contact | Model persons and roles, with dates |
| "Provider" isn't defined | Reports count doctors and hospitals together | Write "clinician" or "organisation" in every field name |
| Registration needs an insurance number | Staff type 999999 to go on | Allow "not known yet", and fill it in later |
| Only managers join the workshops | A perfect process that nobody follows | Watch a shift, invite nurses, pay for their time |
| US billing logic used in India or the UK | Empty screens and strange questions | Keep payment rules in their own module, by country |
| Family access never ends | A former partner still reads results | End dates, a yearly check, a fast stop |

## Say it in an interview

**1. "Who is the customer in health care?"**

> "I try not to use that word, because it hides five roles. The patient receives the care. The clinician chooses it. The payer pays for most of it, and the money comes from an employer or the state. The hospital buys my software, and a nurse uses it. So I ask about each role: who decides, who uses, who pays, who may see the data? In my data model I keep the person separate from the role, and each role has a start and an end. Paying never gives the right to read. That one rule prevents a whole group of privacy mistakes."

Put your own example here: a project where the buyer, the user and the payer were three different people.

**2. "What's the difference between fee for service and value-based care, and why should an architect care?"**

> "With fee for service, a provider is paid for each piece of work. With value-based care, a part of the money depends on results and total cost. For me it changes the data. Fee for service needs clean claims and fast coding. Value-based care needs a list of the people we're responsible for, quality measures, and data from places outside our hospital. It also changes the business case. If a hospital is paid for each stay, a tool that avoids stays can cost it money. So I ask early how the client is paid. Many clients live with both models at the same time, and the systems must support both."

Put your own example here: a time when the way of payment decided if a good idea was accepted.

**3. "Why do software projects fail in hospitals?"**

> "Often the code works, and the working day doesn't. A nurse may sign in 60 times on one shift. If each sign-in takes 20 seconds more, we take 20 minutes from patients. So I start on the ward. I watch at least one full shift, and I count steps, seconds and interruptions. I plan for gloves, weak networks and nights. I also ask who gets extra work and who gets the benefit, because these are often different teams. And there's no quiet weekend in a hospital, so each release needs a safe way to work without the system. I measure time at the bed before and after."

Put your own example here: a design that you changed after you watched real users at work.

## Check your understanding

**1. What's the difference between a subscriber and a guarantor?**

<details><summary>Answer</summary>

The subscriber holds the insurance policy. The guarantor must pay what the payer doesn't pay. It can be the same person, but it doesn't have to be.

</details>

**2. The hospital charges 800, the allowed amount is 500, the deductible is already paid, and the coinsurance is 10%. Who pays what?**

<details><summary>Answer</summary>

The patient pays 10% of 500 = 50. The plan pays 450. The hospital writes off 300. Check: 50 + 450 + 300 = 800.

</details>

**3. Why can a prevention programme lose money for a hospital?**

<details><summary>Answer</summary>

With fee for service, the hospital is paid for each stay. If stays are avoided, the income falls faster than the cost. A value-based contract gives back a part of the saving. It works best when other patients need the free beds.

</details>

**4. Shyam holds the policy. Why isn't that enough to send Shyam the message about the result?**

<details><summary>Answer</summary>

The policy gives a duty to pay. It gives no right to read health information. The right to read must be its own piece of data, with a proof, a start and an end.

</details>

**5. Why is "we update on Sunday night" a weak plan in a hospital?**

<details><summary>Answer</summary>

Hospitals work all day, every day. During an update somebody still treats patients. So you need a read-only copy, paper forms, and a time that is agreed with the wards.

</details>

## Key takeaways

- Health care has **five sides**: patient, provider, payer, regulator and supplier.
- **One person, many roles.** Each role has a start, an end and a proof.
- Paying for care does **not** give the right to read about it.
- One bill has three parts: patient, plan and written off. They must add up to the charge.
- Ask **how your client is paid** before you write the business case.
- Seconds at the bed decide if your software is used. **Watch a shift first.**

## What next?

- Next chapter: [one patient's way through the hospital](#hc-journey), where two Radhas share one record.
- All words of this track are in [health words, codes and standards](#hc-cheatsheet).
- For the first weeks with a new client, see [one company, three clients](#dl-story).
- A story about a result that reached the wrong person: [the neighbour's report](#lock-c04).

Questions for your own team:

- Which table in our system is called "customer", and how many roles hide in it?
- When did somebody from our team last watch a real user for a full shift?

## Sources

- Peterson-KFF, [How has US spending on healthcare changed over time?](https://www.healthsystemtracker.org/spending/u-s-spending-healthcare-changed-time/), 2026: the US shares for 2025
- Office for National Statistics, UK, [UK Health Accounts 2024 and 2025](https://www.ons.gov.uk/peoplepopulationandcommunity/healthandsocialcare/healthcaresystem/bulletins/ukhealthaccounts/2024and2025), 2026: government 81.3% and out of pocket 14.1% in 2025, provisional
- Ministry of Health and Family Welfare, India, [National Health Account estimates 2020-21 and 2021-22](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/oct/doc2024104408201.pdf), 2024: out of pocket 39.4% in 2021-22, government 48%
- DD News, [PM-JAY marks 8 years](https://ddnews.gov.in/en/ayushman-bharat-pm-jay-marks-8-years-covers-over-48-5-crore-people/), 23 September 2026: public hospital cover of up to 5 lakh rupees for a family and year
- Office of Inspector General, US health department, [EMTALA](https://oig.hhs.gov/reports/featured/emtala/): examination and stabilising in an emergency, independent of insurance and payment
- US regulation, [45 CFR 162.406](https://www.law.cornell.edu/cfr/text/45/162.406), read on 25 December 2026: the NPI is ten digits and holds no information about the provider
- Lantern Valley, all persons, prices and counts are invented for this course.
