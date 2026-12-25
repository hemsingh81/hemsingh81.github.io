---
title: Ch 4 · Stories, slices, ready and done
track: Running the project
date: 2026-12-24
summary: How to turn a big wish into small stories that people can use, test and accept. With nine ways to cut a story, a card to copy, and a real definition of done for a feature with AI.
---

Order "a nice cake" from three bakers, and you get three different cakes. All three bakers did what you said. With software it's the same, but this cake takes three weeks. After this page, you can cut a big wish into small pieces that a user can try, and agree what "done" means before the work starts.

## Learning objectives

After reading this page, you'll be able to:

- Write a story that says who needs what, and why.
- Write acceptance criteria that a user, a developer and a tester read in the same way.
- Cut a big story into thin slices with nine patterns.
- Explain the difference between acceptance criteria, "ready" and "done".
- Run a 45-minute refinement that ends with clear decisions.

## In short

A **story** is a small promise to a person: *who* needs *what*, and *why*. It's also an invitation to talk. **Acceptance criteria** say how we'll know that this one story works. The **Definition of Done** is the quality level for all stories.

Big stories hide the danger. So cut them into **slices**. A slice goes through all layers and gives a user something small but real. Don't cut by layers, such as "first the database, then the screen". Then nobody can use anything until the end.

For features with AI, add one more question: *what may never happen, even when the rest is good?*

## The story

**CarePetal** sells software to clinics in the US. After each visit, a doctor writes a note. NeemTree's team builds a feature that reads the note and fills in the form for the clinic. It releases every two weeks, together with CarePetal's own engineers.

On the board there was one story: *As a user, I want AI to fill in the form, so that I save time.* It was built and tested. It took three weeks, and the card is in the column "Done".

Now it's the demo. Mary, VP product, is happy. The form fills itself in four seconds. "Beautiful," says Mary.

Lisa, a doctor who advises CarePetal, bends forward. "Please scroll up. What does it say at *allergies*?"

"*No known allergies*," reads Nikhil, the AI engineer.

"And where in the note did I say that?"

Nikhil searches in the note. It isn't there. The note doesn't mention allergies at all.

"So the software made it up," says Lisa, very quietly. "If I'm tired, I click *save*. The next doctor believes it. Do you know what can happen then?"

Nobody speaks. Then Swati, who tested the feature, opens the story again. "The criterion was: *all fields are filled*," says Swati. "All fields are filled."

This is the painful part. Everybody did what the card said. The card was wrong. Or more exactly, the card was empty, and nobody noticed, because it had a green tick.

"We don't need a better model first," says Divya, the product owner on our side. "We need a better sentence."

## Words you need

| Word | Simple meaning |
|---|---|
| User story | A short text about a need: who, what, why |
| Acceptance criteria | The conditions for accepting one story |
| Slice | A small piece that works through all layers |
| Backlog | The ordered list of work |
| Refinement | Talking about the next stories: cut, clear up, order |
| Definition of Done | The quality level for every result. A part of Scrum |
| Definition of Ready | A team's checklist before starting. Not a part of Scrum |
| Spike | A short investigation with a time limit |
| Quality need | How well it must work: fast, safe, readable, logged |
| Test set | Real or realistic examples with the known right answers |

## Key takeaways

- A card is an **invitation to talk**, not a contract.
- Criteria describe what somebody can **see from outside**.
- Cut **through all layers**. Every slice must be useful to somebody.
- Use "ready" as a **talk**, and "done" as a **rule**.
- For AI, write down what must **never** happen, and measure it.

## From a wish to a good story

A popular form is: *As a [person], I want [result], so that [reason].* The form isn't important. The three answers are.

| Part | Weak | Better |
|---|---|---|
| **Who** | "A user" | "A doctor between two patients" |
| **What** | "AI fills in the form" | "See a draft of the medicine list from my note" |
| **Why** | "To save time" | "So that I only check it, and don't type it again" |

"A doctor between two patients" tells you a lot. This person has one minute, is tired and may be interrupted. Now the team can make good small decisions without asking. For example, they choose one big button and no second window.

Bill Wake wrote a checklist in 2003 that is still useful. It is called **INVEST**:

| Letter | Meaning | A question for your story |
|---|---|---|
| **I** Independent | Can be built in any order | Does it wait for another story? |
| **N** Negotiable | Details are open for a talk | Did we write a solution instead of a need? |
| **V** Valuable | Useful for the customer | Who would be happy if only this went live? |
| **E** Estimable | The team can judge the size | What don't we understand yet? |
| **S** Small | A few days of work is a good aim | Can we finish it well inside one sprint? |
| **T** Testable | You can check it | What would we show in the review? |

Nikhil holds the card from the demo next to this list. "It fails at three letters," says Nikhil. "It isn't small, nobody could really test it, and nobody could judge its size."

"The V was good," says Divya, to be friendly.

> **Limit:** not all work is a user story. "Renew the certificate of the server" is a task. Write it as a simple task with a date. "As a server, I want..." helps nobody.

## Acceptance criteria that everybody reads the same way

A criterion is good when two people check it separately and come to the same answer. For example, "fast" isn't a criterion. "The draft appears in under 5 seconds for a note of one page" is one.

A helpful form is **Given, When, Then**:

- **Given** is the situation at the start.
- **When** is one action.
- **Then** is a result that can be seen from outside.

```text
Given  a visit note that does not mention allergies
When   the doctor opens the draft form
Then   the field "Allergies" is empty and marked "Not in the note"
And    the form cannot be signed until the doctor has filled it in
```

These four lines could have saved most of the three weeks. They need no technical word, so a doctor can correct them. Lisa changes one thing at once: "Write *not in the note*. If you write *none*, I'll read it as *no allergies*."

Always ask for four kinds of examples:

1. **The normal case.** The note has everything.
2. **The missing case.** Something isn't in the note.
3. **The strange case.** Two medicines with almost the same name.
4. **The forbidden case.** What must never happen?

Say this in the talk with the client:

> "Tell me about a day when this went wrong. What would you never forgive the software?"

> **Limit:** don't write twenty criteria for one story. More than about six are a sign that you have two or three stories. And leave out button colours: they belong to the design.

> **Mini-challenge:** a criterion says: "The user gets a clear error message when the upload fails." Two testers disagree if the story is done. Rewrite it.

<details><summary>Answer</summary>

For example: "Given a file over 20 MB, when the doctor uploads it, then the page says that the file is too large and names the limit. The text that was already typed is still there." Now both testers can check the same three things. The word "clear" was the problem.

</details>

## Cut the story: slices, not layers

Here is one feature, cut in two ways. Ask at each box: could Lisa do something with it?

```mermaid
flowchart TB
  BIG["AI fills in the form"]
  subgraph L["Cut by layers: usable only at the end"]
    L1["Database"] --> L2["AI service"] --> L3["Screen"]
  end
  subgraph S["Cut by slices: useful after each one"]
    S1["Medicine list only<br/>screen, AI, data"] --> S2["Allergies with<br/>source sentence"] --> S3["More note types"]
  end
  BIG --> L
  BIG --> S
```

- On the left, the doctor sees nothing until all three layers are ready. Mistakes come out late.
- On the right, the first slice is the slowest, because it touches everything. Some teams give up exactly there and go back to layers.

The website Humanizing Work describes nine patterns for cutting stories. Here they are with our example.

| Pattern | Question | At CarePetal |
|---|---|---|
| 1. Workflow steps | Can we do start and end first? | Draft and sign first, sending later |
| 2. Operations | Create, read, change, delete? | First only read the draft |
| 3. Business rules | Which rule can come later? | Children's doses later |
| 4. Kinds of data | One kind first? | Only notes from follow-up visits |
| 5. Ways of input | Simplest screen first? | Typed notes first, voice later |
| 6. Major effort first | Is the first one expensive, the rest cheap? | One form type first, then the others |
| 7. Simple, then complex | What's the simplest version? | One medicine per line |
| 8. Performance later | First right, then fast? | 15 seconds is fine in the pilot |
| 9. Spike | Do we know too little? | Two days: can we find the source sentence? |

Which cut is best? Choose the one that lets you **leave something out**. For example, if doctors are happy with typed notes, nobody has to build the voice part. Slices of similar size also help, because the product owner can move them more easily.

