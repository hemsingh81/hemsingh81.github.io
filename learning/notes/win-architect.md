---
title: Ch 4 · The architect's part of a proposal
track: Winning the work
date: 2026-12-24
summary: What the architect brings to a bid. A one-page solution outline, honest lists of assumptions, dependencies and exclusions, questions to the client that change the design, numbers for quality, and proof.
---

"Integrate with billing." Three words in a request, one thin line on a whiteboard. Nobody in the room asks about them, because everybody thinks that they understand. After this page, you can find the words that decide about price, risk or date. And you can write down what you don't know, so that both sides read the same thing.

## Learning objectives

After reading this page, you'll be able to:

- Draw and write a solution outline that fits on one page
- Tell an assumption, a dependency and an exclusion apart, and word each one well
- Ask the questions that change the design, before the price is fixed
- Turn "fast" and "always available" into numbers
- Give a date or a promise only with a written basis

## In short

In a bid, the architect doesn't design everything. You find the **few decisions that change the price, the risk or the date**, and make them visible. You deliver five small things: a one-page outline, three lists (assumptions, dependencies, exclusions), questions to the client, risks with actions, and proof. The IT director, the lawyer, your estimator and the later team all read your sentences. If one is vague, each of them understands something different. So give it a number, an owner and a "what if not".

## The story

Monday, day 6. Arjun, solution architect, has filled the whiteboard for Lakeview Water: fourteen boxes, all neatly connected.

Ashok from finance looks at it for a while. "It's beautiful. Which of these boxes can ruin us?"

Arjun points at the big ones. "The portal. Or the app for field teams."

"No," says Amit, a senior developer. Amit holds a printed page. "It's this thin line between the portal and the old billing system. Under it you wrote 'integrate with billing'. I read the description in the RFP pack. It's from 2009. The system writes one file a day, at two in the morning."

"So?" asks Arjun.

"The RFP says that customers see their current balance. Say I pay at nine in the morning. What does the portal show at five past nine?"

Arjun looks at the line. "The old balance."

"Then I pay again," says Divya, the product owner. "Or I call the city, and I'm angry."

It's quiet in the room. Nobody had asked one question about these three words.

"Can it answer live today?" asks Ashok.

"We don't know."

"What does it cost if it can't?"

"We don't know that either," says Arjun. Then Arjun wipes the board clean. "I've drawn what we'd like to build. Now let's write down what we don't know."

## Words you need

| Word | Simple meaning |
|---|---|
| Solution outline | A short picture and text of the main parts and choices |
| Assumption | We believe it, and the price depends on it |
| Dependency | Somebody else must do it by a date |
| Exclusion | It's not in the price |
| Non-functional requirement | How well it works: speed, load, uptime, safety |
| Peak load | The busiest moment, not the normal day |
| Interface | The place where two systems exchange data |
| Queue | A safe waiting line for messages or jobs |
| Proof point | A true fact that shows you can do it |
| SOC 2 | A report by an auditor about a company's controls |
| ISO/IEC 27001 | A standard for information security, with a certificate |

## Key takeaways

- The thin lines between boxes are often the largest risk.
- One page with choices beats twenty pages with products.
- An assumption without a "what if not" protects nobody.
- Ask the question **before** you price the answer.
- Never give a date that you can't explain.

## Five things the architect delivers

"Only five things?" asks Ashok. "I expected eighty pages from you."

"In eighty pages, nobody finds the line that can ruin us," says Arjun.

| You deliver | It answers the client's question | Size |
|---|---|---|
| Solution outline | "What do we get, and why like this?" | 1 page, 1 picture |
| Three lists | "What must be true for this price?" | 10 to 20 lines |
| Questions | "Have they understood our problem?" | 5 to 10 |
| Risks with actions | "What can go wrong, and who acts?" | Top 5 |
| Proof | "Can they really do it?" | 2 or 3 points |

