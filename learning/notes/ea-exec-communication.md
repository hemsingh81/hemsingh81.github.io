---
title: Chapter 9 · Writing and presenting for executives
track: Enterprise Architecture
date: 2026-12-02
summary: How to turn a technically correct architecture proposal into a decision an executive can make in minutes, with the Pyramid Principle, a translation table from technical risk to money, risk-adjusted numbers, a complete one-page memo and a pushback playbook.
---

## In short

Executives don't reject good architecture. They reject proposals they can't evaluate. In month 8 you asked NexaCorp's CFO for £500K, and you explained it with coupling metrics and cyclomatic complexity. She said no in five minutes, and she was right to: nothing on your slides told her **what she would get, what it would cost, what could go wrong, or what happens if she says no**.

This chapter rebuilds that pitch. You'll learn how executives actually read, which is in **time, risk, money and options**. You'll learn to put the answer first with the Pyramid Principle, BLUF and SCQA. You'll translate technical risk into **revenue, risk, speed and cost**, and put honest, risk-adjusted numbers on it. You'll offer three options with a clear ask, and handle "no" without losing the room. By the end you'll have a complete one-page memo that re-pitches the same £500K as *"Payments platform consolidation: cut incidents 60% and release twice as fast"*. That version gets approved.

> **Aha!** The refactor never changed. Only the story did. The work that was "reducing afferent coupling across 14 services" is the same work as "cutting payment incidents by 60%". One description asks the CFO to trust you. The other lets her check you.

## The organisational crisis

### Month 8, Tuesday, 09:00: the five-minute meeting

You've spent three weeks on the deck. Saurabh Kohli helped you run static analysis across the payments estate. The numbers are damning, and you are proud of them:

- 14 payment microservices plus the two duplicate payment services that Nitin Ahluwalia's and Mohit Chawla's teams built;
- a dependency graph so tangled it looks like a plate of noodles;
- an average cyclomatic complexity of 47 in the settlement module;
- 212 synchronous calls between payment services on a single checkout;
- three shared databases that four teams write to.

Your proposal is a two-quarter refactor costing **£500K**. Sushant Grover, the CTO, has got you 30 minutes in Kamini Sarin's budget review.

Slide 1 is the dependency graph. Slide 2 is a table of coupling metrics: afferent coupling, efferent coupling, instability. You're on slide 3, explaining why an instability score of 0.81 is a problem, when Kamini puts her pen down.

> "I'm going to stop you. I've got three questions, and I don't think the answers are in this deck. What do I get for £500K? When do I get it? And what happens if I say no? If you can't answer those in pounds and months, this isn't a budget request. It's a hobby."

She's kind about it. She tells you to come back when you can answer her three questions. The meeting ends at 09:05.

```mermaid
sequenceDiagram
  participant Y as You
  participant K as Kamini, CFO
  participant S as Sushant, CTO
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

### What Kamini actually heard

Walking back to your desk, you replay the meeting. Every slide was **true**. Not one of them was **useful** to the person making the decision.

| What you showed | What you meant | What Kamini heard |
|---|---|---|
| A dependency graph with 14 services | "The payments estate is fragile" | "Engineers made a mess and want money to tidy it" |
| Cyclomatic complexity of 47 | "Every change is risky and slow to test" | A number with no unit, no baseline and no consequence |
| Instability score 0.81 | "Changes ripple unpredictably" | Jargon. She stopped listening here |
| "Reduces long-term maintenance risk" | "Fewer outages, faster releases" | "No measurable return, no date" |
| £500K, two quarters, one lump | "Trust me with a budget" | An all-or-nothing bet with no exit |
| No alternatives | "This is obviously right" | "They haven't thought about cheaper ways" |

> **Watch out!** Technical accuracy is not persuasion. The engineers in the room would have nodded at every slide. The executive in the room is the only one with the authority to spend £500K, and she had nothing to decide with.

### The three questions you couldn't answer

Kamini's questions are the same three that every executive asks, whatever words they use:

1. **Value:** what do I get, in a unit I already manage (pounds, customers, risk, time)?
2. **Timing:** when do I get it, and when do I find out it's working?
3. **Counterfactual:** what happens if I do nothing, or do less?

Sushant catches you at the coffee machine. "She's not anti-architecture," he says. "She approved Vandana's FinOps tooling in a single meeting, because Vandana showed her the cost per transaction and what it would be in six months. Do that for payments."

That's the assignment for the next two weeks: the same refactor, re-pitched so a CFO can say yes.

> **Try this Monday:** take the last technical proposal you wrote. Highlight every sentence that contains a pound sign, a date or a customer. If less than a third of the page is highlighted, it isn't ready for an executive.

## The framework in plain English

### How executives read: time, risk, money, options

An executive's day is 30-minute slots, back to back, each on a different topic. Anirudh Bhalla, the CEO, might go from a regulator call to a hiring decision to your proposal to a customer escalation before lunch. He doesn't read your document the way an engineer reads a design doc, from top to bottom. He **triages** it.

Think of an A&E triage nurse. They don't read your full medical history. In 30 seconds they need to know: how bad is it, how urgent is it, and who needs to see it? An executive does the same to your memo:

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

Four lenses run through that triage, and they're the four things every executive manages:

| Lens | The question in their head | What they need from you |
|---|---|---|
| **Time** | "How long will this take me to understand and decide?" | The answer in the first three lines; one page; a clear deadline for the decision |
| **Risk** | "What could go wrong, for the company and for me personally?" | The risk of doing it, the risk of not doing it, and how you'll contain each |
| **Money** | "What does it cost, what does it return, and when?" | Investment, return, payback period, ranges and confidence |
| **Options** | "Am I being railroaded?" | Two or three real alternatives, including doing nothing, with your recommendation |

> **Aha!** "Time" isn't only about the length of your document. It's also about **the executive's own time horizon**. A CFO thinks in quarters and financial years. A CEO thinks in funding rounds and growth targets. A board thinks in years. If your benefit lands in year 3 and the CFO is fighting for this year's numbers, you need to show what she gets this financial year too.

### Each executive has a different lens

The same proposal needs a different **first sentence** for each NexaCorp leader. That's not spin. It's knowing which of the four lenses they look through first.

```mermaid
mindmap
  root((The same £500K proposal))
    Anirudh CEO
      Customers
      Growth
      Reputation risk
    Kamini CFO
      Payback period
      Unit economics
      Budget phasing
    Sushant CTO
      Delivery speed
      Team health
      Platform direction
    Gayatri VP Product
      Roadmap unblocked
      Time to market
    Jagdish CISO
      PCI DSS scope
      Audit evidence
    The board
      Strategic risk
      Capital efficiency
