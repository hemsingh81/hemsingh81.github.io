---
title: Chapter 10 · Writing and presenting for executives
track: Enterprise Architecture
date: 2026-12-02
summary: How to turn a technically correct architecture proposal into a decision an executive can make in minutes. It uses the Pyramid Principle, a table that translates technical risk into money, risk-adjusted numbers, a complete one-page memo and a plan for handling pushback.
---

The meeting was booked for thirty minutes. At 09:05 it was over, and nobody was angry. Every slide was true, but no slide helped anybody decide. After this page, you can ask for money in a way that a busy person can check. What do I get, what does it cost, and what happens if I say no?

## Learning objectives

After reading this page, you'll be able to:

- Put the answer first in a document or talk.
- Turn a technical risk into revenue, risk, speed or cost.
- Show honest numbers with ranges.
- Offer three options with a clear request.
- Handle a "no" and keep support.

## In short

Executives do not reject good architecture. They reject proposals they cannot judge.

In month 8 you asked NexaCorp's CFO for £500K. You explained it with coupling and complexity numbers. She said no in five minutes, and she was right. Nothing on your slides told her these things:

- **what she would get**;
- **what it would cost**;
- **what could go wrong**;
- **what happens if she says no**.

Here is the same pitch, built again. You will learn:

- how executives really read: in **time, risk, money and options**;
- how to put the answer first with the Pyramid Principle, BLUF and SCQA;
- how to translate technical risk into **revenue, risk, speed and cost**, with honest, risk-adjusted numbers;
- how to offer three options with a clear request;
- how to handle "no" without losing people's support.

At the end you will have a complete one-page memo. It asks for the same £500K as *"Payments platform consolidation: cut incidents 60% and release twice as fast"*. That version gets approved.

> **Aha!** The refactor never changed. Only the story did. "Reducing afferent coupling across 14 services" is the same work as "cutting payment incidents by 60%". One description asks the CFO to trust you. The other lets her check you.

## Words you need

| Word | Simple meaning |
|---|---|
| Executive | A senior leader who decides on money and direction |
| Memo | A short written note that asks for a decision |
| Narrative | A longer story, written in full sentences |
| Pyramid Principle | Answer first, then reasons, then evidence |
| BLUF | Bottom Line Up Front: say what you need first |
| SCQA | Situation, Complication, Question, Answer |
| Option | One of the choices you offer |
| Tranche | One part of the money, released in a stage |
| Gate | A check that must pass before more money is released |
| Cost of delay | What you lose each month something does not exist |
| Risk-adjusted value | The value, reduced to match how sure you are |
| Payback | The time it takes to earn the money back |
| Pre-wiring | Talking to people one by one before the meeting |
| Pushback | An objection to your proposal |
| Confidence | How sure you are, as a percentage |

## The organisational crisis

You have thirty minutes, 14 services and three weeks of work in your slides.

### Month 8, Tuesday, 09:00: the five-minute meeting

The meeting room on the fourth floor smells of reheated coffee. Seema's laptop shows a spreadsheet that is not yours. You have spent three weeks on your slides.

Arjun helped you run static analysis (automatic code checks without running the code) across all the payments systems. The numbers are very bad, and you are proud of them:

- 14 payment microservices, plus the two duplicate payment services that Sandeep's and Amit's teams built;
- a map of dependencies so tangled that it looks like a plate of noodles;
- an average cyclomatic complexity (number of paths through code) of 47 in the settlement module;
- 212 synchronous calls (the caller waits) between payment services for one checkout;
- three shared databases that four teams write to.

Your proposal is a two-quarter refactor (restructure of code) costing **£500K**. Vikram, the CTO, got you 30 minutes in Seema's budget review.

Slide 1 is the dependency map. Slide 2 is a table of coupling measures: afferent coupling (who depends on you), efferent coupling (who you depend on) and instability. You are on slide 3, explaining why an instability score of 0.81 is a problem. Then Seema puts her pen down.

> "I'm going to stop you. I've got three questions, and I don't think the answers are in this deck. What do I get for £500K? When do I get it? And what happens if I say no? If you can't answer those in pounds and months, this isn't a budget request. It's a hobby."

She says it kindly. She tells you to come back when you can answer her three questions. The meeting ends at 09:05.

```mermaid
sequenceDiagram
  participant Y as You
  participant K as Seema, CFO
  participant S as Vikram, CTO
  Y->>K: Slide 1, the payments dependency graph
  K-->>Y: Silence, reading her email
  Y->>K: Slide 2, afferent and efferent coupling scores
  Y->>K: Slide 3, why an instability score of 0.81 matters
  K->>Y: What do I get for £500K, and when?
  K->>Y: What happens if I say no?
  Y-->>K: It reduces long-term maintenance risk
  K->>S: Bring it back when it is in pounds and months
  Note over Y,K: 09:05, five minutes, rejected
```

### What Seema actually heard

You walk back to your desk and think about the meeting again. Every slide was **true**. Not one was **useful** to the person making the decision.

| What you showed | What you meant | What Seema heard |
|---|---|---|
| A dependency map with 14 services | "The payments systems are fragile (break easily)" | "Engineers made a mess and want money to tidy it" |
| Cyclomatic complexity of 47 | "Every change is risky and slow to test" | A number with no unit, no starting point and no effect |
| Instability score 0.81 | "Changes spread in ways we cannot predict" | Jargon. She stopped listening here |
| "Reduces long-term maintenance risk" | "Fewer outages, faster releases" | "No return I can measure, no date" |
| £500K, two quarters, one payment | "Trust me with a budget" | An all-or-nothing bet with no way out |
| No alternatives | "This is obviously right" | "They haven't thought about cheaper ways" |

> **Watch out!** Being technically correct does not persuade anyone. The engineers in the room would have nodded at every slide. Only the executive had the power to spend £500K, and she had nothing to decide with.

### The three questions you couldn't answer

Every executive asks Seema's three questions, whatever words they use:

1. **Value:** what do I get, in a unit I already manage (pounds, customers, risk, time)?
2. **Timing:** when do I get it, and when will I know it is working?
3. **Counterfactual** (the other case): what happens if I do nothing, or do less?

Vikram stops you at the coffee machine. "She's not against architecture," he says. "She approved Anita's FinOps tooling in one meeting, because Anita showed her the cost per transaction and what it would be in six months. Do that for payments."

That is your task for the next two weeks: the same refactor, presented again so that a CFO can say yes.

> **Try this Monday:** take the last technical proposal you wrote. Mark every sentence that has a pound sign, a date or a customer. If less than a third of the page is marked, it is not ready for an executive.

## The framework in plain English

First you learn how a busy person reads. Only then do you start to write.

### How executives read: time, risk, money, options

**In plain English:** executives do not study a document; they sort it. In a few seconds they decide if it needs them now. They also decide if they can say yes or no from what is in front of them. Write for that quick sorting, not for a careful read.

An executive's day is a row of 30-minute meetings, each on a different topic. Rajesh, the CEO, may go from a call with a regulator to a hiring decision, then your proposal, then a customer complaint.

All of this happens before lunch. He does not read your document from top to bottom, as an engineer reads a design document. He **triages** it (sorts it by urgency).

Think of an A&E (hospital emergency) triage nurse. The nurse does not read your full medical history. In 30 seconds they need to know: how bad is it, how urgent is it, and who needs to see it? An executive does the same with your memo (short written note):

```mermaid
flowchart TD
  A["Your memo lands<br/>between two meetings"] --> B{"Is the ask clear<br/>in the first 3 lines?"}
  B -->|"No"| C["Parked for later<br/>which means never"]
  B -->|"Yes"| D{"Is it my decision<br/>and is it urgent?"}
  D -->|"No"| E["Delegated or<br/>forwarded"]
  D -->|"Yes"| F{"Can I see cost, return<br/>and risk at a glance?"}
  F -->|"No"| G["Meeting requested<br/>to interrogate you"]
  F -->|"Yes"| H{"Are there options<br/>including do nothing?"}
  H -->|"No"| I["Suspicion that<br/>it's a done deal"]
  H -->|"Yes"| J["Decision, often<br/>in minutes"]
```

But a patient gets an answer in the end, and your memo can be left waiting for ever. The nurse must see everyone. The executive only has to read on if your first three lines earn it.

This sorting uses four lenses (ways of looking). They are the four things every executive manages:

| Lens | The question in their head | What they need from you |
|---|---|---|
| **Time** | "How long will it take me to understand and decide?" | The answer in the first three lines; one page; a clear date for the decision |
| **Risk** | "What could go wrong, for the company and for me?" | The risk of doing it, the risk of not doing it, and how you will limit each |
| **Money** | "What does it cost, what does it give back, and when?" | Investment, return, payback period (time to earn the money back), ranges and confidence |
| **Options** | "Am I being forced into this?" | Two or three real choices, including doing nothing, with your recommendation |

> **Aha!** "Time" is not only the length of your document. It is also **how far ahead the executive looks**. A CFO thinks in quarters and financial years. A CEO thinks in funding rounds and growth targets. A board thinks in years. Your benefit may arrive in year 3 while the CFO is fighting for this year's numbers. Then show what she also gets this financial year.

> **Boundary check:** the four lenses describe how a busy person reads, not what they value. A CFO who sorts quickly may still want the full cost model in the appendix. Some executives (often former engineers) will read every line. Start with the four lenses, but never remove the evidence.

**Edge cases and exceptions:**

- **The person who decides is not the reader.** Rajesh may send your memo to a chief of staff (senior assistant) who sorts it for him. Write the first three lines so they still make sense when pasted into someone else's email.
- **No urgency to show.** If nothing gets worse this quarter, say so honestly and suggest a later decision date. Inventing urgency gets you one approval and then no trust.

### Each executive has a different lens

**In plain English:** the same proposal has a different first sentence for each person, because each person answers for something different. You do not change the facts, only which fact comes first.

The same proposal needs a different **first sentence** for each NexaCorp leader. That is not spin (twisting the facts). It is knowing which of the four lenses each one looks through first.

**The everyday example:** a good tour guide at a fort in Jaipur tells its story differently to schoolchildren, historians and a bus of retired engineers. The dates and the walls do not change; the way in does.

But tourists never compare notes with the guide's other groups. Executives do. So the memo stays the same for all of them.

```mermaid
mindmap
  root((The same £500K proposal))
    Rajesh CEO
      Customers
      Growth
      Reputation risk
    Seema CFO
      Payback period
      Unit economics
      Budget phasing
    Vikram CTO
      Delivery speed
      Team health
      Platform direction
    Divya VP Product
      Roadmap unblocked
      Time to market
    Sanjay CISO
      PCI DSS scope
      Audit evidence
    The board
      Strategic risk
      Capital efficiency
```