Your outline also feeds the [estimate](#win-estimate). If you can't size a line, it's a question or an assumption. For example, nobody can say how many days "integrate with billing" takes, so it can't stay three words.

> **Limit:** don't solve everything in the bid. If the client doesn't yet know what they need, offer a paid discovery (a short study) first. A detailed design on unknown ground only looks safe.

## The outline on one page

Begin with a picture that the client's IT director can explain to their boss. Use at most ten boxes and the client's words. Here is Arjun's second try. This time the lines have words on them, and those are worth more than the boxes.

```mermaid
flowchart TB
  C["Customer<br/>phone or computer"] --> P["Customer portal<br/>bills, payment, moving house"]
  P --> Y["Payment provider<br/>card data stays there"]
  P --> D[("Portal data<br/>copy of bills, contacts")]
  B["Old billing system<br/>stays as it is"] -->|"file at 02:00"| D
  P -->|"payments, once a day"| B
  O["Control room<br/>confirms an outage"] --> M["Message service<br/>queue, text, email"]
  M --> C
  O --> W["Work orders"]
  W --> A["App for field teams<br/>works without network"]
```

- The old billing system isn't changed. The portal works with a copy of its data. So during the day, the two can say different things.
- Card data never enters our system. So we can't lose it, for example in a log file that somebody forgot.

Then write the page. Copy this form, and replace the content:

```text
SOLUTION OUTLINE                 Lakeview Water            Version 2
Goal          Households manage their water service online. Field teams
              get and finish work orders on a phone.
Main parts    Portal, portal data, message service, work orders, app.
We don't touch   The billing system. It stays the owner of all bills.
Three choices, and what we rejected
  1. Daily copy of billing data.   Rejected: change the old system (risk).
  2. Payment page of a provider.   Rejected: own card form (more duties).
  3. App built for no network.     Rejected: website only (cellars).
Weak point    A bill or balance can be one day old. See A5.
Order         First: sign-in, bills, payment, outage messages, moving house.
              Second: work orders and the field app.
Open          Two questions to the client: Q-01 and Q-03.
```

"Why do you write down what we're not building?" asks Ashok.

"Because somebody at the city will ask," says Arjun. "For example: why don't you simply change the old system? Then the answer is already there."

The order can still change: in the last round of talks, moving house went into the second release. [Chapter 10](#win-orals) shows this trade.

**About card payments.** Even if a payment provider does the payment, the client keeps some duties under the card security standard PCI DSS [1]. So don't write "no card duties". Write "fewer card duties".

> **Mini-challenge:** a colleague wants to add "Kubernetes, Kafka and microservices" to the outline, to look modern. What do you ask?

<details><summary>Answer</summary>

"Which requirement needs this, and who will run it after we leave?" If there's a real reason, name the need first and the technology second. If not, it only adds cost and questions.

</details>

## Three lists that protect both sides

The three lists sound alike. The difference is who has to act.

- **Assumption:** "We think that it's like this." If it's wrong, the price or date changes.
- **Dependency:** "You, or another vendor, must do this by day X." If it's late, we're late.
- **Exclusion:** "This isn't in the price." If you want it, we'll offer it.

Good wording has four parts: the fact, the number, the owner, and what happens if it's different. Compare:

| Kind | Bad wording | Good wording |
|---|---|---|
| Assumption | "Client data is of good quality." | "A4: At least 95 of 100 customer records have a valid phone number or email. We check a sample in week 2. If fewer are valid, finding the missing ones is a change with its own price." |
| Assumption | "Integration with billing is possible." | "A5: The billing system gives one complete file each night by 02:00. Balances are as of last night. If you want live balances, we'll price them as option 1." |
| Dependency | "The client provides support." | "A3: Lakeview gives us a usable test copy of the billing system by the end of month 1. Owner: Jennifer. If it's late, the portal date moves by the same number of days." |
| Dependency | "Timely feedback is expected." | "A1: Lakeview names one product owner, who answers questions within 3 working days. After that, we continue with our proposal and note it." |
| Exclusion | "Anything not mentioned is excluded." | "E1: Changes inside the billing system aren't included. We read its files and don't touch its code." |
| Exclusion | "Hardware excluded." | "E2: Phones and tablets for field teams, and their repair, aren't included. We name the models that we test." |

NeemTree keeps assumptions and dependencies in one numbered list. That's fine, if owner, date and effect are there.

The bad lines look like protection. Then Divya tests one of them in the room. "Good quality. How many wrong phone numbers in a hundred is that?"

"Five," says Amit.

"Twenty," says Ashok. "It's an old company."

"And what does Lakeview think?" Nobody knows. So the line protects nobody. It only moves the argument to a later month.

This is general knowledge, not legal advice: ask your legal team how the lists become part of the contract.

An assumption also needs work after the signature. Somebody must check it by a date. Most teams forget the branch "wrong", and they miss it in the first bad week:

```mermaid
flowchart TB
  A["Assumption in the bid<br/>number, owner, date"] --> C{"Checked by<br/>the date"}
  C -->|"true"| T["Close it<br/>tell the team"]
  C -->|"wrong"| S["Show the effect<br/>price, date, scope"]
  S --> D{"Client decides"}
  D -->|"change"| R["Change request"]
  D -->|"other way"| O["Smaller scope<br/>or an option"]
  D -->|"accept"| T
```

> **Limit:** too many assumptions kill a bid. If you write forty, the client thinks that the price is worth nothing. Keep those that change price, date or risk. Ask or decide the rest.

> **Mini-challenge:** improve this line: "The client will provide access to all systems in time."

<details><summary>Answer</summary>

For example: "A6: Lakeview gives six named people access to the test systems within 10 working days after the signature. Owner: James names the person. Without access, those people can't start, and the plan moves by the same number of days."

</details>

## Questions that change the design

Ask these before you price. If both answers lead to the same design, don't ask. Divya doubts Q-04 at first. "Why do we ask how long? No network is no network."

"If it's five minutes, the app waits and tries again," says Amit. "If it's a whole day, two people can change the same work order. Then we need a rule for who wins."

| # | Question to the client | If yes, or A | If no, or B |
|---|---|---|---|
| Q-01 | Can the billing system answer during the day, or only by a nightly file? | Live balance, more work at the interface | Balance as of last night, simpler |
| Q-02 | Who confirms an outage: a person or a control system? | A person: one simple screen | A system: a new interface with a security check |
| Q-03 | May people outside the country see customer data? | One team, everywhere | Made-up test data, and local people for support |
| Q-04 | How long are field teams without network? | Minutes: save and retry | A whole day: full offline data and rules for conflicts |
| Q-05 | How many households can one outage hit at once? | One street: simple sending | A whole district: queue and higher sending limit |
| Q-06 | Is Lakeview a city department or a special district? | City: its population sets the accessibility date | District: a later date, see the next part |

All bidders see the questions and answers, so keep the wording neutral. [Chapter 3](#win-response) shows how.

## Numbers in place of nice words

"The system must be fast" can't be built, tested or priced. Fast for whom? A bus is fast if you usually walk. Ask for numbers. If you get none, write your own assumption.

**How to find a number: outage messages** (numbers of the story). The RFP says "within 10 minutes". Lakeview has 90,000 households.

1. Assume that the largest outage area has 20,000 households.
2. Each gets one text and one email: 40,000 messages.
3. 10 minutes are 600 seconds.
4. 40,000 ÷ 600 = about 67 messages per second.
5. If the whole city is affected: 180,000 ÷ 600 = 300 per second.

"Who told you 20,000?" asks Ashok.

"Nobody," says Arjun. "If it's wrong, the city will correct it. People correct a wrong number. They don't fill an empty line."

Now you can also ask the sending service: "Is 67 per second allowed for our account? And 300?"

| Nice word | Number to ask for or assume |
|---|---|
| Fast | 95 of 100 page views under 2 seconds with 500 users at once |
| Always available | 99.5% per month, planned work not counted, measured by whom? |
| Safe data | Back in service within 4 hours, at most 1 hour of data lost |
| Easy to use for all | WCAG 2.1 level AA, tested with tools and with people |

**Accessibility can have a legal date.** In the US, a rule for state and local governments names WCAG 2.1 level AA for websites and apps, also when a vendor builds them. The date is 26 April 2027 for places with 50,000 people or more. It's 26 April 2028 for smaller ones and for special district governments [2]. That's why Q-06 matters. The client's lawyers decide which date counts.

More about targets and penalties is in [Promises you can measure](#win-promises).

## Risks, proof and security papers

**Risks.** Name the top five with an action and an owner. Name the ugly one first:

> "The largest risk is the nightly billing file. The description is from 2009, and we haven't seen the system. We need a test copy by the end of month 1. If it's late, you'll hear the new portal date from us in the same week."

**Proof.** A proof point is true, and the earlier client allows you to use it. If you have no reference in water supply, say so, and show the nearest thing.

**Security questions.** Buyers often send long lists. Keep your answers ready:

- **SOC 2** is a report by an independent accountant about controls [3]. It isn't a certificate.
- **ISO/IEC 27001** is a standard with a certificate. Certificates for the 2013 edition ended on 31 October 2025, so check for the 2022 edition [4].
- **CAIQ** is a question list of the Cloud Security Alliance. Version 4.1 from January 2026 has 283 questions [5].

Read the scope before you say "we're certified". For example, a certificate for one office says nothing about a team in another city.

**Dates and promises need a basis.** In a UK case, a manager of EDS told the broadcaster Sky that a system could go live in 9 months. In 2010, a court found that there was no proper basis for this, and that the statement was fraudulent. Four other claims failed. The contract's limit on damages didn't protect against fraud [6]. So write down how you got each date: who estimated, on which day, with which assumptions. If somebody wants a "nicer" date, say:

> "I can show you what we'd have to leave out for that date. I can't write a date that our own estimate doesn't support."

## Ask what the buyer really needs from you

A buyer may ask for a long security form or a certificate, even for a small trial. A certificate can cost much time and money. Don't say yes or no before you know the need.

Think of a friend who asks to borrow your car. Perhaps they only need one lift to the station.

Ask the buyer a direct question: "For a trial at this size, what do you need to know from us?" Then ask these:

1. Which data will the system hold, and is any of it personal?
2. Is this a trial, or the real service?
3. Who decides, and which rule do they follow?
4. Is the certificate a must for the trial, or for the later contract?

For a small trial without personal data, a short and honest paper may be enough. It can say where data is stored, who can reach it, how you back it up and what you don't have yet. Ask the buyer to confirm that in writing.

Then offer a path. "We can start the trial with these controls. If you roll it out, we'll plan the certificate, and we'll price it now."

Don't write "we follow best practice" or claim a certificate that's still in progress. And don't skip the question of law. Some data and some sectors have rules that a small size doesn't remove. Ask the legal team.

The common mistake is to treat every standard form as a final demand. The opposite mistake is to promise the paper and hope that nobody checks.

## One hour with a senior leader: what to ask first

You get one hour with the person who leads IT. They have heard many product talks. Your best use of the hour is to understand what must change, and what stands in the way.

Think of a doctor on a first visit. The good one asks what hurts and since when, before any talk about treatment.

Start with two open questions, and let the person talk:

1. **"What must be better in one year, and who will notice it?"** The answer gives you the goal and the people behind it.
2. **"What was your last serious problem? What happened, and who found it?"** If a customer found it, watching the systems is weak. If the same person repairs everything, knowledge sits in one head. No architecture picture tells you that.

Then ask short questions that change your design:

- Which main systems do you have, and what can they already do?
- How many connections between systems are there, and who owns them?
- How does your organisation earn its money, and is that changing?
- What do people do when the system is down?
- Which project failed before, and what did you learn from it?

The last one is worth the most. It shows what nobody will say yes to again.

Keep ten minutes at the end. Repeat in three sentences what you heard, and ask what you got wrong. Then agree one next step with a date.

The mistake people make is to bring forty slides. The leader learns something about you, and you learn nothing about them.

## A worked example: from a thin line to an honest promise

Back to the line "integrate with billing". Here is what the team does with it (numbers of the story).

**Day 9, the question.** Q-01 goes to James: "Page 22, requirement 7. Can the billing system give the current balance during the day? If not, when is the nightly file complete?"

**Day 13, the answer to all bidders:** "Only the nightly file, complete by 02:00. No change to the billing system is planned." The answer to Q-03 comes too: "Customer data stays in the country. People outside may work with made-up data."

**Day 14, the design.** Arjun and Amit choose three small things:

1. The portal shows "Balance as of last night, 02:00".
2. A payment through the portal appears at once as "Received today, not yet in your balance".
3. If a customer wants to pay the same bill twice on one day, the portal asks first.

**Day 15, the text in the proposal:**

> "Customers see their balance as of 02:00 last night. Payments made in the portal appear at once as 'received'. The portal warns before a second payment for the same bill. Payments made in other ways, for example at a counter, appear the next morning. (Assumption A5.) We don't change your billing system."

**What else changed.** Because of Q-03, the team in Jaipur works with made-up data. Work with real data must happen inside the country. Arjun tells Ashok the same day, because it changes the team and the price. The numbers of the whole bid are in [One estimate from start to end](#win-estimate-case).

"So nobody pays twice any more?" asks Ashok.

"Only somebody who really wants to," says Amit.

**What Arjun still worries about.** The balance is one day old, and some customers won't like it. The proposal says so openly on page 3. Jennifer, the IT director, will surely ask about it in the talk.

Before the text goes to the review, check your own part with this list. Copy it:

```text
ARCHITECT'S CHECK BEFORE THE REVIEW
[ ] Each line between boxes has: what data, how often, who owns it
[ ] Each assumption: fact, number, owner, what if not
[ ] Each dependency: person, date, effect of a delay
[ ] Speed, load, uptime and recovery have numbers
[ ] Each date has a written basis
[ ] Someone who will do the work has read it
```

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Assumptions hidden in an annex | "You never told us" in month 3 | Top five on the page with the price |
| Lists written on the last evening | Copied lines from another bid | Start the lists on day 6, and add to them daily |
| The architect promises alone | The team says "impossible" at the start | Someone from delivery reads and agrees |
| "Integration" as one box | The largest overrun of the project | One line in the list per interface |

## Say it in an interview

**What does an architect contribute to an RFP answer?**

> "I look for the few decisions that change price, risk or date. I draw one page with the main parts, and I say what we rejected and why. Then I write three lists: assumptions, dependencies and exclusions, each with a number, an owner and a 'what if not'. I send questions to the client before we price. I also help with risks, security answers and true proof. At the end, someone from the delivery team reads it, because they must live with it."

Put your own example here: a proposal or a design where one early decision changed the price.

**Give me an example of a good assumption.**

> "A bad one is 'the data is of good quality'. Nobody can check that. A good one says: at least 95 of 100 customer records have a valid phone number or email. We check a sample in week two. If it's less, the cleaning is a change with its own price. So there's a fact, a number, a date and a result. The client can say 'that isn't true' before we sign. That's exactly what I want."

Put your own example here: an assumption that was wrong, when you found it, and who paid.

**The client gives no numbers for load and uptime. What do you do?**

> "I ask once, in writing, with examples, because many people find it easier to correct a number than to invent one. If there's no answer, I calculate from things that we know, such as customers, busy hours and the largest event. I write the result as an assumption and design for it. I also say what a higher number would cost. So the client can choose, and nobody is surprised when the load test comes."

Put your own example here: a load number that you calculated yourself, and how close it was.

## Check your understanding

**1. "Lakeview gives us a test copy by the end of month 1." Is it an assumption, a dependency or an exclusion?**

<details><summary>Answer</summary>

A dependency. Somebody else must do something by a date. It needs an owner and the effect of a delay.

</details>

**2. Why was the thin line to the billing system more dangerous than the big boxes?**

<details><summary>Answer</summary>

Nobody had asked how often the data comes. The answer changes what customers see, the design and the price.

</details>

**3. 30,000 messages must go out in 5 minutes. How many per second?**

<details><summary>Answer</summary>

5 minutes are 300 seconds. 30,000 ÷ 300 = 100 messages per second.

</details>

**4. What does the Sky and EDS case teach about dates?**

<details><summary>Answer</summary>

Give a date only if you can show how you got it. Write down who estimated, when, and with which assumptions.

</details>

## Self-check

- Which thin line in my current design has no data owner and no "how often"?
- Which assumption from our contract has nobody checked yet?
- Can I explain how we got our next go-live date?

Next: [Estimation: seven methods and when to use them](#win-estimate). For the reasons behind a choice, see [Architecture decision records](#ea-adr-rfc).

## Sources

1. [FAQ 1604 on outsourced e-commerce payments](https://www.pcisecuritystandards.org/faqs/1604), PCI Security Standards Council.
2. [Web rule for state and local governments](https://www.ada.gov/resources/2024-03-08-web-rule/), US Department of Justice, with the dates changed in 2026.
3. [SOC 2](https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2), AICPA and CIMA.
4. [ISO 27001 transition](https://www.a-lign.com/resources/blog/iso-27001-transition), A-LIGN.
5. [CCM v4.1 transition timeline](https://cloudsecurityalliance.org/blog/2026/02/19/ccm-v4-1-transition-timeline), Cloud Security Alliance, 2026.
6. [BSkyB v EDS guide](https://www.pinsentmasons.com/out-law/guides/bskyb-v-eds), Pinsent Masons.
