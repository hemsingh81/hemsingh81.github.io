---
title: Ch 3 · Answer an RFP, step by step
track: Winning the work
date: 2026-12-24
summary: Five weeks from the RFP to the upload, day by day. With a compliance matrix, win themes, questions to the buyer, a weak and a strong answer to the same question, and the review rounds.
---

It's ten minutes before the deadline. The file is too big for the upload page. One form isn't signed, and two people have two different "last versions" open. After this page, you can plan five weeks so that this moment never comes. And you can write answers that a tired reader is happy to give points for.

## Learning objectives

After reading this page, you'll be able to:

- Plan five weeks backwards from the last minute
- Build a compliance matrix that nobody can forget
- Ask questions that help you and don't tell rivals your idea
- Write an answer that a tired reader can score
- Run review rounds that find problems early

## In short

An RFP answer is an exam paper with a deadline. The buyer reads several of them, with a score sheet beside them. So you make their work easy. First list **every** requirement in a matrix with an owner. Then agree on three win themes: what the client needs, what you do differently, and proof. Ask your questions early and in neutral words. Write each answer in the same order: answer, how, proof, limit. Let people who didn't write it score the draft, twice. Freeze the text in week 4. Upload two days early.

## The story

Friday, day 10, 16:00. The first review for Lakeview Water, the city water company. Divya, product owner and analyst, leads the bid. The draft has 71 pages from six writers.

Anita, head of delivery, didn't write a word of it. That's why Anita is here. Today Anita plays Jennifer, the IT director at Lakeview.

"Question 4.3," reads Anita. "How do you inform customers about a supply outage? How do you make sure that messages arrive when many households are affected? Eight points." Then Anita reads the draft aloud. "NeemTree Digital is a leading company with about 400 experts. We use modern cloud technology and proven best practice..."

After half a page, Anita stops. "I'm Jennifer. My street has no water. Do I get a message or not?"

Nobody answers.

"It's in the architecture part," says Arjun, the solution architect. "Page 52."

"Then I give 2 of 8, because I'm on page 23." Anita turns the page. "And requirement 31, work orders without network. Where is it?"

Divya searches for a minute. "Nowhere. Two people thought that the other one had it."

Sandeep, head of sales, looks at the calendar. Fifteen working days are left. "Do we need more pages?"

"No," says Divya. "Fewer. And one list that knows everything."

## Words you need

| Word | Simple meaning |
|---|---|
| Compliance matrix | A table with every requirement, your answer, the place and the owner |
| Mandatory | You must meet it, or you're out |
| Scored | It gives points, more or fewer |
| Win theme | Client's need + your difference + proof |
| Storyboard | A half-page plan of an answer before writing it |
| Executive summary | The first page or two, for people who decide |
| Clarification question | A formal question to the buyer during the bid |
| Pink review | An early check: does the plan or draft fit the request? |
| Red review | People score the draft as the client would |
| Gold review | The last check before you send it |
| Text freeze | After this moment, only errors are corrected |
| Debrief | The buyer explains your result after the decision |

## Key takeaways

- Work backwards from the deadline, and finish two days early.
- One matrix, one owner per line, no exceptions.
- The first sentence of an answer must answer the question.
- Say what you can't do. It makes the rest believable.
- Reviewers score and comment. They don't rewrite at midnight.

## Five weeks as a day plan

Read this plan from the bottom to the top, because that's how it was made. Day 1 is a Monday, and the bid is due on day 25 at 12:00, city time. Lakeview's own dates are fixed: questions until day 10, answers on day 13 (numbers of the story). This is how the plan should run. In the story, the matrix was missing on day 10, and everybody heard it.