```

| Person | Opens with… | Your first sentence for them |
|---|---|---|
| **Anirudh Bhalla**, CEO | Customers and growth | "Small businesses are hitting payment failures roughly twice a month; this fixes that and unblocks instant payouts." |
| **Kamini Sarin**, CFO | Money and phasing | "£500K in three gated tranches, paying back in about 14 months on cash alone." |
| **Sushant Grover**, CTO | Speed and teams | "It halves the lead time for payment changes and frees three engineers' worth of capacity." |
| **Gayatri Khanna**, VP Product | The roadmap | "Instant payouts can ship two months earlier, because they'll only need building once." |
| **Jagdish Naidu**, CISO | Compliance risk | "It shrinks the PCI DSS cardholder data environment from 16 systems to 5." |

> **Watch out!** Don't send five different documents. Send **one** memo with one recommendation, and pre-wire each person with the opening that matters to them. Five documents with five framings look like manipulation the moment two executives compare notes.

### The Pyramid Principle: answer first, then group, then evidence

Barbara Minto developed the Pyramid Principle at McKinsey in the 1960s and 70s. The idea is simple: **start with the answer, then give the few reasons that support it, then the evidence for each reason**. Engineers are trained to do the opposite. We build up from the evidence ("we analysed the code, we found coupling, so we concluded…") because that's how we discovered it. Executives need it the other way up, because that's how they decide.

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

Three rules make the pyramid work. Minto called them vertical and horizontal logic, but you can remember them like this:

1. **Every level summarises the level below.** If the reader stops at the top, they still have the answer. If they stop at the second level, they have the argument.
2. **Siblings are the same kind of thing.** "Cuts incidents", "releases faster" and "lowers cost" are all benefits. Don't mix a benefit with a risk with a timeline at the same level.
3. **Siblings don't overlap and don't leave gaps** (MECE: mutually exclusive, collectively exhaustive). If "faster releases" and "fewer incidents" both secretly mean "less coupling", the executive will feel she's being sold the same benefit twice.

> **Aha!** Three is the magic number of reasons. Two feels thin; five feels like padding and the fifth reason is always the weakest. If you have seven reasons, you have three reasons with sub-points.

### BLUF and SCQA: two ways to open

The pyramid tells you how to **structure** the whole argument. BLUF and SCQA tell you how to **open** it. The daily page on [speaking clearly](#daily-speaking-clearly) covers both for everyday conversations ([BLUF](#daily-speaking-clearly/h-rule-1-lead-with-the-answer-bluf) and [SCQA](#daily-speaking-clearly/h-rule-4-scqa-for-explaining-a-problem-or-proposal)). Here's how they scale up to a £500K decision.

**BLUF (Bottom Line Up Front)** is for an audience that already knows the context and needs the decision. Your first line is the ask:

> **Decision needed by 14 days from now:** approve £500K to consolidate the payments platform, released in three tranches, each gated on measured results. It cuts payment incidents by about 60%, roughly halves release lead time, and pays back in about 14 months on cash alone.

**SCQA (Situation, Complication, Question, Answer)** is for an audience that needs a little context first, such as a board, or an executive who hasn't been following the problem. It's a story in four sentences:

| Step | The refactor, re-pitched |
|---|---|
| **Situation** | NexaCorp processes payments for small businesses across the UK and EU, and payments volume is growing about 30% a year. |
| **Complication** | Two teams built overlapping payment services, and the 14 services now have to stay in sync. That caused 22 serious incidents last year, costing about £600K, and every payment feature has to be built twice. |
| **Question** | How do we stop paying that tax before volume growth makes it worse? |
| **Answer** | Consolidate to five services over two quarters for £500K, released in three gated tranches. |

> **Watch out!** SCQA's situation must be something the reader **already agrees with**. If your opening sentence is contentious ("our architecture is a mess"), you've started an argument instead of a story. "Payments volume is growing about 30% a year" is a number Kamini reports to the board herself. She'll nod.

> **Mini-challenge:** Kamini has two minutes in a corridor. Which do you use, BLUF or SCQA, and what exactly do you say in the first 20 seconds?

<details><summary>Answer</summary>

BLUF, because she already knows the context: she rejected the first version. Something like: "Kamini, I've rebuilt the payments proposal around your three questions. You'd get a 60% cut in payment incidents, worth about £350K a year, and the payback is about 14 months on cash alone. I've split the £500K into three tranches, and you can stop after the first one if it doesn't hit its numbers. Can I send you a one-page memo today?" Notice that it ends with a small, easy ask: reading one page, not approving £500K in a corridor.

</details>

### The translation table: technical risk into revenue, risk, speed and cost

This is the heart of the chapter. Every technical problem you care about has a business consequence in at least one of four currencies: **revenue, risk, speed and cost**. Your job is to do the translation **before** the meeting, so the executive doesn't have to do it in their head (they won't).

| What engineers say | Revenue | Risk | Speed | Cost |
|---|---|---|---|---|
| "High coupling between payment services" | Failed payments mean lost transaction fees and churned merchants | Outages hit the regulated payments flow | Every change needs four teams to coordinate | Duplicate testing and on-call effort |
| "Cyclomatic complexity of 47 in settlement" | Settlement errors delay merchant payouts and generate complaints | Hard to prove correctness to an auditor | Each change needs about 3 days of manual regression testing | Senior engineer time spent understanding, not building |
| "Two duplicate payment services" | Features like instant payouts ship late because they're built twice | Two codebases to patch for every vulnerability | Double the work for every payment feature | About 3 engineers' capacity a year spent keeping them in sync |
| "Shared databases across four teams" | Schema changes block launches | One team's migration can corrupt another's data | Changes need cross-team approval | Over-provisioned databases nobody dares to resize |
| "No automated tests on the refund path" | Refund errors drive chargebacks | Regulatory exposure on customer money | Releases batched and slowed out of fear | Manual testing before every release |
| "Outdated TLS library in LedgerOne integration" | A partner bank may cut you off | A known vulnerability on a payment path | An emergency patch disrupts the roadmap | The incident and remediation cost, if exploited |
| "Too many synchronous calls on checkout" | Slow checkout means abandoned payments | One slow service takes down checkout | Hard to change one service safely | Over-scaled compute to hide latency |
| "Log Analytics ingesting everything" | None directly | Sensitive data may be in logs | Noisy alerts slow incident response | A growing slice of the Azure bill |

Read the table across, not down. The executive picks the column they care about; your job is to have filled in all four.

> **Aha!** Notice that "speed" is a **business** currency, not an engineering one. For Gayatri, a payment feature that takes 19 days to release instead of 9 isn't an engineering inconvenience. It's a competitor shipping first. Speed converts to revenue through **cost of delay**, which comes next.

Some translation rules of thumb:

- **Replace adjectives with numbers.** "Fragile" becomes "22 serious incidents in 12 months".
- **Replace internal units with external ones.** "Story points" and "complexity scores" become pounds, days, customers and audit findings.
- **Name a customer.** "A florist in Leeds whose payout was two days late" sticks better than "settlement latency" (use a composite, anonymised customer).
- **Say what gets worse.** "Payments volume grows about 30% a year, so incident cost grows with it" turns a static problem into a deadline.

### Quantifying: three numbers that win arguments

You don't need a financial model with 40 tabs. You need three numbers, worked out honestly, with their assumptions visible: **cost of delay**, **incident cost** and **risk-adjusted value**.

All the figures below are **illustrative** NexaCorp numbers. Build your own from your own data.

#### 1. Incident cost: what each outage really costs

Engineers count incidents. Executives count what incidents cost. To get from one to the other, add up five things for a typical serious incident, using the post-incident reviews from the last year:

| Cost component | How to estimate it | NexaCorp payments, per Sev1/Sev2 (illustrative) |
|---|---|---|
| Lost transaction revenue | Failed or abandoned payments × average fee, during the outage | £11K |
| Refunds and goodwill credits | From the finance or customer success system | £6K |
| Engineering time | People × hours × loaded hourly rate, including the review | £5K |
| Support contacts | Extra tickets and calls × cost per contact | £3K |
| Partner penalties | Service credits to partner banks under the contract | £2K |
| **Total per incident** | | **about £27K** |

There were 22 serious payment incidents in the last 12 months, so 22 × £27K ≈ **£594K a year**. Call it "about £600K" in the memo. Precise-looking numbers ("£593,640") suggest a precision you don't have.

```mermaid
pie title Cost of one serious payment incident, illustrative £K
  "Lost transaction revenue" : 11
  "Refunds and goodwill credits" : 6
  "Engineering time" : 5
  "Support contacts" : 3
  "Partner bank penalties" : 2
