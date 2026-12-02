---
title: Chapter 10 · Leading without authority, mentoring and influence
track: Enterprise Architecture
date: 2026-12-02
summary: How an enterprise architect gets things done across 22 autonomous teams without managing any of them, by aligning competing VPs, redesigning governance when it's called a bottleneck, mentoring a brilliant but blunt engineer into an architect, and changing culture through writing and communities of practice.
---

## In short

You manage nobody. Not one of NexaCorp's 260 engineers reports to you, and neither do the VPs whose roadmaps your decisions change. Yet you're accountable for whether 22 autonomous teams build a coherent platform. That's the defining condition of enterprise architecture: **all of the responsibility, none of the authority**.

This chapter covers months 9 to 12, when that condition gets tested from four directions at once:

- two VPs with competing priorities;
- a VP who calls your architecture review board a bottleneck, in writing, to your boss;
- a brilliant senior engineer whose code reviews are driving people away;
- a culture that has to change across teams you can't instruct.

You'll learn the sources of influence that don't come from a job title and how to map stakeholders. You'll learn to pre-wire decisions, navigate politics ethically and use disagree-and-commit properly. You'll see how to redesign governance **on a Monday morning** when it's slowing releases, and how to grow senior engineers into architects. Finally, you'll see how to change culture through writing and communities of practice, and how to measure whether any of it is working.

> **Aha!** The goal of an enterprise architect isn't to make good decisions. It's to make an organisation that makes good decisions **without you in the room**. Every technique in this chapter is judged by that test.

## The organisational crisis