> **Limit:** pattern 8 is for speed. Don't use it to move safety, privacy or access control to "later" when real patient data is involved. Those belong in the first slice.

> **Mini-challenge:** the team cuts a story into "backend for the search" and "frontend for the search". Both take a week. Offer a better cut.

<details><summary>Answer</summary>

Cut by use: first search by the patient's name, from the screen to the data, with a simple list as the result. Then search by date. Then filters and sorting. After the first week, somebody can already find a patient. And perhaps nobody asks for the third slice.

</details>

## Ready is a talk, done is a rule

People mix up three things. If you remember only one row, take the first.

| | Acceptance criteria | Definition of Done | Definition of Ready |
|---|---|---|---|
| **Belongs to** | One story | Every result | Every story before the start |
| **Answers** | Does this feature do the right thing? | Is the quality good enough to release? | Do we know enough to begin? |
| **Part of Scrum?** | Not named in the guide | Yes | No |
| **Written by** | Product owner with the team | The team, or the company standard | The team |
| **Example** | The allergy field stays empty | Reviewed, tested, logged without patient data | We talked to a doctor |

**Done** is a rule. The Scrum Guide says that work which misses the Definition of Done can't be released or shown in the review. So the list must be honest and short enough to use every day.

**Ready** is a talk. As a checklist it's helpful: "Did we ask a doctor? Do we have five example notes?" As a strict gate it hurts. For example, the team sends a story back because a picture is missing. The doctor waits two more weeks, for a picture that nobody needed.

Say it like this:

> "Two points are open. Can we start and answer them on the first day, or is the risk too big?"

## A refinement that ends with decisions

Refinement is preparing the next stories. In many teams, one person reads cards aloud for an hour, and the others read their mail. Try this plan for 45 minutes, once a week:

| Minutes | What | Result |
|---|---|---|
| 0 to 5 | Product owner explains the goal of the next two weeks | Everybody knows why |
| 5 to 25 | Two or three stories. One person asks for the four kinds of examples | Criteria written live |
| 25 to 35 | Cut everything that is bigger than a few days | Slices |
| 35 to 40 | Size, roughly. Large differences? Talk, don't vote again | Shared understanding |
| 40 to 45 | Open questions with a name and a day | No question without an owner |

Invite a real user for the first 25 minutes if you can. Lisa comes every second week, and the talk changes:

"What's the strange case?" asks Swati.

"Two medicines with almost the same name," says Nikhil. "The AI can tell them apart."

"Can I?" asks Lisa. "At six in the evening? Please show me the sentence from my note next to the name."

Nobody had written that on a card.