| Days | What happens | Who leads | Result |
|---|---|---|---|
| 1–2 | Read the pack, fill in the card | Arjun | [One-page card](#win-rfx) |
| 3 | Bid or no bid | Rajesh | [Decision with conditions](#win-qualify) |
| 4 | Matrix ready, start meeting | Divya | Every line has an owner |
| 5–6 | Three win themes, storyboards | Divya, Sandeep | Half a page per answer |
| 6–8 | Solution outline, first list of unknowns | Arjun | [Outline and assumptions](#win-architect) |
| 9 | Send the questions, one day early. Start the [estimate](#win-estimate-case) | Sandeep, Arjun | Written questions, list of parts |
| 10 | Pink review | Anita | List of gaps |
| 11–15 | Write, first the parts without open questions. Finish the estimate | All | Complete draft |
| 13–14 | Read the buyer's answers, gate 3 | Divya, Anita | Matrix updated, yes or no again |
| 16 | Red review | Anita, two others | Scores and comments |
| 17–19 | Improve the answers that lose most points | Owners | Second draft |
| 19 | Price review | Ashok | Price and margin agreed |
| 20 | Text freeze | Divya | No new ideas after this |
| 21 | Gold review | Rajesh | "Send it" |
| 22 | Forms, signatures, file names, test upload | Prakash | Complete pack |
| 23 | Upload and written receipt | Sandeep | Done, two days early |
| 24–25 | Empty on purpose | | Time for a surprise |

Sandeep finds the last line. "Two empty days! Can we use them for the text?"

"No," says Divya. "They're for the problem that we don't know yet."

"Which problem?"

"If I knew it, it would have its own line."

The reviews also need care. Put them into the calendar on day 4, with names. For example, "red review, day 16, Anita and two others" will happen. "A review when we have time" won't.

```mermaid
flowchart TB
  M["Matrix<br/>day 4"] --> S["Themes and storyboards<br/>day 5 to 8"]
  S --> P{"Pink review<br/>day 10"}
  P -->|"gaps"| W["Write in full<br/>day 11 to 15"]
  W --> R{"Red review<br/>day 16"}
  R -->|"scores"| I["Improve the weakest<br/>day 17 to 19"]
  I --> F["Text freeze<br/>day 20"]
  F --> G{"Gold review<br/>day 21"}
  G -->|"send it"| U["Upload<br/>day 23"]
```

> **Limit:** this is a plan for a mid-size bid. If you have eight days, keep the matrix, one scoring review and the free last day. Drop the storyboards. If you can't even keep those three, think again about the bid.

## The matrix that forgets nothing

A compliance matrix is a shopping list for the whole family. Without it, everybody buys bread and nobody buys milk. Go through the RFP line by line. Copy every sentence with "must", "shall", "should" or "describe". Give each one a number and an owner.

Here are six lines from the matrix for Lakeview, after the first review (numbers of the story):

| ID, page | What the RFP says | Type | Our answer in one line | Place, owner | Status |
|---|---|---|---|---|---|
| R-07, p. 22 | Customers see their balance and 24 months of bills | Must | **Yes, with a limit:** data comes from the nightly file, so it can be one day old | 3.2, Arjun | Assumption A5 |
| R-12, p. 23 | Customers pay by card or bank transfer | Must | **Yes:** on the page of a payment provider, no card data with us | 3.4, Arjun | Done |
| R-19, p. 25 | Outage messages by text and email within 10 minutes | Scored, 8 | **Yes:** counted from the moment your control room confirms the outage | 4.3, Divya | Rewrite |
| R-31, p. 29 | Field teams finish a work order without network | Scored, 6 | **Yes:** the app saves the work and sends it later | 5.1, was empty | New owner: Arjun |
| R-40, p. 33 | Portal meets WCAG 2.1 level AA | Must | **Yes:** tested by tools and by people | 6.2, Divya | Done |
| F-03, p. 14 | Signed form that all addenda were read | Form | Signed after the last addendum | Annex C, Prakash | Waits for day 13 |

Learn three things from these lines:

- "Yes, with a limit" is a proper answer. "Yes" to everything isn't believable, and it can become part of the contract.
- A form is a requirement too. For example, one missing signature on F-03 can stop a bid with a perfect solution.
- An empty owner is the most expensive cell in the table. R-31 nearly lost 6 points because two people were polite and waited for each other.

Use four codes only: **Yes**, **Yes with a limit**, **No, but here is another way**, **No**. If a "must" gets a "No", stop and talk to Rajesh.

> **Mini-challenge:** the RFP says on page 25 "within 10 minutes" and on page 61 "within 15 minutes". What do you write in the matrix?

<details><summary>Answer</summary>

Write both lines with their pages, and ask the buyer in writing which one counts. If there's no answer in time, plan for the stricter one, 10 minutes, and say so in your assumptions.

</details>

## Questions that help you, not your rivals

"Can I ask if they'd like our offline app?" says Arjun.

"You can," says Sandeep. "Then on day 13 every rival knows that we have one."

At Lakeview, all bidders see all questions and answers. So ask about the need, not about your solution.

| Tells too much | Neutral, and just as useful |
|---|---|
| "Can we use our offline app that syncs by itself?" | "How long are field teams without network on a normal day?" |
| "Would you like a public outage map without login?" | "Who must receive outage news: account holders only, or everybody?" |
| "Your budget is too small for all this, isn't it?" | "If not everything fits the named budget, which functions come first?" |

Three rules for questions:

1. Ask only if the answer changes the solution, the price or the yes. For example, "Which colours do you like?" can wait.
2. Give the page number, and ask one thing per question.
3. Say what you'll assume if there's no answer.

> "Page 22, requirement 7: Is there a way to read the current balance from the billing system during the day? If we receive no answer, we'll assume that data comes once a night in a file."

The full list of questions that change a design is in [The architect's part of a proposal](#win-architect).

## Win themes and the first page

Sandeep writes the first win theme on the board: "We are reliable and experienced."

"Can a rival write the same sentence?" asks Divya.

Sandeep thinks about it. "All of them will." The sentence goes.

A win theme connects something that the client said with something that you can prove. Three are enough.

| The client's need | What we do differently | Proof |
|---|---|---|
| The old billing system must stay | We put a thin layer in front of it and leave it alone | A finished portal on top of an old system, with a reference call |
| Field teams work in cellars without network | The app is built for work without network from day one | Our work on an industrial site with poor network, shown in a demo |
| The budget is fixed | Useful parts go live one after the other | A plan with a list of parts that can move later, for example moving house. The client decides |

Then write the first page. Decision makers may read only this one. The client comes first, and your company comes last. Copy this form:

```text
EXECUTIVE SUMMARY (one page)
1. You want...      Two sentences in the client's words, with the page.
2. Today...         What is hard now, and for whom.
3. With us, you get Three results that people can see. No product names.
4. Why it is safe   Old billing stays. Parts go live one by one. Proof.
5. What you must do Two or three things that we need from you.
6. Price and date   The number, what it includes, what it doesn't.
7. Next step        One sentence.
```

For example, point 1 for Lakeview can start: "You want your customers to pay, ask and move house online, and your billing system must stay." No word about NeemTree yet. Write the page first as a sketch, and again on day 19. By then you know what you're really promising.

## Answer, how, proof, limit

Remember Anita, who only wanted to know if a message comes. An answer in four moves tells it in the first line:

1. **Answer:** one sentence that answers the question.
2. **How:** two to four steps in simple words.
3. **Proof:** a test, a reference, a number that you're allowed to share.
4. **Limit:** what it doesn't do, or what you need from the client.

**Writing with AI.** An AI assistant can sort requirements, find contradictions and shorten text. First read the RFP: are there rules about AI? In the UK, for example, using AI to write bids isn't forbidden, and buyers may ask you to declare it [1]. Four rules keep you safe:

- Don't put the client's confidential files into a public tool.
- A person checks every fact, name, number and promise.
- A person who will deliver the work reads each answer.
- Don't let it invent proof. If there's no reference, say so.

The last rule sounds easy. Then Divya lets an assistant shorten answer 4.3. The new text is shorter, and it has a new half sentence: "as proven at three water companies".

"Which three?" asks Anita.

"None," says Divya. "It sounded so sure that I nearly believed it."

It also happens to large firms. In 2025, Deloitte in Australia agreed to pay back the last part of a government fee. A report had contained references to papers that don't exist, and AI had been used in the work [2].

> **Limit:** short answers don't win everywhere. Some RFPs ask for details, forms or a fixed number of pages. Follow the buyer's structure, numbering and order, even if yours is nicer.

## Review rounds that find problems early

Many bid teams use colours for reviews, as the training firm Shipley teaches [3]. Companies use them differently, so forget the colours and look at the second column. Each round has only one question.

| Round | The one question | Who | You get |
|---|---|---|---|
| **Pink**, day 10 | Does the plan or draft answer what was asked? | Two people who don't write | Gaps |
| **Red**, day 16 | How many points would the client give? | Three people, with the real score sheet | A score and one comment per answer |
| **Green**, day 19 | Is the price right, and can we live with it? | Finance, delivery, sales | An agreed price |
| **Gold**, day 21 | Are all changes in, and do we send it? | The person who signs | Yes or no |
| **White**, after the result | What do we learn? | Everybody | Three changes for next time |

A red review works like this:

```mermaid
sequenceDiagram
  participant D as Divya, bid lead
  participant R as Three reviewers
  participant O as Answer owners
  D->>R: Draft and score sheet, one day before
  R->>R: Read alone, give points, write one comment each
  R->>D: Points per answer
  D->>D: Sort by points lost
  D->>O: Top ten answers to improve
  O-->>D: New text by day 19
```

- The reviewers read **alone**. In a group, the loudest voice decides.
- You repair the answers that lose the most points, not those that are easy to fix. For example, answer 4.3 loses 6 points. A wrong comma on page 12 loses none, but it's more fun to correct.

> **Mini-challenge:** on day 21, the CEO reads the text and wants a new chapter about AI. What do you say?

<details><summary>Answer</summary>

"Which question of the client does it answer, and how many points can it win?" If there's none, keep the idea for the talk with the client. After the freeze, only errors are corrected.

</details>

## A worked example: question 4.3, weak and strong

This is the answer from the story, before and after the reviews (numbers of the story).

**The question, 8 points:** "How do you inform customers about a supply outage? How do you make sure that messages arrive when many households are affected?"

**The weak answer:**

> "NeemTree Digital is a leading company with about 400 experts. Our cloud-based notification engine follows best practice and is highly scalable. It guarantees that all customers are informed in real time."

**The review comment:**

> "2 of 8. No steps. 'Real time' and 'guarantees' are promises that we can't keep. Which channels? What if a text message fails? The second question isn't answered. Please start with what the customer sees."

**The strong answer:**

> "Customers get a text message and an email within 10 minutes after your control room confirms the outage.
>
> **How it works.** Your operator marks the area on a map and chooses a message. The system finds the households in this area and sends the messages. The same news appears on a public page that needs no login.
>
> **When many are affected.** All messages first go into a queue, a safe waiting line, so none is lost if a sending service is slow. If a text fails, the system tries email. Your operator sees who couldn't be reached.
>
> **Proof.** Before the start, we run a test with 20,000 made-up contacts and give you the report.
>
> **Limit.** We can only reach people whose phone number or email is correct. So the portal asks customers to check them twice a year."

Count how often the strong answer praises NeemTree: never. It got 7 of 8 in the check on day 19. One point is missing, because there's no reference from another water company. Divya says so openly in the text.

**How it ended.** Sandeep uploads the bid on day 23. The first draft had 71 pages, and the offer now has 48. On day 24, the receipt shows that one form is an old version. There's still a day to replace it. "Now I know what the empty days are for," says Sandeep.

Two weeks later, James invites NeemTree to present. What happens there is in [Present, prove and negotiate](#win-orals).

What wasn't perfect: one more question came up on day 12. The time for questions ended on day 10, so it became an assumption. With a matrix on day 4, the team would have seen it in time. If you lose, ask for a debrief and keep the scores for the white review.

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Everybody writes, nobody owns the whole | Three styles, two contradictions | One bid lead with the last word on text |
| Answers begin with your company | Few points in the red review | First sentence answers the question |
| Old text is copied in | The name of another client on page 30 | Search for old names before the gold review |
| Review comments like "improve this" | Nothing changes | A score, a reason and one request |
| The buyer's answers aren't worked in | The bid answers the old text | Update the matrix on the same day |
| Upload in the last hour | The portal is slow, the file too big | Test upload on day 22 |

## Say it in an interview

**How do you organise the answer to a large RFP?**

> "I plan backwards from the deadline and finish two days early. In the first week, we build a matrix with every requirement, an answer and one owner. We agree on three win themes with proof. Then there are fixed review dates. An early one looks for gaps, and a later one gives points like the client. After that, we improve the answers that lose the most points. The text is frozen in week 4. So the last days are for forms, not for ideas."

Put your own example here: a bid or a large document with many writers, and how you kept it together.

**The RFP has a requirement that you can't meet. What do you write?**

> "I don't hide it. First I check if it's mandatory. If it is, we ask in writing if another way is allowed, and it may stop the bid. If it's scored, I write 'no, but here is another way', and I say what the client gains and loses. Buyers read many answers that say yes to everything. A clear limit is easier to believe. It also protects us later, because the proposal can become part of the contract."

Put your own example here: a time when you said "not like this, but like that" to a client.

**How do you use AI when you write proposals?**

> "I use it for work with text, not for facts. It can list requirements, find contradictions and shorten my draft. Before that, I check the rules of the RFP and of my company. Confidential files don't go into a public tool. Every number, name and reference is checked by a person, and the people who deliver the work read the promises. If the client asks whether we used AI, we say yes and explain how."

Put your own example here: one task where AI saved time, and one mistake that you caught.

## Check your understanding

**1. Why does the matrix have an owner for each line?**

<details><summary>Answer</summary>

Because two people can each think that the other one writes the answer. In the story, requirement 31 had no answer for this reason.

</details>

**2. What's the difference between the pink and the red review?**

<details><summary>Answer</summary>

Pink is early and looks for gaps against the request. Red is later: people give points as the client would.

</details>

**3. What are the four moves of a good answer?**

<details><summary>Answer</summary>

Answer, how, proof, limit. The first sentence answers the question.

</details>

**4. Why shouldn't you ask "Would you like a public outage map without login?"**

<details><summary>Answer</summary>

All bidders see the question, so it gives away your idea. Ask about the need: who must receive outage news?

</details>

## Self-check

- Does my current proposal or document start with the client or with us?
- Which requirement in my work has no owner today?
- Who could score my text who hasn't written any of it?

Next: [The architect's part of a proposal](#win-architect). Good meetings help here too: [Meetings, updates and emails](#daily-meetings-updates).

## Sources

1. [PPN 017: Improving transparency of AI use in procurement](https://www.gov.uk/government/publications/ppn-017-improving-transparency-of-ai-use-in-procurement/ppn-017-improving-transparency-of-ai-use-in-procurement-html), UK Cabinet Office, 2025.
2. [Deloitte refund for a government report](https://fortune.com/2025/10/07/deloitte-ai-australia-government-report-hallucinations-technology-290000-refund/), Fortune, October 2025.
3. [Color Team Reviews](https://www.shipleywins.com/blogs/color-team-reviews), Shipley Associates.