```

> **Watch out!** Don't count reputational damage as a pound figure unless your finance team already has a method for it. It invites an argument about the number instead of the decision. Mention it in words ("and, harder to price, merchants who quietly leave").

#### 2. Cost of delay: what waiting costs

Cost of delay answers "what do we lose each month this doesn't exist?" Don Reinertsen popularised it in product development, and it's the most persuasive number you can give a product leader. NexaCorp's instant payouts feature is a good example:

- Gayatri's team estimates instant payouts will earn about **£70K a month** in gross margin once live (fees plus reduced churn).
- With two payment services, it has to be built twice, and the estimate is 5 months.
- With consolidation done first, it's about 3 months, so it ships about **2 months earlier**.
- Cost of delay: 2 months × £70K = **£140K**.

Cost of delay also works in reverse. Every month you **don't** consolidate, incident costs of about £50K a month (£600K ÷ 12) keep accruing, and they rise with volume.

#### 3. Risk-adjusted value: honest numbers that survive a CFO

Every benefit in a business case is a forecast, and every CFO discounts forecasts in her head. Do the discounting **for** her, openly. Multiply each benefit by your honest confidence that it'll happen:

| Benefit (annual unless stated) | Gross value | Confidence | Risk-adjusted value | Why that confidence |
|---|---|---|---|---|
| Fewer incidents (60% of £594K) | £356K | 60% | £214K | Root-cause analysis says about 70% of incidents were cross-service; you're claiming less than that |
| Lower Azure run cost (£15K a month) | £180K | 80% | £144K | Based on Cost Management data for the 14 services; consolidation removes known duplicates |
| Instant payouts shipped 2 months earlier (one-off) | £140K | 50% | £70K | Depends on Product's revenue estimate and the launch date |
| Freed engineering capacity (3 engineers) | £330K | not counted as cash | £0 | Redirected to the roadmap, not removed from payroll |
| **Total, year 1** | | | **about £428K** | |

The investment is £500K. On **risk-adjusted cash alone**, recurring benefits are about £358K a year (£214K + £144K), plus the one-off £70K. That gives a payback of about **14 months**. If Kamini chooses to value the freed capacity as well, payback is well under a year. You let **her** make that call.

> **Aha!** Putting confidence percentages on your own numbers feels like weakening your case. It does the opposite. It shows the CFO you think like her, and it moves the conversation from "I don't believe your numbers" to "I'd put that one at 50%, not 60%". Arguing about a percentage is a negotiation you can win. Arguing about credibility isn't.

> **Ivory tower alert:** Some architects respond to "quantify it" by building a model so elaborate that nobody can check it. If your business case needs a 40-tab spreadsheet to understand, the executive will trust it **less**. Five lines, with each assumption written next to its number, beat any model.

### Ranges, confidence and honesty

A few rules keep your numbers honest and keep you credible for the next proposal, which matters more than winning this one:

- **Show ranges where the uncertainty is real.** "Incident reduction of 45–70%; we've planned on 60%."
- **Name your sources.** "Incident count from the post-incident review log; cost per incident from finance's refund data and Azure DevOps time tracking."
- **Separate cash from capacity.** Freed engineering time is real value, but it isn't a saving unless someone leaves the payroll. Say so before the CFO does.
- **Never double-count.** If faster releases are **why** instant payouts ship earlier, don't count both "faster releases" and "instant payouts" as separate pound figures.
- **Write down what would prove you wrong.** "If incidents haven't fallen by at least 30% after wave 1, we stop and come back to you."

That last point is the bridge to the most important idea in executive communication: **the decision ask**.

### The decision ask: three options, always

The single biggest change between your rejected pitch and the approved one isn't the numbers. It's the **options**. Your first pitch offered one choice: £500K or nothing. An executive given one option has only two moves, yes or no, and "no" is the safe one.

Always offer three:

1. **Do nothing.** Not a straw man. Describe honestly what happens: what it costs, what gets worse and when. Sometimes doing nothing is the right answer, and saying so builds trust.
2. **Minimum.** The smallest thing that addresses the most urgent risk. Cheaper and faster, but it leaves value on the table.
3. **Recommended.** What you actually think is right, with its cost, return and risks.

| | A · Do nothing | B · Minimum | C · Recommended |
|---|---|---|---|
| **What** | Keep 14 payment services, fix incidents as they happen | Merge only the two duplicate payment services | Consolidate 14 services to 5, in three waves |
| **Investment** | £0 now | About £150K, one quarter | About £500K, two quarters, three gated tranches |
| **Incidents** | About £600K a year, rising with volume | About 25% fewer | About 60% fewer |
| **Release lead time** | 19 days, slowly worsening | 19 days for most changes | About 9 days |
| **Instant payouts** | Built twice, about 5 months | Built once, about 4 months | Built once, about 3 months |
| **PCI DSS scope** | 16 systems | 15 systems | 5 systems |
| **Main risk** | A major outage during peak trading | Leaves the root cause in place | Migration risk, contained by gates and parallel running |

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

Two details make the ask work:

- **Phase the money.** Releasing £500K in three tranches (£150K, £200K, £150K), each gated on measured results, turns a bet into a series of cheap options. If wave 1 doesn't cut incidents, Kamini has lost £150K, not £500K. Most CFOs will approve a gated £500K faster than an ungated £300K.
- **Name the decision, the decider and the date.** "Kamini to approve tranche 1 of £150K at the budget review on day 14." A proposal without a decision date drifts into "let's discuss next quarter".

> **Watch out!** Don't make option B so bad that it's obviously fake. Executives spot a straw man instantly, and it poisons the whole document. Option B should be a real option you'd be willing to deliver. Sometimes the executive picks it, and that's fine. You've still moved forward.

> **Aha!** The "big bang rewrite" appears on the chart but not in the table. Mention options you rejected in one line ("we considered a full rewrite at about £1.2M and rejected it as too risky"). It answers "did you think about…?" before anyone asks it.

### The one-page memo and the six-page narrative

There are two document shapes worth mastering. They do different jobs.

**The one-page memo** is for a **decision**. It's read in five minutes, usually before or at the start of a meeting. It contains: the ask, the recommendation, the three options, the numbers, the risks and the next step. Nothing else. The complete NexaCorp memo is in the [templates section](#h-templates-and-artefacts).

**The six-page narrative** is for **alignment on something big and ambiguous**, such as a two-year payments strategy, or whether to build or buy a core platform. Amazon is widely known for this practice. Executives there have described meetings that begin with everyone reading a narrative memo of up to six pages in silence, followed by discussion. The point isn't the page count. Writing in full sentences forces you to connect your reasoning, where bullet points let you skip the connections. A slide that says "Consolidation → speed" hides the argument. A paragraph has to explain **how**.

| | One-page memo | Six-page narrative | Slide deck |
|---|---|---|---|
| **Job** | Get a decision | Build shared understanding of a complex choice | Present to a large audience, or support a talk |
| **Reading time** | 3–5 minutes | 20–30 minutes, in the meeting | Depends on the speaker |
| **Works without you in the room?** | Yes | Yes | Rarely |
| **Best for** | Budget asks, go/no-go, option choice | Strategy, multi-year roadmaps, big build vs buy | Board updates, town halls, all-hands |
| **NexaCorp example** | The £500K payments consolidation | Year 2 payments platform strategy | The quarterly board technology update |
| **Biggest failure** | Burying the ask on page 2 | Turning it into a 40-page architecture document | Slides that need a speaker to make sense |

> **War story:** The 40-page architecture document the CEO stopped reading after paragraph one (Chapter 1's inheritance) failed in both directions. It was too long to be a memo, and too unstructured to be a narrative. It started with the history of the payments estate, and the recommendation was on page 31. Anirudh never got that far.

The narrative needs its own discipline, which is why it gets its own [outline template](#h-templates-and-artefacts). Three habits make it work:

- **Silent reading at the start of the meeting.** Nobody has to pretend they read the pre-read, and everyone discusses the same document.
- **Appendices for the evidence.** The six pages carry the argument; the data, diagrams and detailed costs go in appendices that are referred to, not read.
- **FAQs at the end.** Write down the hardest questions you expect, with your answers. It's the most-read section, and writing it often changes your recommendation.

### Visuals executives understand

Executives aren't less intelligent than engineers. They're less **familiar** with your notation, and they have less time to learn it. Your dependency graph was a perfectly good diagram for engineers. For a CFO it was abstract art.

| Use | Avoid | Why |
|---|---|---|
| A **before and after** picture: 16 boxes, then 5 | A dependency graph with every call drawn | Shows the change, not the complexity |
| A **trend line** with a target ("incidents per quarter, now and planned") | A table of 40 metrics | One trend tells a story; a table is homework |
| A **waterfall** of cost or benefit ("£500K in, £358K a year back") | A stacked bar chart with 12 colours | The eye follows the money |
| A **timeline** with decision gates | A Gantt chart with 80 tasks | Executives care about milestones and gates, not tasks |
| A **2×2** of options (risk vs return) | A weighted scoring matrix with 14 criteria | They can see where the recommendation sits |
| **One number, big** ("£600K a year") | A number buried in a paragraph | The number they'll repeat to the board |
| **Red, amber, green**, used sparingly and with a legend | Rainbow heat maps | Status at a glance, if it's honest |

Three rules for any executive visual:

1. **The title is the conclusion.** Not "Payment incidents by quarter", but "Payment incidents are rising with volume and will cost about £750K next year".
2. **One idea per visual.** If you need to explain two things, use two visuals.
3. **It must survive being forwarded.** Executives screenshot your chart into their own board pack. If it needs your voice-over to make sense, it'll be misread without you.

> **Try this Monday:** take your favourite architecture diagram and rewrite only its title as a sentence with a verb and a consequence. "Payments architecture" becomes "Every checkout crosses 14 services, so one slow service fails the payment". Notice how differently it reads.

### Running a high-stakes architecture review

Some decisions don't fit in a memo. They need a meeting with several executives, such as a choice that changes two VPs' roadmaps, or a multi-year platform commitment. The meeting itself should be the **least** important part. By the time you walk in, most of the work is done.

```mermaid
sequenceDiagram
  participant Y as You
  participant S as Sushant, CTO
  participant K as Kamini, CFO
  participant N as Nitin, VP Engineering
  participant G as Gayatri, VP Product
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

