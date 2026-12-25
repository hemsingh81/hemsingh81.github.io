---
title: Ch 8 · Contract models and change
track: Winning the work
date: 2026-12-24
summary: Seven contract models, who carries the risk in each one, and how to handle change without fights. With the same project calculated in four models and a complete change request.
---

"Sure, it's small." It's a friendly sentence, and everybody in the call likes you for it. The bill comes months later, and often it goes to a person who wasn't in the call. After this page, you can choose a contract model that fits the risk. And you can say something that is just as friendly, and much cheaper.

This is general knowledge, not legal advice. For a real contract, ask your legal team.

## Learning objectives

After reading this page, you'll be able to:

- Compare seven contract models by who carries the risk
- Calculate what a delay costs each side in four of them
- Choose a model that fits how clear the scope is
- Write a change request that a client can decide in one meeting
- Read the contract parts that an architect must know
- Say no to free extra work and stay friendly

## In short

A contract model answers one question: **who pays when the work takes longer?** In a fixed price, the supplier pays. In time and materials, the client pays. All other models share the risk in some way.

Choose the model by the **clarity of the scope**. Clear scope fits a fixed price. Unclear work needs a model where both can learn. And every model needs a rule for change, because change will come. A good rule is short: write the wish down, show the effect, offer options, get a signature, then start. If you agree this rule in the first week, nobody feels attacked later.

## The story

Thursday, 14:00 in Jaipur. Mohan shares the screen. "The first handover at SteppeStar is in nine weeks, and we are three weeks behind. I've looked for the reason since Monday."

"And?" asks Arjun.

Mohan opens a list with nine lines. "A new column in the certificate, 4 days. A second language on the print, 6 days. A filter for vendor names, 3 days. And so on. Each time somebody asked in a call, and each time I said: sure, it's small."

"How much is it together?"

"Forty-six person-days."

Arjun looks up. "Did Linda sign any of this?"

"Linda doesn't even know."

Linda is responsible for contracts at SteppeStar. Mohan calls the same afternoon and explains the list. The line is silent for a while.

"I see nine changes," says Linda, "and not one request. My people asked for them, that's true. But I can't pay for something that I never approved. Would you?"

"No," says Mohan. "I wouldn't."

"I'm not angry about the work," says Linda. "I'm angry that I learn about it now. And there is a tenth one, isn't there?"

There is. This morning, Robert's team asked for a second signature on each certificate. "It's only a small box," they said.

