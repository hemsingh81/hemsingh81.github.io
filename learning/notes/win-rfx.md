---
title: Ch 1 · RFI, RFP, RFQ and the papers after them
track: Winning the work
date: 2026-12-24
summary: What each buying paper asks for, what you send back, how the buyer picks a winner, and which papers come between a proposal and the first working day. With a one-page card to copy.
---

Your car makes a strange noise. You can ask a garage: "What could it be?" Or: "How would you repair it, and for how much?" Or only: "What do four new tyres cost?" Three questions, and each one needs a different answer.

Companies buy IT work in the same way, only with longer names. After this page, you know which question is on your desk, what to send back, and what not to send.

## Learning objectives

After reading this page, you'll be able to:

- Tell an RFI, EOI, RFQ, RFP and tender apart in two minutes
- Explain what NDA, MSA, SOW, work order and LOI are for
- Read an RFP in an order that finds the dangerous lines first
- Work out how the buyer's points decide the winner
- Fill in a one-page card for any request

## In short

A buyer moves from "we don't know the market" to "we know exactly what we want". Each paper belongs to one point on this way. An **RFI** asks for knowledge. An **RFP** asks for a solution with a team, a plan and a price. An **RFQ** asks for a price only. After the choice come the contract papers: general terms first, then the job. So your first work is reading, not writing. Find out which paper it is, how it's scored, what puts you out, and who may talk to whom. One page is enough to hold this.

## The story

Monday, 09:10, at NeemTree Digital in Jaipur. Sandeep, head of sales, forwards a mail from Lakeview Water, the water company of a US city. It has seven files. Above it, Sandeep has written: "They need a quote. Can we send a price this week?"

Neha, a junior developer, wants to help. By the evening there is a neat price sheet.

On Tuesday, Arjun, the solution architect, opens the first file. The title is "Request for Proposals". Arjun reads out four lines (numbers of the story):

- Page 11: price counts 30 of 100 points.
- Page 14: a proposal without the signed forms isn't scored.
- Page 19: questions in writing only, to James in procurement. Answers go to all bidders.
- File 6, the sample contract: "The proposal becomes part of the contract."

"So what would my price sheet get?" asks Neha.

"At most 30 points of 100," says Arjun. "Without the signed forms, it gets nothing at all."

Sandeep looks at the phone. "I was about to call Jennifer, their IT director. Just a friendly talk."

"Page 19," says Prakash from legal. "One friendly talk can put us out."

It's quiet for a moment. Everybody remembers the small city bid in spring. One form had no signature, and nobody there read the solution.

"We have five weeks," says Arjun. "Let's use the first day to understand what they are asking."

## Words you need

| Word | Simple meaning |
|---|---|
| RFI | Request for information: the buyer wants to learn |
| EOI | Expression of interest: "we are interested and able" |
| RFQ | Request for quotation: the need is clear, the buyer wants a price |
| RFP | Request for proposal: the problem is clear, the solution is open |
| ITT or tender | A formal call for bids. The usual word in the UK and India |
| RFx | Any of these papers |
| BAFO | Best and final offer: the last, improved offer |
| NDA | Agreement to keep shared information secret |
| MSA | Master services agreement: general legal terms for all jobs |
| SOW | Statement of work: scope, results, dates and price of one job |
| LOI | Letter of intent: "we plan to buy from you" |
| Addendum | An official change or answer that belongs to the RFP |

## Key takeaways

- The name of the paper is a hint. What it **asks for** decides.
- Read the rules, the points and the sample contract **before** the requirements.
- A missing form can cost more than a weak solution.
- A letter of intent can be binding, even if it's called a letter.
- Public buyers must follow published rules. Private buyers have more freedom.

## Five papers that ask you for something

Think of a family that plans a wedding dinner. First they ask three cooks what is possible. Then they ask for menus with prices. If they already know the menu, they only ask for the price.