The meeting itself follows a simple running order:

| Minutes | What happens | Your job |
|---|---|---|
| 0–2 | Purpose and the decision needed | State the ask in one sentence. "We need a decision on tranche 1 today." |
| 2–7 | The recommendation and options | Talk to the memo, don't read it. Use one visual, at most two. |
| 7–25 | Questions and challenge | Listen more than you talk. Answer briefly. Write down questions you can't answer. |
| 25–28 | The decision | Ask for it explicitly: "Kamini, are you comfortable approving tranche 1?" |
| 28–30 | Actions and owners | Read back the decision, owners and dates. Send them in writing within the hour. |

> **Watch out!** The most common way to lose a high-stakes review is to **present for 25 minutes**. If you're still talking at minute 15, the executives haven't had time to raise the concern that will kill your proposal. That concern then comes up in the corridor afterwards, where you can't answer it.

Some habits separate senior architects from everyone else in these meetings:

- **Bring a "back pocket" appendix.** The detailed numbers, the migration plan and the risk register, ready if asked and never presented unless asked.
- **Name the disagreement out loud.** "Nitin and Gayatri see the sequencing differently; here are both views." Hidden disagreement surfaces later as sabotage. Visible disagreement can be decided.
- **Let others speak to their part.** If Ankita Bhosale owns the landing zone work, she presents it. It shares credit, and executives trust the person who'll do the work.
- **Know your walk-away.** Before the meeting, decide what you'll accept: tranche 1 only? Option B? A month's delay? Then you can say yes to a compromise calmly instead of improvising.

