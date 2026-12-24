---
title: Start here · Lantern Valley Health and the map
track: Health Domain
date: 2026-12-24
summary: The map of the health track. What health care does in five minutes, the invented hospital group and its people, the crisis of each chapter in one line, and four reading orders, one of them for an interview in three days.
---

This page is the map of the Health Domain track. It matters because you can know Azure, .NET and AI very well and still build the wrong thing for a hospital. Here you meet the hospital, its people, and the problem that waits in each chapter.

## Learning objectives

After reading this page, you'll be able to:

- Explain in five minutes what health care does and who takes part
- Name the main facts of Lantern Valley Health, the hospital group of all stories
- Find the chapter for the problem that you have today
- Choose a reading order for a new project, an interview, integration work or AI

## In short

This track teaches a business, not a technology. First you learn how the real work goes: who gives care, who pays, and what a nurse needs at six in the morning. Then you look at the data and the messages. Then you build. At the end of each chapter you say it aloud, as in an interview.

Everything happens at **Lantern Valley Health**, an invented hospital group in the US. In each chapter something goes wrong, and at first nobody understands why. Nobody is badly harmed in these stories. Most of the time a nurse, a pharmacist or a patient notices the mistake in time. The question is always the same: **why did the system not notice it?**

## Health care in five minutes

A person feels ill, or has an accident, or needs a check-up. From this moment, four kinds of work run at the same time.

1. **Care.** A clinician asks, examines, decides and treats. A nurse gives the medicine and watches. This is the reason why everything else exists.
2. **Information.** Each step creates notes, orders, results and images. The next person needs them within minutes, and another hospital may need them in ten years.
3. **Money.** Somebody must pay. In the US this is often an insurer or a public programme, and it asks for codes and reasons.
4. **Rules.** The law protects the patient's data, the safety of devices, and the right to emergency care.

This diagram shows the way of one patient, and the chapters that belong to each part.

```mermaid
flowchart TB
  A["A person needs care<br/>who is who, Ch 1"] --> B["Arrival and identity<br/>Ch 2"]
  B --> C["The record and its messages<br/>Ch 3 and 4"]
  C --> D["Tests, images, medicines<br/>Ch 5 and 6"]
  D --> E["Home, with devices<br/>Ch 9"]
  C --> F["Bill and payment<br/>Ch 8"]
  C --> G["Many patients together<br/>quality and AI, Ch 10 and 11"]
  P["Privacy and safety<br/>Ch 7 and 12"] -.-> C
  P -.-> D
  P -.-> G
```

- The patient's way goes from top to bottom. The bill and the reports are born from the same data.
- Privacy and safe operation belong to every box. They only have their own chapters because they're big.

Three things make this field different from a bank or a shop:

- **It never closes.** There's no weekend window for your release.
- **Missing data is dangerous.** An empty allergy field can mean "none" or "nobody asked".
- **The user has no time.** Seconds at the bed decide if your software is used.

**Think of it like this:** a hospital is like an airport that also has to take planes without a flight plan, at any hour. The comparison stops at the passengers. A traveller can wait for the next flight. A patient often can't.

## The world: Lantern Valley Health

These facts are the same in all chapters. All of them are invented.