| Paper | What the buyer knows | What you send back | What usually comes next |
|---|---|---|---|
| **RFI** | "We have a need, not a plan" | Short answers, options, a rough range, good questions | An RFP, or nothing |
| **EOI** | "We want a shortlist" | Proof that you're able: similar work, people, finances | A full request to the shortlist |
| **RFQ** | "We know exactly what we want" | A price for a fixed list | An order |
| **RFP** | "We know the problem" | Solution, team, plan, proof, price | Questions, talks, a choice |
| **ITT / tender** | "This is a formal competition" | A complete bid in the asked form | A choice by published rules |

The names are not used in the same way everywhere.

"And if the title is wrong?" asks Neha.

"Then ignore the title," says Arjun. "Look at what they want to get back." The picture starts there:

```mermaid
flowchart TB
  S["A request arrives"] --> Q1{"Does it ask for<br/>a price?"}
  Q1 -->|"No"| Q2{"Does it ask for proof<br/>that you are able?"}
  Q2 -->|"No"| I["Treat it as an RFI<br/>teach and ask"]
  Q2 -->|"Yes"| E["Treat it as an EOI<br/>show proof"]
  Q1 -->|"Yes"| Q3{"Is the solution<br/>open?"}
  Q3 -->|"No, fixed list"| R["Treat it as an RFQ<br/>price the list exactly"]
  Q3 -->|"Yes"| P["Treat it as an RFP<br/>solution, team, plan, price"]
```

- The first question separates learning from buying.
- The last question separates "how much?" from "how?". For example, "40 laptops of this type" needs a price. "Help our staff to work from home" needs a solution.

**Use the RFI well.** Lakeview had sent an RFI in spring. NeemTree answered with its standard brochure. "It's a very nice brochure," says Sandeep. "Did they ask for one?" asks Arjun.

A better answer names two or three ways to solve the problem, says what each one needs, and warns about one risk. Honest advice at this moment can help the buyer to write a clearer RFP.

> **Limit:** help at the RFI stage must stay fair. In the UK, a buyer must exclude a supplier if early talks gave it an unfair advantage that can't be avoided [1]. Share your advice openly, and never ask for secret information.

**Is your bid an offer?** This is general knowledge, not legal advice. In English law, the call for tenders is normally only an invitation. Your tender is the offer, and the buyer can accept it [2]. US federal buying treats a quotation differently: it isn't an offer. The government's order is the offer, and you accept it [3]. In practice: never send a number that you can't stand behind. For example, "about 500 credits" in a quick mail is still a number, and the client will remember it.

> **Mini-challenge:** a paper is called "RFQ". It says: "Describe your approach for moving our customer data, name your team and give a price." What is it really, and what do you do?

<details><summary>Answer</summary>

It works like an RFP, because the solution is open. Answer the approach and the team in full. Ask in writing how approach and price are weighed, because the paper may not say it.

</details>

## The papers between "you won" and the first working day

The choice of a winner isn't the start of the work. Count the steps between the proposal and the last line: that's how far "we won" is from "we start". The order is typical for private buying. Public buyers follow their own fixed steps.

```mermaid
sequenceDiagram
  participant B as Buyer
  participant V as Vendor
  B->>V: NDA, then the RFP
  V->>B: Questions in writing
  B-->>V: Answers, often to all bidders
  V->>B: Proposal
  B->>V: Shortlist, talk and demo
  V->>B: Best and final offer
  B-->>V: Letter of intent, sometimes
  B->>V: MSA with general terms
  V->>B: SOW for the first job
  Note over B,V: Work starts after signatures
```

"Which of these can I skip?" asks Neha.

"None," says Prakash. "But for each one, I ask only one question first." These are the questions, in the last column:

| Paper | What it settles | Question to ask |
|---|---|---|
| **NDA** | What stays secret, and how long | "May our partner firm see the files?" |
| **LOI** | The wish to buy | "Does it allow us to start, and who pays if the contract never comes?" |
| **MSA** | Liability, ownership of work, payment, how to end | "Which paper wins if the MSA and the SOW disagree?" |
| **SOW** | Scope, results, acceptance, dates, price | "Is every assumption from our proposal in here?" |
| **Work order** | A small job under the MSA or SOW | "Who can sign it, and up to what amount?" |