### Board updates: fewer slides, more decisions

Once a year, or once a quarter in a fast-growing company, you or Sushant will present technology to the board. A board is not a bigger executive team. It's a group of experienced outsiders whose job is to **oversee risk and strategy**, not to manage the business. A board member doesn't want to know how you consolidated payments. They want to know whether the company's technology is a risk, an asset or a drag on growth, and whether management has it under control.

The structure that works is four core slides, plus appendices:

1. **The headline.** One sentence and three numbers: "Payments reliability is improving; serious incidents are down 48% since quarter 2, and we're on track for the 60% target."
2. **Progress against what we said last time.** What we promised, what happened, and why, including misses.
3. **The risks that matter**, in business language, with owners and trends: PCI DSS, cloud cost growth, key-person dependencies, AI regulation.
4. **What we need from the board.** A decision, an approval, an introduction, or simply "no action needed, for information".

> **Aha!** Slide 2 is the one boards remember. A management team that reports its own misses honestly, before anyone asks, earns the benefit of the doubt on everything else. A team whose updates are always green loses it the first time something goes red.

There's a full board-slide structure in the [templates](#h-templates-and-artefacts). The agentic track has a worked example of a technology board update, built around adoption ROI, if you want to see the same structure applied elsewhere.

> 🔗 **Deep dive:** Covered in detail in [Agentic SDLC · Ch 10 · The board update](#agentic-change-roi/h-girish-s-board-update).

### Handling pushback and "no"

Even a well-made proposal meets pushback. Pushback is information. It tells you which part of your argument the executive doesn't yet believe. The [influencing and negotiation](#daily-influence-negotiation) page covers the general method ([positions versus interests](#daily-influence-negotiation/h-positions-vs-interests-the-key-idea)). With executives, the same pushback lines come up again and again, and each has a real question underneath:

| What they say | What they usually mean | A good first response |
|---|---|---|
| "It's too expensive." | "I don't believe the return," or "I don't have it this year" | "Is it the total, or the timing? We could phase it so this year's spend is £150K." |
| "Why now?" | "What happens if we wait six months?" | "Waiting six months costs about £300K in incidents, and instant payouts slip by two months." |
| "Can't the teams just do this as part of normal work?" | "Why is this a separate budget?" | "They've tried for two quarters. Roadmap pressure wins every sprint. Here's the evidence." |
| "I don't believe the incident numbers." | "Your assumptions aren't visible" | "Which part looks high? Here's the method. What number would you use?" |
| "Let's revisit next quarter." | "Not convinced enough to spend political capital" | "Of course. What would you need to see by then to say yes?" |
| "This is engineering's problem." | "Why is the business paying for engineering's mess?" | "The cost lands in the business: refunds, churn and partner penalties. Here's the split." |

When the answer is **no**, you have three moves, and you need to pick one deliberately:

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

1. **Reframe.** The "no" was to this version. Change the scope, phasing or option and come back. This is what you did after the five-minute meeting.
2. **Gather evidence and wait.** Agree what would change their mind, collect it, and return at a named date. "Let's revisit when we have the quarter 3 incident data."
3. **Accept it and commit.** Sometimes the executive has information you don't, such as a funding round, an acquisition or a cash constraint. Say so gracefully: "I understand. I'll keep tracking the incident cost and update you quarterly." Then actually support the decision. Chapter 10 covers [disagree and commit](#ea-leading-influence/h-disagree-and-commit-done-properly) in depth.

> **Watch out!** Never go around a "no" by finding a different executive who'll say yes. You'll win the budget and lose the CFO for the rest of your time at NexaCorp. If you think the decision is wrong, escalate **openly**: "Kamini, I'd like to take this to Sushant and Anirudh, and I'll share exactly what I send them."

### Follow-up: the part everyone skips

Most architects treat approval as the finish line. Executives treat it as the start of a promise. The fastest way to get your **next** proposal approved is to report back on this one, unprompted, and honestly:

- **Within an hour:** a short note confirming the decision, the owners, the dates and the gates.
- **At every gate:** a one-paragraph update with the agreed numbers, green or not. "Wave 1 done. Serious incidents down from 6 to 4 this quarter; Azure spend down £9K a month; tranche 2 requested."
- **Quarterly:** the actuals against the business case, in the same table you used to get the money.
- **When something goes wrong:** immediately, with what you're doing about it. Bad news that arrives early and with a plan builds more trust than good news.

> **Try this Monday:** open a "decision log" for executive asks: each row has the decision, the date, the promised numbers and the actuals so far. Send a quarterly extract to Sushant. In a year it becomes your strongest argument for the next investment.

### How the re-pitch actually went

Here's the fortnight between the rejection and the approval, step by step:

```mermaid
timeline
  title Two weeks from rejection to approval
  Day 1 : Rejection at five past nine : Coffee with Sushant
  Days 2 to 4 : Incident costs from post-incident reviews and refund data : Azure spend from Cost Management
  Days 5 to 6 : Lead times from Azure Boards : Instant payouts estimate from Gayatri's team
  Days 7 to 9 : One to ones with Kamini, Nitin, Gayatri and Jagdish : Memo redrafted three times
  Day 10 : Pre-read sent to Kamini and Sushant
  Day 12 : Budget review, tranche 1 approved in 11 minutes
  Day 13 : Decision note and gates sent to all four executives
```

And here's what the two pitches felt like from Kamini's side of the table:

```mermaid
journey
  title Kamini's experience of the two pitches
  section First pitch, month 8
    Opens a dependency graph: 1: Kamini
    Hears about instability scores: 1: Kamini
    Asks what she gets for £500K: 2: Kamini
    Gets no answer in pounds: 1: Kamini
  section Re-pitch, two weeks later
    Reads the ask in the first line: 4: Kamini
    Checks the confidence levels: 4: Kamini
    Sees she can stop after tranche 1: 5: Kamini
    Approves tranche 1: 5: Kamini
```

> **War story:** In the re-pitch, Kamini's first question was "why is the incident confidence 60% and not 80%?" You explained that root-cause analysis attributed about 70% of incidents to cross-service sync failures, and you didn't want to claim all of it. She said: "Good. If you'd said 90%, I'd have assumed everything else was inflated too." The conservative number was the reason she trusted the rest.

## Boundaries, trade-offs and anti-patterns

### When to use it

Not every decision needs a memo, a pre-wiring tour and three options. Executive-grade communication is worth the effort when one of these triggers is true:

| Trigger | Threshold (a rule of thumb for an organisation of NexaCorp's size) | The right format |
|---|---|---|
| **Money** | More than about £100K, or anything outside an approved budget | One-page memo with options |
| **Cross-VP impact** | The decision changes two or more VPs' roadmaps or teams | Memo plus a review meeting, pre-wired |
| **Irreversibility** | Hard to undo: a vendor contract, a platform commitment, a data migration | Memo, or a narrative if ambiguous |
| **Regulatory exposure** | PCI DSS, GDPR, SOC 2 or AI Act consequences | Memo with the CISO pre-wired |
| **Strategic ambiguity** | Several reasonable strategies and no agreed criteria | Six-page narrative |
| **Board visibility** | Anything that will appear in the board pack | Board-slide structure |
| **Organisation stage** | From about 150–200 engineers, decisions cross more executives than anyone can hold in their head; formal memos start to pay off | Memo becomes a standard habit |

### When NOT to use it

| Situation | Why heavy executive communication is wrong | Do this instead |
|---|---|---|
| A team-level, reversible decision | It escalates something teams should own | An ADR in the team's repository (see [Chapter 3](#ea-adr-rfc)) |
| Work inside an approved budget and strategy | The executive already decided | A short status line in the regular update |
| A startup with 20 engineers and one founder | The founder is in the room every day | A five-minute conversation and a Slack message |
| An incident in progress | Nobody needs a memo at 02:00 | The incident process, then a post-incident summary |
| You haven't decided what you recommend | A memo can't fix an unformed opinion | Think first, perhaps by writing an RFC for engineers |

> **Ivory tower alert:** Some EA teams discover executive memos and start writing them for everything: every standard, every tech radar change, every pattern. Executives stop reading them within a month, and teams see architecture as a political function rather than an enabling one. Escalate **decisions that need executive authority**. Everything else belongs with the teams.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **Spin** | Numbers chosen to support a conclusion already reached | Pressure to win | Publish assumptions and confidence; include the numbers that hurt your case |
| **False precision** | "Saves £593,640 a year" | Spreadsheet output pasted directly | Round, and use ranges where uncertainty is real |
| **Dumbing down** | Removing every technical risk to look simple | Fear of losing the audience | Simplify the language, never the risk |
| **Over-polishing** | Two weeks of design work on a slide deck | Mistaking presentation for persuasion | One page, plain formatting, strong content |
| **Analysis paralysis** | "We need one more month of data" | Fear of being wrong | Decide with ranges; use gates to learn as you go |
| **Pre-wiring as backroom dealing** | Decisions made privately; the meeting is theatre that excludes people | Over-applied politics | Pre-wire for input, not for votes; share the input openly |
| **Translation drift** | Business case says "60% fewer incidents"; engineering plan says "reduce coupling" | Two documents, two audiences, no link | Put the business metric in the engineering plan and track it |
| **Ask fatigue** | Every executive meeting includes a new budget request | Too many initiatives, no prioritisation | Bundle into a portfolio with the CTO; ask less often, for bigger and clearer things |

> **Watch out!** The most damaging failure is quiet: a business case that was **approved** with numbers that weren't honest. You might get away with it once. When the actuals come in at half the promise, every future proposal from architecture gets discounted, including the good ones.

### How to choose

> **The rule:** if a decision needs someone else's money or authority, write one page with the answer first, three options and honest numbers, then pre-wire it. If it's ambiguous and strategic, write a six-page narrative instead. If it's neither, don't write for executives at all. Let the teams decide and record it in an ADR.

## Templates and artefacts

Every template below is filled in with NexaCorp's numbers, which are **illustrative**. Copy the structure and replace the content with your own. The [template library](#ea-templates) collects them alongside the ADR, RFC and scorecard templates from earlier chapters.

### Template 1: the one-page executive memo (complete)

This is the memo that got tranche 1 approved in 11 minutes. Notice what's **not** in it: no dependency graph, no coupling metrics, no technology names beyond what's needed. The engineering detail lives in an appendix and the ADRs.

```markdown
# Payments platform consolidation: cut incidents 60% and release twice as fast

**To:** Kamini Sarin (CFO) · **Cc:** Sushant Grover (CTO), Anirudh Bhalla (CEO)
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
(Jagdish Naidu has reviewed this), and release lead time falls to about 9 days.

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
  rollback in minutes. Owner: Nitin Ahluwalia.
- **Roadmap disruption:** instant payouts is built on the new payouts
  service, not delayed by it. Owner: Gayatri Khanna.
- **Benefits don't materialise:** gates above; we report actuals quarterly.

## Next steps if approved
Day 15: teams start wave 1 · Week 4: first progress note to you
Week 8: gate 1 review with actuals · Quarterly: benefits vs this memo

*Appendix (on request): incident analysis, cost method, migration plan, ADRs.*
```

> **Aha!** Count the technical words in that memo: "services", "PCI DSS", "lead time". That's about it. Everything else is pounds, months, customers and names. Your engineers will read the appendix; Kamini reads the page.

### Template 2: the six-page narrative outline

Use this for a strategic, ambiguous choice. Here it's filled in for the next big question after consolidation: NexaCorp's year 2 payments strategy.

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

Four slides plus appendices. The board update for quarter 4 of year 1:

| Slide | Title (the title is the conclusion) | Content | Speaker time |
|---|---|---|---|
| 1 · Headline | "Payments reliability is improving and cloud cost growth is now below revenue growth" | Three numbers: serious incidents down 48% since quarter 2; Azure cost per transaction down 22%; payment lead time from 19 to 11 days | 2 minutes |
| 2 · Progress against last time | "We delivered two of three commitments; EU data residency slipped one quarter" | Last quarter's three promises, status, and the honest reason for the miss | 3 minutes |
| 3 · Risks that matter | "Our top risks are PCI DSS scope, key-person dependency in settlement, and AI regulation" | Five risks max, in business language, with owner, trend and mitigation | 4 minutes |
| 4 · What we need from you | "For information: no decision required this quarter" | Or a specific ask, such as approval of the year 2 payments investment | 1 minute |
| Appendix A | DORA and reliability trends | Charts with targets | On request |
| Appendix B | Cloud cost and unit economics | From the FinOps reporting in [Chapter 6](#ea-finops) | On request |
| Appendix C | Compliance status | SOC 2, PCI DSS, GDPR and AI Act readiness from [Chapter 7](#ea-governance) and [Chapter 8](#ea-data-ai) | On request |

### Template 4: the pre-read checklist

Run this on every executive document before it leaves your hands.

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

Keep this next to you when you prepare. Each row is a real pushback NexaCorp's executives raised during month 8, with a response that worked.

| Pushback | Who said it | What's underneath | Response | Evidence to bring |
|---|---|---|---|---|
| "£500K is a lot for tidying up." | Kamini | Doesn't see the return | "It's £500K to stop about £600K a year in incident costs. Tranche 1 is £150K, and you can stop there." | Incident cost table; gates |
| "Why can't this wait until after the EU launch?" | Anirudh | Fears distraction from growth | "Every EU payment feature would be built twice. Consolidating first makes the EU launch cheaper." | Instant payouts estimate, built once vs twice |
| "Engineering created this; why should I fund the fix?" | Kamini | Fairness and accountability | "Fair challenge. The cost lands in the business, though: refunds, churn and partner penalties. And we've changed how decisions are made so it doesn't happen again (ADRs, the paved road)." | Cost split; the [ADR process](#ea-adr-rfc) |
| "My team's service should be the one that survives." | Nitin | Status and team identity | "The survivor is chosen on criteria we agree first: reliability, test coverage and fit. Your team leads wave 2 either way." | Selection criteria; ownership plan |
| "This will slow my roadmap." | Gayatri | Fears losing a quarter | "Instant payouts is built on the new payouts service in wave 2, so it lands about 2 months **sooner**, not later." | Sequencing timeline |
| "Your incident numbers look high." | Kamini | Doesn't trust the method | "Which part? Here's how each component is calculated. What would you use?" | Method appendix; finance refund data |
| "What's the risk of the migration itself?" | Jagdish | Fears a breach or outage during cutover | "Parallel running, traffic shifted gradually, rollback in minutes, PCI review before each cutover." | Migration plan; rollback runbook |
| "Let's revisit next quarter." | Anyone | Not convinced enough | "Of course. What would you need to see then to say yes?" Then diary it. | A named date and criteria |

> **Watch out!** Never respond to pushback with more technical detail. When Kamini says "your numbers look high", the answer is the **method**, not a deeper dependency graph. More jargon under pressure reads as evasion.

## The Microsoft and Azure ecosystem

Executive communication isn't a tooling problem, but **evidence** is. Every number in the memo came from a system NexaCorp already runs on Azure. That's the point: if the numbers come from the same tools finance and operations trust, nobody argues about whether they're real.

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

From [Chapter 6](#ea-finops), NexaCorp tags every resource with the business capability it serves. That's what makes the payments business case possible: you can ask "what does payments cost to run?" and get an answer in minutes.

- **Cost analysis**, grouped by the `capability` tag and filtered to `payments`, gave the £46K a month run cost for the 14 payment services (illustrative), and showed which ones were duplicates.
- **Cost allocation rules** spread shared costs (such as a shared Log Analytics workspace) across capabilities, so the payments number isn't flattered by hiding shared spend.
- **Exports**, including FOCUS-format exports, feed the FinOps hubs from the Microsoft FinOps toolkit. That gives you trends over time, not a single snapshot.
- **Budgets and alerts** on the `payments` scope let you report "Azure spend for payments is down £9K a month since wave 1", tracked automatically, at each gate.

> **Aha!** Unit economics beat totals. "Payments costs £46K a month" invites "is that a lot?" Azure cost **per thousand transactions**, trending down while volume grows, is the number Kamini actually manages. It's the same number Vandana Shetty reports to her each month.

### Reliability evidence from Azure Monitor and Application Insights

The incident cost started with an incident count, and the incident count needs to be indisputable. NexaCorp's payment services send telemetry to Application Insights (workspace-based, stored in Log Analytics). That gives you:

- **Failed request rates** for payment operations, trended weekly;
- **Availability** against the payments SLO;
- **Dependency failures** between payment services, which is the evidence that about 70% of incidents were cross-service;
- **Alert history** from Azure Monitor, matched against the post-incident review log.

A query like this, run in Log Analytics against workspace-based Application Insights data, produces the weekly failure trend for the memo's appendix (table and column names follow the workspace schema; check the current docs for your setup):

```kusto
AppRequests
| where TimeGenerated > ago(180d)
| where AppRoleName startswith "payments-"
| summarize Total = count(), Failed = countif(Success == false)
    by Week = startofweek(TimeGenerated)
| extend FailureRatePct = round(100.0 * Failed / Total, 2)
| order by Week asc
```

Put the output on a chart titled with the conclusion ("Payment failures spike whenever the two payment services drift out of sync"), and annotate the incident dates on it.

> 🔗 **Deep dive:** Covered in detail in [Services · Ch 4 · Step 6: Application Insights features you'll actually use](#services-observability/h-step-6-application-insights-features-you-ll-actually-use) and [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

> 🔗 **Deep dive:** For turning reliability into an agreement product and engineering can both sign, see [Services · Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets).

### Delivery evidence from Azure Boards, Azure DevOps and GitHub

"Release twice as fast" needs a baseline. NexaCorp's payments teams track work in Azure Boards, and some teams deploy with GitHub Actions:

- **Lead time and cycle time widgets** on Azure DevOps dashboards show how long payment work items take from creation (lead time) or start (cycle time) to done. That's where the 19-day median came from.
- **Analytics views** in Azure DevOps expose work-item history for reporting in Power BI.
- **Deployment history** from Azure Pipelines environments or GitHub deployments gives you deployment frequency, and failed deployments give you an approximation of change fail rate.

Azure DevOps and GitHub don't, as far as their standard dashboards go, present the four DORA metrics as a single ready-made report. Teams usually assemble them from deployment, work-item and incident data, using Power BI, the platforms' APIs or marketplace tools. Check the current docs and marketplace before you build your own.

> 🔗 **Deep dive:** Covered in detail in [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics).

### Power BI dashboards for executives

Once the evidence flows, give executives a **single page** they can check without asking you. Power BI can connect to Azure DevOps (through Analytics views or OData), to cost data (through the Cost Management connector or FinOps hubs, depending on your billing account type; check the current docs) and to Log Analytics.

A good executive dashboard for the payments programme has five tiles, no more:

1. Serious payment incidents per quarter, against the 60% target line;
2. Azure cost per thousand transactions, trend;
3. Median lead time for payment changes, against the 9-day target;
4. Tranche status: spent, remaining, next gate and date;
5. Instant payouts milestone status.

> **Watch out!** A live dashboard is not a substitute for the quarterly note. Dashboards show **what** happened. Executives also need **so what** and **now what**, in your words, especially when a number goes the wrong way.

> **Ivory tower alert:** Don't build a dashboard empire. One page for the programme, sourced from tools teams already use, maintained by the people who own the data. If the EA team ends up hand-editing a spreadsheet every Friday to feed Power BI, the dashboard will die the week you go on holiday.

## War stories

> **War story: the outage that sold the refactor.** At a payments company of about NexaCorp's size, an architect had spent a year asking for budget to decouple a settlement system, always in technical terms. Then a settlement failure delayed merchant payouts for two days. The architect resisted the temptation to say "I told you so". Instead, they wrote a one-page memo within a week: the incident's cost (refunds, support contacts, a partner's service credit), how many similar failures the current design made likely, and three options with gates. It was approved in one meeting. Lesson: the facts were the same for a year. The memo arrived when the cost became visible, and it was written in the currency of the people who felt it.

> **War story: the 60-slide deck.** A platform team prepared 60 slides for a 30-minute investment committee meeting, covering every option they'd evaluated. The committee chair asked them to skip to the recommendation at slide 4. It was on slide 52. The team spent the remaining time defending numbers on slides nobody had read. They resubmitted a month later with a two-page memo and an appendix, and got the money. Lesson: the length of your document signals how much work **you** did. Executives are interested in how little work **they** have to do to decide.

> **War story: the honest gate.** At NexaCorp, wave 1 of the consolidation cut serious incidents from 6 a quarter to 4, a 33% fall. That met the gate, but only just. The Azure savings were £9K a month, below the £15K plan, because a parallel-running environment stayed up longer than expected. You reported both numbers to Kamini on the day of the gate review, with the reason and the date the parallel environment would close. She released tranche 2 the same afternoon. Two months later she told Sushant it was the first engineering business case she'd seen report a shortfall before finance found it.

## Interview corner

**Q: An engineer on your team says executives "just don't understand technical debt". How do you respond?**

A: I'd agree that executives don't think in technical debt, and say that's our problem to solve, not theirs. Technical debt only matters through its effects on revenue, risk, speed or cost, so I'd ask the engineer to help quantify one effect: incident cost, lead time or the duplicate effort. Then we'd present that with options and gates. The test is whether a CFO can check our claim in five minutes. More on governing debt as a portfolio in [Chapter 7](#ea-governance) and the [Tier 2 interview bank](#ea-interview-tier2).

**Q: How do you put a value on an architecture improvement when the benefits are uncertain?**

A: I estimate each benefit separately, with its source and a confidence level, and multiply them to get a risk-adjusted value. I separate cash from freed capacity, and I never double-count. Then I phase the investment with gates, so the uncertainty is resolved by evidence after a small spend, rather than argued about before a big one. For NexaCorp's payments consolidation, that turned a £500K bet into a £150K first step.

**Q: The CFO says no to your proposal. What do you do next?**

A: First, find out which part of the argument she didn't believe: the value, the timing or the risk. Then choose deliberately between reframing (different scope or phasing), gathering evidence by an agreed date, or accepting the decision and committing to it. What I wouldn't do is go around her to another executive. See the [Tier 3 interview bank](#ea-interview-tier3) for executive scenarios like this.

**Q: When would you write a six-page narrative instead of a one-page memo?**

A: When the decision is strategic and ambiguous, with several reasonable options and no agreed criteria. A multi-year platform strategy or a major build vs buy choice is a good example. A one-page memo is for a decision where the options are clear. The narrative is for building shared understanding first, and it forces me to connect my reasoning in full sentences, which often exposes gaps a slide deck would hide.

**Q: How do you present architecture to a board?**

A: Four slides: the headline in three numbers, progress against what we promised last time (including misses), the top risks in business language with owners, and what we need from the board. Everything else goes in appendices. A board oversees risk and strategy, so I'd never show a board an architecture diagram unless it's asked for. More in the [Tier 3 interview bank](#ea-interview-tier3).

## Key takeaways

- Executives triage every document through four lenses: **time, risk, money and options**. Answer all four on page one.
- Use the **Pyramid Principle**: the answer first, then three supporting reasons, then the evidence. Open with **BLUF** for decisions, and **SCQA** when the reader needs context.
- **Translate** every technical problem into revenue, risk, speed or cost **before** the meeting. "Cyclomatic complexity of 47" becomes "3 days of manual testing per change".
- Three numbers win arguments: **incident cost**, **cost of delay** and **risk-adjusted value**. Show confidence levels, separate cash from capacity and round honestly.
- Always offer **three options**, including doing nothing, and **phase the money with gates**. A gated £500K is easier to approve than an ungated £300K.
- One page for a decision; six pages of narrative for a strategic, ambiguous choice; four slides for a board.
- **Pre-wire** high-stakes reviews, keep the presentation to 5 minutes and ask for the decision explicitly.
- Pushback is information. Find the real question underneath it, and answer with **method**, not more jargon.
- **Follow up** unprompted at every gate, especially when the numbers disappoint. Honest reporting is what gets your next proposal approved.
- Pull your evidence from tools finance and operations already trust: **Cost Management**, **Azure Monitor and Application Insights**, **Azure Boards**, presented in **Power BI**.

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