| Person | Opens with… | Your first sentence for them |
|---|---|---|
| **Rajesh**, CEO | Customers and growth | "Small businesses are hitting payment failures roughly twice a month; this fixes that and unblocks instant payouts." |
| **Seema**, CFO | Money and stages | "£500K in three gated tranches, paying back in about 14 months on cash alone." |
| **Vikram**, CTO | Speed and teams | "It halves the lead time for payment changes and frees three engineers' worth of capacity." |
| **Divya**, VP Product | The roadmap | "Instant payouts can ship two months earlier, because they'll only need building once." |
| **Sanjay**, CISO | Compliance risk | "It shrinks the PCI DSS cardholder data environment from 16 systems to 5." |

(A tranche is one part of the money. "Gated" means each part is released only after a check.)

> **Watch out!** Do not send five different documents. Send **one** memo with one recommendation. Then talk to each person first, starting with what matters to them. Five documents with five angles look like manipulation as soon as two executives compare them.

> **Boundary check:** different openings are fine only if every opening is true and leads to the same recommendation. If one executive hears a benefit that the others did not, it is no longer framing. It is lobbying (pushing one person).

> **Mini-challenge:** Nisha, the Head of Data, is brought into the decision, because two of the services being merged hold the payments data product. Write her first sentence.

<details><summary>Answer</summary>