**What the architect does here.** You bring the quality needs, because the product owner often doesn't think of them. Four questions are usually enough: How fast? How many at the same time? Who may see it? What do we log? Put the answers into the criteria, or into the Definition of Done if they're true for every story. For example, "no patient data in the logs" is true for every story. For the bigger decisions, use [the architecture review](#dl-arch-review).

## Decide which facts need their own field

Users often want a box for free text. People who report on the data want fields, which are fixed places for one value each. Both wishes are reasonable.

Think of a parcel label. The postcode has its own place, because a machine reads it. "Please ring twice" can be any words.

Don't settle it by who argues louder. Ask about each fact: who uses it, and for which decision or check?

| If the fact | Then |
|---|---|
| Is checked by the system, for example a unit or a date | Make it a field |
| Is counted or searched in a report that drives a decision | Make it a field |
| Explains a story that people read | Leave it as text |
| Has no named use | Don't add a field |

A field has a price. Somebody must fill it in every time. If it's slow or forced, people choose any value to get past it. Then your report looks exact and is wrong.

So make each needed field quicker than typing. Offer good search, a short list and a sensible default. A default is a value that's already filled in. Don't use one where a wrong guess could harm someone.

Software can also suggest values from the text. A person should confirm them, and you should keep the original words.

Write the result into the story: "A returned item has a reason from a list of five. A comment is optional." This example is for illustration.

The common mistake is to add fields for a future report that nobody has asked for.

## A wish from only one customer

A large customer wants something that the others don't have. The quick way is a line in the code that asks for that customer's number. It works today, and it stays for years.

Think of a restaurant that rewrites its recipe for one guest. Soon the cook must remember a different dish for each table.

Each special line adds another path to test. After a few of them, nobody knows which customer gets which behaviour. A new release then breaks somebody without warning.

Don't refuse the wish. First ask what problem it solves, and whether other customers have it too. Then choose a home for it:

| The wish is | Put it in |
|---|---|
| A choice that others may want | A **setting**, a value stored for each customer |
| A step that is special to their business | Their own system, connected through your **API** or events |
| Useful for everyone | The product itself |
| Costly and against the product's direction | A clear no, or a priced piece of work |

An **API** is the agreed way for two programs to talk. The code then asks "Is this setting on?", never "Is this customer number 17?"

A setting isn't free. Give it a safe default, an owner and a test for both values.

The **Product Owner**, who decides what the product does, makes this choice with the developer's facts. The developer shouldn't settle it alone.

For example, one clinic wants an extra line on a form. Make "show the referral line" a setting. This example is for illustration.

The common mistake is "it's only one line". Count the tests and the years, not the lines.

## A worked example

Back to CarePetal, two days after the demo. Divya, Nikhil, Swati and Lisa sit together for one hour. They throw nothing away. They write a new card.

```text
STORY CARD
Title:     Allergies from the note, with proof
Who:       A doctor between two patients
What:      See allergies that are in my note, with the sentence they come from
Why:       I can check them in seconds, and I trust the form

Criteria
 1 Note names an allergy: the draft shows it, and the source sentence next to it
 2 Note does not mention allergies: the field is empty, marked "Not in the note"
 3 Note says "no known allergies": the draft shows this, with the sentence
 4 The doctor confirms the field with a click before signing
 5 NEVER: a value from the AI without a source sentence

Quality:   Draft in under 5 seconds. No patient data in the logs.
Not now:   Voice notes. Notes by hand. Children's doses.
Example notes ready:  10 from Lisa, made up, no real patients
Open question:        Who may change a signed form?  (Mary, by Thursday)
```

Then they cut the old big story into slices, and order them:

| Order | Slice | Why here |
|---|---|---|
| 1 | Medicine list, typed notes, one form | Useful alone, easy to check |
| 2 | Allergies with source sentence | Biggest risk, so early |
| 3 | Diagnosis as a suggestion | Needs the source sentence too |
| 4 | Two more form types | Same path, little effort |
| 5 | Voice notes | Perhaps never, wait for data |

With AI, "works" isn't yes or no. So Swati and Nikhil build a test set: 120 made-up notes with 5 fields each, so 600 fields with known answers (numbers of the story). They add one rule to the criteria: **no invented allergy at all**.

| Result for 600 fields | First run | After the change |
|---|---|---|
| Right | 540 (90%) | 534 (89%) |
| Left empty, but it was in the note | 51 (8.5%) | 63 (10.5%) |
| Wrong value | 9 (1.5%) | 3 (0.5%) |
| Invented allergies among the wrong ones | 2 | 0 |

The change was simple: no source sentence, no value. This is the new path of one field:

```mermaid
flowchart TB
  N["Visit note"]
  A["AI proposes a value"]
  Q{"Is there a sentence<br/>in the note for it?"}
  Y["Show value<br/>and its sentence"]
  E["Leave it empty<br/>Not in the note"]
  D["Doctor confirms<br/>or fills in"]
  S["Form can be signed"]
  N --> A --> Q
  Q -->|yes| Y --> D
  Q -->|no| E --> D
  D --> S
```

- Both ways go through the doctor. Nothing is signed without a click, even when the AI is right.
- The share of right fields went *down* a little, and still the feature is better. An empty field costs the doctor five seconds. An invented allergy can hurt a person.

Mary asks: "So we show 89%, not 90%?" Divya answers: "We show both numbers, and we explain which mistake disappeared."

In the next review, Lisa scrolls to the allergies again. The field is empty. Next to it stands *Not in the note*. "Good," says Lisa. "Now it's honest."

**What Swati still worries about.** 120 notes without an invented allergy don't prove that it never happens. That's why the click of the doctor stays. But a tired doctor may click without reading. So the team also counts how often doctors correct a draft. And the test notes are made up, so real notes will bring new surprises. The team checks 20 real drafts a week with a doctor, inside CarePetal's own system. How to build such sets is explained in [What makes a set "golden"](#llmops-golden-datasets).

## What goes wrong

Which of these do you see on your own board today?

| Mistake | What you see | What to do |
|---|---|---|
| "As a user" | Nobody knows who this is | Name a real person in a real moment |
| Stories by layer | A finished backend that nobody can use | Cut through all layers |
| Only the happy case | Surprises in the demo | Ask for missing, strange and forbidden cases |
| Criteria describe the solution | "Use a dropdown with 12 values" | Describe the need, leave the design open |
| "Done, except testing" | A second list of half-finished work | Testing is a part of done |
| Ready as a gate | Stories go back and forth for weeks | Start with an open question and an owner |
| Backlog with 400 items | Nobody reads below line 30 | The product owner archives what is older than six months, and tells the people who asked |

> [!TIP]
> Deleting old items feels dangerous. It rarely is. An important wish comes back by itself, usually with a better explanation.

## Say it in an interview

**1. "How do you break down a large requirement?"**

> "First I look for the person and the moment: who needs this, and when? Then I cut it into thin slices. Each slice goes from the screen to the data and is useful alone. I try different cuts, for example by workflow step, by business rule or by kind of data. I choose the one that lets us leave something out. The biggest risk comes early. If nobody knows enough, we do a short investigation with a time limit, and then we cut again."

Put your own example here: one large requirement that you cut, and the part that was never built.

**2. "What's the difference between acceptance criteria and a definition of done?"**

> "Acceptance criteria belong to one story. They say how this feature must behave, in words that a user understands. The definition of done belongs to all stories. It says which quality every result has: reviewed, tested, documented, safe logs. A story is finished only when both are true. I once saw a feature that met its criteria perfectly and was still wrong, because nobody had asked about the missing case. Since then I always ask what must never happen."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a feature that was "done" but not right. Change the last two sentences to your own case.

**3. "How do you accept an AI feature that is never 100% right?"**

> "I separate the kinds of mistakes. An empty field costs a few seconds. An invented value can be dangerous. So we agree with the client which mistakes are acceptable and which are not. Then we build a test set with known answers and measure each kind. For the dangerous ones, we also add a check by a person. I report both numbers honestly, even if the total goes down a little when we remove the dangerous mistakes."

Put your own example here: an AI or data feature, with the mistake that was not acceptable.

## Check your understanding

**1. Why was the story in the demo "done" and still wrong?**

<details><summary>Answer</summary>

Its criterion was "all fields are filled". The software met it by inventing a value. Nobody had asked what should happen when the information is missing from the note.

</details>

**2. What's the problem with "first the database, then the screen"?**

<details><summary>Answer</summary>

Nobody can use or check anything until all layers are finished. So mistakes come out late. A slice through all layers gives feedback after a few days.

</details>

**3. Is a Definition of Ready part of Scrum? Should you use one?**

<details><summary>Answer</summary>

No, it's an addition. It can help as a checklist for a talk. Don't use it as a strict gate, because then useful work waits for a form.

</details>

**4. After the change, 89% of the fields were right instead of 90%. Why did the team call it better?**

<details><summary>Answer</summary>

The dangerous mistakes became fewer: wrong values fell from 9 to 3, and invented allergies from 2 to 0. More empty fields cost the doctor a little time, but they don't mislead anyone.

</details>

## Self-check

- Which story on my board says "a user", and who is it really?
- What must never happen in the feature that we build now, and is it written down?
- Which item in our Definition of Done do we skip when we're in a hurry?

## Sources

- Bill Wake: [INVEST in Good Stories, 2003](https://xp123.com/invest-in-good-stories-and-smart-tasks/).
- Humanizing Work: [Guide to Splitting User Stories](https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/), the nine patterns and how to choose.
- Cucumber: [Gherkin Reference](https://cucumber.io/docs/gherkin/reference/), for Given, When, Then.
- [The Scrum Guide, 2020](https://scrumguides.org/scrum-guide.html), for the Definition of Done. Scrum.org: [Demystifying the Definition of Ready](https://www.scrum.org/resources/blog/ready-or-not-demystifying-definition-ready-scrum).