The payments consolidation from [Chapter 9](#ea-exec-communication) was approved. Tranche 1 went well. Then the hard part started: the people.

```mermaid
timeline
  title Months 9 to 12, four crises at once
  Month 9 : Nitin and Gayatri escalate wave 2 sequencing to Sushant separately
  Month 10 : Gayatri emails Sushant calling the ARB a bottleneck : 14 releases waited on ARB sign-off last quarter
  Month 11 : A mid-level engineer stops submitting pull requests after Saurabh's reviews : Mohit asks you to step in
  Month 12 : 22 teams, three ways of writing ADRs, two payment guilds that don't talk
```

### Month 9: two VPs, one roadmap

Wave 2 of the consolidation needs to merge the payouts and settlement services. Two people with real authority want it done in opposite ways.

**Nitin Ahluwalia**, VP Engineering for Commerce, wants a six-week freeze on payment features while settlement is consolidated. His team carries the pager. They've been woken up at 3am more often than anyone in the company, and his engineers are starting to leave. "We do it properly this time, or we don't do it," he tells you.

**Gayatri Khanna**, VP Product, has promised a large marketplace partner that **instant payouts** will be live for their small-business sellers by month 11. It's the biggest revenue commitment on her roadmap this year. "A six-week freeze means I break a promise to our biggest partner. Architecture has had eight months. Product needs a quarter."

Both are right about their own problem. Both go to Sushant Grover separately. Sushant forwards both emails to you with one line: "Sort this out with them. I don't want to pick a side unless I have to."

### Month 10: "the ARB is a bottleneck"

You rebuilt the architecture review board (ARB) after the ivory-tower days of Chapter 1. It's faster than the old nine-week queue, and teams write ADRs now (Chapter 3). But it has quietly grown back. Then you're copied on this email from Gayatri to Sushant:

> "Three of my squads have had releases sitting ready while they wait for ARB sign-off. One waited 16 days to be told their choice of a caching library was fine. I'm not against architecture, but the ARB has become the slowest step in our delivery process. Can we please talk about whether we need it at all?"

It stings. Then you pull the data, and it stings more:

| Metric (last quarter, illustrative) | Value |
|---|---|
| Decisions submitted to the ARB | 41 |
| Median time from submission to decision | 11 working days |
| Decisions that were reversible and affected one team | 26 of 41 (63%) |
| Releases that waited on ARB sign-off | 14 |
| Decisions where the ARB changed the outcome materially | 5 of 41 |
| ARB members in each fortnightly meeting | 9 |

Five decisions in 41 were materially improved. The other 36 waited a median of 11 working days for a rubber stamp. Gayatri isn't being political. She's being accurate.

> **Watch out!** The instinct when your governance is attacked is to defend it: "the ARB caught the PCI scope issue in month 6!" That's true, and it's also one decision out of 41. Defend the **outcome** you care about (good, consistent decisions), never the **mechanism** (a meeting).

### Month 11: Saurabh's code reviews

Saurabh Kohli is the strongest engineer in the payments area. He found the settlement race condition that caused four incidents. He ran the static analysis behind the consolidation case. He wants to become an architect, and you've been mentoring him informally since month 3.

He also writes code reviews like this:

> "This is wrong. Idempotency keys don't work like that. Rewrite it."
>
> "Did you test this at all?"
>
> "No. See my comment on the last PR, which you also ignored."

Mohit Chawla, the engineering manager whose team built the other payment service, comes to you. A mid-level engineer on his team has stopped submitting pull requests to the shared payments repository. Two more have asked to move teams. "Saurabh is usually right," Mohit says, "but nobody wants to work with him. And he's going to be one of the people setting standards for the consolidated platform."

### Month 12: culture change across 22 autonomous teams

By month 12, you can see the pattern underneath all three problems. NexaCorp's 22 teams are autonomous by design: stream-aligned teams that own their services end to end, in Team Topologies terms. That autonomy is why they ship. But:

- there are three different ADR templates in use;
- two payments "guilds" have formed, one around each original payment service, and they don't talk to each other;
- the tech radar from Chapter 5 is read by about a third of tech leads;
- the people who most need to change how they work are the ones with the least time to do it.

You can't mandate your way out of this. You don't have the authority, and if you did, mandating would destroy the autonomy that makes the teams effective. You have to **lead without authority**.

## The framework in plain English

### Authority versus influence

**Authority** is the right to tell someone what to do because of your position. **Influence** is the ability to change what someone does because of who you are, what you know and how you've treated them.

A useful way to see the difference: authority is a **key**. It opens one door, and only while you hold the job. Influence is a **reputation**. It opens doors you've never seen, and it travels with you. Enterprise architects have almost no keys. Everything they do runs on reputation.

The daily page on [influencing and negotiation](#daily-influence-negotiation) covers Cialdini's principles and Cohen and Bradford's "currencies" in [influence without authority](#daily-influence-negotiation/h-part-2-influence-without-authority). Here's how influence actually works for an architect at enterprise scale. It comes from five sources:

```mermaid
mindmap
  root((Influence without authority))
    Expertise
      Deep knowledge people seek out
      Being right, and saying when you were wrong
      Evidence over opinion
    Relationships
      One to ones before you need them
      Trust built in small moments
      Knowing what each person fears
    Reciprocity
      Unblocking others first
      Reviewing their designs quickly
      Sharing credit generously
    Making others successful
      Their goals delivered through your work
      Platforms that make them faster
      Promotions you helped earn
    Clarity
      Writing that people forward
      Decisions that are easy to find
      Principles that settle arguments
```

| Source | What it looks like at NexaCorp | How it fails |
|---|---|---|
| **Expertise** | Teams ask you before choosing a database, because you've seen the consequences | Expertise used to win arguments rather than to help: "I know better" |
| **Relationships** | You've had 30-minute one-to-ones with every VP and head of function since month 1, before you needed anything | Relationships only with executives; teams see you as "management's architect" |
| **Reciprocity** | You reviewed Ankita Bhosale's landing zone design in a day when she was blocked | Keeping score openly; favours with strings attached |
| **Making others successful** | The paved road made Gayatri's squads ship faster, and she said so at an all-hands | Taking the credit yourself |
| **Clarity** | Your ADRs and one-page memos get forwarded, so your reasoning travels without you | Writing so much that nobody reads any of it |

> **Aha!** The most powerful source on that list is the fourth one. People don't follow architects because they're clever. They follow architects whose work makes **their** goals easier to reach. If Gayatri's squads ship faster because of your platform decisions, she'll defend your decisions in rooms you're not in.

### The influence bank account

Every interaction is a deposit or a withdrawal. You build a balance in quiet times, so you can spend it when you need to ask for something hard. Ask for a feature freeze from someone you've never helped, and you're asking for credit from a bank where you've never deposited anything.

| Deposits | Withdrawals |
|---|---|
| Unblocking a team's design review within 48 hours | Asking a team to rework a design late in their sprint |
| Crediting a team by name in an executive update | Overruling a team's decision in public |
| Admitting a standard you set was wrong and changing it | Defending a standard after it's clearly not working |
| Answering a question in the payments channel at 18:00 | Being unreachable when a team needs a decision |
| Keeping a confidence | Surprising someone in a meeting |
| Delivering what you promised, on the date you promised | Missing a promised date without warning |

> **Try this Monday:** list the five people whose support you'll most need in the next quarter. For each, write down the last **deposit** you made. If you can't think of one for someone, make one this week, before you need to ask them for anything.

### Stakeholder mapping: who matters, and how they feel

The daily page on [stakeholder management](#daily-stakeholder-management) introduces the [power–interest grid](#daily-stakeholder-management/h-step-2-map-them-on-the-power-interest-grid). At enterprise scale, you need two more dimensions on top of it:

- **Stance:** are they a champion, supporter, neutral, sceptic or blocker on **this** decision?
- **Interest beneath the position:** what do they actually need, and what are they afraid of?

Here's the map you drew for wave 2 sequencing in month 9:

```mermaid
quadrantChart
  title Wave 2 sequencing, power and interest
  x-axis Low interest --> High interest
  y-axis Low power --> High power
  quadrant-1 Manage closely
  quadrant-2 Keep satisfied
  quadrant-3 Monitor
  quadrant-4 Keep informed
  Sushant CTO: [0.82, 0.93]
  Anirudh CEO: [0.3, 0.97]
  Kamini CFO: [0.55, 0.86]
  Nitin VP Engineering: [0.92, 0.76]
  Gayatri VP Product: [0.88, 0.8]
  Jagdish CISO: [0.42, 0.68]
  Ankita Platform: [0.72, 0.45]
  Mohit EM: [0.78, 0.3]
  Payments tech leads: [0.66, 0.22]
  Tanuja Data: [0.25, 0.4]
```

| Person | Quadrant | Stance on wave 2 | Position (what they say) | Interest (what they need) | Fear |
|---|---|---|---|---|---|
| **Sushant Grover** | Manage closely | Neutral, wants it settled | "Sort it out" | Both VPs succeeding; not having to pick | Losing either VP's trust |
| **Nitin Ahluwalia** | Manage closely | Sceptic of any compromise | "Six-week freeze" | Fewer pages at 3am; his team's credibility | Engineers leaving; another failed migration |
| **Gayatri Khanna** | Manage closely | Sceptic of architecture | "Instant payouts by month 11" | Keeping a promise to the biggest partner | Looking unreliable to a partner and to Anirudh |
| **Kamini Sarin** | Manage closely | Supporter, if gates are met | "Hit tranche 2's gate" | Return on the £500K | A second budget request |
| **Anirudh Bhalla** | Keep satisfied | Unaware so far | None yet | The partner relationship; no outages | Hearing about a VP conflict from the partner |
| **Jagdish Naidu** | Keep satisfied | Supporter | "No PCI shortcuts" | Smaller PCI scope; safe cutovers | A rushed cutover exposing card data |
| **Ankita Bhosale** | Keep informed | Champion | "Use the paved road" | Platform adoption | Bespoke infrastructure for payouts |
| **Mohit Chawla** | Keep informed | Neutral | "My team needs clarity" | His team's role after consolidation | His team's service being "the loser" |

> **Aha!** Look at the "fear" column. Nitin and Gayatri aren't really fighting about a freeze. Nitin is afraid of losing his engineers; Gayatri is afraid of looking unreliable. Once you can see the fears, you can design an option that addresses **both**. You'll see that option shortly.

### Pre-wiring: the meeting confirms, it doesn't decide

You met pre-wiring in [Chapter 9](#ea-exec-communication) and in the daily page's [pre-wiring scenario](#daily-stakeholder-management/h-scenario-3-pre-wiring-a-big-decision). At enterprise level, three refinements matter:

1. **Sequence matters.** Talk to the people most likely to object **first**, so their concerns shape the proposal before anyone else sees it. Then talk to the decision-maker, with the objections already handled.
2. **Pre-wire for input, not votes.** Ask "what would make this work for you?", not "will you support me?". The first builds a better proposal. The second builds a faction.
3. **Tell each person what you heard from the others**, with permission. Hidden pre-wiring feels like backroom dealing when it's discovered. Open pre-wiring feels like diligence.

Here's how you pre-wired the wave 2 decision:

```mermaid
sequenceDiagram
  participant Y as You
  participant N as Nitin, VP Engineering
  participant G as Gayatri, VP Product
  participant J as Jagdish, CISO
  participant S as Sushant, CTO
  Y->>N: What would make wave 2 safe enough for your team?
  N-->>Y: Payouts must not run on two services during cutover
  Y->>G: What does the partner actually need by month 11?
  G-->>Y: Instant payouts for their pilot sellers, not all sellers
  Y->>Y: Draft option C, payouts consolidated first then built once
  Y->>N: Option C, with your team owning the payouts platform
  N-->>Y: Yes, if settlement follows straight after
  Y->>G: Option C, pilot with a feature flag in month 12
  G-->>Y: One month late, but I can sell a pilot to the partner
  Y->>J: Cutover plan and PCI review before go-live
  J-->>Y: Agreed, with a review two weeks before
  Y->>S: Three options, both VPs have shaped C
  S-->>Y: Bring both VPs, decide together on Thursday
```

> **Watch out!** Pre-wiring is not "getting the answer before the meeting so the meeting is theatre". If Gayatri had hated option C, the meeting would have been a real debate between real options, and Sushant would have decided. Pre-wiring makes meetings **shorter and better informed**. It doesn't make them pointless.

### Navigating politics ethically

"Politics" is a dirty word to many engineers. It shouldn't be. Organisational politics is just **how people with different interests make decisions together**. You can't opt out of it; you can only choose whether you take part well or badly.

| Ethical influence | Manipulation |
|---|---|
| Sharing the same facts with everyone | Telling each person a different version |
| Pre-wiring for input, and crediting it | Pre-wiring for votes, and hiding it |
| Making trade-offs visible and letting the accountable person decide | Engineering a decision so only your option looks viable |
| Escalating openly: "I'm taking this to Sushant, and here's what I'll say" | Going around someone without telling them |
| Building coalitions around a shared outcome | Building factions against a person |
| Admitting what you don't know | Projecting certainty you don't have |
| Disagreeing in the room, committing outside it | Agreeing in the room, undermining outside it |

A simple test: **would you be comfortable if every person involved could read every message you sent about this decision?** If yes, it's influence. If no, it's manipulation, and it will eventually be found out.

> **Ivory tower alert:** The opposite failure is the architect who refuses to engage with politics at all: "I just present the technically correct answer and let them decide." That architect gets overruled by whoever **did** do the stakeholder work, usually with a worse decision. Opting out of politics isn't neutrality. It's leaving the field to others.

### Aligning competing VPs with a shared outcome

When two leaders with authority want opposite things, the architect's job is **not** to pick a winner. You don't have the authority, and if you pick, the loser stops trusting you. Your job is to move the conversation from **positions** to a **shared outcome**, generate options that serve it, and let the accountable person decide.

The daily page shows the simple version, [two business heads with opposite priorities](#daily-stakeholder-management/h-scenario-2-two-business-heads-want-opposite-priorities). At VP level, the process has five steps:

```mermaid
flowchart TD
  A["Two positions<br/>Nitin: six-week freeze<br/>Gayatri: payouts by month 11"] --> B["Find the interests<br/>fewer pages at 3am<br/>keep the partner promise"]
  B --> C["Write one shared outcome<br/>both VPs would sign"]
  C --> D["Generate three or more options<br/>scored against the outcome"]
  D --> E{"Do both VPs accept<br/>one option?"}
  E -->|"Yes"| F["Confirm with Sushant<br/>record as an ADR"]
  E -->|"No"| G["Present the options<br/>to Sushant, who decides"]
  G --> H["Both VPs disagree<br/>and commit"]
  F --> I["Report progress against<br/>the shared outcome"]
  H --> I
```

The **shared outcome** is the most important sentence in the whole process. It has to be something both VPs would genuinely put their name to. For wave 2, after the pre-wiring conversations, it was:

> **Instant payouts live for the partner's pilot sellers by the end of month 12, running on the consolidated payouts service, with serious payment incidents below 3 a quarter.**

Notice that it contains Gayatri's interest (payouts for the partner), Nitin's interest (incidents down, no running on two services) and a date. Neither VP gets their **position**: no six-week freeze, and not month 11. Both get their **interest**.

| Option | What it is | Partner promise | Incident risk | Nitin | Gayatri |
|---|---|---|---|---|---|
| **A · Nitin's sequence** | Settlement first with a six-week freeze, then payouts | Month 14, a broken promise | Lowest | Supports | Blocks |
| **B · Gayatri's sequence** | Build instant payouts on both old services now, consolidate later | Month 11, kept | Highest: a new feature on two services that drift | Blocks | Supports |
| **C · Payouts first** | Consolidate payouts first (4 weeks), build instant payouts once on it, pilot behind a feature flag, settlement straight after | Month 12 pilot; partner agreed after Gayatri's call | Low: one payouts service, gradual rollout | Supports, if settlement follows | Supports, at a one-month cost |

On Thursday, Sushant met both VPs with you. It took 25 minutes. Option C was chosen. Gayatri had to call the partner and move from "all sellers in month 11" to "pilot sellers in month 12". She was unhappy about it, and said so. Then she made the call. That's disagree-and-commit, and it deserves its own section.

> **Aha!** Option C didn't exist until you understood both fears. Neither VP proposed it, because each was arguing from their own position. Creating options nobody brought into the room is one of the most valuable things an architect does, and it comes directly from knowing the architecture well enough to see a sequencing nobody else could.

> 🔗 **Deep dive:** The technical reason option C was safe (one payouts service behind a facade, traffic shifted gradually from both old services) is the strangler fig pattern. Covered in detail in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig), and the flag-based pilot in [Services · Ch 9 · Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

### Disagree and commit, done properly

"Disagree and commit" is often credited to Intel's culture under Andy Grove and was popularised by Amazon. It means: **argue your case fully while the decision is open; once it's made, support it as if it were your own**. It's one of the most misused phrases in technology leadership. Used well, it lets organisations move fast without pretending everyone agrees. Used badly, it becomes "shut up and do what you're told".

```mermaid
stateDiagram-v2
  [*] --> Open
  Open --> Debated: options and evidence shared
  Debated --> Decided: accountable person decides
  Decided --> Committed: everyone supports it publicly
  Committed --> Reviewing: agreed trigger is hit
  Reviewing --> Committed: evidence supports the decision
  Reviewing --> Open: evidence says revisit
  Decided --> Undermined: someone complies in public and resists in private
  Undermined --> [*]
```

Four conditions make it legitimate. If any is missing, people aren't committing; they're submitting:

1. **The disagreement was genuinely heard.** The decision-maker can state the dissenting view back accurately.
2. **The decision-maker and their reasons are clear.** "Sushant decided option C because it protects the partner relationship and avoids running payouts on two services."
3. **There's a review trigger.** "If serious incidents rise above 3 in the pilot quarter, we revisit." That gives the person who disagreed a legitimate way back.
4. **Commitment is visible.** Gayatri told the partner herself. Nitin told his team the pilot was the plan, without "management made us".

> **Watch out!** Disagree-and-commit applies to **you**, too. In month 10, Sushant decided to keep the ARB's PCI review mandatory for every payments change, against your advice. You argued once, clearly, with data. Then you committed, and you never said "Sushant made me" to a team. Teams watch how the architect handles being overruled, and they copy it.

| Committing well | Fake commitment |
|---|---|
| "We discussed it, I argued for A, we chose C, and here's why C makes sense." | "Management decided C. Don't blame me." |
| Raising new evidence through the agreed review trigger | Reopening the decision in every meeting |
| Delivering C with full effort | Delivering C slowly, hoping it fails |
| Telling the decision-maker privately if you see it going wrong | Saying "I told you so" when it does |

### When governance is called a bottleneck: diagnose, then redesign

Back to Gayatri's email. Here's the question in its sharpest form, the one you'll be asked in interviews too: *"Teams complain that ADRs and the ARB are slowing releases. How would you redesign it on Monday morning?"*

The answer has two parts. First, **diagnose with data**, because a complaint isn't a diagnosis. Second, **redesign around risk and reversibility**, because most decisions don't need a board at all.

#### Diagnose: why is it slow?

Governance gets slow for a small number of reasons. Your month 10 data pointed at the first three:

| Cause | Evidence at NexaCorp | Fix |
|---|---|---|
| **Everything goes to the board** | 63% of decisions were reversible and single-team | Tier decisions by risk and reversibility |
| **Batching** | A fortnightly meeting means a median wait of a week before anyone even looks | Asynchronous review with a time limit |
| **Approval as a gate in the release path** | 14 releases waited on sign-off | Decide before the build, not before the release; checks become automated guardrails |
| **Too many reviewers** | 9 people in every meeting | Two or three relevant reviewers per decision |
| **Unclear criteria** | Teams don't know what the ARB will ask, so submissions bounce | Publish the questions; give a template |
| **Reviewer ownership** | The ARB "approves", so teams don't own their decisions | The author decides; reviewers advise |

#### Redesign: tier decisions by risk and reversibility

Amazon's leaders have described decisions as **one-way doors** (hard or impossible to reverse, so go slowly) and **two-way doors** (easy to reverse, so decide fast and learn). Your ARB was treating every door as one-way.

The redesign borrows a second idea: Andrew Harmel-Law's **architecture advice process**. Anyone can make an architecture decision, as long as they first **seek advice** from everyone meaningfully affected and from people with relevant expertise. The decision-maker must consider the advice, but isn't obliged to follow it. Ownership stays with the team; quality comes from the advice.

```mermaid
flowchart TD
  A["A team needs<br/>an architecture decision"] --> B{"Inside the paved road<br/>and reversible?"}
  B -->|"Yes"| T1["Tier 1 · Team decides<br/>ADR in the repo, no review"]
  B -->|"No"| C{"Irreversible, over £100K,<br/>PCI or personal data,<br/>or a new core vendor?"}
  C -->|"No"| T2["Tier 2 · Advice process<br/>affected teams plus one architect<br/>3 working days, async"]
  C -->|"Yes"| T3["Tier 3 · ARB decision<br/>weekly slot, pre-read 48 hours,<br/>decided in the meeting"]
  T1 --> G["Guardrails in the pipeline<br/>Azure Policy and pipeline checks"]
  T2 --> G
  T3 --> G
  G --> M["Decision latency<br/>published monthly"]
```

| | Tier 1 · Team decides | Tier 2 · Advice process | Tier 3 · ARB decision |
|---|---|---|---|
| **Triggers** | Reversible; inside the paved road and tech radar Adopt ring; one team affected | Crosses team boundaries; uses a Trial-ring technology; changes a shared API or event contract | Irreversible or expensive to reverse; over about £100K; PCI DSS or personal data scope; new vendor for a core capability |
| **Who decides** | The team | The team, after seeking advice | The ARB (5 people, including the CISO's delegate for regulated scope) |
| **Review** | None. Automated guardrails catch the rest | Advice from affected teams and one architect, asynchronously in GitHub Discussions or the pull request | A 45-minute weekly slot with a 48-hour pre-read |
| **Time limit** | Immediate | 3 working days. Silence counts as no objection | Decided at the next weekly slot, or escalated to Sushant |
| **Record** | ADR in the repository | ADR with an "advice received" section | ADR plus ARB minutes |
| **Expected share** | About 60% | About 35% | About 5% |

> **Aha!** The redesign made governance **stricter** where it matters and **lighter** everywhere else. Tier 3 now has a CISO delegate and a pre-read, which the old ARB didn't. That's how you answer the sceptic who says "you're just removing controls": you're moving attention from 41 decisions to the 2 or 3 that deserve it.

> 🔗 **Deep dive:** How SwiftBite governs APIs and events across many teams without a central gate: [Services · Principal interview · Q55](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck), and [Q57 on architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

#### Monday morning: the first day, the first week, the first month

You don't need a three-month transformation programme. You need to respond visibly in the first 24 hours, and to show measurable change within a month. Here's what you actually did:

| When | What you did | Why |
|---|---|---|
| **Monday 08:30** | Pulled the ARB data from the decision log and Azure Boards: 41 decisions, 11-day median, 14 blocked releases | Diagnose before responding |
| **Monday 10:00** | Called Gayatri. "You're right. The data says 36 of 41 decisions shouldn't have waited. Here's what I'm changing this week." | Agree with what's true, quickly and specifically |
| **Monday 11:00** | Replied to Sushant's thread with the data and a one-page plan, copying Gayatri | Respond in the same channel as the complaint, with evidence |
| **Monday 14:00** | Cleared the current queue: every pending reversible decision approved by email that afternoon, with comments as advice | Remove the immediate pain before redesigning anything |
| **Tuesday** | Published the three tiers as a draft RFC, open for comments for one week | Use your own advice process on your own redesign |
| **Wednesday** | Asked two of Gayatri's tech leads to co-author the Tier 2 checklist | The people who felt the pain help design the cure |
| **Thursday** | Moved the ARB from fortnightly to a weekly 45-minute slot, Tier 3 only | Batching was the biggest source of delay |
| **Friday** | Asked Ankita to add the two most common ARB checks as pipeline guardrails | Turn review comments into automation |

```mermaid
timeline
  title The first 30 days of the governance redesign
  Day 1 : Data pulled : Gayatri called : Queue cleared
  Week 1 : Three tiers published as an RFC : Tech leads co-author the Tier 2 checklist
  Week 2 : RFC comments folded in : Tiers live for all new decisions
  Week 3 : First pipeline guardrails replace ARB checklist items : ADR template unified
  Week 4 : Decision latency published : Retrospective with Gayatri's squads
```

After one quarter (illustrative): median decision time fell from 11 working days to 3 for Tier 2 and 6 for Tier 3. Releases blocked on governance fell from 14 to 1. And teams wrote **more** ADRs, not fewer, because a Tier 1 ADR costs 20 minutes and no meeting.

Here's how one of Gayatri's squads experienced it, before and after:

```mermaid
journey
  title A squad's experience of architecture governance
  section Before the redesign
    Write an ADR for a caching library: 3: Squad
    Wait for the fortnightly ARB: 1: Squad
    Present to nine people: 2: Squad
    Release waits for sign-off: 1: Squad
  section After the redesign
    Check the tier in two minutes: 4: Squad
    Write a Tier 1 ADR in the repo: 4: Squad
    Pipeline guardrails pass: 5: Squad
    Release the same day: 5: Squad
```

> **Ivory tower alert:** The ARB that called itself "lightweight" in month 2 had grown to nine members and a fortnightly cadence by month 10, without anyone deciding it should. Governance accretes. Every incident adds a check; nothing ever removes one. Put a **review date** on every governance rule, and measure decision latency as seriously as you measure deployment frequency.

> **Mini-challenge:** A team wants to replace their Redis cache with Azure Managed Redis (or the current managed Redis offering), inside their own service. Another team wants to change the event schema of `PaymentSettled`, which four teams consume. A third wants to move card tokenisation to a new vendor. Which tier is each?

<details><summary>Answer</summary>

The cache change is **Tier 1**: reversible, one team, and a managed service on the paved road. The `PaymentSettled` schema change is **Tier 2**: it crosses team boundaries, so the team must seek advice from the four consuming teams and an architect, but it's reversible with versioning. The tokenisation vendor is **Tier 3**: it's a new vendor for a core capability, it's in PCI DSS scope, and it's expensive to reverse. Notice that it's the **consequences** that set the tier, not the technology.

</details>

### Mentoring senior engineers into architects

Saurabh is the hardest and most important person in this chapter, because he's the future. If NexaCorp's architecture depends on you, it fails the day you leave. Growing architects is the job.

The daily page on [coaching and mentoring](#daily-coaching-mentoring) covers [the GROW model](#daily-coaching-mentoring/h-the-grow-model) and [a senior developer who wants to become an architect](#daily-coaching-mentoring/h-scenario-2-a-senior-developer-who-wants-to-become-an-architect). Here we go further: what kind of staff-plus engineer is Saurabh becoming, and what's actually in the way?

#### The four staff-engineer archetypes

Will Larson's *Staff Engineer* describes four common archetypes of staff-plus engineers. They're not ranks; they're different shapes of the same seniority:

| Archetype | What they do | Scope | NexaCorp example |
|---|---|---|---|
| **Tech lead** | Guides the approach and execution of one team, partnering with its manager | One team, sometimes a few | The tech lead of Nitin's checkout team |
| **Architect** | Responsible for the direction, quality and approach in a critical area, across teams | A domain across many teams | The payments architect the consolidated platform needs |
| **Solver** | Digs into one hard problem at a time, wherever the organisation needs them | Problem by problem | Saurabh today: the race condition, the static analysis |
| **Right hand** | Extends an executive's attention, operating with their authority across the organisation | The whole engineering organisation | Someone who could run a cross-cutting programme on Sushant's behalf |

```mermaid
quadrantChart
  title Staff archetypes, and where Saurabh is heading
  x-axis Single team scope --> Organisation wide scope
  y-axis Deep problem solving --> Alignment and leverage
  quadrant-1 Org wide alignment
  quadrant-2 Team leadership
  quadrant-3 Team depth
  quadrant-4 Org wide depth
  Tech lead: [0.22, 0.72]
  Architect: [0.72, 0.68]
  Solver: [0.6, 0.18]
  Right hand: [0.9, 0.9]
  Saurabh today: [0.45, 0.12]
  Saurabh in a year: [0.68, 0.58]
```

Saurabh is a natural **solver**. He wants to be an **architect**. The difference isn't technical depth; he has more than enough. It's **leverage through other people**. Tanya Reilly's *The Staff Engineer's Path* describes the staff role as three pillars: big-picture thinking, project execution and levelling up others. Saurabh is outstanding at the first, good at the second, and actively harmful at the third.

> **Aha!** An architect's code reviews are read by more people than their code. Every review Saurabh writes either grows an engineer or shrinks one. At his level, the review **is** the architecture work, because it's how standards actually spread.

#### The feedback conversation

Before any mentoring plan, Saurabh needs to hear, clearly and kindly, what his reviews are doing. Use **SBI** (Situation, Behaviour, Impact) from the daily page on [feedback](#daily-feedback), with [Radical Candor](#daily-feedback/h-be-kind-and-honest-at-the-same-time-radical-candor): care personally, challenge directly.

> **Situation:** "On the refund pull request from Mohit's team last Tuesday…"
> **Behaviour:** "…you wrote 'This is wrong. Rewrite it,' and 'Did you test this at all?' without saying what was wrong or how to fix it."
> **Impact:** "The engineer hasn't submitted a pull request to the payments repo since. Two others have asked to move teams. You were right about the idempotency bug. But nobody learned **why**, so the next one will have the same bug, and you'll have to catch it again."
> **Then ask:** "What do you want people to take away from your reviews?"

Saurabh's answer, after a long pause: "I want them to stop making the same mistakes." That's the opening. His **goal** is good; his **method** defeats it. That's a coaching problem, not a character flaw.

Then give him a concrete method to replace the old one. **Conventional Comments** (conventionalcomments.org) is a simple convention: prefix every review comment with a label and whether it's blocking:

| Before | After |
|---|---|
| "This is wrong. Rewrite it." | "**issue (blocking):** This idempotency key is generated per retry, so a retried refund creates a second refund. Generate it once per refund request and pass it through. Example in the payouts service, line 84." |
| "Did you test this at all?" | "**question:** I can't see a test for the timeout path. Was that tested elsewhere? If not, could you add one? It's the path that failed in incident 14." |
| "No. See my last comment." | "**suggestion (non-blocking):** We hit this last sprint too. Shall we pair for 20 minutes on it? I think it's worth adding to the payments guide." |

> 🔗 **Deep dive:** For how review practices change when AI writes much of the code, see [Agentic SDLC · Ch 10 · The review redesign](#agentic-change-roi/h-the-review-redesign).

The full six-month plan for Saurabh is in the [templates](#h-templates-and-artefacts). Its core idea: give him problems that **can only be solved through other people**, such as an RFC that three teams must adopt, or a community of practice he has to facilitate rather than lead.

### Writing culture: scaling your thinking beyond your calendar

You have 40 working hours a week. NexaCorp has 260 engineers. You can't be in every design conversation, but your **writing** can. A writing culture is the single most scalable tool an architect has.

What a writing culture means in practice at NexaCorp:

- **RFCs** for proposals that cross team boundaries (Tier 2 and Tier 3): written before the work starts, open for comment, with a decision date.
- **ADRs** for every significant decision, in the repository next to the code ([Chapter 3](#ea-adr-rfc)).
- **Principles and standards**, short and with rationale, so teams can make consistent decisions without asking.
- **Decision logs and memos** for executive decisions ([Chapter 9](#ea-exec-communication)).
- **Guides** written by the people who learned something the hard way, not by the EA team.

```mermaid
erDiagram
  TEAM ||--o{ ADR : "writes"
  TEAM ||--o{ RFC : "proposes"
  RFC ||--o{ ADR : "results in"
  COMMUNITY ||--o{ STANDARD : "stewards"
  STANDARD ||--o{ ADR : "is applied in"
  ADR }o--o{ RADAR_ENTRY : "moves"
  COMMUNITY ||--o{ GUIDE : "maintains"
  ENGINEER }o--|| TEAM : "belongs to"
  ENGINEER }o--o{ COMMUNITY : "joins"
```

Three habits make writing culture stick:

1. **Write to think, not to record.** The value of an RFC is mostly in writing it. If the author couldn't explain the trade-offs in two pages, they didn't understand them yet.
2. **Make writing cheap.** One ADR template, not three. A Tier 1 ADR is half a page. If writing is expensive, people stop doing it, or do it after the fact.
3. **Read and respond visibly.** Nothing kills a writing culture faster than RFCs nobody comments on. You personally comment on every Tier 2 RFC in the payments area within two days, for the first quarter.

> **Watch out!** A writing culture isn't a documentation culture. If people are writing to satisfy a process ("the ARB requires a document"), they'll write long, defensive documents that nobody reads, like the 40-page architecture document of Chapter 1. Writing should be how decisions get **made**, not how they get **justified**.

### Communities of practice and guilds

Teams are organised around **products** (stream-aligned teams). But some knowledge cuts across every team: payments correctness, front-end architecture, data engineering, security. **Communities of practice** are how that knowledge travels without a central team owning it.

Etienne Wenger, who coined the term with Jean Lave, describes a community of practice by three elements:

- a **domain**: a shared area of interest (payments correctness);
- a **community**: people who engage and help each other (engineers from every team that touches payments);
- a **practice**: a shared repertoire of tools, stories and ways of doing things (the payments guide, the idempotency standard, the incident library).

Many organisations call these "guilds", a term popularised by Spotify's 2012 description of its engineering culture. Spotify's own people later said the model was more aspirational than literally implemented, so borrow the idea, not the org chart.

| | Community of practice | Platform team | ARB |
|---|---|---|---|
| **Purpose** | Spread knowledge and shared practice | Provide self-service capabilities | Decide high-risk, irreversible questions |
| **Membership** | Voluntary, across teams | A dedicated team | A small, named group |
| **Authority** | None; influence through shared practice | Owns the platform | Decides Tier 3 decisions |
| **Output** | Guides, standards, talks, reviewed patterns | Paved road, landing zones | Tier 3 decisions |
| **Team Topologies type** | Closest to an **enabling** function | **Platform** team | A governance mechanism, not a team |
| **Failure mode** | Becomes a talking shop with no output | Becomes a ticket queue | Becomes a bottleneck |

NexaCorp's two competing payments guilds were a symptom of the original problem: one formed around each of the two duplicate payment services. In month 12, you merged them into a single **payments community of practice**, co-facilitated by Saurabh and an engineer from Mohit's team. That last detail matters. It sends a message that the consolidation isn't one team taking over another.

> **Aha!** Communities of practice spread standards better than mandates do, because standards that come from peers feel like **craft**, while standards that come from architects feel like **compliance**. The best thing the EA team can do for a community is to stay out of its leadership and give it time, a budget for a quarterly meetup, and a seat at Tier 3 decisions in its domain.

### Driving culture change across autonomous teams

The tiered governance, the advice process, the writing culture and the merged community of practice are all changes to **how people behave**. You can't install them like software. The daily page on [introducing change to a team](#daily-introduce-change-team) uses [ADKAR](#daily-introduce-change-team/h-the-adkar-model), Prosci's model of individual change: Awareness, Desire, Knowledge, Ability, Reinforcement. At enterprise scale, the model is the same, but each step has to work across 22 teams you don't manage:

| ADKAR step | The question each engineer asks | What you did at NexaCorp |
|---|---|---|
| **Awareness** | "Why are we changing?" | Shared the ARB data openly in the engineering all-hands, including the embarrassing 11-day median |
| **Desire** | "What's in it for me?" | Showed squads they'd release the same day for Tier 1 decisions; credited Gayatri's tech leads for co-designing it |
| **Knowledge** | "How do I do it?" | One ADR template, a two-minute tier checklist, and three worked examples from real NexaCorp decisions |
| **Ability** | "Can I actually do it under deadline pressure?" | Office hours twice a week for the first month; Saurabh and other community members paired with teams on their first Tier 2 RFC |
| **Reinforcement** | "Will it stick, or is this another initiative?" | Decision latency published monthly; a "best ADR of the month" shout-out in the all-hands; tier rules reviewed after one quarter |

Three things are different about culture change at enterprise scale:

- **Find the early adopters, not the average.** In every one of the 22 teams, some engineers adopt quickly. Make them visible. Other engineers copy peers, not architects.
- **Change the system, not the people.** The ARB was slow because of how it was designed, not because its members were obstructive. When behaviour is widespread, the cause is structural.
- **Expect the dip.** Every change makes things slightly worse before it makes them better, while people learn. Warn executives in advance, so the dip isn't read as failure.

> **Try this Monday:** pick one behaviour you want to change across teams. Write down who already does it well, and ask one of them to show their team's version at the next community of practice. Don't present it yourself.

### Measuring your own impact

Here's the uncomfortable question for every enterprise architect: **how do you know you're any good?** You don't ship features. You don't manage a team. If you measure yourself by documents written or meetings attended, you'll optimise for the ivory tower.

Measure **outcomes in the organisation** instead, with a mix of leading and lagging indicators:

| Area | Indicator | NexaCorp month 9 → month 12 (illustrative) |
|---|---|---|
| **Decision quality and speed** | Median decision latency by tier | 11 days (all) → 3 days (Tier 2), 6 days (Tier 3) |
| | Decisions reversed within six months | Tracked from month 10; 2 so far |
| **Delivery** | DORA metrics for payments teams | Lead time 19 → 11 days; deployment frequency fortnightly → weekly |
| **Reliability** | Serious payment incidents per quarter | 6 → 3 |
| **Consistency** | Share of services on the paved road | 41% → 63% |
| | Databases and front-end frameworks in use | 30 and 5 → 24 and 3 (Chapter 5's roadmap) |
| **Adoption** | Teams writing ADRs in the standard template | 9 → 19 of 22 |
| **People** | Engineers who led a Tier 2 or 3 decision | 6 → 17 |
| | People you mentored who moved into a broader role | Saurabh (in progress) and one tech lead |
| **Trust** | Gayatri and Nitin, asked "is architecture helping you go faster?" | Asked every quarter, in a one-to-one, not a survey |

> **Aha!** The most important metric on that list is **engineers who led a Tier 2 or 3 decision**. If it goes up while decision quality holds, you're building an organisation that doesn't need you for every decision. That's the job.

> **Watch out!** Don't claim the DORA improvement as yours. Teams improved their own delivery; you changed some of the conditions. Report outcomes as "the payments teams cut lead time from 19 to 11 days", and let Sushant draw his own conclusions about your part in it. Taking the credit for team outcomes is the fastest way to lose the influence that produced them.

## Boundaries, trade-offs and anti-patterns

### When to use it

Influence work takes time: one-to-ones, pre-wiring, mentoring and communities all compete with design work for your calendar. The deliberate, structured version in this chapter pays off when one of these triggers is true:

| Trigger | Threshold (rule of thumb) | What to invest in |
|---|---|---|
| **Team count** | More than about 8–10 teams, or more than one VP of engineering | Stakeholder mapping, pre-wiring, a tiered decision process |
| **Competing executive priorities** | Two VPs' roadmaps depend on the same platform or team | A shared outcome, options and a named decider |
| **Governance complaints** | Decision latency above about a week, or releases waiting on review | Tiered decisions, advice process, guardrails as code |
| **Cross-cutting knowledge** | The same class of mistake appears in three or more teams | A community of practice for that domain |
| **Key-person risk** | One person is the only one who understands a critical area | Mentoring, written decisions, a second architect in that area |
| **Growth stage** | Hiring faster than about 30% a year, so culture dilutes | Writing culture and explicit principles, because oral tradition stops scaling |

### When NOT to use it

| Situation | Why it's wrong | Do this instead |
|---|---|---|
| A startup of 3–5 teams | Everyone talks daily; formal stakeholder maps and tiers are overhead | Talk, decide, write a short ADR |
| A genuine crisis (an outage, a breach) | Influence is too slow; someone needs to command | The incident process, with clear authority, then influence afterwards |
| A decision that's legally or regulatorily mandated | There's nothing to negotiate | State the requirement and help teams meet it |
| Behaviour that's harmful (harassment, unsafe practices) | Influence and mentoring aren't the right tools | Escalate to the manager and HR |
| You lack the expertise | Influence without substance is just charm | Find the person who has it, and amplify them |

> **Ivory tower alert:** The governance redesign can itself become an ivory tower: a 30-page "decision framework" with seven tiers and a RACI per tier. The NexaCorp version fits on one page and is checked in two minutes. If teams need training to work out which tier they're in, the tiers are wrong.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **Influence as manipulation** | Different stories to different people; hidden pre-wiring | Pressure to win a decision | Same facts for everyone; pre-wire for input; the "everyone reads every message" test |
| **Consensus addiction** | Nothing gets decided until everyone agrees | Fear of conflict | A named decider, a deadline and disagree-and-commit |
| **Architect as referee** | You pick winners between VPs | Being asked to "sort it out" | Shared outcome and options; the accountable executive decides |
| **Governance rot** | The "light" ARB slowly regains members, cadence and checklists | Every incident adds a check, nothing removes one | Review dates on every rule; publish decision latency |
| **Advice process abuse** | Teams "seek advice" by posting at 17:59 on Friday and deciding on Monday | Compliance with the letter, not the spirit | A real time window; reviewers named; community norms |
| **Mentoring a clone** | Your mentee learns to think exactly like you | Mentoring by telling | Coach with questions; expose them to other architects |
| **Talking-shop communities** | Monthly meetings, no output, falling attendance | No domain focus or ownership | A charter with outcomes, a facilitator and a quarterly review |
| **Hero architect** | Every decision still runs through you, "informally" | It feels efficient and flattering | Measure engineers leading decisions; decline to decide things teams can |
| **Credit hoarding** | Team outcomes reported as architecture's success | Wanting to justify your role | Report outcomes in the teams' names |

> **Watch out!** The subtlest failure is **becoming the bottleneck you removed**. After the redesign, teams in NexaCorp's payments area started sending you Tier 1 decisions "just to check". It felt like trust. It was a new queue. Answer the first few, then start replying: "This is Tier 1, so it's your call. Here's what I'd consider." Then stop answering.

### How to choose

> **The rule:** when you need people to act and can't instruct them, start from **their** interests, not your position. Make decisions faster by tiering them on risk and reversibility, and send only one-way doors to a board. Grow people by giving them problems that can only be solved through others. If a technique makes you more central, it's the wrong one. Choose the one that makes you less necessary.

## Templates and artefacts

All templates are filled in with NexaCorp content and illustrative numbers. Copy them into your own repository or wiki. The [template library](#ea-templates) collects these with the rest of the course's artefacts.

### Template 1: the stakeholder map

```markdown
# Stakeholder map: wave 2 sequencing (payments consolidation)
Owner: Principal / Enterprise Architect · Updated: month 9, week 2
Decision: the order of wave 2 (payouts vs settlement) and the instant payouts date
Decider: Sushant Grover (CTO) · Decision date: Thursday, month 9 week 3

| Person            | Power | Interest | Stance       | Position                  | Interest beneath it                 | Fear                              | Last deposit                        | Next touchpoint            |
|-------------------|-------|----------|--------------|---------------------------|-------------------------------------|-----------------------------------|-------------------------------------|----------------------------|
| Sushant Grover    | High  | High     | Neutral      | "Sort it out"             | Both VPs succeed; no forced choice  | Losing either VP's trust          | Monthly memo on tranche 1 results   | Mon: options preview       |
| Nitin Ahluwalia   | High  | High     | Sceptic      | Six-week feature freeze   | Fewer 3am pages; team credibility   | Engineers leaving                 | Backed his team to lead wave 2      | Tue: 30 min, his office    |
| Gayatri Khanna    | High  | High     | Sceptic      | Payouts by month 11       | Keep partner promise                | Looking unreliable to the partner | Paved road cut her squads' setup    | Tue: 30 min, then call     |
| Kamini Sarin      | High  | Medium   | Supporter    | "Hit the tranche 2 gate"  | Return on £500K                     | A second budget ask               | Honest gate 1 report                | Fri: one-line update       |
| Anirudh Bhalla    | High  | Low      | Unaware      | n/a                       | Partner relationship; no outages    | Hearing of conflict from partner  | n/a                                 | Via Sushant, after decision|
| Jagdish Naidu     | High  | Medium   | Supporter    | "No PCI shortcuts"        | Smaller PCI scope; safe cutover     | Card data exposed in cutover      | PCI scope analysis in month 6       | Wed: cutover plan review   |
| Ankita Bhosale    | Med   | High     | Champion     | "Use the paved road"      | Platform adoption                   | Bespoke infra for payouts         | Reviewed her landing zone in a day  | Wed: platform needs        |
| Mohit Chawla      | Low   | High     | Neutral      | "My team needs clarity"   | His team's role post-consolidation  | His team seen as "the loser"      | Co-facilitator slot in the CoP      | Thu: after the decision    |

## Coalition and risks
- Likely coalition for option C: Jagdish, Ankita, Kamini (if gates hold).
- Biggest risk: Gayatri commits publicly but escalates privately to Anirudh.
  Mitigation: she makes the partner call herself; Sushant briefs Anirudh.
- Rule for this map: share only what each person would be comfortable seeing.
```

> **Watch out!** A stakeholder map contains frank notes about people's fears. Keep it private to you, never in a shared wiki, and write every line as if the person might one day read it. "Fears looking unreliable to the partner" is fair. "Difficult and political" is not.

### Template 2: the influence plan

```markdown
# Influence plan: tiered architecture governance (month 10)

## Outcome I want
Teams make 95% of architecture decisions without the ARB, with decision
latency under 3 working days, and no fall in decision quality.

## Why anyone else should want it
- Gayatri: releases stop waiting on governance (14 last quarter).
- Nitin: his tech leads stop spending afternoons in ARB meetings.
- Jagdish: Tier 3 gets a CISO delegate and a pre-read, so stricter where it matters.
- Sushant: fewer escalations about "architecture bottlenecks".
- Teams: same-day releases for Tier 1 decisions.

## Sources of influence I'll use
| Source               | How                                                            |
|----------------------|----------------------------------------------------------------|
| Expertise / evidence | ARB data: 41 decisions, 11-day median, 5 materially improved  |
| Relationships        | Call Gayatri before replying to her email publicly            |
| Reciprocity          | Clear the pending queue on Monday, before asking for anything |
| Making others succeed| Gayatri's tech leads co-author the Tier 2 checklist, credited |
| Clarity              | One-page RFC; two-minute tier checklist                        |

## Likely objections and responses
| Objection                                   | From            | Response                                                        |
|---------------------------------------------|-----------------|-----------------------------------------------------------------|
| "You're removing controls"                  | ARB members     | Tier 3 is stricter; Tier 1 is covered by pipeline guardrails    |
| "Teams will make bad decisions"             | Senior architects | Advice is mandatory for Tier 2; we track decisions reversed    |
| "This is just another process"              | Tech leads      | It replaces the old one, and it's one page                      |
| "Why should my ARB seat go?"                | Two ARB members | Join the advice pool for your domain; Tier 3 stays at 5 seats   |

## Sequence
1. Mon: Gayatri (call) → Sushant (data + plan, Gayatri copied)
2. Tue: ARB members individually, before the RFC is public
3. Tue: RFC published to all tech leads, 1 week for comments
4. Week 2: tiers live · Week 4: first latency report · Quarter end: review

## How I'll know it worked
Median latency ≤3 days (Tier 2) and ≤7 days (Tier 3); releases blocked
on governance ≤1 a quarter; decisions reversed within 6 months not rising.
```

### Template 3: the mentoring plan for Saurabh

```markdown
# Mentoring plan: Saurabh Kohli, senior engineer → payments architect
Mentor: Principal / Enterprise Architect · Manager: Nitin Ahluwalia (agreed)
Duration: 6 months (month 11 to month 16) · Cadence: 45 min every 2 weeks,
Saurabh sets the agenda · Review: with Nitin at month 13 and month 16

## Where Saurabh is today (his words and mine)
- Archetype today: Solver. Target: Architect for the payments domain.
- Strengths: deep technical judgement; finds root causes others miss
  (settlement race condition); high standards.
- Growth edge: levelling up others. Reviews are accurate but discourage
  people; one engineer stopped contributing, two asked to move teams.
- His own goal: "I want people to stop making the same mistakes."

## Goals (GROW)
| Goal                                    | Evidence of success by month 16                                         |
|-----------------------------------------|-------------------------------------------------------------------------|
| 1. Reviews that teach                   | All reviews use Conventional Comments; reviewee survey positive;        |
|                                         | the engineer who stopped contributing is submitting again               |
| 2. Influence beyond his team            | His idempotency RFC adopted by at least 3 teams he doesn't belong to    |
| 3. Facilitate, don't lead               | Co-facilitates the payments community of practice for 2 quarters with   |
|                                         | an engineer from Mohit's team; attendance holds or grows                |
| 4. Executive translation                | Writes the gate 2 progress note to Kamini (I review, he sends)          |
| 5. Grow someone else                    | Mentors one mid-level engineer from another team                        |

## Stretch assignments
- Month 11: rewrite 5 of his own past review comments as Conventional
  Comments; we discuss them together.
- Month 12: author the payments idempotency RFC (Tier 2). He must seek advice
  from all four consuming teams and respond to every comment.
- Month 13: shadow me in two Tier 3 ARB decisions; then present one himself.
- Month 14: write the gate 2 note for Kamini in pounds and months.
- Month 15: run a "lessons from incidents" session for the community, with
  the engineer who stopped contributing as co-presenter (if they want to).

## How we'll work
- Coaching first (questions), mentoring when he lacks the experience (stories).
- Feedback with SBI, in private; praise in public, specifically.
- I'll open doors: introductions to Kamini, Jagdish and Ankita.
- He can tell me when my feedback is wrong. I'll ask him to, every month.

## Risks
- He sees "be kinder" as "lower standards". Response: the standard stays;
  the method changes, so the standard spreads instead of depending on him.
- He's pulled back into firefighting. Nitin protects 30% of his time.
```

> **Aha!** Goal 3 is the clever one. A community co-facilitated with an engineer from the "other" payment team forces Saurabh to practise listening, sharing the floor and building consensus. These are the skills his reviews lack, in a setting where he cares about the outcome.

### Template 4: the governance-redesign one-pager

```markdown
# Architecture decisions: three tiers, one page (v1.0, month 10)
Owner: Principal / Enterprise Architect · Co-authors: two product squad tech leads
Status: Accepted (RFC-031) · Review date: end of month 13

## Why we're changing
Last quarter: 41 decisions went to the ARB; median wait 11 working days;
14 releases waited on sign-off; 26 decisions were reversible and single-team;
the ARB materially changed 5. We were spending everyone's time on the wrong 36.

## The tiers (check in 2 minutes)
| Tier | When                                              | Who decides    | Review                    | Time limit       |
|------|---------------------------------------------------|----------------|---------------------------|------------------|
| 1    | Reversible; paved road; Adopt-ring tech; 1 team    | The team       | None; pipeline guardrails | Immediate        |
| 2    | Crosses teams; Trial-ring tech; shared API/event   | The team, after| Advice from affected teams| 3 working days;  |
|      | contract change                                   | seeking advice | + 1 architect, async      | silence = no objection |
| 3    | Irreversible; >£100K; PCI/personal data scope;     | ARB (5 people, | Weekly 45-min slot;       | Next slot, or    |
|      | new vendor for a core capability                  | incl. CISO del.)| pre-read 48 hours        | escalate to CTO  |
If in doubt between two tiers, pick the lower one and ask in #architecture-advice.

## What doesn't change
- Every decision is recorded as an ADR in the repo (one template, half a page for Tier 1).
- PCI DSS and GDPR obligations; Azure Policy guardrails in every landing zone.

## What's automated now (was an ARB checklist item)
- Approved regions and SKUs, tagging, private endpoints for data stores (Azure Policy)
- Dependency licence and vulnerability checks (pipeline)
- ADR present for any new service (pull request check)

## How we'll measure it (published monthly)
Decision latency by tier · releases blocked by governance · ADRs per team ·
decisions reversed within 6 months · engineers who led a Tier 2/3 decision

## Review
Rules expire at the review date unless renewed. Anyone can propose a change by RFC.
```

> 🔗 **Deep dive:** The guardrails that replaced ARB checklist items are covered in [Chapter 7 · Governance as code](#ea-governance), and at implementation level in [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Template 5: the community-of-practice charter

```markdown
# Payments community of practice: charter (month 12)

## Domain
Correctness, reliability and compliance of money movement at NexaCorp:
payments, payouts, settlement, refunds, reconciliation and PCI DSS practice.

## Why we exist
Two payment services and two guilds created two ways of doing everything.
We share one practice now, so every team that touches money does it safely
without needing to ask one person.

## Who
Open to anyone. Core members: one engineer from each of the 7 teams that own
payment code. Facilitators (rotate every 2 quarters): Saurabh Kohli
(Commerce) and a senior engineer from Mohit Chawla's team.
Sponsor: Nitin Ahluwalia. Architect liaison: Principal / Enterprise Architect
(attends, doesn't chair).

## What we do
- Fortnightly 45-minute session: one incident or design, discussed openly
- The payments guide: idempotency, retries, reconciliation, PCI DSS patterns
- Advice pool for Tier 2 decisions in the payments domain
- A seat at Tier 3 ARB decisions that touch payments
- Quarterly: a half-day "fix-it" on a shared problem

## Outcomes we're accountable for (reviewed quarterly)
| Outcome                                         | Measure                                   |
|-------------------------------------------------|-------------------------------------------|
| Fewer repeated mistakes                          | Incidents with a root cause already in the guide |
| Faster, safer Tier 2 decisions in payments      | Median advice time ≤3 days                |
| Shared practice                                 | Teams using the idempotency standard: 7/7 |
| A healthy community                             | Attendance from ≥5 teams; new facilitators each rotation |

## Ways of working
- Blameless: we discuss systems, not people.
- Conventional Comments in all reviews we give as a community.
- Decisions about our practice are written up (RFC or ADR) and linked from the guide.
- If we stop producing anything useful for two quarters, we close the community.

## Support
4 hours a month per core member, agreed with their managers.
A small budget for one in-person meetup each quarter.
Tooling: a GitHub Discussions category and a Teams channel (see below).
```

## The Microsoft and Azure ecosystem

Influence is human work, but the tools you choose shape whether it scales. The principle is simple: **put decisions, roadmaps and conversations where the engineers already work**, and make the data about them visible without manual effort.

```mermaid
flowchart LR
  subgraph TALK["Communities and advice"]
    GD["GitHub Discussions<br/>Tier 2 advice threads"]
    MT["Microsoft Teams<br/>community channels"]
    VE["Viva Engage<br/>company-wide communities"]
  end
  subgraph PLAN["Shared roadmaps"]
    AB["Azure Boards<br/>Delivery Plans"]
    GP["GitHub Projects<br/>roadmap views"]
  end
  subgraph MEASURE["Measuring impact"]
    AD["Azure DevOps<br/>pipelines and analytics"]
    GA["GitHub<br/>deployments and pull requests"]
    PBI["Power BI<br/>DORA and decision latency"]
  end
  GD --> GP
  MT --> AB
  AB --> PBI
  GP --> PBI
  AD --> PBI
  GA --> PBI
```

### Communities: Teams, Viva Engage and GitHub Discussions

Each tool suits a different kind of conversation. The features below are general; check the current docs for your licence and configuration.

| Tool | Best for | NexaCorp use |
|---|---|---|
| **GitHub Discussions** | Technical conversations that live next to code: RFC threads, Q&A, Tier 2 advice | An "architecture-advice" category in the platform repository; each Tier 2 RFC gets a discussion thread, and the ADR links to it |
| **Microsoft Teams** | Day-to-day chat for a community; meetings; quick questions | A "Payments CoP" team with channels for incidents, standards and questions |
| **Viva Engage** (formerly Yammer) | Company-wide communities and announcements that reach beyond engineering | The engineering-wide "Architecture at NexaCorp" community, where decision latency and "ADR of the month" are posted |
| **Wiki in Azure DevOps or GitHub** | Durable guides | The payments guide, maintained by the community, versioned with pull requests |

> **Watch out!** Decisions made in chat are decisions lost. Chapter 3's crisis was a Cosmos DB versus Azure SQL debate reopened three times because the decision lived in a Teams chat. Use chat for the **conversation**, and link to the ADR for the **decision**. A good community norm: "If it's decided, it's in an ADR. If it's not in an ADR, it's not decided."

### Shared roadmaps: Azure Boards and GitHub Projects

Aligning Nitin and Gayatri was easier because both could see the **same** plan. NexaCorp's engineering teams mostly use Azure Boards; a few product squads use GitHub Projects.

- **Azure Boards Delivery Plans** show work from many teams on one calendar timeline, with dependencies between them. The wave 2 plan showed the payouts consolidation (Nitin's team) and the instant payouts feature (Gayatri's squad) as linked items. The dependency that made option C work was visible to both VPs.
- **GitHub Projects** offers table, board and roadmap layouts with custom fields such as iteration and target date. Gayatri's squads used a roadmap view with a "consolidation wave" field.
- Whichever you use, put the **shared outcome** at the top of the plan ("instant payouts on the consolidated payouts service, pilot by month 12, serious incidents below 3 a quarter"), so every item can be traced back to it.

> **Aha!** A shared roadmap is a political tool as much as a planning one. When two VPs can see each other's dependencies, the conversation changes from "your team is blocking mine" to "this item blocks both of us". Make dependencies visible **before** you need to negotiate them.

### DORA metrics from Azure DevOps and GitHub

You used DORA's four key metrics to measure delivery improvement: deployment frequency, change lead time, change fail rate and failed-deployment recovery time (recent DORA reports also discuss rework rate; check dora.dev for the current set).

- **Azure DevOps:** pipeline runs and environment deployments give deployment frequency; work-item and commit data give lead time; failed deployments and linked incident work items approximate change fail rate and recovery time. Analytics views and OData feed Power BI.
- **GitHub:** the deployments and Actions APIs give deployment history; pull request data gives part of lead time; issues labelled as incidents can be linked to deployments.
- Neither platform presents all four DORA metrics as a single built-in dashboard as standard, as far as their usual dashboards go. Teams typically build a Power BI report or use a marketplace or open-source tool. Check the current docs and marketplace before building your own.

Two rules for using DORA metrics as an architect:

1. **Use them to learn, never to rank teams.** The DORA research is explicit that these metrics describe a system, and comparing teams with them invites gaming.
2. **Add your own governance metric beside them.** Decision latency by tier, from ADR timestamps in the repository, belongs on the same Power BI page. If governance slows delivery, it should be visible next to the delivery numbers.

> 🔗 **Deep dive:** How the four metrics are defined and measured in a pipeline: [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics). How to measure what actually matters when AI changes the work: [Agentic SDLC · Ch 10 · Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters).

### EA repository tools

EA repository tools such as SAP LeanIX and Ardoq can help here too, mostly by making ownership visible: which team owns which application and capability, and which decisions apply to it. Their exact features vary by product and edition, so check the current docs. The influence benefit is real but indirect. When anyone can see who owns what, fewer disagreements need an architect to settle them. See [Chapter 2](#ea-capabilities) for the capability map these tools hold.

## War stories

> **War story: the ARB that voted to abolish itself.** At a financial services company with about 30 teams, the architecture review board had a six-week queue and a reputation as "the department of no". A new chief architect didn't abolish it. She asked the board to review its own last 50 decisions and mark which ones it had materially changed. The answer was 7. The board voted to move to an advice process for everything except one-way doors, and to measure its own latency. A year later, the same board members were the most active advisers in the new process. People defend institutions they're attacked for, and reform institutions they're trusted to fix.

> **War story: the brilliant jerk who wasn't.** At a scale-up, a principal engineer was famous for brutal reviews and was close to being managed out. His mentor noticed that every brutal comment was about the same handful of mistakes: concurrency, retries and idempotency. They agreed that he'd write those up as a guide, and link to it instead of repeating himself. Within two quarters the guide was the most-read page in the engineering wiki, his reviews had become short and friendly ("see section 3 of the guide; happy to pair"), and he was promoted to staff engineer. The frustration in his reviews had been the cost of repeating himself to an organisation that had no memory. Give a blunt expert a way to scale, and the bluntness often goes away.

> **War story: Gayatri's second email.** Three months after the governance redesign at NexaCorp, Gayatri sent another email to Sushant, again copying you. It said that her squads' median time from idea to release had fallen by a third, and that "the architecture advice process is now one of the reasons we're fast, not the reason we're slow". You didn't forward it to anyone. Sushant did, to the whole leadership team. Influence is when someone else tells your story.

## Interview corner

**Q: Two VPs want opposite things from the platform, and the CTO asks you to sort it out. What do you do?**

A: I don't pick a winner. I'd meet each VP separately to understand the interest and the fear beneath their position. Then I'd write a shared outcome both could sign, and build at least three options scored against it, often including one neither of them proposed. If both accept one option, I confirm it with the CTO and record it as an ADR. If not, I present the options to the CTO, who decides, and I ask both VPs to disagree and commit, with an agreed review trigger. More scenarios like this are in the [Tier 3 interview bank](#ea-interview-tier3).

**Q: Teams complain that ADRs and the ARB are slowing releases. How would you redesign governance, starting on Monday morning?**

A: Monday morning, I'd pull the data: how many decisions, how long they waited, how many were reversible, and how many the ARB actually changed. I'd call the person who complained and agree with what's true. Then I'd clear the current queue that afternoon. That week, I'd publish a tiered model as an RFC. Reversible, single-team decisions are decided by the team with just an ADR. Cross-team decisions use an advice process with a three-day limit. Only irreversible, expensive or regulated decisions go to a smaller ARB, weekly, with a pre-read. Recurring checklist items become pipeline and Azure Policy guardrails, and decision latency is published monthly. Governance gets stricter for the few decisions that matter and lighter for the rest. See the [Tier 1 interview bank](#ea-interview-tier1) for ADR and governance fundamentals.

**Q: How do you mentor a senior engineer who is technically brilliant but harms the team with blunt reviews?**

A: First, clear feedback in private using situation, behaviour and impact, and a question about what they want their reviews to achieve. Usually the goal is good and the method defeats it. Then I'd give them a concrete replacement method, such as Conventional Comments. After that, stretch assignments that can only succeed through other people: an RFC other teams must adopt, or co-facilitating a community of practice. I'd measure success by whether the people they review grow, not only by whether the code is right.

**Q: How do you measure your impact as an enterprise architect when you don't ship features or manage anyone?**

A: Through outcomes in the organisation: decision latency by tier, DORA trends in the areas I've worked on, incidents, paved-road adoption, and, above all, the number of engineers leading significant decisions without me. I also ask the VPs every quarter whether architecture is helping them go faster. I avoid measuring documents or meetings, and I report team outcomes in the teams' names.

**Q: What's the difference between disagree-and-commit and simply following orders?**

A: Four conditions: the dissent was genuinely heard, the decider and their reasons are clear, there's a review trigger that gives a legitimate way back, and commitment is visible, with no "management made us do it". Without those, it's submission, and people comply in public and resist in private. More in the [Tier 2 interview bank](#ea-interview-tier2).

## Key takeaways

- An enterprise architect has **responsibility without authority**. Influence comes from expertise, relationships, reciprocity, making others successful and clarity. Of these, **making others successful** is the strongest.
- Keep an **influence bank account**: make deposits before you need to make withdrawals.
- Map stakeholders by **power, interest, stance, interest beneath the position, and fear**. The fears tell you which options will work.
- **Pre-wire** for input, not votes, starting with the likeliest objectors, and tell everyone what you heard.
- Politics is how people with different interests decide together. Use the **"everyone reads every message"** test to stay ethical.
- Align competing VPs with a **shared outcome** and options, and let the accountable executive decide. Never be the referee.
- **Disagree and commit** needs four conditions: dissent heard, decider clear, a review trigger and visible commitment. It applies to you too.
- When governance is called a bottleneck, **diagnose with data**, then **tier decisions by risk and reversibility**: team decides, advice process, ARB only for one-way doors. Automate recurring checks as guardrails and **publish decision latency**.
- Grow architects by giving them problems that **can only be solved through other people**. Saurabh's path runs from Solver to Architect through reviews that teach, an RFC others adopt and a community he facilitates.
- **Writing culture** and **communities of practice** scale your thinking beyond your calendar. Use ADKAR to plan culture change, and change the system rather than blaming people.
- Measure your impact by how many good decisions happen **without you**.

## Sources

- Allan R. Cohen and David L. Bradford, *Influence Without Authority* (Wiley; 3rd edition 2017).
- Robert B. Cialdini, *Influence: The Psychology of Persuasion* (Harper Business; new and expanded edition 2021).
- Roger Fisher, William Ury and Bruce Patton, *Getting to Yes* (Penguin), on interests versus positions.
- Aubrey L. Mendelow, "Environmental Scanning: The Impact of the Stakeholder Concept" (1981), the origin of the power–interest grid.
- Andrew Harmel-Law, "Scaling the Practice of Architecture, Conversationally" (martinfowler.com, 2021), and *Facilitating Software Architecture* (O'Reilly, 2024), on the architecture advice process.
- Jeff Bezos, Amazon shareholder letters (notably 2015 on one-way and two-way door decisions, and 2016 on "disagree and commit"). Described generally here.
- Will Larson, *Staff Engineer: Leadership beyond the management track* (2021), and staffeng.com, for the four archetypes.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Kim Scott, *Radical Candor* (St. Martin's Press, 2017), and the Center for Creative Leadership's Situation–Behavior–Impact model.
- Conventional Comments (conventionalcomments.org).
- Etienne Wenger, *Communities of Practice: Learning, Meaning, and Identity* (Cambridge University Press, 1998), and Jean Lave and Etienne Wenger, *Situated Learning* (1991).
- Henrik Kniberg and Anders Ivarsson, "Scaling Agile @ Spotify with Tribes, Squads, Chapters & Guilds" (2012), read with later caveats from Spotify engineers that the model was aspirational.
- Jeffrey M. Hiatt, *ADKAR: A Model for Change in Business, Government and our Community* (Prosci, 2006).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and DORA research at dora.dev.
- The Open Group, *The TOGAF Standard, 10th Edition* (2022), on architecture governance and stakeholder management.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io.
- Microsoft Learn: Azure Boards Delivery Plans, Azure DevOps Analytics and Power BI integration, Azure Policy, and the Cloud Adoption Framework (Govern and Organize methodologies).
- GitHub Docs: GitHub Discussions, GitHub Projects, and the deployments API.
- Microsoft Learn and Microsoft 365 documentation for Microsoft Teams and Viva Engage.