| Thing | Fact |
|---|---|
| Size | 4 hospitals, 38 clinics, 1,100 beds, 2.1 million patient records |
| People | About 9,000 clinical staff |
| Main hospital | **Riverside**: 520 beds, an emergency department with 210 visits a day |
| Smallest hospital | **Hillside**, important in chapters 10 and 12 |
| Main systems | One electronic health record, a laboratory system, an image archive, a pharmacy system, a billing system |
| Connections | One interface engine with 64 interfaces |
| Who pays | **Beacon Plan**, an invented private insurer, and the real public programmes Medicare and Medicaid |
| Partner vendor | **CarePetal**, invented, makes software for clinics. You may know it from [One company, three clients](#dl-story) |
| Partner in India | **Tulsi Clinics**, invented, 12 clinics in Rajasthan. It shows where the rules are different |
| IT partner | **NeemTree Digital**, invented, from Jaipur. It builds the integration and data platform |

## The people you'll meet

Arjun knows IT very well and hospitals not at all. So Arjun asks the questions that you would ask. This table shows who answers.

| At Lantern Valley | Job | What this person cares about |
|---|---|---|
| **Dr Sarah** | Chief medical information officer, a doctor, your main guide | "Would I trust this at three in the morning?" |
| **Emma** | Head nurse | Seconds, sleep and patients, not features |
| **John** | CIO | The date, the budget, the board |
| **David** | Head of integration | Every message, and who gets it |
| **James** | Head of imaging and lab IT | Machines, samples and very large files |
| **Robert** | Pharmacist | The right medicine for the right person |
| **Linda** | Privacy officer | Who looked at this record, and why? |
| **Mary** | Head of billing and claims | One empty field and its price |
| **Jennifer** | Quality and safety | What could harm a patient? |
| **Lisa** | Patient representative | What does it feel like for the patient? |

From NeemTree come **Arjun** (architect), **Kavita** (staff engineer), **Amit** (senior developer) and **Rohan** (junior, asks the simple and good questions). You also meet **Nisha** (data), **Shweta** (security), **Nikhil** (AI) and **Divya** (product).

The patients are called Geeta, Radha, Asha, Raju and Shyam. The names come back in several chapters, but each chapter is a story of its own. So the Radha in chapter 7 isn't one of the Radhas in chapter 2.

## The crisis of each chapter

Read the middle column. If you think "that could happen to us", open this chapter first.

| Chapter | The crisis | What you can do after it |
|---|---|---|
| **1** · [Who is who in health care](#hc-system) | Arjun draws one box called "Customer". Dr Sarah finds five of them, and the first message goes to the wrong one | Explain patient, provider and payer, and follow the money |
| **2** · [One patient's way through the hospital](#hc-journey) | Two women, both called Radha, share one record since 07:50 this morning | Follow a stay, match identities, calculate beds |
| **3** · [The record: notes, codes and meaning](#hc-record) | The screen says "No known allergies". Asha says: "Nobody asked me" | Use codes, units and times, and correct without erasing |
| **4** · [HL7, FHIR and the interface engine](#hc-interop) | An upgrade fills one new field. In the night, 11 of 64 interfaces stop, and all lights are green | Read messages, give apps access, handle errors |
| **5** · [Labs and imaging](#hc-labs-imaging) | A critical result waits for five hours. Every system says that it was delivered | Design for "a person has taken over", and plan image storage |
| **6** · [Medicines and decision support](#hc-medication) | 18,000 warnings a week, and 94% are clicked away. The one about Asha's allergy was closed in two seconds | Measure warnings and make fewer, better ones |
| **7** · [Privacy, consent and security](#hc-privacy) | A neighbour knows about Radha's operation. The login was real | Design access, audit logs and safe data for research |
| **8** · [Money, coding, claims and denials](#hc-claims) | 6,600 of 60,000 claims come back without money in one month. The same code is on almost every page | Follow a claim, calculate denials, build a rules engine |
| **9** · [Telehealth, monitors and connected devices](#hc-devices) | 300 devices at home, one nurse, one phone, 412 alarms in the first night | Design alarms, and know when software becomes a medical device |
| **10** · [Quality, population health and research data](#hc-analytics) | The new dashboard shows the best hospital as the worst. The newspaper prints on Friday | Compare hospitals fairly, build cohorts, protect small groups |
| **11** · [AI in care, done safely](#hc-ai) | The note assistant writes "Patient denies chest pain". Nobody had asked, and the note is signed | Test AI with clinicians, measure human review, start in stages |
| **12** · [Going live and working through downtime](#hc-golive) | At 02:10 all screens lose the connection. The paper forms are from 2019, and the go-live is in five weeks | Plan downtime, recovery and a safe start |
| **13** · [Nine cases to decide](#hc-cases) | Six decisions at Lantern Valley, and three public cases with sources | Decide first, then read what happened |

Then test yourself with [40 interview questions](#hc-interview). Keep the [words, codes and formulas](#hc-cheatsheet) open next to you.

> **Note:** each chapter is a story of its own. The stories share the hospital and the people. Don't try to put all dates and numbers into one calendar.

## Four reading orders

A chapter takes about half an hour, with the small tasks. Choose the line that fits your week.

| Your situation | Read in this order |
|---|---|
| **1 · I'm new, and I have time** | Chapters [1](#hc-system) to [13](#hc-cases) in order, two a week |
| **2 · I have an interview in three days** | See the plan below |
| **3 · I connect systems or build a data platform** | [2](#hc-journey), [3](#hc-record), [4](#hc-interop), [5](#hc-labs-imaging), [8](#hc-claims), [10](#hc-analytics), [12](#hc-golive) |
| **4 · I bring AI into care** | [3](#hc-record), [6](#hc-medication), [7](#hc-privacy), [9](#hc-devices), [11](#hc-ai), [12](#hc-golive), then the [cases](#hc-cases) |

Order 4 doesn't start with AI, and that has a reason. The AI chapter uses ideas from the others: what an empty field means, why people click warnings away, who may see the data, and when software is a medical device. If you have only one evening, read chapter 11 alone.

### The plan for three days

Don't try to read everything. Learn few things well, and say them aloud.

| Day | Read | Do |
|---|---|---|
| **1** · The business | [1](#hc-system) and [4](#hc-interop), and in chapter [3](#hc-record) the parts about empty fields and codes | Draw patient, provider and payer from memory. Explain HL7 and FHIR in one minute |
| **2** · The risks | [7](#hc-privacy) and [11](#hc-ai), then only the story and the worked example of [5](#hc-labs-imaging) | Say three answers from each chapter aloud, with your own example |
| **3** · Practice | [40 questions](#hc-interview), three [cases](#hc-cases), and the [words that mean different things](#hc-cheatsheet/h-words-that-mean-different-things) | Answer first, then read. Write down five questions for the client |

On the third day, stop in the evening. Sleep helps you more than one more chapter.

## How a chapter helps you

Each chapter has the same parts, so you can jump:

- **The story** shows the problem as a scene. It takes two minutes.
- **The middle** explains the real work first, then the data, then a design on Azure and .NET.
- **A worked example** solves the story with numbers that you can check with a calculator.
- **What goes wrong** is a table for your next review.
- **Say it in an interview** gives three spoken answers, each with a place for your own example.

Small tasks called "Mini-challenge" wait in the text. Answer before you open them. This keeps you awake, and you remember more.

While you read, keep one card for your own project:

```text
MY OWN CASE
Who is the patient, and who is the user?
Which mistake would hurt a person, not only a budget?
What does an empty field mean in our system?
Who reads the message after it was "delivered"?
What do people do when our system is down?
One question that I'll ask a nurse or a doctor this week:
```

## Three honest rules

**This is no medical and no legal advice.** Values are examples, medicines are called "medicine A", and there are no real doses. Rules are as of December 2026, with sources at the end of each chapter. Before you decide something real, ask a clinician, a privacy officer or a lawyer.

**Health systems differ.** Most stories happen in the US, because the messages and the money are most complex there. Chapters 1, 7, 9 and 11 also show rules of other countries. If you work in another place, keep the method and check the rules.

**Respect comes first.** Behind each row in a table there's a person. Good teams in this field speak about patients as if one of them sat in the room.

## Key takeaways

- Health care is **care, information, money and rules**, all at the same time.
- The stories happen at one hospital group with 4 hospitals, 38 clinics and 64 interfaces.
- In each chapter, ask: **why did the system not notice the mistake?**
- Choose one of four reading orders. Three chapters read well are better than thirteen read fast.
- For an interview, answer **aloud**, with an example from your own work.

## What next?

- Begin with [chapter 1, who is who in health care](#hc-system).
- Or look up a word in the [cheat sheet](#hc-cheatsheet).
- The sister track about another industry: [Banyan Gulf Energy and the map](#og-story).
- More domains and skills: the [finance story](#fin-story), and how a project is run in [One company, three clients](#dl-story).

Questions for your own team:

- Which of the crises above could happen in our system next week?
- Who in our team has ever spent a full day on a ward?

## Sources

- This page has no public facts of its own. Each chapter lists its sources at the end.
- Lantern Valley Health, Beacon Plan, CarePetal, Tulsi Clinics, NeemTree Digital and all persons are invented for this course. Medicare and Medicaid are real public programmes in the US.