**Be careful with the letter of intent.** Under UK law it can be binding. That needs an offer with the main terms, acceptance, a price, and the will to be bound [4]. So Prakash reads it before anybody books people. For example, two developers who start three weeks too early are 30 person-days that perhaps nobody pays. Say this to the client:

> "Thank you for the letter. We're happy to prepare. Our people can start when the SOW is signed. They can also start earlier, if you confirm in writing that these days are paid, up to an agreed limit."

> **Limit:** a small job for a client you know well doesn't need all these papers. One work order under the existing MSA can be enough. More paper isn't more safety if nobody reads it.

You'll find contract models and liability in [Contract models and change](#win-contracts).

## Read an RFP in the right order

Most people begin with the requirements, because that's the interesting part. Begin with the lines that can stop you.

"So we read the boring part first," says Neha.

"The expensive part," says Arjun. This order works for one hour of first reading:

1. **Dates and time zone.** When do questions close? When is the last minute, and in whose time? For example, 12:00 in a US city is already late evening or night in Jaipur.
2. **What puts you out.** Look for "must", "shall", "mandatory", "will be rejected". Mark each one.
3. **Points.** What is scored, how, and by whom?
4. **Contact rules.** Who may you talk to?
5. **Budget and contract.** Is a budget named? Does the sample contract have open liability, long payment times or rules about where people may work?
6. **Requirements.** Now read them, and mark each one: clear, unclear, dangerous.
7. **Forms.** List every form, signature and copy that they want.

Write each finding with the page number. Then nobody has to search twice.

> **Mini-challenge:** on page 40 of an RFP, you find: "All data and all persons with access to data stay in the country." Your team is offshore. When do you raise this?

<details><summary>Answer</summary>

Today, before anybody writes a solution. It may stop the bid, or change the team and the price. Ask in writing: "May team members outside the country work with made-up test data?" The answer belongs in the bid decision.

</details>

## How the buyer picks a winner

Can the best solution lose? Yes, and nobody has to cheat. There are three common ways to choose:

- **Lowest price among the good ones.** Bids must pass a minimum. Then price decides. The new text for US federal buying says to avoid this for most knowledge work outside defence [5].
- **Trade-off.** The buyer may pay more if the extra benefit is worth it [5].
- **Points for quality and price.** India's rules for hiring consultants call it QCBS (quality and cost based selection). In the example of the manual, quality has a weight of 70%. It may never have more than 80% [6].

Here is an example with three bids. Quality points are your score divided by the best score. Price points are the lowest price divided by your price (numbers of the story; prices in credits).

| Bid | Quality score | Price | Quality points | Price points | Quality 70, price 30 | Quality 30, price 70 |
|---|---|---|---|---|---|---|
| A | 72 | 900 | 80.0 | 100.0 | 86.0 | **94.0** |
| B | 85 | 1,000 | 94.4 | 90.0 | **93.1** | 91.3 |
| C | 90 | 1,300 | 100.0 | 69.2 | 90.8 | 78.5 |

Let's follow bid B in small steps:

1. Quality: 85 ÷ 90 = 94.4 points.
2. Price: 900 ÷ 1,000 = 90 points.
3. Total: 94.4 × 0.7 + 90 × 0.3 = 93.1.

The bids are the same, but the winner changes with the weights. If price counts 30 of 100, a very low price can't save a weak answer.

"But C had the best solution!" says Neha.

"And the highest price," says Arjun. "The buyer told everybody the weights. C didn't do the calculation."

## Public and private buyers follow different rules

The same word can hide different rules. For example, a private company may talk about the price with one bidder only. In an "open" procedure in the UK, nobody negotiates. Use the table for a first orientation, not as legal advice.