Mohan looks at the box on the screen. This time, the answer is not "sure". (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Scope | What is in the work, and what isn't |
| Fixed price | One price for an agreed scope |
| T&M | Time and materials: the client pays for the days that are used |
| Cap | The highest amount that the client pays |
| Target cost | An expected cost. Both sides share what is above or below it |
| Outcome | A result for the client, for example fewer calls |
| Milestone | A checked point in the work, often with a payment |
| Change request | A written wish with its effect and a decision |
| Acceptance | The client confirms: this fulfils the contract |
| SOW | Statement of work: scope, dates and price of one job |
| Liability | How much you must pay if you cause damage |

## Key takeaways

- A model decides **who pays for surprises**. It doesn't make surprises go away.
- Fixed price needs a clear scope. Without it, both sides fight about words.
- Every change needs four things: **request, effect, options, signature**.
- Offer a **swap** of equal size. It is often the best answer.
- Agree on acceptance and change in the **first week**, when everybody is relaxed.

## Seven models and their risks

Think of a taxi. With a meter, a traffic jam costs you: that's time and materials. With an agreed price to the airport, the same jam costs the driver: that's a fixed price. So read the third column first. "Main risk" means: who pays for the jam, when the work is larger than expected.

| Model | Good when | Main risk on | Watch out for |
|---|---|---|---|
| Fixed price | Scope is clear and stable | Supplier | Price contains money for risk. Changes need paper |
| Time and materials | Discovery, or the scope is open | Client | The client needs to see progress every two weeks |
| T&M with a cap | Some clarity, and the client needs a limit | Shared, then supplier | Above the cap you work for free |
| Capacity (a team for each month) | Long product work with its own backlog | Client for the result, supplier for the people | A busy team is not yet a result |
| Milestones | Work with clear checkpoints | Supplier, because money comes late | "Done" must be clear before you start |
| Target cost | Result is known, the way is open | Shared by a formula | Both must open their books |
| Outcome | Result can be measured, and you can influence it | Supplier | Many other things change the result too |

CarePetal is an example of the capacity model: it has its own engineers and releases every two weeks. A fixed scope for a year would only slow it down.

To find a first candidate, answer one question honestly: is the scope clear? "We'll see on the way" means no.

```mermaid
flowchart TB
  A{"Is the scope clear<br/>and stable?"}
  A -->|"Yes"| B["Fixed price,<br/>paid for each release"]
  A -->|"Partly"| C{"Does the client<br/>need a limit?"}
  C -->|"Yes"| D["Days with a cap,<br/>or target cost"]
  C -->|"No"| E["Time and materials"]
  A -->|"No, still learning"| F["Short discovery<br/>on time and materials"]
  F --> A
  A -->|"It never ends,<br/>a product grows"| G["Capacity:<br/>a team for each month"]
```

You can also mix models. A common way is discovery on time and materials, and then a fixed price for each release.

> **Limit:** an outcome contract sounds modern, but be careful. For example, the goal is "20% fewer calls". Then the city raises the water price, and calls go up. Your work was good, and you don't get paid for it. Accept it only when you can influence the result, and when the start value is measured.

## One project in four models

Here you see how the models behave. The project is Lakeview Water from [the estimate](#win-estimate-case) and [the price](#win-pricing). The full cost for 1,200 days is 44,350 credits, and the price is 55,550. We calculate what happens if the work needs fewer or more days.

These are the rules of the four models:

- **Fixed price:** the city always pays 55,550.
- **T&M:** the city pays for each day. The rate is chosen so that 1,200 days cost the same 55,550.
- **T&M with a cap:** the same, but never more than 55,550.
- **Target cost:** both share a saving or an overrun 50 : 50, compared with a cost of 44,350. The city never pays more than its budget of 60,000.

In each field you see what the city pays in credits, and NeemTree's margin.

| Real effort | Fixed price | T&M | T&M with a cap | Target cost |
|---|---|---|---|---|
| 1,000 days | 55,550 · 32.2% | 47,206 · 20.2% | 47,206 · 20.2% | 52,219 · 27.8% |
| 1,076 days (plan) | 55,550 · 27.6% | 50,376 · 20.2% | 50,376 · 20.2% | 53,485 · 24.8% |
| 1,200 days (offer) | 55,550 · 20.2% | 55,550 · 20.2% | 55,550 · 20.2% | 55,550 · 20.2% |
| 1,300 days | 55,550 · 14.2% | 59,722 · 20.2% | 55,550 · 14.2% | 57,216 · 16.7% |
| 1,450 days | 55,550 · 5.2% | 65,980 · 20.2% | 55,550 · 5.2% | 59,714 · 11.8% |

"Say we finish early, with 1,000 days," says Mohan. "Which model do I want then?"

"The fixed price," says Arjun. "32.2% margin in place of 20.2."

"And with 1,450 days?"

"Then you want time and materials. But you must choose before you know."

That's the whole problem of this table. Now column by column:

- **Fixed price** rewards good work and punishes a bad estimate. The city has a safe number, but it pays the reserve even if nothing goes wrong.
- **T&M** gives the supplier the same margin always. So the client asks: "Why should you hurry?" Show progress often.
- **T&M with a cap** gives the city the best of both. The supplier has the risk above the cap, but no reward below it. Ask for something in return.
- **Target cost** gives both sides a reason to save. It needs trust and open books.

> **Mini-challenge:** a client wants T&M with a cap, and the cap is your fixed price. Is this fair?

<details><summary>Answer</summary>

Not really. You carry the full risk above the cap, but you lose the reward below it. Ask for a higher cap, for a share of the saving, or for a cap only for the clear part of the work.

</details>

**Look at the cash too.** Lakeview pays for each accepted release. By the end of month 5, NeemTree has worked 576 days. That is about 19,200 credits of cost. Until then, only 10% of the price has arrived, 5,555 credits. So NeemTree pays more than 13,600 credits in advance. The project is healthy, and the bank account is not. Tell finance early.

## Agile work inside a contract

Many clients want a fixed price *and* a flexible backlog. This can work with three ideas.

**1. Fix time, cost and quality. Let the functions move.** The DSDM method does this with four groups: must, should, could, and won't this time. Its guidance says that must-haves typically take no more than 60% of the effort, and could-haves around 20%. For example, paying a bill is a must. Choosing a colour for the page is a could.

"One of my clients had forty wishes," says Mohan, "and forty musts."

"Then nothing could move," says Arjun. "Except the date."

**2. Swap for free.** Jeff Sutherland, one of the authors of Scrum, calls it "change for free". The client may put in something new if something of the same size goes out that hasn't started yet. It works like a full suitcase: the second coat goes in when the boots come out. In the same idea, the client may stop early and pays a fee. The often named 20% of the remaining price comes from one example. It isn't a standard.

**3. Pay for working releases, not for sprints.** UK government guidance on agile contracts says this clearly. It also says that the client keeps the backlog, and that the contract should allow an exit after a sprint cycle without high cost.

> **Limit:** the free swap works only if somebody at the client can decide what goes out. Without an active product owner, only the "in" side grows. Then use normal change requests.

## Change control that people accept

A **change request** is not a weapon. It's a decision paper. Look where the word "work starts" stands in the path: at the very end.

```mermaid
flowchart TB
  A["Wish, from anybody"] --> B["Write it down<br/>same day, two lines"]
  B --> C{"In the scope?"}
  C -->|"Yes"| D["Do it, no extra cost"]
  C -->|"No, or not clear"| E["Effect: days, date, risk<br/>within three working days"]
  E --> F["Options: pay, swap, later"]
  F --> G{"Client decides"}
  G -->|"Yes"| H["Signature, plan changes,<br/>then work starts"]
  G -->|"No"| I["Keep it in the list<br/>with the reason"]
```

Four habits make it easy:

1. **Agree it in week 1.** Show the path in the kick-off, with an invented example.
2. **Give the client an allowance.** For example, 20 days for small wishes. Use it openly, and report the rest each month.
3. **Write down free work too.** "This one is on us, 2 days." Then both sides see the total.
4. **Never blame the person who asked.** A wish is information about a need. For example, somebody who wants an export to a spreadsheet may only miss one number on the page.

Say this when somebody asks for "only a small thing" in a call:

> "I've written it down. It sounds useful. I'll send you the effect by Tuesday, and then you decide. We don't start before that, so that your date stays safe."

Sometimes the change comes from a broken condition, not from a wish. At Lakeview, the usable test copy of the billing system came seven weeks late. This was assumption A3 in the offer. Mohan showed 22 extra days with their reasons. The city agreed to pay for them: 22 × 42 = 924 credits. Without the written line and its date, this would have been a fight.

> **Mini-challenge:** a change needs only half a day. Do you write a change request?

<details><summary>Answer</summary>

Not a full one. Take it from the allowance, and write one line in the list: date, wish, who asked, half a day. Nine such "small" things became 46 days in the story.

</details>

## The clauses that an architect should read

You don't have to be a lawyer. But you must know the lines that your team lives with. For example, the client's tester is away for three weeks. Without a time limit for acceptance, your payment is away too. Take the questions in the middle column to your legal team.

| Clause | Your question | A better version |
|---|---|---|
| Acceptance | Who tests, against what, in how many days? What if nobody answers? | "The client tests for 10 working days. Without a written list of faults, the release is accepted" |
| Assumptions | Are they part of the contract, or only in our slides? | An annex with owner, date and effect |
| Warranty | How long, and what counts as a fault? | "Three months, for differences from the agreed description" |
| Ownership of code | What about the tools that we bring? | The client owns the new code. We keep our old tools and give a licence |
| Liability | Is there a limit? What isn't limited? | Your legal team decides |
| Exit | What do we hand over, and who pays for the time? | A list and a number of days |
| Data and AI | Where does the data stay? May anybody train a model with it? | One clear sentence for each |

About limits on liability: a limit often doesn't protect against fraud. In the case of Sky against EDS, a manager promised a date without a proper basis. In 2010, an English court found this statement fraudulent. The limit in the contract didn't apply to it. The lesson for you: write down how you got each date. More public cases are in [eight case studies](#win-cases).

## When an invoice isn't paid

You delivered, you sent the invoice, and the money doesn't come. This isn't only a job for finance. The reason is often in the project, and you're the person who can see it.

Think of a tailor who isn't paid for a suit. The customer may have no money, but more often a sleeve is too long and nobody said so.

Find the reason first. The table shows the usual ones.

| Reason | What you check | What helps |
|---|---|---|
| The invoice can't be processed | Order number, address, the right portal | Send it again, corrected |
| The work isn't accepted | Is there a written acceptance? | Close the open points, then ask for it |
| Part of it is disputed | Which line, and why? | Ask to be paid for the rest now |
| Nobody has pushed it | Who approves payments? | Call that person, kindly |
| The client can't or won't pay | Older invoices, news from your finance team | Tell your own leaders today |

Then follow steps that your firm has agreed **before** any trouble:

1. A polite reminder a few days before the due date.
2. A call on the first late day, to learn the reason.
3. A written note from the project lead to the client's owner.
4. A talk between senior people on both sides.
5. A decision by your leaders and contract team on interest, or on pausing work.

For illustration, Lakeview pays for each accepted release. An invoice of 8,000 credits is 20 days late. Arjun learns that one of its twelve functions is still disputed. He asks James, who leads procurement there, to pay the part that isn't disputed, if the contract allows that. He also gives the disputed function an owner and a date.

Never stop work on your own, and never hold back code or access to force payment. That may break the contract. The law on late payment also differs by country, so ask the contract team.

The common mistake is silence, because nobody wants to upset the client. Three months later the team has done much more unpaid work. Good terms help: a short acceptance time, smaller invoices and a named person for payments.

## Act before a contract renews by itself

Many software and service contracts continue for another term unless somebody gives **notice**. Notice is a written message that you won't continue. It must arrive by a fixed date, often weeks before the end.

Think of a gym membership that you no longer use. It doesn't stop because you stay at home.

When you find a paid tool that people hardly use, look at the dates before the opinions.

1. Read the notice date, the way to send notice and the renewal term. Ask the contract team.
2. Look at real use: how many people, doing what, how often.
3. Ask the users and the others. What do they use instead, and why?
4. Choose: end it, keep fewer licences, or keep it with a real plan to introduce it.
5. Before access stops, export your data and test that you can read it.

The money already paid doesn't count in this choice. It's gone in every option. Compare only what each option costs and gives from now on.

A low number isn't proof that the tool is useless. A few users may run one important task with it. Or nobody was trained.

If the date is very close, ask the supplier for a short extension in writing. Don't assume that you'll get one.

Say you run 500 licences and 40 people use them. One choice is 60 licences for one year, with a review after six months. The numbers are for illustration.

The common mistake is to plan a big adoption campaign, and miss the notice date while you plan.

## A worked example

This is the tenth wish from SteppeStar, the second signature. Mohan and Arjun write one page, and Linda can decide in one meeting.

```text
CHANGE REQUEST  CR-10          SteppeStar · Online certificates
Date / from     Thursday / Robert's team
Wish            A second person signs each certificate, not only one.
Why             The operating team wants to confirm that it takes over.
In the scope?   No. The agreed description, page 14, has one signature.

Effect          Work     18 / 24 / 44 days (low / likely / high), expected 26
                Touches  certificate, rights, print, tests with five vendors
                Date     about two weeks. The first handover would be in danger.
                Risk     The shared integration changes too. Its owner must agree.

Options
 A  Do it now          26 days extra. The first handover needs a new date.
 B  Swap               In: second signature. Out: export to spreadsheet and
                       the vendor statistics, 25 days, not started yet.
 C  Later              After the first handover. Until then, the second
                       person signs a printed list once a day.

We recommend    B. Nobody needs the statistics before the first handover.
Decide by       Wednesday. After that, only A and C are possible.

Decision        [ ] A   [ ] B   [ ] C   [ ] no        Name, date: ____________
```

The expected effort comes from the formula with three numbers: (18 + 4 × 24 + 44) ÷ 6 = 26.3.

On Monday, Linda reads it with Robert. "So I pay nothing more, and I lose the statistics until autumn?"

"Yes," says Mohan. "And the date stays."

"Then why didn't we always do it like this?"

"Because I thought that saying yes is good service," says Mohan.

Robert signs option B. The box is no longer small, but everybody knows its size.

**And the 46 days?** Mohan and Linda go through the nine lines. For four of them, 24 days, there are e-mails from SteppeStar that clearly ask for the work. Linda takes these to a late approval, and SteppeStar pays them. The other 22 days stay with NeemTree. Mohan writes both numbers into the monthly report.

**One sentence still hurts.** The project is still two weeks behind, and one of Robert's people now says: "With you, everything needs a form." Mohan answers with the allowance: 15 days for small wishes, without a form, only with a line in the list.

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Fixed price for an unclear scope | Each side has its own idea of a sentence | Paid discovery first, then a price for each release |
| "Sure, it's small" | Late project, no reason on paper | One line for every wish, same day |
| Change request as punishment | The client stops asking and starts to complain | Always bring options, also a free swap |
| The work starts before the signature | You pay for it, and trust is gone | Signature first, or stop at the end of the allowance |
| Nobody answers an acceptance request | The payment is blocked for weeks | A time limit in the contract, and a reminder on day 5 |
| Milestone "80% done" | Everybody reads it in another way | A milestone is something that the client can use or test |
| Assumptions only in the slides | "We never agreed to this" | Put them into the annex before the signature |

## Say it in an interview

**1. "Fixed price or time and materials: what do you prefer?"**

> "It depends on how clear the scope is. If it's clear and stable, a fixed price is good for both. The client has a safe number, and we earn from good work. If we still have to learn, I prefer time and materials, at least for discovery. Then I offer a fixed price for each release. Before I choose, I ask one question: who can really control this risk? If only the client can, for example access to an old system, it shouldn't sit in our price."

Put your own example here: a project where the model fitted well, or one where it didn't, and what it caused.

**2. "The client asks for something outside the scope. What do you do?"**

> "I don't start with the contract. First I ask what the need is, and why now. I write the wish down on the same day. Within three days I bring the effect: days, date and risk. Then I offer options. We can do it for extra money, swap it with something of the same size, or do it later. The client decides and signs, and then we start. For very small things we have an agreed number of days, so that nobody needs a form."

Put your own example here: a change where the swap or the later date was the best answer.

**3. "Tell me about a mistake with scope."**

> "Early in one project we said yes to many small wishes in calls. Each one was only a few days. Together they were weeks, and the person responsible for the contract didn't know about them. I called and explained it openly, with a list. We agreed on a part, and we carried the rest. Since then I write down each wish on the same day, also the free ones. And I show the way for changes in the kick-off, before anybody needs it."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a true story of extra work that nobody approved, with its size and your new habit.

## Check your understanding

**1. The work takes 100 days longer than planned. Who pays in a fixed price, and who in T&M?**

<details><summary>Answer</summary>

In a fixed price, the supplier pays, because the price stays the same. In time and materials, the client pays for the extra days.

</details>

**2. Why does a fixed price often look expensive?**

<details><summary>Answer</summary>

It contains money for risks. The client pays it also when nothing goes wrong. In return, the client has a safe number.

</details>

**3. What are the three options in a good change request?**

<details><summary>Answer</summary>

Do it now for extra money or time, swap it with work of the same size, or do it later. "No" is always possible too.

</details>

**4. Why could Mohan get 924 credits for the late test copy?**

<details><summary>Answer</summary>

The assumption was part of the offer, with an owner, a date and an effect. Mohan could show 22 extra days that came from the delay. The other extra days were NeemTree's own mistake, and Mohan didn't ask for them.

</details>

## Self-check

- Which small wishes did my team accept this month, and are they written down?
- Do I know the number of days that my client has to accept or reject a release?
- Which assumption in my contract has no date?

Next: what do you promise for the time after go-live? See [promises you can measure](#win-promises). How to report changes every month is in [status, risks, steering and change requests](#dl-governance).

## Sources

- Cabinet Office, UK, [Risk Allocation and Pricing Approaches](https://www.gov.uk/government/publications/the-sourcing-and-consultancy-playbooks/risk-allocation-and-pricing-approaches-guidance-note-html), updated November 2026
- Cabinet Office, UK, [Contracting for Agile](https://www.gov.uk/government/publications/the-digital-data-and-technology-playbook/contracting-for-agile-guidance-note-html), 2023
- Agile Business Consortium, [MoSCoW prioritisation](https://www.agilebusiness.org/?p=1907): the 60% and 20% of DSDM
- Published Patterns, [Change for Free](https://sites.google.com/a/scrumplop.org/published-patterns/value-stream/product-backlog/change-for-free) and [Money for Nothing](https://sites.google.com/a/scrumplop.org/published-patterns/value-stream/product-backlog/money-for-nothing): ideas of Jeff Sutherland
- Pinsent Masons, [guide to BSkyB v EDS](https://www.pinsentmasons.com/out-law/guides/bskyb-v-eds)
- The calculations use numbers of the story and were made with a script.
- GOV.UK, [Late commercial payments](https://www.gov.uk/late-commercial-payments-interest-debt-recovery): UK rules on payment terms and interest
