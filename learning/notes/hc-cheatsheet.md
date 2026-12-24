---
title: Health words, codes and standards
track: Health Domain
date: 2026-12-24
summary: The page to keep open next to you. More than 120 health words by chapter, code systems side by side, HL7 segments, FHIR resources, X12 numbers, 15 formulas with small sums, dates of the rules, and words that mean something else in a hospital.
---

Somebody in the meeting says: "The 835 came back with a CO 197." Everybody nods, and you nod too. You know both words, a little. You're fairly sure that it isn't a train.

That's the moment for this page. Find the word, read one line, and look up again before the next sentence ends. Each group links to the chapter that explains more.

## Learning objectives

After reading this page, you'll be able to:

- Find the simple meaning of a health word in seconds
- Choose the right code system for a diagnosis, a test, a medicine or a bill
- Read the names of HL7 segments, FHIR resources and X12 messages
- Check a formula with a small sum before you say a number aloud
- Avoid words that mean something else in a hospital than in IT

## In short

Health care has three languages at the same time. Clinicians speak about patients, billing people about claims, and IT people about messages. Say "encounter": the nurse thinks of a stay of ten days, and the billing clerk of one visit with a bill. So ask "what do you mean by *encounter* here?" Nobody will laugh.

All sums use the story numbers of [Lantern Valley Health](#hc-story). Rules and versions are as of December 2026, so check the current state before you rely on a date. Nothing here is medical or legal advice.

## How to use this page

The left column says it as people really ask it.

| You ask | Go to |
|---|---|
| What does this word mean? | [Words by chapter](#hc-cheatsheet/h-words-by-chapter) |
| Which code system do I need? | [Code systems side by side](#hc-cheatsheet/h-code-systems-side-by-side) |
| What is in PV1 or OBX? | [HL7 version 2 segments and messages](#hc-cheatsheet/h-hl7-version-2-segments-and-messages) |
| Which FHIR resource fits? | [FHIR resources](#hc-cheatsheet/h-fhir-resources) |
| What's an 835? | [X12 messages for money](#hc-cheatsheet/h-x12-messages-for-money) |
| How do I calculate it? | [Fifteen formulas](#hc-cheatsheet/h-fifteen-formulas) |
| Why do we misunderstand each other? | [Words that mean different things](#hc-cheatsheet/h-words-that-mean-different-things) |
| What do these letters mean? | [Abbreviations in interviews](#hc-cheatsheet/h-abbreviations-in-interviews) |
| Which rule starts when? | [Dates to know](#hc-cheatsheet/h-dates-to-know) |

## Words by chapter

Each word is here once, in the chapter where it matters most. No time for a whole group? The sentence above the table says where to begin.

### People and money

From [Chapter 1, who is who in health care](#hc-system). Learn **provider, payer and member** first. The usual mistake is to call all three "customer".

| Word | Simple meaning |
|---|---|
| Provider | A person or an organisation that gives care |
| Payer | Insurer or public programme that pays the provider |
| Member | A person who is covered by a health plan |
| Subscriber | The person who holds the policy. Shyam holds it, and Geeta is a member through it |
| Guarantor | The person who must pay what the payer doesn't pay |
| Referral | One provider sends a patient to another |
| Inpatient, outpatient | Formally admitted; comes for a visit and goes home |
| Primary care | First contact, prevention, long-term conditions |
| Secondary and tertiary care | Specialists; very special care for few patients |
| Deductible | What a member pays first each year, before the plan pays |
| Coinsurance | The percentage that a member pays after the deductible, for example 20% |
| Fee for service | Each visit, test and operation is paid |
| Value-based care | A part of the money depends on results and total cost |
| Capitation | A fixed payment for each member and period, also if nobody comes |

### The way through the hospital

From [Chapter 2, one patient's way](#hc-journey). **ADT, MRN and overlay** matter most: the events, the number, and the mistake that you must never make.

| Word | Simple meaning |
|---|---|
| ADT | Admission, discharge, transfer: the events of a stay |
| Triage | A first short check: who can wait, and who can't? |
| MRN | Medical record number, valid in one organisation |
| Master patient index | Connects all record numbers of one person |
| Duplicate | One person, two records |
| Overlay | Two persons, one record. More dangerous than a duplicate |
| Merge, unmerge | Two records become one; a wrong merge is taken apart |
| Wristband | Carries at least two identifiers. The room number isn't one |
| Handover | One person or team gives the care to another, for example at the change of shift |
| Boarding | An admitted patient waits in the emergency department for a bed |
| Bed board | The live view of all beds and their state |

### The record and its meaning

From [Chapter 3, the record](#hc-record). Begin with **no known allergy, mapping and entered in error**. In each of them, an easy shortcut changes the meaning.

| Word | Simple meaning |
|---|---|
| EHR | Electronic health record, with the tools around it |
| Problem list | Health problems that matter now or for a long time |
| Allergy, intolerance | Reaction of the immune system; another bad reaction |
| No known allergy | A positive statement: somebody asked. An empty list isn't this |
| Structured data | Data in fields that a computer can check |
| Terminology | Codes that describe a meaning exactly |
| Classification | Boxes for counting and paying |
| Mapping | Translates codes. From fine to coarse, details are lost: "left knee" becomes "knee" |
| Amendment | A later change or addition to a finished entry |
| Entered in error | The entry never should have been there. Hidden, not deleted |
| Provenance | Where data comes from: who, when, which system |
| Happened, recorded | Two different times of one fact: given at 08:00, typed in at 10:30. Keep both |

### Messages and interfaces

From [Chapter 4, HL7, FHIR and the interface engine](#hc-interop). If you only have a minute: **segment, ACK and resource**. The first two are the old world, the third is the new one.

| Word | Simple meaning |
|---|---|
| Interface engine | Receives, checks, translates and forwards messages |
| Segment, field | A line of a version 2 message; a part between two bars |
| ACK | The answer: AA accepted, AE error, AR rejected |
| MLLP | A thin wrapper that sends version 2 over a network connection |
| Replay | Sending stored messages again |
| Resource | A building block in FHIR, such as Patient |
| Bundle | A package of several resources |
| Profile | Extra rules for a resource, for a country or a use |
| SMART on FHIR | Sign-in and limited access for apps, based on OAuth 2 |
| Scope | The exact permission: `patient/Observation.rs` is read and search |
| CDA | A standard for whole documents in XML |
| IHE | Recipes that say how to use the standards for one job |
| Information blocking | Holding back health information without a good reason. Not allowed in the US |

### Labs and images

From [Chapter 5, labs and imaging](#hc-labs-imaging). Three words carry the group: **critical result, accession number and worklist**. One is about time, two are about the right patient.

| Word | Simple meaning |
|---|---|
| Specimen | The thing that is tested, for example a tube of blood |
| Reference range | The values that most healthy people have for this test |
| Critical result | May mean danger now, so somebody must be told at once |
| Delta check | Compares a new result with the last one of the same patient. A jump can mean a mixed-up tube |
| Autoverification | Normal results are released by rules, without a person |
| Read-back | The listener repeats the result on the phone |
| Point-of-care test | A small device gives the result next to the patient |
| Modality | A machine that makes images, such as CT or MRI |
| Study, series, instance | One visit to the machine; one set of images; one image |
| Accession number | Connects the order, the images and the report |
| Worklist | The booked patients that the scanner loads. Nobody types a name |
| Incidental finding | Something new that has nothing to do with the question |

### Medicines and warnings

From [Chapter 6, medicines and decision support](#hc-medication). Take **administer, override and alert fatigue** into your first talk with a pharmacist.

| Word | Simple meaning |
|---|---|
| Prescribe, dispense, administer | Decide; hand out; give to the patient |
| eMAR | The record of what was really given, and when |
| Five rights | Right patient, medicine, dose, route and time |
| Interaction | Two medicines change each other's effect |
| Reconciliation | Comparing all medicine lists at admission or discharge |
| Decision support | Advice from software at the moment of a decision |
| Override | A person sees the warning and goes on |
| Alert fatigue | People click warnings away, because most don't matter |
| High-alert medicine | A mistake is more likely to cause serious harm |
| Near miss | A mistake that was caught before it reached the patient |
| Silent run | New rules run on real orders, but show nothing |

### Privacy and security

From [Chapter 7, privacy, consent and security](#hc-privacy). **PHI, minimum necessary and break-glass** are the three that change your design.

| Word | Simple meaning |
|---|---|
| PHI | Protected health information under HIPAA |
| Covered entity | Provider, plan or clearing house that must follow HIPAA |
| Business associate | A company that works with PHI for them, for example an IT partner |
| Minimum necessary | Only the data that the task needs. Not a limit for treatment |
| Care relationship | A recorded reason why this person works with this patient now |
| Break-glass | Emergency access, with a reason and a later review |
| Breach | PHI was seen, used or shared in a way that isn't allowed |
| De-identification | Changing data, so that a person can't reasonably be found |
| Safe Harbor | One way to do it: remove 18 kinds of identifiers, and know no way to find the person |
| k | Each combination of values must fit at least k rows. Alone it isn't enough |
| ABHA | India's voluntary 14-digit health account number |

### Claims and denials

From [Chapter 8, money, coding and claims](#hc-claims). Know **rejected, denied and remittance** before you meet the billing team. Mixing up the first two costs you their trust.

| Word | Simple meaning |
|---|---|
| Eligibility | Is this person insured today, and for what? |
| Prior authorisation | The payer agrees before the care |
| Charge capture | Writing down each service that must be billed |
| Coding | Translating notes into diagnosis and procedure codes |
| Clearing house | Checks and forwards messages between hospitals and payers |
| Remittance | The payer's answer: paid, reduced or refused, and why |
| Allowed amount | The price in the contract. The rest is written off |
| Rejected | The claim never entered the payer's system |
| Denied | The payer decided: no money |
| DRG | A group of similar hospital stays with one payment |
| A/R | Accounts receivable: money that others still owe you |
| Upcoding | Billing something more serious than the real care. Not allowed |

### Devices and care at a distance

From [Chapter 9, telehealth and connected devices](#hc-devices). The word that decides most is **intended use**.

| Word | Simple meaning |
|---|---|
| Remote patient monitoring | A device at home sends values, and a care team looks |
| Telemetry | Continuous signals from a patient to a central screen |
| Actionable alarm | An alarm after which somebody must do something |
| Intended use | What the maker says the product is for. Rules start here |
| SaMD | Software as a medical device, not part of a hardware device |
| IEC 62304 | Life cycle of medical software, safety classes A, B, C |
| ISO 14971 | Risk management for medical devices |
| Store and forward | Keep data locally without a network, send it later |
| MDS2, SBOM | The maker's security form; the list of software parts |

### Quality and research

From [Chapter 10, quality, population health and research](#hc-analytics). Before you believe a ranking, ask about **denominator, exclusion and case mix**.

| Word | Simple meaning |
|---|---|
| Numerator, denominator | Those who had the event; all who could have it |
| Exclusion | A reason to leave somebody out of the count, for example a planned second operation |
| Case mix | How ill, old and complex the patients are |
| Risk adjustment | Comparing with what we'd expect for the same patients |
| Simpson's paradox | The total says the opposite of each group |
| Cohort | Patients who meet the same rules in a period |
| Attribution | Which clinic does this patient belong to for a measure? |
| Registry | A checked list of patients with one disease or treatment |
| OMOP | A common data model for research |
| IRB | The committee that protects people in research |

### AI in care

From [Chapter 11, AI in care](#hc-ai).

| Word | Simple meaning |
|---|---|
| Ambient note | A draft that AI writes from the recorded talk |
| Omission, invention | Something is missing; something was never said |
| Pertinent negative | An important "no". Only true if somebody asked |
| Automation bias | People follow the machine, also when it's wrong. Drivers know this from navigation |
| Prevalence | How common the illness is in the group |
| Silent mode | The AI runs on real data, but nobody in care sees it |
| Drift | The world or the model changes, and the results get worse. No error appears |
| Local validation | Testing with your own patients and ways of working |

### Going live and downtime

From [Chapter 12, going live and downtime](#hc-golive).

| Word | Simple meaning |
|---|---|
| Hazard log | A living list of dangers for patients, with controls and owners |
| Clinical safety case | The argument, with evidence, that a system is safe enough |
| Super user | A trained colleague who helps on the ward |
| Command centre | One place where all go-live problems get an owner |
| Read-only copy | Shows the last known data when the main system is down |
| Partial downtime | The screen works, but the data has stopped |
| Back-loading | Typing the paper records into the system afterwards |
| RTO, RPO | How long a function may be away; how much data may be lost. For example 4 hours; 15 minutes |

## Code systems side by side

Start with the question, not with the code. A code that was made for bills is often too coarse for an allergy warning. The diagram is for the US.

```mermaid
flowchart TB
  Q{"What do you want to name?"}
  Q -->|"a health problem"| P{"For whom?"}
  P -->|"clinicians, warnings"| S["SNOMED CT"]
  P -->|"bill, statistics"| I["ICD-10-CM"]
  Q -->|"a test or a question"| L["LOINC<br/>and UCUM for the unit"]
  Q -->|"a medicine"| M{"Meaning or package?"}
  M -->|"meaning"| R["RxNorm"]
  M -->|"package"| N["NDC"]
  Q -->|"a service on a bill"| C{"Who sends the bill?"}
  C -->|"doctor, clinic,<br/>outpatient visit"| T["CPT and HCPCS"]
  C -->|"hospital stay"| D["ICD-10-PCS<br/>with ICD-10-CM it gives the DRG"]
```

- Store the code, the name of the code system and its version together.
- Keep the original text and the local code next to the mapped one.

With a little practice, you recognise a code by its shape. A letter first and a dot inside, as in E11.9, is a diagnosis. A hyphen before the last digit, as in 2345-7, is a test.

| System | What it names | Example of the shape | Who uses it |
|---|---|---|---|
| SNOMED CT | Clinical meaning, in detail | 44054006, type 2 diabetes | Clinicians, decision support |
| ICD-10-CM | Diagnosis for bills and statistics in the US | E11.9, type 2 diabetes without complications | Coders, payers |
| ICD-11 | The newer version from the World Health Organization | 5A11, type 2 diabetes | Countries that are changing |
| ICD-10-PCS | Procedure in a US hospital stay, always 7 characters | 0SRD0J9, a knee replacement | Hospital coders |
| CPT | Service of a clinician or an outpatient visit in the US, 5 characters | 99213, a visit in the clinic | Billing teams |
| HCPCS Level II | Supplies and other services, one letter and four digits | A letter such as J or E, then four digits | Billing teams |
| DRG | A group of hospital stays | 470, a group for hip and knee replacement | Hospitals, Medicare |
| LOINC | Test, measurement or question | 2345-7, glucose in serum or plasma | Laboratories, interfaces |
| UCUM | Unit of measure | mg/dL, mmol/L | All systems with results |
| RxNorm | Medicine by ingredient, strength and form | One plain number | Prescribing, rules |
| NDC | Medicine package in the US | Three groups of digits | Pharmacy, bar codes |
| CARC | Reason why a payer reduced or refused | 197, authorisation missing | Billing teams |

> **Watch out!** One code isn't a proof of illness. In real data it can mean "we want to rule this out", although US coding rules for outpatients don't allow that. It can also be the best box for a bill. Check a sample with the notes.

## HL7 version 2 segments and messages

A message is a list of segments. Learn three first: **PID, PV1 and OBX**. They say who, which visit and what result. The last column is only the *closest* FHIR resource, not a twin.

| Segment | What it holds | Closest in FHIR |
|---|---|---|
| MSH | Header: sender, receiver, type, message number, version | MessageHeader |
| EVN | The event and its time | Provenance |
| PID | Patient: numbers, name, birth date, sex | Patient |
| NK1 | Next of kin and contacts | RelatedPerson, or a contact in Patient |
| PV1 | Visit: class, place, doctor, visit number | Encounter |
| MRG | The old number in a merge | Patient with a link |
| AL1 | Allergy | AllergyIntolerance |
| DG1 | Diagnosis | Condition |
| ORC | Order: new, cancel, change | ServiceRequest, for medicines MedicationRequest |
| OBR | What was ordered, times of the sample | ServiceRequest, DiagnosticReport |
| OBX | One result: code, value, unit, range, status | Observation |
| NTE | A note in free text | A note field |
| IN1 | Insurance | Coverage |
| MSA | The answer to a message | MessageHeader, the part `response` |
| Z... | A local segment, agreed between two partners | Extension |

Of the message types, know **ADT and ORU** best: somebody moved, and a result is here.

| Message | Job |
|---|---|
| ADT | A patient arrives, moves, leaves or changes |
| ORM, OML | An order. OML is the newer one for laboratories |
| ORU | A result |
| SIU | An appointment |
| MDM | A document, such as a letter |
| DFT | A charge for billing |
| VXU | A vaccination |
| ACK | Only the answer |

These ADT events matter most: **A01** admitted, **A02** transferred, **A03** discharged, **A04** registered, **A08** updated. **A11, A12 and A13** cancel an admission, a transfer and a discharge. **A40** merges two patients.

Result status in OBX-11: **P** preliminary, **F** final, **C** corrected, it replaces a final result. Two more need care: **X** means that there's no result. **W** means that the earlier result was wrong, for example sent for another patient.

## FHIR resources

FHIR R4 is the version that most systems use in production. Don't learn the names. Find your question on the left.

| Question | Resources |
|---|---|
| Who receives care, and who helps? | `Patient`, `RelatedPerson` |
| Who gives care, and where? | `Practitioner`, `PractitionerRole`, `Organization`, `Location` |
| When and why was there a contact? | `Encounter`, `Appointment` |
| What does the patient have? | `Condition`, `AllergyIntolerance` |
| What was measured? | `Observation`, `DiagnosticReport`, `Specimen`, `ImagingStudy` |
| What should be done? | `ServiceRequest`, `Task`, `CarePlan` |
| Which medicine, and what really happened? | `MedicationRequest`, `MedicationDispense`, `MedicationAdministration`, `MedicationStatement` |
| Who pays? | `Coverage`, `Claim`, `ExplanationOfBenefit`, `Account` |
| Who may see it, and who saw it? | `Consent`, `AuditEvent` |
| Where does it come from? | `Provenance`, `Device`, `DocumentReference` |

Four medicine resources look like too many, but they're four different facts: ordered, handed out, given, and "the patient says". Asha's medicine can have the first three, and Asha still says: "I didn't take it."

## X12 messages for money

X12 is the US standard for messages between providers and payers. The numbers follow the way of a claim, except the last one. Three are enough for a first meeting: **278** asks before the care, **837** sends the bill, **835** brings the answer.

| Number | Question or job | Direction |
|---|---|---|
| 270 | Is this person insured? | Provider to payer |
| 271 | Yes or no, with conditions | Payer to provider |
| 278 | May we do this? And the answer | Both ways |
| 837P, 837I | The claim: for the clinician; for the hospital | Provider to payer |
| 999 | The file is readable, or it isn't | Back to the sender |
| 277CA | The claim is accepted or rejected before the decision | Payer to provider |
| 276, 277 | Where is my claim? And the status | Question and answer |
| 835 | Paid, reduced or denied, with reasons | Payer to provider |
| 834 | Who is a member of a plan? | Employer or programme to payer |

In the 835, **CO** means that the hospital carries this part by contract. **PR** means that the patient pays it. **CO 45** is the normal reduction to the contract price, not a denial.

## Fifteen formulas

Each sum uses numbers of a chapter, so you can check it there. "Watch out" shows the usual mistake.

| Formula | Small sum | Watch out |
|---|---|---|
| **Occupancy** = beds in use ÷ beds | 468 ÷ 520 = 90% | Midnight looks better than 11:00 |
| **Average length of stay** = patient days ÷ discharges | 468 ÷ 90 = 5.2 days | A few very long stays move the average |
| **People inside** = arrivals per hour × hours inside | 210 ÷ 24 × 5 = about 44 | It's an average. The peak is higher |
| **Patient's share** = deductible left + coinsurance on the rest | 150 + 20% of 470 = 244 | Start from the allowed amount, not the list price |
| **Readmission rate** = new stays in 30 days ÷ stays that count | 160 ÷ 1,000 = 16% | Don't count planned new stays. Leave out stays that ended with death or a move to another hospital |
| **O/E ratio** = observed ÷ expected | 160 ÷ 165.1 = 0.97 | Show the range of chance |
| **Sensitivity** = found ill ÷ all ill | 160 ÷ 200 = 80% | Says nothing about false alerts |
| **Specificity** = quiet healthy ÷ all healthy | 8,820 ÷ 9,800 = 90% | 10% of many healthy people is a lot |
| **Positive predictive value** = right alerts ÷ all alerts | 160 ÷ 1,140 = 14% | Falls when the illness is rare |
| **Negative predictive value** = right "no" ÷ all "no" | 8,820 ÷ 8,860 = 99.5% | Looks great for every rare illness |
| **Override rate** = overridden ÷ all warnings | 376 ÷ 400 = 94% | Many overrides are right |
| **Precision of warnings** = useful ÷ all warnings | 48 ÷ 400 = 12% | Needs a review by people, not the log |
| **Denial rate** = claims that came back ÷ claims sent | 6,600 ÷ 60,000 = 11% | Ask: rejected too? First or final answer? |
| **Days in A/R** = open money ÷ income per day | 45,360,000 ÷ 840,000 = 54 | One reason explains only a part |
| **Rule of three** = 3 ÷ cases, when you found no event | 3 ÷ 400 = 0.75% | This is the upper limit with 95% confidence, not the rate |

### Units that cause mistakes

- **Glucose:** 1 mmol/L is about 18 mg/dL. The factor is only right for glucose.
- **Weight:** 1 kilogram is about 2.2 pounds. Store and show kilograms only.
- **Milligram and microgram:** factor 1,000. Write the small unit in full.
- **Zeros in a dose:** write 0.5, never .5. Write 1, never 1.0.
- **Time:** store when it happened and when it was recorded, both with their offset from world time.

> **Mini-challenge:** a vendor's model has a sensitivity of 90% and a specificity of 95%. Among 1,000 patients, 20 are ill. How many alerts come, and how many are right?

<details><summary>Answer</summary>

Ill and found: 90% of 20 = 18. False alerts: 5% of 980 = 49. So 67 alerts come, and 18 ÷ 67 = 27% are right.

</details>

## Words that mean different things

This is the most useful table before your first meeting. The left meaning comes from IT or daily life. The right one is what the other side of the table may hear. For example, "the test was negative" is a reason to smile, not to open a ticket.

| Word | You may think | In health care |
|---|---|---|
| Encounter | A short meeting | Any contact with care: a call, a visit, or a stay of ten days |
| Provider | A cloud or network company | A doctor or a hospital |
| Order | A purchase | A clinician asks for a test, a medicine or a treatment |
| Case | A support ticket | A patient, an operation, or a stay for payment |
| Client, customer | The one who pays | Say "patient" for the person, and name the hospital or the payer |
| Trial | A free test version | A study with patients who agreed to take part |
| Study | Research | In imaging: one visit to the machine |
| Series | Things in a row | In imaging: one set of images in a study |
| Negative | Bad | The test didn't find it. Often good news |
| Positive | Good | The test found it. Often bad news |
| Unremarkable | Boring | Nothing unusual was found. Good news |
| Critical | Important | The patient or the value may be in danger now |
| Acute | Very strong | It started suddenly, or it needs care now |
| Expired | A password or a licence | In US hospital data, it often means that the patient died |
| Discharge | To empty a battery | The patient leaves the hospital |
| Transfer | A file or money | The patient moves to another bed or hospital |
| Compliance | Following rules and laws | Also: does the patient take the medicine as agreed? |
| History | A log | What the patient tells about illness, family and life |
| Event | A message in a queue | Also: something bad that happened to a patient |
| Resource | A server | In FHIR: a building block. On a ward: people and beds |
| Interface | A screen, or a class in code | A message connection between two systems |
| MDM | Master data management | In HL7: a document message. In billing: medical decision making |
| Coding | Writing programs | Giving codes to diagnoses and services |
| Indication | A hint | The medical reason for a treatment |

When people use the same word and still don't understand each other, write it on the board with two examples.

## Abbreviations in interviews

People use these without an explanation. Most words from the tables above aren't repeated here.

| Short | Long | In one line |
|---|---|---|
| ACO | Accountable care organisation | A group of providers that shares responsibility for cost and quality |
| CMIO | Chief medical information officer | A doctor who leads clinical IT |
| CMS | Centers for Medicare and Medicaid Services | US office that pays for public programmes and writes rules |
| CPOE | Computerised provider order entry | Clinicians enter orders on a screen |
| ED, ICU, OR | Emergency department, intensive care unit, operating room | Three places with very different needs |
| EMR | Electronic medical record | Often used like EHR |
| FDA | Food and Drug Administration | US regulator for medicines and devices |
| HIE | Health information exchange | A network, or the act of sharing |
| HIPAA | Health Insurance Portability and Accountability Act | US law from 1996 with privacy and security rules |
| HITL | Human in the loop | A person reviews. Ask if they really find errors |
| LIS, RIS, PACS | Laboratory, radiology, image archive systems | Results, reports, images |
| NPI | National provider identifier | A 10-digit number for each US provider |
| PCP | Primary care provider | The first contact for the patient |
| RCM | Revenue cycle management | All steps from appointment to payment |
| RPM | Remote patient monitoring | Measuring at home, watching at the clinic |
| SDOH | Social determinants of health | Housing, food, transport, work |
| TEFCA | Trusted Exchange Framework and Common Agreement | Voluntary US framework for one nationwide exchange of records |
| TPO | Treatment, payment, operations | Uses of PHI that usually need no extra permission under HIPAA |
| UDI | Unique device identifier | Code for a device model, often with lot or serial number |
| USCDI | United States Core Data for Interoperability | The list of data that certified US systems must be able to share |

## Dates to know

This is the state of December 2026, from the chapters. Always say "please check the current state" when you use one in a meeting.

| Date | What | More in |
|---|---|---|
| 1 January 2026 | Affected US payers decide on prior authorisation in 72 hours (urgent) or 7 calendar days (standard). Not for medicines | [Claims](#hc-claims) |
| January 2026 | FDA revised its guidance on decision support | [AI](#hc-ai), [Medicines](#hc-medication) |
| 28 December 2026 | HTI-5 takes effect. Certification gets lighter, exceptions for information blocking stay | [AI](#hc-ai), [Interfaces](#hc-interop) |
| From 1 January 2027 | The same payers mainly need FHIR APIs | [Claims](#hc-claims) |
| About May 2027 | Main duties of India's DPDP Act | [Privacy](#hc-privacy) |
| July 2027 | Compliance date named by law firms: patients get their record in 15 days, not 30 | [Privacy](#hc-privacy) |
| 31 December 2027 | End of the wider Medicare rules for telehealth, unless the law changes | [Devices](#hc-devices) |
| 1 January 2028 | Only SCRIPT version 2023011 for e-prescribing in Medicare Part D | [Medicines](#hc-medication) |
| 26 May 2028 | US standard messages for claim attachments | [Claims](#hc-claims) |
| 2 August 2028 | EU AI Act: high-risk duties for AI in medical devices | [AI](#hc-ai) |
| March 2029 and March 2031 | European Health Data Space: first summaries and prescriptions, then images, lab results and discharge reports | – |

Still open: the big update of the HIPAA Security Rule is only a proposal, and FHIR R6 is still in ballot.

> **Mini-challenge:** a client says: "Our claims are clean, our encounters are interfaced, and MDM is live." Which three questions do you ask?

<details><summary>Answer</summary>

"Clean" at which point: before sending, or after the payer's first answer? Does "encounters" include phone calls and stays, or only clinic visits? And does MDM mean master data, or document messages in HL7?

</details>

## Key takeaways

- Ask for the meaning of a word early. **Encounter, order, case and MDM** are the usual traps.
- Choose the code system by its job: describe, count, name a test, name a medicine, or bill.
- A code needs three things: the **system, the version and the original text**.
- Every rate needs a clear top and bottom number. Say both.
- "Expired" and "negative" are words that can hurt. Think before you put them on a screen.
- Dates of rules move. **Check the source** before you promise something.

## What next?

- Start with the map: [Lantern Valley Health](#hc-story).
- See the messages at work in [HL7, FHIR and the interface engine](#hc-interop).
- Practise with [nine cases](#hc-cases) and [40 interview questions](#hc-interview).
- For money words in another industry, see the [finance glossary](#fin-cheatsheet).

Questions for your own team:

- Which five words does our client use in another way than we do?
- Where do we store a code without its system and version?

## Sources

- HL7, [FHIR R4 resource list](https://hl7.org/fhir/R4/resourcelist.html): names of the resources
- HL7, [version 2 to FHIR mapping guide](https://build.fhir.org/ig/HL7/v2-to-fhir/): segments and their closest resources
- HL7, [table 0085](https://terminology.hl7.org/en/CodeSystem-v2-0085.html): the status letters in OBX-11
- X12, [transaction sets](https://x12.org/products/transaction-sets) and [claim adjustment reason codes](https://x12.org/codes/claim-adjustment-reason-codes): the numbers of the messages and reasons
- National Library of Medicine, US, [RxNorm overview](https://www.nlm.nih.gov/research/umls/rxnorm/overview.html): names of medicines
- CMS, [MS-DRG definitions manual](https://www.cms.gov/icd10m/FY2026-fr-v43.1-fullcode-cms/fullcode_cms/P0215.html), 2026: the group 470 and procedure codes
- UCUM, [units of measure](https://ucum.org/): codes for units
- US health IT office, [USCDI](https://isp.healthit.gov/uscdi), 2026: the list of core data
- European Commission, [European Health Data Space](https://health.ec.europa.eu/ehealth-digital-health-and-care/european-health-data-space-regulation-ehds_en): dates 2029 and 2031
- Sources for the other rules and dates are at the end of each linked chapter.
- All numbers of Lantern Valley are invented for this course.