| Buyer | What to know |
|---|---|
| **US federal** | The buying rules (FAR) are being rewritten. Check the current text. A loser can ask for a debrief within 3 days of the award notice [5] |
| **US city or city company** | Its own purchasing rules and state law. The rules are usually in the RFP. Ask if they are not |
| **UK public** | The Procurement Act 2023 has been in force since 24 February 2025 [7]. Scotland has its own rules. An "open" procedure has one stage and no negotiation. In a "competitive flexible" one, the buyer designs the stages [8]. The lowest price doesn't have to win [9] |
| **India, ministries** | IT projects are normally bought under the rules for consultants. There, the cheapest qualified bid is the default, and other methods need a reason. For IT services, the manual allows points for quality and price. States have their own rules [6] |
| **Private company** | No public law on the method. The buyer may negotiate with one bidder, change the steps or stop |

## What you can do before the RFP arrives

The time before a tender is the time when people can still talk freely about their problem. An RFP often shows what the buyer already decided.

Think of a kitchen fitter. It's easier to help before the drawing is finished than after the order is placed.

Useful work before the RFP:

- Talk to the people who do the daily work, not only to the managers.
- Read public plans, budgets and earlier tender notices.
- Ask what they tried before, and why it stopped.
- Offer something useful, such as a short workshop or a list of common risks.
- Decide early if you'd bid, and find partners for the parts you lack.

There's a clear limit. Don't ask for secret information about the tender. Don't write rules that only your company can meet. Don't offer gifts.

Public buyers often follow strict rules about early talks, so that no supplier gets an unfair lead. Use the open ways that the buyer offers, such as supplier days and written questions. Ask your legal team when you aren't sure.

For example, you send a public water company a one-page list of risks in moving billing data. You offer the same talk openly to whoever asks on their side. This example is for illustration.