For example: "Consolidation leaves `payments.transactions` with one producer instead of two. So the contract has one owner and the finance dashboards stop disagreeing." She manages data ownership and contracts ([Chapter 8](#ea-data)). So start with fewer producers and one owner, not with incidents or lead time.

</details>

### The Pyramid Principle: answer first, then group, then evidence

**In plain English:** say what you want first. Then give the few reasons for it. Then show the evidence for each reason. The reader can stop at any level and still know your answer.

Barbara Minto developed the Pyramid Principle at McKinsey in the 1960s and 70s. The idea is simple: **start with the answer, then give the few reasons that support it, then the evidence for each reason**.

Engineers learn to do the opposite. We build up from the evidence ("we analysed the code, we found coupling, so we concluded…"), because that is how we found it. Executives need it the other way up, because that is how they decide. For example, "we looked at 14 services for three weeks" can wait. "I need £500K" can't.

**The everyday example:** a news report. The first sentence says a train came off the rails near a small town and nobody was hurt. The next paragraph says why.

Details about signal repairs come last. So a reader who stops early still has the story. But a news story only informs.

Your pyramid ends in a decision, so its top line must be a request, not a headline.

```mermaid
flowchart TD
  A["Governing thought<br/>Approve £500K to consolidate payments,<br/>released in three gated tranches"]
  A --> B["Reason 1<br/>Cuts payment incidents by 60 percent"]
  A --> C["Reason 2<br/>Releases payment changes twice as fast"]
  A --> D["Reason 3<br/>Lowers run cost and PCI scope"]
  B --> B1["22 incidents last year<br/>at about £27K each"]
  B --> B2["Most root causes were<br/>cross-service sync failures"]
  C --> C1["Median lead time 19 days<br/>target 9 days"]
  C --> C2["Instant payouts built once<br/>not twice"]
  D --> D1["About £15K a month<br/>less Azure spend"]
  D --> D2["Cardholder data systems<br/>from 16 to 5"]
```

Three rules make the pyramid work. Minto called them vertical and horizontal logic. You can remember them like this:

1. **Every level summarises the level below.** A reader who stops at the top still has the answer. A reader who stops at the second level has the argument.
2. **Items side by side are the same kind of thing.** "Cuts incidents", "releases faster" and "lowers cost" are all benefits. Do not mix a benefit, a risk and a date at the same level.
3. **Items side by side do not overlap and leave no gaps** (MECE: mutually exclusive, collectively exhaustive). "Faster releases" and "fewer incidents" may both secretly mean "less coupling". Then the executive will feel you are selling her the same benefit twice.

> **Aha!** Three is the best number of reasons. Two feels weak. Five feels like filling, and the fifth reason is always the weakest. If you have seven reasons, you have three reasons with smaller points under them.

> **Boundary check:** the pyramid needs you to know your answer. If you are still exploring, a pyramid pretends you are sure. Write an RFC or a narrative instead. It also assumes a reader who wants a recommendation. Some committees want the options shown neutrally first, so ask before you write.

**Edge cases and exceptions:**

- **The answer is unwelcome.** If the top line is "stop the project", open with the decision and the cost of not stopping, then the reasons. Starting with bad news still works. Hiding it never does.
- **Two reasons have one cause.** "Fewer incidents" and "faster releases" may both come from "one payments service". Show that cause once in the evidence, not as a hidden extra benefit.

> **Mini-challenge:** A draft pyramid has three reasons under the main answer: "Cuts incidents by 60%", "Reduces coupling between services" and "Wave 1 starts in March". What is wrong with it?

<details><summary>Answer</summary>

The three items are not the same kind of thing.

- "Cuts incidents" is a benefit.
- "Reduces coupling" is the **mechanism** (the way it works) behind that benefit. It belongs in the evidence under it, and it is jargon at the top.
- "Wave 1 starts in March" is a date, which belongs in the plan.

Replace the last two with benefits of the same kind: faster releases, and lower running cost and PCI scope.

</details>

### BLUF and SCQA: two ways to open

**In plain English:** BLUF puts the decision you need in the first sentence. SCQA tells a four-step story: where we are, what has gone wrong, the question and the answer. SCQA is for readers who need some background first.

The pyramid tells you how to **organise** the whole argument. BLUF and SCQA tell you how to **open** it. The daily page on [speaking clearly](#daily-speaking-clearly) covers both for everyday talk ([BLUF](#daily-speaking-clearly/h-rule-1-lead-with-the-answer-bluf) and [SCQA](#daily-speaking-clearly/h-rule-4-scqa-for-explaining-a-problem-or-proposal)). Here is how they work for a £500K decision.

**The everyday example:** a pilot talking to air traffic control starts with the request ("request descent to flight level one-two-zero"), because the controller already knows the background. An announcement to passengers starts with where you are and what is happening, and then what to do.

Same crew, two openings, chosen by what the listener already knows.

**BLUF (Bottom Line Up Front)** is for people who already know the background and need the decision. Your first line is the request:

> **Decision needed by 14 days from now:** approve £500K to consolidate the payments platform, released in three tranches, each gated on measured results. It cuts payment incidents by about 60%, roughly halves release lead time, and pays back in about 14 months on cash alone.

**SCQA (Situation, Complication, Question, Answer)** is for people who need a little background first, such as a board. It also suits an executive who has not followed the problem. It is a story in four sentences:

| Step | The refactor, re-pitched |
|---|---|
| **Situation** | NexaCorp processes payments for small businesses across the UK and EU, and payments volume is growing about 30% a year. |
| **Complication** | Two teams built overlapping payment services, and the 14 services now have to stay in step. That caused 22 serious incidents last year, costing about £600K, and every payment feature has to be built twice. |
| **Question** | How do we stop paying that cost before growth in volume makes it worse? |
| **Answer** | Consolidate to five services over two quarters for £500K, released in three gated tranches. |

> **Watch out!** The situation in SCQA must be something the reader **already agrees with**. If your first sentence starts a dispute ("our architecture is a mess"), you have started an argument instead of a story. "Payments volume is growing about 30% a year" is a number Seema reports to the board herself. She will nod.

> **Mini-challenge:** Seema has two minutes in a corridor. Do you use BLUF or SCQA? What exactly do you say in the first 20 seconds?

<details><summary>Answer</summary>

BLUF, because she already knows the background: she rejected the first version. For example: "Seema, I've rebuilt the payments proposal around your three questions. You'd get a 60% cut in payment incidents, worth about £350K a year, and the payback is about 14 months on cash alone. I've split the £500K into three tranches, and you can stop after the first one if it doesn't hit its numbers. Can I send you a one-page memo today?"

Notice that it ends with a small, easy request: reading one page, not approving £500K in a corridor.


</details>

> **Boundary check:** BLUF assumes the reader already agrees that there is a problem. If they do not, the request feels like a surprise attack. For example, someone hears "approve £500K" and has never heard of the 22 incidents. SCQA assumes the reader shares your "situation". If they do not, you have started an argument in the first sentence.

**Edge cases and exceptions:**

- **Mixed readers.** A memo to Seema and the board needs both. Put BLUF in the first line for Seema. Put a short SCQA paragraph under it for readers new to the problem.
- **Bad news.** BLUF still works: "Tranche 2 is late by six weeks; we need no new money; here's why." Do not hide the bottom line in a background paragraph. It looks like you are avoiding it.

### The translation table: technical risk into revenue, risk, speed and cost

**In plain English:** every technical worry has a cost the business already feels: lost revenue, more risk, slower delivery or extra spend. Your job is to name that cost in the business's own units before anyone asks.

This is the heart of the chapter. Every technical problem you care about has a business effect in at least one of four "currencies" (kinds of value): **revenue, risk, speed and cost**. Do the translation **before** the meeting, so the executive does not have to do it in their head. They will not.

**The everyday example:** a money exchange desk at the airport. You cannot spend rupees in a London café. Someone must change them at a rate everyone trusts.

Coupling scores are rupees. Pounds, days and customers are the local money. But an exchange desk publishes its rate.

You have to show your rate (your method) every time. If not, the executive thinks you gave yourself a good one.

| What engineers say | Revenue | Risk | Speed | Cost |
|---|---|---|---|---|
| "High coupling between payment services" | Failed payments mean lost transaction fees and merchants who leave | Outages hit the regulated payments flow | Every change needs four teams to work together | Testing and on-call work done twice |
| "Cyclomatic complexity of 47 in settlement" | Settlement errors delay payments to merchants and cause complaints | Hard to prove to an auditor that it is correct | Each change needs about 3 days of manual regression testing (checking that old things still work) | Senior engineers spend time understanding, not building |
| "Two duplicate payment services" | Features like instant payouts arrive late because they are built twice | Two codebases to patch for every weakness | Double work for every payment feature | About 3 engineers' capacity a year spent keeping them in step |
| "Shared databases across four teams" | Schema changes block launches | One team's migration can damage another's data | Changes need approval from other teams | Databases too large that nobody dares to resize |
| "No automated tests on the refund path" | Refund errors cause chargebacks (the bank takes money back) | Regulator risk with customer money | Releases are grouped and slowed because of fear | Manual testing before every release |
| "Outdated TLS library in LedgerOne integration" | A partner bank may cut you off | A known security weakness on a payment path | An emergency patch disturbs the roadmap | The cost of the incident and the fix, if someone uses the weakness |
| "Too many synchronous calls on checkout" | A slow checkout means people give up paying | One slow service breaks checkout | Hard to change one service safely | Extra compute to hide slowness |
| "Log Analytics ingesting everything" | None directly | Sensitive data may be in logs | Noisy alerts slow incident response | A growing part of the Azure bill |

Read the table across, not down. The executive picks the column they care about. Your job is to have filled in all four.

> **Aha!** Notice that "speed" is a **business** currency, not an engineering one. For Divya, a payment feature that takes 19 days to release instead of 9 is not just an engineering problem. It means a competitor releases first. Speed turns into revenue through **cost of delay**, which comes next.

Some rules of thumb for translating:

- **Replace describing words with numbers.** "Fragile" becomes "22 serious incidents in 12 months".
- **Replace internal units with outside ones.** "Story points" and "complexity scores" become pounds, days, customers and audit findings.
- **Name a customer.** "A florist in Leeds whose payout was two days late" is remembered better than "settlement latency" (delay). Use a made-up mix of real customers, with no real names.
- **Say what gets worse.** "Payments volume grows about 30% a year, so incident cost grows with it" turns a fixed problem into a deadline.

#### Worked example: translating one row

Take "No automated tests on the refund path" and fill in one currency with numbers. The figures are illustrative:

| Step | What you find | Source |
|---|---|---|
| 1. Count the effect | Refund releases are grouped monthly, because of fear | Deployment history |
| 2. Measure it | Each group needs about 2 days of manual testing by two engineers | Azure Boards time records |
| 3. Convert it | 12 batches × 2 days × 2 engineers = 48 engineer-days a year | Arithmetic |
| 4. Say it in their currency | "Refund fixes wait up to a month, and we spend about ten engineer-weeks a year testing them by hand" | The sentence Seema hears |

Notice that step 4 does not mention test coverage at all.

> **Boundary check:** translation works only when the link is real and you can show it. You may not be able to link a technical problem to an effect that anyone has measured. Then say "we believe" and give a range, or leave it out. One made-up link destroys trust in the whole table.

**Edge cases and exceptions:**

- **Problems with no business effect yet.** An old library that has not caused an incident is still a risk. Describe it as probability and impact ("a known vulnerability on a payment path"), not as a pound figure you cannot support.
- **Benefits in someone else's budget.** Faster releases help Divya's roadmap, but Seema pays for them. Say whose number changes, so nobody thinks you are counting twice.

> **Mini-challenge:** Translate "Log Analytics is ingesting everything" for Sanjay, the CISO, in one sentence.

<details><summary>Answer</summary>

Start with risk, his currency: "Our logs probably contain sensitive data we don't need, which widens what an auditor can find and what an attacker could steal. It's also a growing slice of the Azure bill." The cost is an extra for him. The risk is why he will act.

</details>

### Quantifying: three numbers that win arguments

**In plain English:** three honest numbers usually decide a technical investment. These are what each failure costs, what waiting costs, and what the benefits are worth after you reduce them for doubt.

You do not need a money model with 40 tabs. You need three numbers, worked out honestly, with the assumptions visible:

- **cost of delay**;
- **incident cost**;
- **risk-adjusted value** (value reduced to match how sure you are).

**The everyday example:** a farmer deciding whether to repair a leaking barn roof. What did the last storm damage? What will it cost if the roof waits until spring?

How sure am I that the repair will last? Three numbers, a pencil and the back of an envelope. But the farmer's money and roof belong to the same person.

In a company, the incident cost and the budget for the fix often belong to different executives. So show both sides on the same page.

All the figures below are **illustrative** NexaCorp numbers. Build your own from your own data.

#### 1. Incident cost: what each outage really costs

Engineers count incidents. Executives count what incidents cost. To get from one to the other, add up the parts of a typical serious incident. Use the post-incident reviews from the last year:

| Cost component | How to estimate it | NexaCorp payments, per Sev1/Sev2 (illustrative) |
|---|---|---|
| Lost transaction revenue | Failed or abandoned payments × average fee, during the outage | £11K |
| Refunds and goodwill credits (money back to keep customers happy) | From the finance or customer success system | £6K |
| Engineering time | People × hours × full hourly cost, including the review | £5K |
| Support contacts | Extra tickets and calls × cost per contact | £3K |
| Partner penalties | Money credited to partner banks under the contract | £2K |
| **Total per incident** | | **about £27K** |

There were 22 serious payment incidents in the last 12 months. So 22 × £27K ≈ **£594K a year**. In the memo, call it "about £600K". Very exact numbers ("£593,640") suggest you are more exact than you are.

```mermaid
pie title Cost of one serious payment incident, illustrative £K
  "Lost transaction revenue" : 11
  "Refunds and goodwill credits" : 6
  "Engineering time" : 5
  "Support contacts" : 3
  "Partner bank penalties" : 2
```

> **Watch out!** Do not give damage to reputation a pound figure unless your finance team already has a method for it. It starts an argument about the number instead of the decision. Mention it in words ("and, harder to price, merchants who quietly leave").

#### 2. Cost of delay: what waiting costs

Cost of delay answers "what do we lose each month that this does not exist?" Don Reinertsen made the idea popular in product development. It is the most persuasive number you can give a product leader. NexaCorp's instant payouts feature is a good example:

- Divya's team estimates that instant payouts will earn about **£70K a month** in gross margin (money left after direct costs) once live. This comes from fees plus fewer customers leaving.
- With two payment services, it must be built twice, and the estimate is 5 months.
- If consolidation is done first, it takes about 3 months. So it releases about **2 months earlier**.
- Cost of delay: 2 months × £70K = **£140K**.

"Two months later isn't the end of the world," says Amit.

"No," says Divya. "It's £140K. Now everybody in this room knows what 'a bit later' costs."

Cost of delay also works the other way round. Every month you **do not** consolidate, incident costs of about £50K a month (£600K ÷ 12) keep building up, and they rise with volume.

#### 3. Risk-adjusted value: honest numbers that survive a CFO

Every benefit in a business case is a forecast. Every CFO reduces forecasts in her head. Do that reducing **for** her, openly. Multiply each benefit by your honest confidence that it will happen:

| Benefit (annual unless stated) | Gross value | Confidence | Risk-adjusted value | Why that confidence |
|---|---|---|---|---|
| Fewer incidents (60% of £594K) | £356K | 60% | £214K | Root-cause analysis says about 70% of incidents involved several services; you claim less than that |
| Lower Azure running cost (£15K a month) | £180K | 80% | £144K | Based on Cost Management data for the 14 services; consolidation removes known duplicates |
| Instant payouts released 2 months earlier (one time) | £140K | 50% | £70K | Depends on Product's revenue estimate and the launch date |
| Freed engineering capacity (3 engineers) | £330K | not counted as cash | £0 | Moved to the roadmap, not removed from payroll |
| **Total, year 1** | | | **about £428K** | |

The investment is £500K. Using **risk-adjusted cash only**:

- benefits that repeat every year are about £358K a year (£214K + £144K);
- plus the one-time £70K.

That gives a payback of about **14 months**. If Seema also wants to count the freed capacity, payback is well under a year. You let **her** make that choice.

> **Aha!** Putting confidence percentages on your own numbers feels like it makes your case weaker. It does the opposite. It shows the CFO that you think like her. The talk moves from "I don't believe your numbers" to "I'd put that one at 50%, not 60%". You can win a discussion about a percentage. You cannot win one about whether people can believe you.

> **Ivory tower alert:** When told to "put numbers on it", some architects build a model so complex that nobody can check it. If your business case needs a 40-tab spreadsheet to understand it, the executive will trust it **less**. Five lines, with each assumption next to its number, are better than any model.

> **Boundary check:** these numbers persuade because they are simple, and that is also their limit. An average incident cost mixes very different incidents. One disaster can be bigger than a year of normal ones. If your risk is mostly a rare disaster, say so in words and treat it separately. Do not let the average hide it.

**Edge cases and exceptions:**

- **Too few incidents to average.** With three incidents a year, an average cost means little. Show the cost of each one instead, with a range.
- **Cost of delay that starts later.** If instant payouts cannot launch until a partner bank is ready, delay costs nothing until then. Start the clock at the earliest real launch date.

> **Mini-challenge:** A colleague adds a line to the benefits table. It says: "Faster releases (lead time 19 to 9 days): £200K a year, 70% confidence." Why would Seema cross it out?

<details><summary>Answer</summary>

It counts the same thing twice. Faster releases are **why** instant payouts arrive two months earlier. That value (£140K, risk-adjusted to £70K) is already in the table.

The colleague would need to name a different cash effect of faster releases. If not, it is the same benefit counted twice. The "never double-count" rule below forbids exactly that.

</details>

### Ranges, confidence and honesty

**In plain English:** say how sure you are. Show the range where you are not sure. Write down what would prove you wrong. It costs you a little excitement today and gives you trust for every later proposal.

**The everyday example:** a weather forecast. "70% chance of rain" is more useful than "it will rain". A forecaster who says 70% and is right seven times in ten is believed. People stop listening to one who always says 100%.

These rules keep your numbers honest and keep people trusting you for the next proposal. That matters more than winning this one.

- **Show ranges where you really are unsure.** "Incident reduction of 45–70%; we've planned on 60%."
- **Name your sources.** "Incident count from the post-incident review log; cost per incident from finance's refund data and Azure DevOps time tracking."
- **Keep cash and capacity separate.** Freed engineering time is real value. But it saves no money unless someone leaves the payroll. For example, three engineers with free time still get three salaries at the end of the month. Say so before the CFO does.
- **Never double-count.** If faster releases are **why** instant payouts arrive earlier, do not count both as separate pound figures.
- **Write down what would prove you wrong.** "If incidents haven't fallen by at least 30% after wave 1, we stop and come back to you."

Here is the incident range from the first rule, worked through:

- A 45–70% cut in incidents worth about £594K a year is worth between about £267K and £416K a year, gross.
- You plan on 60%, so £356K.
- Then you apply the 60% confidence from the risk-adjusted table and get £214K.

The range tells Seema how wide the doubt is. The confidence tells her how much of the middle value you are claiming.

> **Boundary check:** being honest about doubt does not mean showing every possibility. Show the range that matters for the decision. If the whole range still pays back, say so. That is the strongest sentence in the memo.

**Edge cases and exceptions:**

- **The executive wants one number.** Give the planning number first, then the range in brackets. Do not make them choose.
- **Your confidence is low.** Say so. Suggest a gate (checkpoint) that will raise it after a small spend. Low confidence is a reason to split into stages, not to hide.

The last rule is to write down what would prove you wrong. It leads to the most important idea in talking to executives: **the decision ask** (the clear request for a decision).

### The decision ask: three options, always

**In plain English:** give the decision maker a real choice: doing nothing, a small step and your recommendation. Give each its cost, return and risk. Then say exactly what must be decided, by whom and when.

The biggest difference between your rejected pitch and the approved one is not the numbers. It is the **options**. Your first pitch offered one choice: £500K or nothing. An executive with one option can only say yes or no, and "no" is the safe answer.

**The everyday example:** a good builder giving a price for a damp wall. "I can patch it for now, I can fix the gutter that causes it, or I can do the gutter and the wall properly. Here's what each costs and how long each lasts." You trust that builder more than one with a single price and no explanation.

Always offer three:

1. **Do nothing.** Not a straw man (a weak fake choice). Describe honestly what happens: what it costs, what gets worse and when. Sometimes doing nothing is right, and saying so builds trust.
2. **Minimum.** The smallest step that deals with the most urgent risk. It is cheaper and faster, but leaves value behind.
3. **Recommended.** What you really think is right, with its cost, return and risks.

| | A · Do nothing | B · Minimum | C · Recommended |
|---|---|---|---|
| **What** | Keep 14 payment services, fix incidents as they happen | Merge only the two duplicate payment services | Consolidate 14 services to 5, in three waves |
| **Investment** | £0 now | About £150K, one quarter | About £500K, two quarters, three gated tranches |
| **Incidents** | About £600K a year, rising with volume | About 25% fewer | About 60% fewer |
| **Release lead time** | 19 days, slowly getting worse | 19 days for most changes | About 9 days |
| **Instant payouts** | Built twice, about 5 months | Built once, about 4 months | Built once, about 3 months |
| **PCI DSS scope** | 16 systems | 15 systems | 5 systems |
| **Main risk** | A major outage during the busiest trading time | Leaves the root cause in place | Migration risk, limited by gates and parallel running |

```mermaid
quadrantChart
  title Options by risk-adjusted return and delivery risk
  x-axis Low delivery risk --> High delivery risk
  y-axis Low return --> High return
  quadrant-1 Big bets, need gates
  quadrant-2 Sweet spot
  quadrant-3 Low value, low effort
  quadrant-4 Avoid
  Do nothing: [0.15, 0.08]
  Minimum merge: [0.3, 0.38]
  Recommended phased: [0.48, 0.78]
  Big bang rewrite: [0.88, 0.62]
```

Two details make the request work:

- **Release the money in stages.** £500K in three tranches (£150K, £200K, £150K), each released only after measured results, turns one bet into a series of cheap choices. If wave 1 does not cut incidents, Seema has lost £150K, not £500K. Most CFOs approve £500K with gates faster than £300K without them.
- **Name the decision, the person who decides and the date.** For example: "Seema to approve tranche 1 of £150K at the budget review on day 14." A proposal with no decision date drifts into "let's discuss next quarter".

> **Watch out!** Do not make option B so bad that it is clearly fake. Executives notice a straw man at once, and it spoils the whole document. Option B should be a real option that you are willing to deliver. Sometimes the executive picks it, and that is fine. You have still moved forward.

> **Aha!** The "big bang rewrite" (replace everything at once) is on the chart but not in the table. Mention rejected options in one line ("we considered a full rewrite at about £1.2M and rejected it as too risky"). It answers "did you think about…?" before anyone asks.

#### Worked example: why gates make £500K cheaper

Suppose, as an illustration, that there is a 30% chance wave 1 misses its gate. Without gates, Seema commits £500K in any case. With gates:

| Outcome | Chance (illustrative) | Spend |
|---|---|---|
| Wave 1 misses its gate; stop | 30% | £150K |
| Wave 1 meets its gate; carry on | 70% | £500K |
| **Expected spend** | | 0.3 × £150K + 0.7 × £500K = **£395K** |


The expected cost of the plan with gates is £105K lower. The worst case for a failed bet falls from £500K to £150K. That is why £500K with gates is easier to approve than £300K without them.

> **Boundary check:** gates work only if they can really fail. For example, "wave 1 went well" can never fail. "Serious incidents are down at least 30%" can. A gate with no number, or one nobody will enforce, is just a progress meeting with a nicer name. And stages are not free: each boundary between tranches adds a review and some new planning.

**Edge cases and exceptions:**

- **Work that cannot be split.** A licence or closing a data centre may be all or nothing. Then put a gate on the decision instead: first a paid proof of concept (small trial), with a go/no-go date.
- **Option B is chosen.** Deliver it well, and record what it leaves unsolved. That often becomes the evidence for option C next year.

### The one-page memo and the six-page narrative

**In plain English:** a one-page memo gets a decision on a clear choice. A six-page narrative (a full written story) builds shared understanding of a messy one. Choose by what the reader must do after reading, not by how much you have to say.

Two document shapes are worth learning well. They do different jobs.

**The everyday example:** a recipe card and a chapter in a cookery book. The card gets dinner on the table tonight. The chapter teaches you why bread rises, so you can make choices that no recipe covers. You would not give a chapter to someone standing at the cooker.

**The one-page memo** is for a **decision**. People read it in five minutes, usually before or at the start of a meeting. It contains: the request, the recommendation, the three options, the numbers, the risks and the next step. Nothing else. The complete NexaCorp memo is in the [templates section](#h-templates-and-artefacts).

**The six-page narrative** is for **agreement on something big and unclear**, such as a two-year payments strategy. Another example is whether to build or buy a main platform. Amazon is widely known for doing this.

Its executives have described meetings that start with everyone silently reading a memo of up to six pages, followed by discussion.

The page count is not the point. Writing in full sentences makes you connect your reasoning. Bullet points let you skip the connections. A slide that says "Consolidation → speed" hides the argument. A paragraph has to explain **how**.

| | One-page memo | Six-page narrative | Slide deck |
|---|---|---|---|
| **Job** | Get a decision | Build shared understanding of a complex choice | Present to a large audience, or support a talk |
| **Reading time** | 3–5 minutes | 20–30 minutes, in the meeting | Depends on the speaker |
| **Works without you in the room?** | Yes | Yes | Rarely |
| **Best for** | Budget requests, go/no-go, choosing an option | Strategy, plans over several years, big build vs buy | Board updates, town halls, all-hands |
| **NexaCorp example** | The £500K payments consolidation | Year 2 payments platform strategy | The quarterly board technology update |
| **Biggest failure** | Hiding the request on page 2 | Turning it into a 40-page architecture document | Slides that need a speaker to make sense |

> **War story:** The CEO stopped reading the 40-page architecture document after the first paragraph (part of what you inherited in Chapter 1). It failed both ways. It was too long to be a memo, and too unorganised to be a narrative. It started with the history of the payments systems, and the recommendation was on page 31. Rajesh never got that far.

The narrative needs its own discipline, so it has its own [outline template](#h-templates-and-artefacts). Three habits make it work:

- **Silent reading at the start of the meeting.** Nobody has to pretend they read it beforehand, and everyone discusses the same document.
- **Appendices for the evidence.** The six pages carry the argument. The data, diagrams and detailed costs go in appendices that you point to, not read.
- **FAQs at the end.** Write down the hardest questions you expect, with your answers. It is the most-read section, and writing it often changes your recommendation.

> **Boundary check:** silent reading needs a culture that accepts it. If NexaCorp's executives are not used to it, explain the format before the first meeting. Keep the first narrative to four pages. Neither shape helps if the recommendation itself is unclear.

**Edge cases and exceptions:**

- **The memo does not fit on one page.** That usually means two decisions are hiding in one. Split them, or move the second to "next steps".
- **Executives who skip reading beforehand.** Put reading time into the meeting itself. A memo read in the first five minutes is better than one you only think was read.

### Visuals executives understand

**In plain English:** an executive visual shows one conclusion that a reader can understand without you in the room. If it needs you to explain it, it is not finished.

Executives are not less clever than engineers. They know your diagram style less well, and they have less time to learn it. Your dependency map was a perfectly good diagram for engineers. For a CFO it was a modern art painting.

**The everyday example:** motorway signs. A driver at 70 mph reads "Birmingham 24" and an arrow. Nobody puts the whole road network on a sign. Detailed maps are for planning, not for the moment of decision.

| Use | Avoid | Why |
|---|---|---|
| A **before and after** picture: 16 boxes, then 5 | A dependency map with every call drawn | Shows the change, not the complexity |
| A **trend line** with a target ("incidents per quarter, now and planned") | A table of 40 measures | One trend tells a story; a table is homework |
| A **waterfall** (step chart) of cost or benefit ("£500K in, £358K a year back") | A stacked bar chart with 12 colours | The eye follows the money |
| A **timeline** with decision gates | A Gantt chart (task timeline) with 80 tasks | Executives care about milestones and gates, not tasks |
| A **2×2** chart of options (risk vs return) | A weighted scoring table with 14 criteria | They can see where the recommendation sits |
| **One number, big** ("£600K a year") | A number hidden in a paragraph | The number they will repeat to the board |
| **Red, amber, green**, used rarely and with a key | Rainbow heat maps | Status at a glance, if it is honest |

Three rules for any executive visual:

1. **The title is the conclusion.** Not "Payment incidents by quarter", but "Payment incidents are rising with volume and will cost about £750K next year".
2. **One idea per visual.** If you need to explain two things, use two visuals.
3. **It must still work when forwarded.** Executives copy your chart into their own board pack. If it needs you to explain it, people will read it wrongly without you.

> **Try this Monday:** take your favourite architecture diagram and change only its title. Make it a sentence with a verb and a result. "Payments architecture" becomes "Every checkout crosses 14 services, so one slow service fails the payment". Notice how differently it reads.

"Sixteen boxes, and then five. I like it," says Seema. "And what can break on the way from one to the other?"

That question is missing in most beautiful pictures.

> **Boundary check:** making a picture simple must not remove the risk from it. A before-and-after picture of 16 boxes becoming 5 also needs the migration risk somewhere on the page. If not, the picture tells a cleaner story than the truth.

**Edge cases and exceptions:**

- **A number goes the wrong way.** Keep the same chart and give it an honest title ("Incidents rose this quarter during parallel running"). People notice if you switch charts when the news is bad.
- **Red, amber and green with no rule.** If nobody defined amber, every status is green until it is red. Put the limit in the key.

### Running a high-stakes architecture review

**In plain English:** a big review meeting is where a decision is confirmed, not where it is made. The real work is the one-to-one talks before it, so nobody gets a surprise in the room.

Some decisions do not fit in a memo. They need a meeting with several executives, such as a choice that changes two VPs' roadmaps, or a platform commitment over several years. The meeting itself should be the **least** important part. By the time you walk in, most of the work is done.

**The everyday example:** a wedding. The ceremony lasts forty minutes. But the families agreed the date, the guest list and the menu months earlier, one talk at a time.

Nobody discovers the food company at the ceremony. But a wedding almost never says no on the day. A review can.

So you go in knowing your walk-away (the least you will accept).

```mermaid
sequenceDiagram
  participant Y as You
  participant S as Vikram, CTO
  participant K as Seema, CFO
  participant N as Sandeep, VP Engineering
  participant G as Divya, VP Product
  Note over Y,G: Days 1 to 7, pre-wire one to one
  Y->>S: Draft memo, is this the right ask?
  S-->>Y: Add the gated tranches
  Y->>K: 20 minutes on numbers and confidence levels
  K-->>Y: Drop incident confidence to 60 percent
  Y->>N: Which service survives and who owns it
  N-->>Y: Wants his team to lead wave 2
  Y->>G: Instant payouts sequencing
  G-->>Y: Needs a date she can promise customers
  Note over Y,G: Day 10, pre-read sent 48 hours ahead
  Y->>K: Final memo with everyone's input credited
  Note over Y,G: Day 12, the meeting
  Y->>K: Five minutes, the ask and the three options
  K-->>Y: Questions on tranche 2 gate
  K->>Y: Approve tranche 1, revisit at gate
```

The meeting itself follows a simple order:

| Minutes | What happens | Your job |
|---|---|---|
| 0–2 | Purpose and the decision needed | State the request in one sentence. "We need a decision on tranche 1 today." |
| 2–7 | The recommendation and options | Talk about the memo; do not read it aloud. Use one visual, at most two. |
| 7–25 | Questions and challenge | Listen more than you talk. Answer briefly. Write down questions you cannot answer. |
| 25–28 | The decision | Ask for it clearly: "Seema, are you comfortable approving tranche 1?" |
| 28–30 | Actions and owners | Read back the decision, owners and dates. Send them in writing within the hour. |

> **Watch out!** The most common way to lose an important review is to **present for 25 minutes**. If you are still talking at minute 15, the executives have had no time to raise the worry that will kill your proposal. That worry then comes up in the corridor later, where you cannot answer it.

Some habits show who is a senior architect in these meetings:

- **Bring a "back pocket" appendix.** The detailed numbers, the migration plan and the risk register are ready if someone asks. Never present them unless asked.
- **Say the disagreement out loud.** "Sandeep and Divya see the sequencing differently; here are both views." Hidden disagreement comes back later as quiet damage. Visible disagreement can be decided.
- **Let others speak about their part.** If Ritu owns the landing zone work, she presents it. It shares the credit, and executives trust the person who will do the work.
- **Know your walk-away.** Before the meeting, decide what you will accept: only tranche 1? Option B? A month's delay? Then you can calmly say yes to a compromise instead of making it up on the spot.

> **Boundary check:** talking to people first is to get their input, not their votes. Someone you did not talk to may arrive and find everything already settled. Then you have made the meeting a show and lost them. Invite everyone who will be in the room to a one-to-one, even if some say no.

**Edge cases and exceptions:**

- **A new objection appears in the room.** Do not make up a number. Say "I'll come back by Thursday with that", write it down, and keep the decision on the part nobody is disputing.
- **The decision maker leaves early.** Ask for the decision at minute 25 as planned. Or agree in the first two minutes who decides if they have to go.

> **Mini-challenge:** At minute 18, Sandeep says he will not commit his team to wave 2 until he knows which payment service survives. Seema looks at you. What do you do?

<details><summary>Answer</summary>

Name the disagreement and separate it from today's decision. "That's a fair condition. The survivor is chosen on criteria we agree first, and we can agree those this week. Today's decision is only tranche 1, which merges the two duplicates and doesn't depend on wave 2."

Then suggest a date for agreeing the criteria. You keep the tranche 1 decision alive without overruling Sandeep in public.

</details>

### Board updates: fewer slides, more decisions

**In plain English:** a board wants to know if technology is a risk, a strength or a brake, and if managers are in control. Give it a few honest numbers, last time's promises, the real risks and a clear request.

Once a year, or once a quarter in a fast-growing company, you or Vikram will present technology to the board. A board is not a bigger executive team. It is a group of experienced outsiders.

Their job is to **watch over risk and strategy**, not to run the business. A board member does not want to know how you merged payments. They want to know if the company's technology is a risk, a strength or a brake on growth, and if managers have it under control. For example, "we promised three things and delivered two" tells them more than ten green lights.

**The everyday example:** a school governors' meeting. Governors do not want the timetable. They want results, child safety risks, and whether the head teacher is on top of them. A head who reports a bad inspection result before being asked keeps the governors' trust.

The structure that works is four main slides, plus appendices:

1. **The headline.** One sentence and three numbers: "Payments reliability is improving; serious incidents are down 48% since quarter 2, and we're on track for the 60% target."
2. **Progress against what we said last time.** What we promised, what happened, and why, including misses.
3. **The risks that matter**, in business language, with owners and trends: PCI DSS, growth of cloud cost, depending on one key person, AI regulation.
4. **What we need from the board.** A decision, an approval, an introduction, or just "no action needed, for information".

> **Aha!** Slide 2 is the one boards remember. A management team that honestly reports its own misses, before anyone asks, is trusted on everything else. A team whose updates are always green loses that trust the first time something turns red.

> **Boundary check:** four slides are right for a normal update. If a board must approve a major investment or accept a serious risk, it needs a paper sent out in advance. This usually goes through the board secretary, with the slides as a summary. Ask Vikram what the board's own rules require.

**Edge cases and exceptions:**

- **A board member asks a deep technical question.** Answer in one sentence and offer to follow up. A ten-minute answer eats the time for slide 4.
- **Every measure is green.** Boards are suspicious of that too. Show the one closest to amber and what you are doing about it.

There is a full board-slide structure in the [templates](#h-templates-and-artefacts). The agentic track has a worked example of a technology board update, built around return on investment (ROI) from adoption. Read it if you want to see the same structure used elsewhere.

> 🔗 **Deep dive:** Covered in detail in [Agentic SDLC · Ch 10 · The board update](#agentic-change-roi/h-sandeep-s-board-update).

### Handling pushback and "no"

**In plain English:** pushback (objection) tells you which part of your case people do not yet believe. Find the real question under the words and answer that. Treat a "no" as a decision you can respond to, not as a defeat.

**The everyday example:** a family doctor hears "my back hurts". The words are only the sign; the job is to find the cause. Answering every complaint about cost with a cheaper option is like giving painkillers for every back problem, however serious.

Even a well-made proposal gets pushback. Pushback is information. It tells you which part of your argument the executive does not yet believe.

The [influencing and negotiation](#daily-influence-negotiation) page covers the general method ([positions versus interests](#daily-influence-negotiation/h-positions-vs-interests-the-key-idea), meaning what people say they want against why they want it). With executives, the same pushback lines come again and again, and each has a real question under it:

| What they say | What they usually mean | A good first response |
|---|---|---|
| "It's too expensive." | "I don't believe the return," or "I don't have it this year" | "Is it the total, or the timing? We could phase it so this year's spend is £150K." |
| "Why now?" | "What happens if we wait six months?" | "Waiting six months costs about £300K in incidents, and instant payouts slip by two months." |
| "Can't the teams just do this as part of normal work?" | "Why is this a separate budget?" | "They've tried for two quarters. Roadmap pressure wins every sprint. Here's the evidence." |
| "I don't believe the incident numbers." | "I cannot see your assumptions" | "Which part looks high? Here's the method. What number would you use?" |
| "Let's revisit next quarter." | "I am not convinced enough to use my influence on this" | "Of course. What would you need to see by then to say yes?" |
| "This is engineering's problem." | "Why is the business paying for engineering's mess?" | "The cost lands in the business: refunds, churn and partner penalties. Here's the split." |

(Churn means customers leaving.)

When the answer is **no**, you have three moves, and you need to pick one on purpose:

```mermaid
stateDiagram-v2
  [*] --> Drafted
  Drafted --> Prewired: one to ones with each executive
  Prewired --> Drafted: feedback changes the ask
  Prewired --> Presented: pre-read sent 48 hours ahead
  Presented --> Approved: decision in the meeting
  Presented --> Deferred: needs more evidence
  Presented --> Rejected: no, with reasons
  Deferred --> Prewired: evidence gathered
  Rejected --> Reframed: a different option or scope
  Reframed --> Prewired
  Rejected --> Accepted: you disagree and commit
  Approved --> Gated: tranche released
  Gated --> Approved: gate met, next tranche
  Gated --> Stopped: gate missed, stop honestly
  Accepted --> [*]
  Stopped --> [*]
```

1. **Reframe.** The "no" was to this version. Change the scope, the stages or the option and come back. You did this after the five-minute meeting.
2. **Gather evidence and wait.** Agree what would change their mind, collect it, and come back on a named date. "Let's revisit when we have the quarter 3 incident data."
3. **Accept it and commit.** Sometimes the executive knows things you do not, such as a funding round, a company purchase or a cash limit. Say so politely: "I understand. I'll keep tracking the incident cost and update you quarterly." Then really support the decision. Chapter 10 covers [disagree and commit](#ea-leading-influence/h-disagree-and-commit-done-properly) in depth.

> **Watch out!** Never go around a "no" by finding a different executive who will say yes. You will win the budget and lose the CFO for the rest of your time at NexaCorp. If you think the decision is wrong, escalate (take it higher) **openly**. Say: "Seema, I'd like to take this to Vikram and Rajesh, and I'll share exactly what I send them."

> **Boundary check:** answering the real interest works only if you can change something. The real limit may be a hiring freeze or a funding round that you cannot see. Then no new framing will help. Recognise it, and move to "accept and commit" quickly.

**Edge cases and exceptions:**

- **Silent pushback.** An executive who says nothing has not agreed. Ask directly: "Sanjay, what would worry you about this?"
- **The same objection, again.** If it comes back after you answered it, your answer did not work. Ask what evidence would settle it, instead of saying the same thing louder.

> **Mini-challenge:** Seema says, "It's too expensive." Using the table, what is your first move, and what would tell you which meaning she has?

<details><summary>Answer</summary>

Ask the question that splits the two: "Is it the total, or the timing?"

- If she says timing, offer the stages: £150K this year.
- If she says total, she does not believe the return. So go to the method behind the incident cost and the confidence levels.

Her answer tells you which half of your case needs work.

</details>

### Follow-up: the part everyone skips

**In plain English:** after a yes, keep reporting what you promised against what happened, on a schedule, without being asked. People will judge your next proposal on that record.

**The everyday example:** a builder who sends a photo and a two-line note at the end of every week. You would hire them again, even after a delay, because you were never surprised.

Most architects treat approval as the finish line. Executives treat it as the start of a promise. The fastest way to get your **next** proposal approved is to report back on this one, without being asked, and honestly:

- **Within an hour:** a short note confirming the decision, the owners, the dates and the gates.
- **At every gate:** a one-paragraph update with the agreed numbers, green or not. "Wave 1 done. Serious incidents down from 6 to 4 this quarter; Azure spend down £9K a month; tranche 2 requested."
- **Every quarter:** the real results against the business case, in the same table you used to get the money.
- **When something goes wrong:** at once, with what you are doing about it. Bad news that comes early and with a plan builds more trust than good news.

> **Try this Monday:** open a "decision log" for requests to executives. Each row has the decision, the date, the promised numbers and the real results so far. Send Vikram an extract every quarter. In a year it becomes your strongest argument for the next investment.

This is the gate check behind that sample update.

- Gate 1 needs serious incidents down at least 30%.
- The starting level is 22 a year, or about 6 a quarter.
- Wave 1 brings it to 4: (6 − 4) ÷ 6 = 33%. So the gate is met, only just.
- The Azure saving is £9K a month against £15K planned.

Both numbers go in the same paragraph.

> **Boundary check:** reporting results builds trust only if you use the measure from the original business case. For example, if you promised fewer serious incidents, don't report faster tests instead. Switching to a nicer-looking measure halfway destroys more trust than a miss.


**Edge cases and exceptions:**

- **The starting number was wrong.** If you find the original incident count was too high, say so and set the gate again. Finding it and saying nothing is worse.
- **The benefit arrives late.** Report the delay, with the new date and the reason. A late benefit is not a missing one, unless you stop talking about it.

### How the re-pitch actually went

Look at how little of these two weeks is writing, and how much is asking:

```mermaid
timeline
  title Two weeks from rejection to approval
  Day 1 : Rejection at five past nine : Coffee with Vikram
  Days 2 to 4 : Incident costs from post-incident reviews and refund data : Azure spend from Cost Management
  Days 5 to 6 : Lead times from Azure Boards : Instant payouts estimate from Divya's team
  Days 7 to 9 : One to ones with Seema, Sandeep, Divya and Sanjay : Memo redrafted three times
  Day 10 : Pre-read sent to Seema and Vikram
  Day 12 : Budget review, tranche 1 approved in 11 minutes
  Day 13 : Decision note and gates sent to all four executives
```

Now sit on Seema's side of the table. A 1 is a bad moment, a 5 is a good one:

```mermaid
journey
  title Seema's experience of the two pitches
  section First pitch, month 8
    Opens a dependency graph: 1: Seema
    Hears about instability scores: 1: Seema
    Asks what she gets for £500K: 2: Seema
    Gets no answer in pounds: 1: Seema
  section Re-pitch, two weeks later
    Reads the ask in the first line: 4: Seema
    Checks the confidence levels: 4: Seema
    Sees she can stop after tranche 1: 5: Seema
    Approves tranche 1: 5: Seema
```

> **War story:** In the second pitch, Seema's first question was "why is the incident confidence 60% and not 80%?" You explained that root-cause analysis linked about 70% of incidents to sync failures between services. You did not want to claim all of it. She said: "Good. If you'd said 90%, I'd have assumed everything else was inflated too." She trusted the rest because of the careful number.

## Boundaries, trade-offs and anti-patterns

A good memo takes days. Most decisions don't deserve one.

**Think of it like this:** a doctor first tells you what is wrong and what to do. The lab details come later, if you ask.

> [!IMPORTANT]
> Put the decision you need at the start. A reader may stop after the first page.

### When to use it

"So now I write a memo for every decision?" asks Ritu. She doesn't look happy.

"No," you say. "Only when you need somebody else's money, or somebody else's yes."

A memo, a round of one-to-one talks and three options are worth the effort when one of these is true:

| Trigger | Threshold (a rule of thumb for an organisation of NexaCorp's size) | The right format |
|---|---|---|
| **Money** | More than about £100K, or anything outside an approved budget | One-page memo with options |
| **Affects several VPs** | The decision changes two or more VPs' roadmaps or teams | Memo plus a review meeting, with talks beforehand |
| **Hard to undo** | A supplier contract, a platform commitment, a data migration | Memo, or a narrative if unclear |
| **Regulatory risk** | PCI DSS, GDPR, SOC 2 or AI Act effects | Memo, with the CISO spoken to first |
| **Unclear strategy** | Several reasonable strategies and no agreed way to judge them | Six-page narrative |
| **Board will see it** | Anything that will appear in the board pack | Board-slide structure |
| **Company size** | From about 150–200 engineers, decisions pass more executives than anyone can keep in their head; formal memos start to pay off | The memo becomes a normal habit |

### When NOT to use it

"We've chosen a new date format for our own service," says a team lead. "Shall I write a page for Seema?"

"Please don't," says Vikram. "She'll read it and look for the decision, and there isn't one. Write an ADR."

| Situation | Why heavy executive communication is wrong | Do this instead |
|---|---|---|
| A team-level decision you can undo | It pushes up something teams should own | An ADR in the team's repository (see [Chapter 3](#ea-adr-rfc)) |
| Work inside an approved budget and strategy | The executive already decided | A short status line in the regular update |
| A startup with 20 engineers and one founder | The founder is in the room every day | A five-minute talk and a Slack message |
| An incident happening now | Nobody needs a memo at 02:00 | The incident process, then a summary afterwards |
| You have not decided what you recommend | A memo cannot fix an opinion you have not formed | Think first, perhaps by writing an RFC for engineers |

> **Ivory tower alert:** Some EA teams discover executive memos and start writing them for everything: every standard, every tech radar change, every pattern. Executives stop reading them within a month. Teams then see architecture as politics, not as help. Take only **decisions that need executive authority** to executives. Everything else belongs with the teams.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **Spin** | Numbers chosen to support an answer already decided | Pressure to win | Publish assumptions and confidence; include the numbers that hurt your case |
| **False precision** | "Saves £593,640 a year" | Spreadsheet results pasted straight in | Round, and use ranges where you are not sure |
| **Making it too simple** | Removing every technical risk to look simple | Fear of losing the audience | Make the language simpler, never the risk |
| **Too much polish** | Two weeks of design work on a slide deck | Thinking that looks persuade people | One page, plain layout, strong content |
| **Stuck analysing** | "We need one more month of data" | Fear of being wrong | Decide with ranges; use gates to learn as you go |
| **Secret deals before meetings** | Decisions made privately; the meeting is a show that leaves people out | Too much politics | Talk first to get input, not votes; share the input openly |
| **Meaning gets lost** | The business case says "60% fewer incidents"; the engineering plan says "reduce coupling" | Two documents, two audiences, no link | Put the business measure in the engineering plan and track it |
| **Too many requests** | Every executive meeting has a new budget request | Too many projects, no priorities | Group them into one portfolio with the CTO; ask less often, for bigger and clearer things |

> **Watch out!** The most damaging failure is quiet: a business case that was **approved** with numbers that were not honest. You may get away with it once. Then the real results come in at half the promise. After that, every proposal from architecture is trusted less, including the good ones.

> **Mini-challenge:** Which of these needs an executive memo? (a) Moving the payments services' logs to a cheaper Log Analytics plan inside the approved budget. (b) Signing a three-year contract with a payments provider for EU markets. (c) A team changing its test framework.

<details><summary>Answer</summary>

Only (b). It cannot easily be undone, it costs money outside a budget line and it involves several executives. So it needs a memo, probably after a six-page narrative on the payments strategy.

(a) is inside an approved budget and strategy, so it is a status line. (c) is a team-level decision you can undo, so it is an ADR in the team's repository.

</details>

### How to choose

> **The rule:** if a decision needs someone else's money or authority, write one page with the answer first, three options and honest numbers. Then talk to people one-to-one first. If it is unclear and strategic, write a six-page narrative instead. If it is neither, do not write for executives at all. Let the teams decide and record it in an ADR.

## Templates and artefacts

These are filled examples: a one-page memo, a longer outline, board slides, a checklist and answers to pushback.

Every template below is filled in with NexaCorp's numbers, which are **illustrative**. Copy the structure and put in your own content. The [template library](#ea-templates) collects them with the ADR, RFC and scorecard templates from earlier chapters.

### Template 1: the one-page executive memo (complete)

This memo got tranche 1 approved in 11 minutes. Notice what is **not** in it: no dependency map, no coupling measures, and no technology names beyond what is needed. The engineering detail is in an appendix and the ADRs.

```markdown
# Payments platform consolidation: cut incidents 60% and release twice as fast

**To:** Seema (CFO) · **Cc:** Vikram (CTO), Rajesh (CEO)
**From:** Principal / Enterprise Architect · **Date:** Month 8, week 3
**Decision needed:** approve tranche 1 (£150K) at the budget review on day 14

## The ask
Approve £500K over two quarters to consolidate NexaCorp's 14 payment services
into 5, released in three tranches. Each tranche is gated on measured results,
and we stop if a gate is missed. Today's decision is tranche 1 only: £150K.

## Why this matters
- **Payment incidents cost about £600K a year.** 22 serious incidents in the
  last 12 months at about £27K each (lost fees, refunds, engineering time,
  support, partner penalties). About 70% traced back to services falling out
  of sync. Volume grows about 30% a year, so this cost grows with it.
- **Every payment feature is built twice.** Two teams built overlapping
  payment services. Instant payouts, worth about £70K a month in gross
  margin, is estimated at 5 months today and 3 months after consolidation.
- **Payment changes are slow.** Median lead time from "work started" to "live"
  is 19 days, against 6 days for the rest of the platform.

## What you get (risk-adjusted, illustrative)
| Benefit                         | Gross / year | Confidence | Risk-adjusted |
|---------------------------------|-------------:|-----------:|--------------:|
| 60% fewer serious incidents     | £356K        | 60%        | £214K         |
| Lower Azure run cost            | £180K        | 80%        | £144K         |
| Instant payouts 2 months sooner | £140K once   | 50%        | £70K once     |
| 3 engineers freed for roadmap   | capacity     | n/a        | not counted   |
**Payback:** about 14 months on risk-adjusted cash alone.
**Also:** PCI DSS cardholder data environment shrinks from 16 systems to 5
(Sanjay has reviewed this), and release lead time falls to about 9 days.

## Options
| Option            | Cost        | Result                                         |
|-------------------|-------------|------------------------------------------------|
| A. Do nothing     | £0          | ~£600K/yr incident cost, rising; payouts slip  |
| B. Merge only the | £150K, 1 qtr| ~25% fewer incidents; lead time unchanged      |
|    two duplicates |             |                                                |
| C. **Recommended**| £500K, 2 qtr| ~60% fewer incidents; lead time ~9 days;       |
|    full, gated    | 3 tranches  | PCI scope 16 → 5; payouts in ~3 months         |
We considered a full rewrite (~£1.2M) and rejected it as too risky.

## Gates (we stop if a gate is missed)
| Tranche | Amount | Delivers                              | Gate to release next     |
|---------|-------:|---------------------------------------|--------------------------|
| 1       | £150K  | Duplicate payment services merged     | Serious incidents down   |
|         |        |                                       | ≥30% over 8 weeks        |
| 2       | £200K  | Payouts and settlement consolidated   | Lead time ≤12 days;      |
|         |        |                                       | payouts build started    |
| 3       | £150K  | Remaining services retired; 5 remain  | Final review at month 14 |

## Risks and how we contain them
- **Migration incident:** parallel running and gradual traffic shifting;
  rollback in minutes. Owner: Sandeep.
- **Roadmap disruption:** instant payouts is built on the new payouts
  service, not delayed by it. Owner: Divya.
- **Benefits don't materialise:** gates above; we report actuals quarterly.

## Next steps if approved
Day 15: teams start wave 1 · Week 4: first progress note to you
Week 8: gate 1 review with actuals · Quarterly: benefits vs this memo

*Appendix (on request): incident analysis, cost method, migration plan, ADRs.*
```

> **Aha!** Count the technical words in that memo: "services", "PCI DSS", "lead time". That is about all. Everything else is pounds, months, customers and names. Your engineers will read the appendix. Seema reads the page.

### Template 2: the six-page narrative outline

Use this for a strategic, unclear choice. Here it is filled in for the next big question after consolidation: NexaCorp's year 2 payments strategy.

```markdown
# NexaCorp payments platform strategy, year 2 (narrative, max 6 pages)

## 1. Purpose (1 paragraph)
This document asks the executive team to choose how NexaCorp's payments
platform should evolve in year 2: deepen our own platform, partner with a
payments provider for new EU markets, or a hybrid. We recommend the hybrid.

## 2. Where we are (about 1 page)
- What payments does for small-business customers today, in their words.
- Volume, growth, reliability and cost trends since consolidation began.
- What worked in the consolidation, and what didn't (with numbers).

## 3. What's changing (about 1 page)
- Customer demand: instant payouts, pay by bank, EU expansion.
- Regulation: PCI DSS v4.0.1 requirements; EU payment rules (check current
  legal status with Legal).
- Competition: what rivals ship, and how fast.

## 4. The options (about 2 pages)
For each option: what it is, what it costs (ranges), what it returns,
what it makes easier and harder later, and the main risks.
- Option A: build everything in-house.
- Option B: partner with a payments provider for EU markets.
- Option C: hybrid. Own the core UK platform; partner at the EU edges.
Criteria agreed in advance: time to EU launch, unit cost per transaction,
regulatory risk, control over the customer experience, reversibility.

## 5. Our recommendation and why (about 1 page)
- Why C beats A and B against the agreed criteria.
- What we're giving up, stated plainly.
- What would make us change our minds.

## 6. Plan, milestones and gates (half a page)
Waves, decision gates, owners, and the metrics reported at each gate.

## 7. FAQs (half a page)
- "Why not just buy everything?" · "What happens to the teams?"
- "What if the partner raises prices?" · "How does this affect PCI scope?"

## Appendices (not part of the 6 pages)
A. Cost model and assumptions · B. Incident and DORA trends
C. Capability map for payments (Chapter 2) · D. Relevant ADRs (Chapter 3)
E. Build vs buy scorecard (Chapter 4)
```

### Template 3: the board-slide structure

Four slides plus appendices. This is the board update for quarter 4 of year 1:

| Slide | Title (the title is the conclusion) | Content | Speaker time |
|---|---|---|---|
| 1 · Headline | "Payments reliability is improving and cloud cost growth is now below revenue growth" | Three numbers: serious incidents down 48% since quarter 2; Azure cost per transaction down 22%; payment lead time from 19 to 11 days | 2 minutes |
| 2 · Progress against last time | "We delivered two of three commitments; EU data residency slipped one quarter" | Last quarter's three promises, their status, and the honest reason for the miss | 3 minutes |
| 3 · Risks that matter | "Our top risks are PCI DSS scope, key-person dependency in settlement, and AI regulation" | Five risks at most, in business language, with owner, trend and how you reduce it | 4 minutes |
| 4 · What we need from you | "For information: no decision required this quarter" | Or a clear request, such as approval of the year 2 payments investment | 1 minute |
| Appendix A | DORA and reliability trends | Charts with targets | If asked |
| Appendix B | Cloud cost and unit economics | From the FinOps reporting in [Chapter 6](#ea-finops) | If asked |
| Appendix C | Compliance status | SOC 2, PCI DSS, GDPR and AI Act readiness from [Chapter 7](#ea-governance), [Chapter 8](#ea-data) and [Chapter 9](#ea-ai) | If asked |

### Template 4: the pre-read checklist

Use this on every executive document before you send it.

```markdown
# Executive pre-read checklist

## The ask
- [ ] The decision, the decider and the date are in the first 3 lines
- [ ] The title says the outcome, not the activity
      ("cut incidents 60%", not "payments refactor")
- [ ] It's clear whether this is for decision, input or information

## The argument
- [ ] Answer first, then 3 supporting reasons, then evidence (pyramid)
- [ ] Every reason is in revenue, risk, speed or cost
- [ ] Jargon removed, or explained in one plain sentence
- [ ] At least 3 options, including "do nothing", with a recommendation
- [ ] Rejected alternatives mentioned in one line

## The numbers
- [ ] Every number has a source and its key assumption next to it
- [ ] Ranges or confidence levels on every forecast
- [ ] Cash separated from capacity; no double-counting
- [ ] Rounded ("about £600K"), not falsely precise
- [ ] Labelled "illustrative" where they are estimates

## Risk and control
- [ ] Risks of doing it AND of not doing it
- [ ] Gates or checkpoints, and what happens if one is missed
- [ ] Owners named for each risk

## Readiness
- [ ] Fits on one page (memo) or six (narrative); evidence in appendices
- [ ] Pre-wired with every executive in the decision
- [ ] Their input incorporated and credited
- [ ] Sent at least 48 hours before the meeting
- [ ] A friend outside engineering read it and could explain the ask back
```

### Template 5: the pushback response playbook

Keep this next to you when you prepare. Each row is real pushback that NexaCorp's executives gave in month 8, with a response that worked.

| Pushback | Who said it | What's underneath | Response | Evidence to bring |
|---|---|---|---|---|
| "£500K is a lot for tidying up." | Seema | Does not see the return | "It's £500K to stop about £600K a year in incident costs. Tranche 1 is £150K, and you can stop there." | Incident cost table; gates |
| "Why can't this wait until after the EU launch?" | Rajesh | Fears losing focus on growth | "Every EU payment feature would be built twice. Consolidating first makes the EU launch cheaper." | Instant payouts estimate, built once vs twice |
| "Engineering created this; why should I fund the fix?" | Seema | Fairness and who answers for it | "Fair challenge. The cost lands in the business, though: refunds, churn and partner penalties. And we've changed how decisions are made so it doesn't happen again (ADRs, the paved road)." | Cost split; the [ADR process](#ea-adr-rfc) |
| "My team's service should be the one that survives." | Sandeep | Status and team identity | "The survivor is chosen on criteria we agree first: reliability, test coverage and fit. Your team leads wave 2 either way." | Selection criteria; ownership plan |
| "This will slow my roadmap." | Divya | Fears losing a quarter | "Instant payouts is built on the new payouts service in wave 2, so it lands about 2 months **sooner**, not later." | Sequencing timeline |
| "Your incident numbers look high." | Seema | Does not trust the method | "Which part? Here's how each component is calculated. What would you use?" | Method appendix; finance refund data |
| "What's the risk of the migration itself?" | Sanjay | Fears a breach or outage during the switch | "Parallel running, traffic shifted gradually, rollback in minutes, PCI review before each cutover." | Migration plan; rollback runbook |
| "Let's revisit next quarter." | Anyone | Not convinced enough | "Of course. What would you need to see then to say yes?" Then put it in your diary. | A named date and criteria |

> **Watch out!** Never answer pushback with more technical detail. When Seema says "your numbers look high", the answer is the **method**, not a more detailed dependency map. More jargon under pressure looks like avoiding the question.

## The Microsoft and Azure ecosystem

Executive communication is not a tool problem, but **evidence** is. Every number in the memo came from a system NexaCorp already runs on Azure. That is the point. If the numbers come from tools that finance and operations trust, nobody argues about whether they are real.

```mermaid
flowchart LR
  subgraph SRC["Evidence sources"]
    CM["Cost Management<br/>spend by capability tag"]
    AM["Azure Monitor<br/>availability and alerts"]
    AI["Application Insights<br/>failed payments and latency"]
    AB["Azure Boards<br/>lead time and cycle time"]
    GH["GitHub<br/>deployments and pull requests"]
  end
  subgraph STORE["Shared data"]
    FH["FinOps hubs<br/>FOCUS cost data"]
    LA["Log Analytics<br/>incident and telemetry data"]
  end
  subgraph OUT["Executive view"]
    PBI["Power BI<br/>payments business case dashboard"]
    MEMO["One-page memo<br/>and quarterly actuals"]
  end
  CM --> FH
  AM --> LA
  AI --> LA
  AB --> PBI
  GH --> PBI
  FH --> PBI
  LA --> PBI
  PBI --> MEMO
```

### Cost evidence from Cost Management

As shown in [Chapter 6](#ea-finops), NexaCorp tags every resource with the business capability it serves. That is what makes the payments business case possible. You can ask "what does payments cost to run?" and get an answer in minutes.

- **Cost analysis**, grouped by the `capability` tag and filtered to `payments`, gave the £146K a month running cost for the 14 payment services (illustrative). It also showed which ones were duplicates.
- **Cost allocation rules** split shared costs (such as a shared Log Analytics workspace) across capabilities. So the payments number does not look better by hiding shared spend.
- **Exports**, including FOCUS-format exports, feed the FinOps hubs from the Microsoft FinOps toolkit. That gives you trends over time, not one snapshot.
- **Budgets and alerts** on the `payments` scope let you report "Azure spend for payments is down £9K a month since wave 1". This is tracked automatically, at each gate.

> **Aha!** Unit economics are better than totals. "Payments costs £146K a month" leads to "is that a lot?" Azure cost **per thousand transactions**, going down while volume grows, is the number Seema really manages. It is the same number Anita reports to her each month.

> **Boundary check:** cost data is only as good as the tags behind it. Untagged resources and shared services go into "unallocated". Then a capability looks cheaper than it is. State the unallocated share next to any number per capability.

### Reliability evidence from Azure Monitor and Application Insights

The incident cost started with an incident count, and nobody must be able to dispute that count. NexaCorp's payment services send telemetry (monitoring data) to Application Insights (workspace-based, stored in Log Analytics). That gives you:

- **Failed request rates** for payment operations, as a weekly trend;
- **Availability** against the payments SLO (service level objective, the reliability target);
- **Dependency failures** between payment services, which is the evidence that about 70% of incidents crossed services;
- **Alert history** from Azure Monitor, matched with the post-incident review log.

A query like this gives the weekly failure trend for the memo's appendix. You run it in Log Analytics against workspace-based Application Insights data. Table and column names follow the workspace schema; check the current docs for your setup:

```kusto
AppRequests
| where TimeGenerated > ago(180d)
| where AppRoleName startswith "payments-"
| summarize Total = count(), Failed = countif(Success == false)
    by Week = startofweek(TimeGenerated)
| extend FailureRatePct = round(100.0 * Failed / Total, 2)
| order by Week asc
```

Put the result on a chart whose title is the conclusion ("Payment failures spike whenever the two payment services drift out of sync"). Mark the incident dates on it.

> **Boundary check:** telemetry counts failures, not their business cost. The query above gives the failure trend. The pound figure still comes from the incident reviews and finance's refund data. The memo should say which number came from where.

> 🔗 **Deep dive:** You can read about this in detail. See [Services · Ch 4 · Step 6: Application Insights features you'll actually use](#services-observability/h-step-6-application-insights-features-you-ll-actually-use) and [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

> 🔗 **Deep dive:** You can turn reliability into an agreement that product and engineering can both sign. To learn how, see [Services · Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets).

### Delivery evidence from Azure Boards, Azure DevOps and GitHub

"Release twice as fast" needs a starting point. NexaCorp's payments teams track work in Azure Boards, and some teams deploy with GitHub Actions:

- **Lead time and cycle time widgets** on Azure DevOps dashboards show how long payment work items take to finish. Lead time counts from when the item is created. Cycle time counts from when work starts. The 19-day median (middle value) came from here.
- **Analytics views** in Azure DevOps give the history of work items for reporting in Power BI.
- **Deployment history** from Azure Pipelines environments or GitHub deployments gives you how often you deploy. Failed deployments give you a rough change fail rate.

As far as their standard dashboards go, Azure DevOps and GitHub do not show the four DORA metrics as one ready report. DORA metrics are four standard delivery measures. Teams usually build them from deployment, work-item and incident data, with Power BI, the platforms' APIs or marketplace tools.

Check the current docs and marketplace before you build your own.

> **Boundary check:** lead time measures how long work took, not whether it was the right work. Halving lead time on the wrong features does not help Divya. Pair it with the roadmap milestone it was meant to unblock, as the fifth tile on the dashboard does.

> 🔗 **Deep dive:** Covered in detail in [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics).

### Power BI dashboards for executives

Once the evidence flows, give executives a **single page** they can check without asking you. Power BI can connect to:

- Azure DevOps (through Analytics views or OData);
- cost data (through the Cost Management connector or FinOps hubs, depending on your billing account type; check the current docs);
- Log Analytics.

"Can we have one tile for each service?" asks Vikram.

"Which tile will Seema look at first?" you ask.

He thinks for a moment. "The incidents. Against the target."

"Then that's tile one. And nobody will ever scroll down to tile 14."

A good executive dashboard for the payments programme has five tiles, no more:

1. Serious payment incidents per quarter, against the 60% target line;
2. Azure cost per thousand transactions, as a trend;
3. Median lead time for payment changes, against the 9-day target;
4. Tranche status: spent, remaining, next gate and date;
5. Status of the instant payouts milestone.

> **Watch out!** A live dashboard does not replace the quarterly note. Dashboards show **what** happened. Executives also need **so what** and **now what**, in your words, especially when a number goes the wrong way.

> **Ivory tower alert:** Do not build a huge set of dashboards. Use one page for the programme, from tools teams already use, looked after by the people who own the data. If the EA team edits a spreadsheet by hand every Friday to feed Power BI, the dashboard will die the week you go on holiday.

## War stories

Three stories: one outage, sixty slides and one honest number.

> [!TIP]
> Offer doing nothing as one of the options, and say honestly what it costs.

> **War story: the outage that sold the refactor.** This was at a payments company about NexaCorp's size. For a year, an architect had asked for budget to separate a settlement system, always in technical words. Then a settlement failure delayed payments to merchants for two days.
>
> The architect did not say "I told you so". Instead, within a week they wrote a one-page memo. It had the incident's cost (refunds, support contacts, a partner's service credit). It said how many similar failures the current design made likely. It gave three options with gates. It was approved in one meeting.
>
> Lesson: the facts had been the same for a year. The memo arrived when people could see the cost, and it was written in the currency of the people who felt it.

> **War story: the 60-slide deck.** A platform team prepared 60 slides for a 30-minute investment committee meeting, covering every option they had studied. At slide 4, the chair asked them to jump to the recommendation. It was on slide 52. The team spent the rest of the time defending numbers on slides nobody had read. A month later they sent a two-page memo with an appendix, and got the money.
>
> Lesson: the length of your document shows how much work **you** did. Executives care about how little work **they** need to do to decide.

> **War story: the honest gate.** At NexaCorp, wave 1 of the consolidation cut serious incidents from 6 a quarter to 4, a 33% fall. That met the gate, but only just. The Azure savings were £9K a month, below the £15K plan, because a parallel-running environment stayed up longer than expected. You reported both numbers to Seema on the day of the gate review, with the reason and the date the parallel environment would close. She released tranche 2 the same afternoon. Two months later she told Vikram it was the first engineering business case she had seen that reported a shortfall before finance found it.

## Interview corner

The first question is about an engineer who says leaders don't understand technical debt.

**Q: An engineer on your team says executives "just don't understand technical debt". How do you respond?**

A: I'd agree that executives don't think in technical debt. I'd say that is our problem to solve, not theirs. Technical debt matters only through its effects on revenue, risk, speed or cost.

So I'd ask the engineer to help put a number on one effect: incident cost, lead time or duplicate work. Then we'd present that with options and gates. The test is whether a CFO can check our claim in five minutes.

More on managing debt as a whole set is in [Chapter 7](#ea-governance) and the [Tier 2 interview bank](#ea-interview-tier2).

**Q: How do you put a value on an architecture improvement when the benefits are uncertain?**

A: I estimate each benefit separately, with its source and a confidence level, and multiply them to get a risk-adjusted value. I keep cash and freed capacity separate, and I never double-count. Then I split the investment into stages with gates.

So evidence after a small spend settles the doubt, instead of an argument before a big spend. For NexaCorp's payments consolidation, that turned a £500K bet into a £150K first step.

**Q: The CFO says no to your proposal. What do you do next?**

A: First, I find out which part of the argument she did not believe: the value, the timing or the risk. Then I choose on purpose. I can reframe (change the scope or stages), gather evidence by an agreed date, or accept the decision and commit to it.

I would not go around her to another executive. See the [Tier 3 interview bank](#ea-interview-tier3) for executive scenarios like this.

**Q: When would you write a six-page narrative instead of a one-page memo?**

A: When the decision is strategic and unclear, with several reasonable options and no agreed way to judge them. A platform strategy over several years, or a big build vs buy choice, is a good example.

A one-page memo is for a decision where the options are clear. The narrative first builds shared understanding. It also makes me connect my reasoning in full sentences, which often shows gaps that slides would hide.

**Q: How do you present architecture to a board?**

A: Four slides:

- the headline in three numbers;
- progress against what we promised last time, including misses;
- the top risks in business language, with owners;
- what we need from the board.

Everything else goes in appendices. A board watches over risk and strategy. So I would never show a board an architecture diagram unless they ask. More in the [Tier 3 interview bank](#ea-interview-tier3).

## Check your understanding

1. What are Seema's three questions, and which of them did the first pitch answer?

<details><summary>Answer</summary>

What do I get, when do I get it, and what happens if I say no? The first pitch answered none of them in pounds or months. It described the problem with coupling measures.

</details>

2. 22 incidents a year at about £27K each, with a planned 60% cut and 60% confidence. What's the risk-adjusted annual value?

<details><summary>Answer</summary>

Step 1: 22 × £27K ≈ £594K.
Step 2: 60% of that is about £356K, gross.
Step 3: at 60% confidence, about £214K a year.

</details>

3. Why offer a "do nothing" option when you obviously don't recommend it?

<details><summary>Answer</summary>

Because it honestly shows the cost of doing nothing: about £600K a year in incidents, and rising. With only one option, the executive's safe move is "no". With "do nothing" on the table, "no" has a price everyone can see.

</details>

4. You're asked for a decision on a two-year payments strategy with several reasonable paths and no agreed criteria. Memo, narrative or slides?

<details><summary>Answer</summary>

A six-page narrative. The choice is strategic and unclear, so readers need shared understanding and agreed criteria before a decision. A one-page memo would force a choice before the criteria exist.

</details>

5. Wave 1 meets its incident gate but delivers £9K a month of savings, not £15K. What do you send, and when?

<details><summary>Answer</summary>

Both numbers, on the day of the gate review, with the reason (the parallel-running environment stayed up longer) and the date it closes. In the war story, reporting the shortfall before finance found it is what earned tranche 2.

</details>

## Key takeaways

- Executives sort every document through four lenses: **time, risk, money and options**. Answer all four on page one.
- Use the **Pyramid Principle**: the answer first, then three reasons, then the evidence. Open with **BLUF** for decisions, and **SCQA** when the reader needs background.
- **Translate** every technical problem into revenue, risk, speed or cost **before** the meeting. "Cyclomatic complexity of 47" becomes "3 days of manual testing per change".
- Three numbers win arguments: **incident cost**, **cost of delay** and **risk-adjusted value**. Show confidence levels, keep cash and capacity separate, and round honestly.
- Always offer **three options**, including doing nothing, and **release the money in stages with gates**. £500K with gates is easier to approve than £300K without them.
- One page for a decision. Six pages of narrative for a strategic, unclear choice. Four slides for a board.
- **Talk to people one-to-one before** an important review, keep the presentation to 5 minutes and ask for the decision clearly.
- Pushback is information. Find the real question under it, and answer with **method**, not more jargon.
- **Follow up** at every gate without being asked, especially when the numbers disappoint. Honest reporting gets your next proposal approved.
- Take your evidence from tools finance and operations already trust: **Cost Management**, **Azure Monitor and Application Insights**, **Azure Boards**, shown in **Power BI**.

## Next steps

- [Chapter 11 · Leading without authority, mentoring and influence](#ea-leading-influence)
- [Interview bank · Tier 3, executive scenarios](#ea-interview-tier3)

## Sources

- Barbara Minto, *The Minto Pyramid Principle: Logic in Writing, Thinking and Problem Solving* (Minto International; first published 1987, expanded editions since).
- Donald G. Reinertsen, *The Principles of Product Development Flow* (Celeritas, 2009), on cost of delay.
- Amazon's narrative memo practice, as described publicly by Amazon leaders, including Jeff Bezos's shareholder letters (for example the 2017 letter on six-page memos). Described generally here.
- Roger Fisher and William Ury, *Getting to Yes* (Penguin), for interest-based responses to pushback.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and DORA research at dora.dev, for delivery metrics.
- Martin Fowler, "Technical Debt Quadrant" (martinfowler.com, 2009).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), on communicating with leadership.
- Will Larson, *Staff Engineer: Leadership beyond the management track* (2021), and staffeng.com.
- FinOps Foundation (finops.org), the FinOps Framework and the FOCUS specification, for unit economics.
- Microsoft Learn: Cost Management (cost analysis, cost allocation, exports, budgets) and the FinOps toolkit (FinOps hubs).
- Microsoft Learn: Azure Monitor, Application Insights and Log Analytics (KQL).
- Microsoft Learn: Azure DevOps lead time and cycle time widgets, Analytics views and Power BI integration.
- Microsoft Learn: Cloud Adoption Framework (Strategy and Plan methodologies, building a business case) and the Well-Architected Framework (Cost Optimization and Reliability pillars).
- The Open Group, *The TOGAF Standard, 10th Edition* (2022), on stakeholder concerns and architecture views.