The common mistake is to wait for the RFP, and then learn the client's problem in ten days. The other one is to think that early talks mean you've already won. You still have to pass the [bid or no bid](#win-qualify) check.

## A worked example: the card for Lakeview Water

On Tuesday afternoon, Arjun and Neha fill in one page.

"One page for seven files?" asks Neha.

"One page that people will really read," says Arjun. Copy it, and replace the answers (numbers of the story).

```text
RFx CARD                      Filled by: Arjun, Neha      Day 2
Client and paper    Lakeview Water, city water company. RFP (not an RFQ).
Need in one line    90,000 households should manage water service online,
                    and field teams should get work orders on a phone.
Must stay           The old billing system.
Dates               Questions: day 10. Bid: day 25, 12:00, city time.
                    (working days, counted from Monday, day 1)
How it is scored    100 points. Price 30. The other 70: solution, team,
                    experience, security and accessibility.
What puts us out    Unsigned forms. Late upload. Contact outside James.
Budget              Named and fixed.
Contact             James, procurement. In writing only.
                    Answers go to all bidders.
Contract            Sample in file 6. The proposal becomes part of it.
Forms               5 forms, 3 signatures. Owner: Prakash.
Biggest unknown     May people outside the country see customer data?
Next step           Bid or no-bid meeting on day 3.
```

Three things change because of this card:

- Sandeep doesn't call Jennifer. The question about customer data goes to James in writing.
- Neha's price sheet isn't thrown away. It waits for the estimate.
- Prakash asks for the signatures now, because Rajesh, the CEO, travels from day 22.

One thing can't be repaired now. The answer in spring was a brochure, so the RFP was written without NeemTree's advice. Other bidders may know Lakeview much better. Whether it makes sense to bid is the next question: [Bid or no bid?](#win-qualify)

## What goes wrong

Sandeep reads the list and counts quietly. "I've made four of these six," says Sandeep. "The brochure was the most expensive one."

| Mistake | What you see | What to do |
|---|---|---|
| An RFP is treated as a price request | A price sheet on day 1 | Fill in the card first |
| An RFI gets a brochure | No answer, and an RFP that fits others | Send options, one risk and good questions |
| Friendly calls during the quiet time | A warning from procurement, or you're out | One contact person, in writing |
| Time zone read wrong | The upload is closed | Write both times on the card. Aim for two days early |
| An addendum is missed | You answer the old question | One person checks the portal every day |
| Work starts on a friendly letter | Unpaid weeks | Ask for a signed SOW or a paid limit |

## Say it in an interview

**What is the difference between an RFI, an RFP and an RFQ?**

> "It depends on what the buyer already knows. With an RFI, they're still learning, so I send options, risks and good questions. With an RFP, they know the problem but not the solution, so I send a solution, a team, a plan, proof and a price. With an RFQ, they know exactly what they want, so I price the list. I don't trust the title alone. I look at what the paper asks for and how it's scored."

Put your own example here: a request where the title and the content were different, and what you sent back.

**You get a 60-page RFP. What do you do on the first day?**

> "I read it in the order of danger. First dates and time zone, then the rules that put us out, then the points, the contact rules and the sample contract. After that I read the requirements. I put everything on one page with page numbers, including the biggest unknown. That page goes to the bid meeting. It helps us to decide quickly, and nobody writes a solution for a bid that we can't win or can't deliver."

Put your own example here: a line in an RFP that you found early and that changed the plan.

**The client sends a letter of intent and wants you to start on Monday. What do you say?**

> "I'm happy about the letter, and I read it with our legal team first. It may be binding, or it may promise us nothing. So I ask two things. Does it allow us to start? Who pays for the days if the contract isn't signed? I offer a small paid start with a limit, or only the preparation. The client gets speed, and we don't carry the whole risk. I write the agreement down on the same day."

Put your own example here: a start before the signature, good or bad, and how the days were paid.

## Check your understanding

**1. A buyer asks for options and doesn't ask for a price. Which paper is it, and what is a good answer?**

<details><summary>Answer</summary>

An RFI. Send two or three options, what each needs, one honest risk and good questions. Don't send only a brochure.

</details>

**2. Why does Arjun read the sample contract before the requirements?**

<details><summary>Answer</summary>

Because it can stop the bid or change the price. Lakeview's contract also says that the proposal becomes part of it. So every sentence can become a promise.

</details>

**3. In the example with three bids, who wins if quality counts 70 and price 30?**

<details><summary>Answer</summary>

Bid B with 93.1 points. If price counts 70, bid A wins with 94.0.

</details>

**4. What is the difference between an MSA and a SOW?**

<details><summary>Answer</summary>

The MSA has the general legal terms for all jobs. The SOW describes one job: scope, results, dates and price.

</details>

## Self-check

- Which request on my desk has a title that doesn't match its content?
- Do I know the order of papers in my current contract, and which one wins if they disagree?
- For the last RFP I saw, can I say in one sentence how it was scored?

Next: [Bid or no bid?](#win-qualify) To practise the talk with a buyer, see [Influencing and negotiation](#daily-influence-negotiation).

## Sources

1. [Guidance: Preliminary Market Engagement](https://www.gov.uk/government/publications/procurement-act-2023-guidance-documents-define-phase/guidance-preliminary-market-engagement-html), UK Cabinet Office.
2. [Invitation to treat](https://en.wikipedia.org/wiki/Invitation_to_treat), Wikipedia, part on tenders. There are exceptions.
3. [FAR 13.004, Legal effect of quotations](https://www.acquisition.gov/far/13.004), US government.
4. [Revisiting letters of intent](https://cms.law/en/gbr/legal-updates/revisiting-letters-of-intent), CMS law firm, UK.
5. [FAR Overhaul, Part 15 model text](https://www.acquisition.gov/far-overhaul/far-part-deviation-guide/far-overhaul-part-15), US government. The formal rules were still in progress in December 2026.
6. Manual for Procurement of Consultancy Services, second edition, Ministry of Finance, India, 2025, parts 4.2 and 9.9 ([copy](https://www.staffnews.in/wp-content/uploads/2025/08/MfPoCS_2025.pdf)). The ministry adds notes to it, so check for a newer version.
7. [Transforming Public Procurement](https://www.gov.uk/government/collections/transforming-public-procurement), UK government.
8. [Guidance: Competitive Tendering Procedures](https://www.gov.uk/government/publications/procurement-act-2023-guidance-documents-define-phase/competitive-tendering-procedures-html), UK Cabinet Office.
9. [Guidance: Assessing Competitive Tenders](https://www.gov.uk/government/publications/procurement-act-2023-guidance-documents-procure-phase/assessing-competitive-tenders-html), UK Cabinet Office.
