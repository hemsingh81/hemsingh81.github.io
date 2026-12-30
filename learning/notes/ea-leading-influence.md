---
title: Chapter 11 · Leading without authority, mentoring and influence
track: Enterprise Architecture
date: 2026-12-02
summary: How an enterprise architect gets things done across 22 teams that run themselves, without managing any of them. You will help two VPs agree, fix a review board people call too slow, coach a very good but harsh engineer into an architect, and change culture through writing and communities of practice.
---

The train arrives, and you don't get on it. There are two messages on your phone, sent eleven minutes apart. Two people want opposite things, and neither of them works for you. After this page, you can move people when you can't give orders: you earn trust, you find a way through a disagreement, and you help others grow.

## Learning objectives

After reading this page, you'll be able to:

- Explain where influence comes from without job power.
- Map the people who affect a decision.
- Prepare people before a big meeting, in an honest way.
- Help two leaders with different aims agree.
- Mentor engineers and spread good habits.

## In short

You manage nobody. Not one of NexaCorp's 260 engineers reports to you. The VPs (vice presidents) do not report to you either, but your decisions change their plans.

Still, you must make sure 22 teams that run themselves build one platform that fits together. This is the basic fact of enterprise architecture: **all of the responsibility, none of the authority**.

In months 9 to 12, four problems test this at once:

- two VPs want different things first;
- a VP says your architecture review board is too slow, in writing, to your boss;
- a very good senior engineer writes code reviews that push people away;
- the culture must change, across teams that you cannot give orders to.

> **Aha!** The goal of an enterprise architect is not to make good decisions. It is to build an organisation that makes good decisions **without you in the room**. We judge every method in this chapter by that test.

## Words you need

| Word | Simple meaning |
|---|---|
| Authority | The right to tell someone what to do, because of your job |
| Influence | Being able to change what someone does, without giving an order |
| Stakeholder | A person who can affect a decision, or is affected by it |
| Pre-wiring | Talking to key people one by one before the meeting |
| Trade-off | What you give up to get something else |
| Disagree and commit | Say you disagree, then fully support the final decision |
| Escalate | Take a problem to a more senior person to decide |
| ARB | Architecture review board, a group that approves design decisions |
| ADR | Architecture decision record, a short note of a decision and why |
| Reversible | Easy to undo later |
| Guardrail | A safety rule that a system checks automatically |
| Mentoring / sponsoring | Mentoring is giving advice. Sponsoring is giving someone a real chance. |
| Coaching | Helping someone find the answer by asking questions |
| Psychological safety | People feel safe to ask, disagree and admit mistakes |
| Community of practice | A volunteer group of people who care about the same subject |

## The organisational crisis

Four months, four problems. It starts on a platform.

It is 07:52 on a Monday in month 9. You are on the platform at the station. Your phone buzzes twice. Vikram has sent you two emails that arrived with him eleven minutes apart.

- The first is from Sandeep. The subject line is "Wave 2: we do it properly or not at all".
- The second is from Divya. The subject line is "Wave 2 cannot slip".

Each email names the other person. Neither sent a copy to the other. Vikram's note to you is one line long. The train arrives and you do not get on it.

The plan to merge the payment services from [Chapter 10](#ea-exec-communication) was approved. Tranche 1 (the first stage of money and work) went well. Then the hard part started: the people.

```mermaid
timeline
  title Months 9 to 12, four crises at once
  Month 9 : Sandeep and Divya escalate wave 2 sequencing to Vikram separately
  Month 10 : Divya emails Vikram calling the ARB a bottleneck : 14 releases waited on ARB sign-off last quarter
  Month 11 : A mid-level engineer stops submitting pull requests after Arjun's reviews : Amit asks you to step in
  Month 12 : 22 teams, three ways of writing ADRs, two payment guilds that don't talk
```

### Month 9: two VPs, one roadmap

Wave 2 of the plan must merge the payouts service and the settlement service. Two people with real authority want this done in opposite ways.

**Sandeep** is VP Engineering for Commerce. He wants to stop new payment features for six weeks while the settlement work is done. His team gets the night alerts.

They have been woken at 3am more often than anyone in the company. His engineers are starting to leave. He tells you: "We do it properly this time, or we don't do it."

**Divya** is VP Product. She has promised a large marketplace partner that **instant payouts** will be live for their small-business sellers by month 11. It is the biggest revenue promise in her plan this year.

She says: "A six-week freeze means I break a promise to our biggest partner. Architecture has had eight months. Product needs a quarter."

Both are right about their own problem. Each goes to Vikram alone. Vikram sends both emails to you with one line: "Sort this out with them. I don't want to pick a side unless I have to."

### Month 10: "the ARB is a bottleneck"

In Chapter 1, the architecture review board (ARB) worked far away from the teams. You rebuilt it. It is faster than the old nine-week queue, and teams now write ADRs (Chapter 3). But slowly it has become big again. Then you get a copy of this email from Divya to Vikram:

> "Three of my squads have had releases ready but waiting for the ARB to approve them. One waited 16 days to hear that their choice of a caching library was fine. I'm not against architecture. But the ARB is now the slowest step in how we deliver. Can we please talk about whether we need it at all?"

It hurts. Then you look at the data, and it hurts more:

| Metric (last quarter, illustrative) | Value |
|---|---|
| Decisions sent to the ARB | 41 |
| Median (middle value) time from sending to decision | 11 working days |
| Decisions that could be undone and affected one team | 26 of 41 (63%) |
| Releases that waited for ARB approval | 14 |
| Decisions where the ARB changed the result in an important way | 5 of 41 |
| ARB members in each meeting, held every two weeks | 9 |

The ARB really improved 5 decisions out of 41. The other 36 waited a median of 11 working days only to be approved as they were. Divya is not playing politics. She is correct.

> **Watch out!** When someone attacks your governance, your first wish is to defend it: "the ARB caught the PCI scope issue in month 6!" (PCI is the card-data security standard.) That is true. It is also one decision out of 41.
>
> Defend the **result** you care about (good decisions that agree with each other). Never defend the **method** (a meeting).

### Month 11: Arjun's code reviews

Arjun is the strongest engineer in the payments area. He found the settlement race condition (a bug where the result depends on timing) that caused four incidents. He did the static analysis (automatic code checking) behind the case for merging the services.

He wants to become an architect. You have been coaching him informally since month 2.

He also writes code reviews like this:

> "This is wrong. Idempotency keys don't work like that. Rewrite it."
>
> "Did you test this at all?"
>
> "No. See my comment on the last PR, which you also ignored."

Amit comes to you. He is the engineering manager of the team that built the other payment service. A mid-level engineer on his team has stopped sending pull requests (PRs, proposed code changes) to the shared payments code.

Two more engineers have asked to move to other teams. Amit says: "Arjun is usually right, but nobody wants to work with him. And he's going to be one of the people setting standards for the merged platform."

### Month 12: culture change across 22 autonomous teams

By month 12, you can see one pattern under all three problems. NexaCorp's 22 teams run themselves, by design. In Team Topologies terms (a model for how to organise teams), they are stream-aligned teams that own their services from start to end. This freedom is why they ship. But:

- teams use three different ADR templates;
- two payments "guilds" (interest groups) have formed, one around each old payment service, and they do not talk to each other;
- only about a third of tech leads read the tech radar from Chapter 5;
- the people who most need to change how they work have the least time to do it.

"Then just write one rule for all 22 teams," says a board member. "You're the architect."

"I can write it today," you say. "Who will follow it on Thursday, at five, before a release?"

You cannot solve this by giving orders. You do not have the authority. If you did, orders would destroy the freedom that makes the teams work well. You have to **lead without authority**.

## The framework in plain English

Every tool here answers one question: how do you move people who don't have to listen to you?

### Authority versus influence

**In plain English:** **authority** is the right to tell someone what to do because of your job position. **Influence** is being able to change what someone does because of who you are, what you know and how you have treated them.

**The everyday analogy:** authority is a **key**. It opens one door, and only while you have the job. Influence is a **reputation** (what people think of you). It opens doors you have never seen, and it goes with you. Enterprise architects have almost no keys. All their work depends on reputation.

But you do not have only one reputation. People may trust you on databases and ignore you on product priorities. So you earn influence **for each topic**, not once.

The daily page on [influencing and negotiation](#daily-influence-negotiation) covers Cialdini's principles. It also covers Cohen and Bradford's "currencies" (things of value you can exchange) in [influence without authority](#daily-influence-negotiation/h-part-2-influence-without-authority). For an architect in a large company, influence comes from five sources:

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
| **Expertise** (deep knowledge) | Teams ask you before they choose a database, because you have seen what can happen | You use it to win arguments, not to help: "I know better" |
| **Relationships** | Since month 1, you have had 30-minute one-to-one talks with every VP and head of function, before you needed anything | You only know the senior leaders. Teams see you as "management's architect" |
| **Reciprocity** (help given comes back) | Ritu was blocked. You reviewed her landing zone design (basic cloud setup) in a day | You count favours openly, or add conditions to them |
| **Making others successful** | The paved road (the ready-made, supported way) made Divya's squads ship faster. She said so at a company meeting | You take the credit yourself |
| **Clarity** | People forward your ADRs and one-page memos, so your reasons travel without you | You write so much that nobody reads any of it |

> **Aha!** The strongest source on that list is the fourth one. People do not follow architects because they are clever. They follow architects whose work makes **their own** goals easier to reach. If Divya's squads ship faster because of your platform decisions, she will defend your decisions in meetings you are not in.

**Worked example:** in month 9, you need Ritu to give the payouts team a place in her platform team's plan. She had not planned for it. You have no key, because she does not report to you. But you have these:

- In month 6, you reviewed her landing zone design in a day (reciprocity).
- The paved road from Chapter 5 made her platform the normal choice (making her successful).
- You have a written case that she can forward to her own team (clarity).

She agrees in one conversation. She also asks you to present it to her team, because it makes her look good too.

> **Boundary check:** influence takes a long time to build and is easy to lose. It cannot change a decision that belongs to someone with authority. If Vikram or a regulator says no, your reputation does not change the answer. It only gets you a fair chance to explain.

**Edge cases and exceptions:**

- **Knowledge outside your area.** Being right about databases does not make people trust you on product pricing. Borrow knowledge there: bring the person who has it.
- **A new job starts the balance again.** Your reputation travels, but only partly. In your first months, depend on clarity and reciprocity. These work with strangers.

> **Mini-challenge:** A new head of data science joins and ignores the AI paved road at once. You have never met. Which source of influence do you use first, and which one would make things worse?

<details><summary>Answer</summary>

Start with **making them successful**. Find out what their first big result must be. Then show how the paved road gets them there faster.

Starting with **expertise** ("I know how AI platforms should work") would make things worse. You would be taking from an account that is empty. On their first day, they would see you as someone who blocks the way.

</details>

### The influence bank account

**In plain English:** you build trust in small moments and you use it in big ones. You need to help people before you ask them for something hard.

Every contact with a person is a deposit (it adds trust) or a withdrawal (it uses trust). You build up a balance in quiet times.

"Could you stop all new features for six weeks?" asks an architect whom Divya has seen twice.

"Could you first tell me your name again?" says Divya.

That architect is asking for credit from a bank where they never put any money.

| Deposits | Withdrawals |
|---|---|
| Finishing a team's design review within 48 hours so they can continue | Asking a team to redo a design late in their sprint |
| Naming a team and giving them credit in an update to senior leaders | Rejecting a team's decision in public |
| Saying a standard you set was wrong, and changing it | Defending a standard when it is clearly not working |
| Answering a question in the payments chat channel at 18:00 | Not being available when a team needs a decision |
| Keeping a secret you were trusted with | Surprising someone in a meeting |
| Delivering what you promised, on the promised date | Missing a promised date without warning |

But a real bank shows you your balance. Here, only the other person knows it. A deposit counts only if they noticed it. For example, you repair a team's template at night and tell nobody. That's kind, but it adds nothing to the account. Also, people remember a withdrawal for longer than a deposit.

**Worked example:** in month 10, you ask Sandeep's tech leads to give up their ARB seats. Your balance with Sandeep includes two things. You supported his team to lead wave 2.

You also gave them credit in the tranche 1 memo. The few times you used his trust, you gave the reasons in writing. He agrees, with one condition: his leads join the Tier 2 advice pool (a group that others ask for advice).

If you had asked without this history, it would have sounded like an architect taking power away from his team.

> **Boundary check:** the account is only a picture. It is not a list for counting favours. If people feel that you are trading favours, they will doubt every deposit. Help people because the help is useful, and the trust will follow.

**Edge cases and exceptions:**

- **Deposits that are really withdrawals.** Reviewing someone's design without being asked can feel like an inspection. Offer first, and make it easy to say no.
- **Shared accounts.** What your team does affects your account. If an architect on your team rejects a squad's decision in public, they are spending your trust.

> **Mini-challenge:** You have been at a new company for one month. You need a VP to delay a launch by two weeks for a security fix. Your balance with them is zero. How do you ask, so that it is not only a withdrawal?

<details><summary>Answer</summary>

Talk about what matters to them, not to you: what a security incident after launch would cost **their** launch and **their** customers. Bring:

- the plan for the fix;
- the shortest delay that works;
- a choice to release the parts that are not affected on time.

Give their team credit in public when the launch happens. You are still asking for something. But you are also giving them a better result, and that is a deposit too.

</details>

> **Try this Monday:** list the five people whose support you will need most in the next quarter. For each one, write down your last **deposit**. If you cannot think of one for someone, make one this week, before you need to ask them for anything.

### Stakeholder mapping: who matters, and how they feel

**In plain English:** a stakeholder map is a private drawing. It shows who can affect a decision, how much they care, what they think and what really worries them. It tells you who to talk to, in what order, and about what.

**The everyday analogy:** planning who sits where at a wedding. You know who could cause trouble, who cares a lot, who is quietly fighting with whom, and what each person needs from the day. You would never put this plan on the wall. But stakeholders change their views during the decision, and wedding guests mostly don't. So the map shows one moment, and you must draw it again later.

The daily page on [stakeholder management](#daily-stakeholder-management) introduces the [power–interest grid](#daily-stakeholder-management/h-step-2-map-them-on-the-power-interest-grid) (a chart of how much power and how much interest each person has). In a large company, you need two more things on top of it:

- **Stance:** on **this** decision, are they a champion (strong supporter), supporter, neutral, sceptic (doubter) or blocker?
- **Interest under the position:** what do they really need, and what are they afraid of?

Here is the map you drew in month 9 for the order of work in wave 2:

```mermaid
quadrantChart
  title Wave 2 sequencing, power and interest
  x-axis Low interest --> High interest
  y-axis Low power --> High power
  quadrant-1 Manage closely
  quadrant-2 Keep satisfied
  quadrant-3 Monitor
  quadrant-4 Keep informed
  Vikram CTO: [0.82, 0.93]
  Rajesh CEO: [0.3, 0.97]
  Seema CFO: [0.55, 0.86]
  Sandeep VP Engineering: [0.92, 0.76]
  Divya VP Product: [0.88, 0.8]
  Sanjay CISO: [0.42, 0.68]
  Ritu Platform: [0.72, 0.45]
  Amit EM: [0.78, 0.3]
  Payments tech leads: [0.66, 0.22]
  Nisha Data: [0.25, 0.4]
```

| Person | Quadrant | Stance on wave 2 | Position (what they say) | Interest (what they need) | Fear |
|---|---|---|---|---|---|
| **Vikram** | Manage closely | Neutral. Wants it settled | "Sort it out" | Both VPs succeed. He does not have to pick | Losing the trust of either VP |
| **Sandeep** | Manage closely | Doubts any compromise | "Six-week freeze" | Fewer alerts at 3am. His team stays respected | Engineers leaving. Another failed migration |
| **Divya** | Manage closely | Doubts architecture | "Instant payouts by month 11" | Keeping a promise to the biggest partner | Looking unreliable to a partner and to Rajesh |
| **Seema** | Manage closely | Supporter, if the gates (checks before more money) are met | "Hit tranche 2's gate" | A return on the £500K | A second request for budget |
| **Rajesh** | Keep satisfied | Does not know yet | None yet | The partner relationship. No outages | Hearing about a VP conflict from the partner |
| **Sanjay** | Keep satisfied | Supporter | "No PCI shortcuts" | Smaller PCI scope. Safe switch-overs | A rushed switch-over that exposes card data |
| **Ritu** | Keep informed | Champion | "Use the paved road" | Teams use the platform | Special one-off infrastructure for payouts |
| **Amit** | Keep informed | Neutral | "My team needs clarity" | His team's role after the merge | His team's service being "the loser" |

> **Aha!** Look at the "Fear" column. Sandeep and Divya are not really fighting about a freeze. Sandeep is afraid of losing his engineers. Divya is afraid of looking unreliable. When you can see the fears, you can design an option that answers **both**. You will see that option soon.

> **Boundary check:** a stakeholder map is only a guess about people. The person who writes it cannot see inside their heads. Check your guesses by talking to them. Never act on a guessed fear as if it were a fact. Also, the map is for one decision only. The same person can strongly support one change and block the next.

**Edge cases and exceptions:**

- **The hidden stakeholder.** Rajesh does not know yet. But the partner can tell him everything in one phone call. Also map people whom others can **bring in**, not only people already involved.
- **Groups are not one person.** For example, one tech lead says yes in the corridor, and the other seven have never heard of the plan. "Payments tech leads" are eight people with eight views. If a group could change the result, find its two or three opinion leaders and map each one.

> **Mini-challenge:** On the wave 2 grid, Sanjay is in "keep satisfied" as a supporter. What one event would move him to "manage closely" as a blocker? What would you do now to prevent it?

<details><summary>Answer</summary>

The event is a switch-over plan that might expose card data. That is the fear in the table. To prevent it, show him the switch-over plan and the PCI review **early**, before the plan is fixed. The pre-wiring plan below does exactly this with "a review two weeks before go-live".

</details>

### Pre-wiring: the meeting confirms, it doesn't decide

**In plain English:** pre-wiring means talking to the key people one by one before the meeting. Their worries then change the proposal, and nobody gets a bad surprise.

**The everyday analogy:** a good host asks about food allergies when inviting guests, not when the soup arrives. Guests do not mind each other's allergies. But stakeholders may not like what you give to others. So you must tell each person what the others asked for.

You saw pre-wiring in [Chapter 10](#ea-exec-communication) and in the daily page's [pre-wiring scenario](#daily-stakeholder-management/h-scenario-3-pre-wiring-a-big-decision). In a large company, three more points matter:

1. **Order matters.** Talk **first** to the people most likely to object. Their worries then change the proposal before anyone else sees it. After that, talk to the decision-maker, with the objections already answered.
2. **Pre-wire to get ideas, not votes.** Ask "what would make this work for you?", not "will you support me?". The first question builds a better proposal. The second builds a group on your side against others.
3. **Tell each person what you heard from the others**, if those others agree. Secret pre-wiring feels like a private deal when people find out. Open pre-wiring feels like careful work.

Count how often somebody changes the plan before Vikram sees it:

```mermaid
sequenceDiagram
  participant Y as You
  participant N as Sandeep, VP Engineering
  participant G as Divya, VP Product
  participant J as Sanjay, CISO
  participant S as Vikram, CTO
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

> **Watch out!** Pre-wiring does not mean "get the answer before the meeting, so the meeting is only a show". If Divya had hated option C, the meeting would have been a real debate between real options, and Vikram would have decided. Pre-wiring makes meetings **shorter and better informed**. It does not make them useless.

> **Boundary check:** pre-wiring takes days. It works for decisions with a few powerful stakeholders. It does not work for decisions that affect 260 engineers. Those need an open RFC (request for comments, a written proposal that anyone can answer). It also cannot save a weak proposal. It only shows the weakness sooner.

**Edge cases and exceptions:**

- **Someone passes on the draft.** Expect that anything you share will be forwarded. Write it so that this is fine.
- **The decision-maker does not like pre-wiring.** Some senior leaders feel that you are managing them. Ask Vikram how he wants to be told about things, and do it his way.

> **Mini-challenge:** In the pre-wiring plan, you saw Sandeep twice and Divya twice before Vikram. Vikram decides. Why not go to him first?

<details><summary>Answer</summary>

Because Vikram said he did not want to pick a side. If you go to him first, you give him two unchanged positions. That is the choice he asked you to spare him.

You went first to the people most likely to object. Their worries shaped option C. So Vikram saw a proposal that both VPs had already improved.

</details>

### Navigating politics ethically

**The everyday analogy:** a village council decides where the new bus stop goes. Everyone cares: the shop wants it outside its door, and the neighbours do not. The fair way is open meetings and honest facts. The unfair way is a private word with the chairperson and a different story for each street. But village meetings are open to all. Company decisions happen in one-to-one talks, so you have to make a habit of being open.

Many engineers think "politics" is a bad word. It should not be. Office politics is only **how people who want different things make decisions together**. You cannot stay out of it. You can only choose to take part well or badly.

| Ethical influence | Manipulation (unfair control) |
|---|---|
| Sharing the same facts with everyone | Telling each person a different story |
| Pre-wiring to get ideas, and giving credit for them | Pre-wiring to get votes, and hiding it |
| Showing the trade-offs clearly and letting the responsible person decide | Setting up a decision so that only your option looks possible |
| Escalating openly: "I'm taking this to Vikram, and here's what I'll say" | Going around someone without telling them |
| Building a group around a shared result | Building a group against a person |
| Saying what you do not know | Sounding sure when you are not |
| Disagreeing in the meeting, then supporting the decision outside it | Agreeing in the meeting, then working against it outside |

A simple test: **would you be happy if every person involved could read every message you sent about this decision?** If yes, it is influence. If no, it is manipulation, and in the end people will find out.

**Worked example:** in month 9, after your one-to-one, Divya asks you in private: "Can you tell Vikram that Sandeep's team is the real problem? Their incidents are why we're in this mess." You do not do it.

You also do not pretend to agree. You say: "I'll show Vikram the incident data as it is, with the causes. If it points at a team, it will say so, and you'll see the same pack before he does." She gets the same facts as everyone. Nobody gets a private version.

**Edge cases and exceptions:**

- **Secrets.** The "everyone reads every message" test does not mean that you share everything. Keeping a secret is ethical. Using it to force someone is not.
- **Someone else plays unfairly.** If a colleague tells different stories to different people, do not copy them. Write the shared facts down and send them to everyone. The differences will then be easy to see.

> **Boundary check:** ethical influence does not mean you will win. Sometimes the person who did more work with stakeholders, or has more authority, gets a result that you think is wrong. Your answer is to record your disagreement and agree when to check the decision again. It is not a secret route.

> **Ivory tower alert:** ("ivory tower" means far from real life.) The opposite mistake is the architect who refuses to touch politics: "I just present the technically correct answer and let them decide."
>
> Someone else **did** talk to the stakeholders. That person will overrule this architect, usually with a worse decision. Staying out of politics is not being neutral. It leaves the decisions to others.

> **Mini-challenge:** You want to take a decision past Amit to his manager Sandeep. Which of these is ethical?
> - (a) raise it with Sandeep and tell Amit afterwards;
> - (b) tell Amit first that you are escalating, and what you will say;
> - (c) ask Sandeep to "casually" raise it with Amit as his own idea.

<details><summary>Answer</summary>

(b). You escalate openly, and Amit hears your words first. This passes the "everyone reads every message" test. (a) surprises him, and he will remember that loss of trust. (c) hides your part. When people find out, you lose both relationships.

</details>

### Aligning competing VPs with a shared outcome

**The everyday analogy:** a well-known story about negotiation. Two people argue over one orange. They cut it in half. Then one throws away the skin, and the other throws away the inside. One wanted juice. The other wanted the skin for a cake. If they had asked "why do you want it?", each could have got everything they needed. But real interests overlap more than juice and skin. So a good option usually gives each side most of what they need, not all of it.

Two leaders with authority may want opposite things. The architect's job is then **not** to pick a winner. You do not have the authority.

If you pick, the loser stops trusting you. Your job is to move the talk from **positions** (what people ask for) to a **shared outcome** (a result both want). Then you create options that reach it, and you let the responsible person decide. For example, "freeze for six weeks" is a position. "My people sleep through the night" is an outcome that others can help with.

The daily page shows the simple version: [two business heads with opposite priorities](#daily-stakeholder-management/h-scenario-2-two-business-heads-want-opposite-priorities). At VP level, the process has five steps:

```mermaid
flowchart TD
  A["Two positions<br/>Sandeep: six-week freeze<br/>Divya: payouts by month 11"] --> B["Find the interests<br/>fewer pages at 3am<br/>keep the partner promise"]
  B --> C["Write one shared outcome<br/>both VPs would sign"]
  C --> D["Generate three or more options<br/>scored against the outcome"]
  D --> E{"Do both VPs accept<br/>one option?"}
  E -->|"Yes"| F["Confirm with Vikram<br/>record as an ADR"]
  E -->|"No"| G["Present the options<br/>to Vikram, who decides"]
  G --> H["Both VPs disagree<br/>and commit"]
  F --> I["Report progress against<br/>the shared outcome"]
  H --> I
```

The **shared outcome** is the most important sentence in the whole process. Both VPs must really be willing to put their names on it. For wave 2, after the pre-wiring talks, it was:

> **Instant payouts live for the partner's pilot sellers by the end of month 12.** **They run on the consolidated payouts service, with no more than 3 serious payment incidents a quarter.**

Look at what is inside it:

- Divya's interest: payouts for the partner;
- Sandeep's interest: fewer incidents, and no running on two services;
- a date.

Neither VP gets their **position**: there is no six-week freeze, and the date is not month 11. Both get their **interest**.

| Option | What it is | Partner promise | Incident risk | Sandeep | Divya |
|---|---|---|---|---|---|
| **A · Sandeep's sequence** | Settlement first with a six-week freeze, then payouts | Month 14. The promise is broken | Lowest | Supports | Blocks |
| **B · Divya's sequence** | Build instant payouts on both old services now. Merge later | Month 11. The promise is kept | Highest: a new feature on two services that become more different | Blocks | Supports |
| **C · Payouts first** | Merge payouts first (4 weeks). Build instant payouts once, on the merged service. Test with a pilot behind a feature flag (an on/off switch). Settlement straight after | Pilot in month 12. The partner agreed after Divya's call | Low: one payouts service, released step by step | Supports, if settlement comes next | Supports, but it costs one month |

On Thursday, Vikram met both VPs, with you there. The meeting took 25 minutes. They chose option C.

Divya had to call the partner. She had to change "all sellers in month 11" to "pilot sellers in month 12". She was unhappy about it, and she said so.

Then she made the call. That is disagree-and-commit, and it has its own section below.

> **Aha!** Option C did not exist until you understood both fears. Neither VP suggested it, because each was arguing from their own position. An architect creates options that nobody brought to the meeting. This is one of the most valuable things an architect does. It comes from knowing the system well enough to see an order of work that nobody else could see.

> 🔗 **Deep dive:** why was option C technically safe? There was one payouts service behind a facade (a single front door). Traffic moved to it step by step from both old services. This is the strangler fig pattern. See [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). For the pilot with a feature flag, see [Services · Ch 9 · Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

> **Boundary check:** a shared outcome needs real common ground. Suppose one VP's interest is "my team keeps its people" and the other's is "cut that team". Then there may be no option that serves both. Pretending there is one wastes weeks. Your job then is to make the trade-off clear and take it quickly to the person who decides.

**Edge cases and exceptions:**

- **One VP will not take part.** Write the shared outcome from what you know. Send it with the question "what have I got wrong?", and set a date for the decision. If they stay silent, that is then their choice.
- **The senior leader will not decide.** If Vikram had waited, nothing would change, and both old services would keep running. Say what each week of delay costs, in pounds or incidents.

> **Mini-challenge:** Write a bad shared outcome for wave 2 and explain why it fails.

<details><summary>Answer</summary>

"Deliver wave 2 safely and quickly." Both VPs would sign it, because it means nothing. It has no date, no measure and no trade-off. A good shared outcome is so clear that at least one of the first **positions** does not meet it.

Here, "month 11 for all sellers" and "a six-week freeze" both miss it.

</details>

### Disagree and commit, done properly

**In plain English:** argue as strongly as you like while the decision is open. When it is made, support it fully. If the facts change, use the agreed way to open it again.

**The everyday analogy:** a cricket team argues in the changing room about whether to declare (end their batting early). When the captain declares, every bowler gives full effort. Nobody bowls slowly to prove that the captain was wrong. But a match ends the same day or soon after, and company decisions run for months. That is why you need a review trigger (an agreed condition for looking again).

People often link "disagree and commit" to the culture at Intel under Andy Grove, and Amazon made it well known. It means: **argue your case fully while the decision is open. When it is made, support it as if it were your own**.

Technology leaders misuse this phrase very often. Used well, it lets an organisation move fast without pretending that everyone agrees. Used badly, it means "be quiet and do what you are told".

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

It is only fair when four conditions are true. If one is missing, people are not committing. They are only giving in:

1. **The disagreement was really heard.** The decision-maker can repeat the other view correctly.
2. **The decision-maker and their reasons are clear.** "Vikram decided option C because it protects the partner relationship and avoids running payouts on two services."
3. **There is a review trigger.** "If serious incidents rise above 3 in the pilot quarter, we revisit." The person who disagreed then has a proper way to raise it again.
4. **People can see the commitment.** Divya told the partner herself. Sandeep told his team that the pilot was the plan, and did not add "management made us".

> **Watch out!** Disagree-and-commit is for **you** too. In month 10, you advised against something, but Vikram decided that the ARB's PCI review stays required for every payments change. You argued once, clearly, with data. Then you committed. You never told a team "Vikram made me". Teams watch what the architect does when overruled, and they copy it.

| Committing well | Fake commitment |
|---|---|
| "We discussed it, I argued for A, we chose C, and here's why C makes sense." | "Management decided C. Don't blame me." |
| Bringing new facts through the agreed review trigger | Opening the decision again in every meeting |
| Delivering C with full effort | Delivering C slowly and hoping it fails |
| Telling the decision-maker in private if you see it going wrong | Saying "I told you so" when it does |

> **Boundary check:** disagree-and-commit is for matters of judgement. It is not for things that are unsafe, illegal or unethical. If a decision would break PCI DSS (the card-data security standard) or GDPR (the data protection law), you do not commit. You escalate, in writing.

**Edge cases and exceptions:**

- **The review trigger happens.** Serious incidents go above 3 in the pilot quarter. The person who disagreed must raise it through the agreed review, not with "I told you so".
- **A team that nobody asked must commit.** You cannot ask people to commit to a decision if they never had a chance to disagree. Ask them first, even if only briefly.

> **Mini-challenge:** It is two weeks after the decision. A tech lead on Sandeep's team writes in a public chat channel: "We all know option C is a compromise that'll blow up." What do you do?

<details><summary>Answer</summary>

Talk to them privately and soon. Ask what they have seen. If it is new evidence, it goes to the review trigger, and you take it there yourself.

If it is an old argument, explain that people heard it, who decided and why, and what would open the decision again. Ask Sandeep to repeat his public support to his own team. Do not correct the person in the channel. That turns a doubt into a fight.

</details>

### When governance is called a bottleneck: diagnose, then redesign

Back to Divya's email. Here is the question in its hardest form. You will also get it in interviews: *"Teams complain that ADRs and the ARB are slowing releases. How would you redesign it on Monday morning?"*

**In plain English:** when people say governance is slow, measure where the time goes. Then send most decisions through a fast route. Keep the full review for the few that are hard to undo.

**The everyday analogy:** a hospital emergency department does triage (sorting patients by how serious they are). A nurse sees a twisted ankle. A senior doctor sees chest pain at once. If every patient went to the senior doctor, there would be a twelve-hour queue, and people with chest pain would do worse. Patients cannot do their own triage, but teams can. So the sorting rule must be simple enough to use in two minutes.

The answer has two parts. First, **find the cause with data**, because a complaint does not tell you the cause. Second, **redesign around risk and reversibility** (how easy it is to undo), because most decisions do not need a board at all.

#### Diagnose: why is it slow?

There are only a few reasons why governance gets slow. Your data in month 10 showed mainly the first three:

| Cause | Evidence at NexaCorp | Fix |
|---|---|---|
| **Everything goes to the board** | 63% of decisions could be undone and affected one team | Put decisions in levels by risk and reversibility |
| **Batching** (waiting to handle things together) | The board meets every two weeks. So the median wait is one week before anyone even looks | Review in writing, at any time, with a time limit |
| **Approval blocks the release** | 14 releases waited for approval | Decide before the build, not before the release. Checks become automatic guardrails |
| **Too many reviewers** | 9 people in every meeting | Two or three suitable reviewers for each decision |
| **Unclear rules** | Teams do not know what the ARB will ask, so requests come back | Publish the questions. Give a template |
| **Reviewers own the decision** | The ARB "approves", so teams do not feel the decision is theirs | The author decides. Reviewers give advice |

#### Redesign: tier decisions by risk and reversibility

Amazon's leaders have described two kinds of decision:

- **one-way doors:** hard or impossible to undo, so go slowly;
- **two-way doors:** easy to undo, so decide fast and learn.

Your ARB treated every door as one-way.

The new design takes a second idea from Andrew Harmel-Law: the **architecture advice process**. Anyone can make an architecture decision. But first they must **ask for advice** from everyone it really affects and from people who know the subject.

The decision-maker must think about the advice, but does not have to follow it. The team still owns the decision. The advice makes it better.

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
| **Triggers** | Can be undone. Inside the paved road and the tech radar "Adopt" ring. Affects one team | Affects more than one team. Or uses a "Trial" ring technology. Or changes a shared API or event contract | Cannot be undone, or costs a lot to undo. Over about £100K. In PCI DSS or personal data scope. A new vendor for a core capability |
| **Who decides** | The team | The team, after it asks for advice | The ARB (5 people, including the delegate of the CISO, the head of security, for regulated work) |
| **Review** | None. Automatic guardrails catch the rest | Advice from affected teams and one architect, in writing at any time, in GitHub Discussions or the pull request | A 45-minute slot every week. Reading material sent 48 hours before |
| **Time limit** | Now | 3 working days. No answer means no objection | Decided at the next weekly slot, or escalated to Vikram |
| **Record** | ADR in the code repository | ADR with an "advice received" section | ADR plus ARB meeting notes |
| **Expected share** | About 60% | About 35% | About 5% |

> **Aha!** The new design made governance **stricter** where it matters and **lighter** everywhere else. Tier 3 now has a CISO delegate and reading material before the meeting. The old ARB had neither. This is your answer to the person who says "you're just removing controls". You are moving attention from 41 decisions to the 2 or 3 that deserve it.

> 🔗 **Deep dive:** how does SwiftBite govern APIs and events across many teams without one central approval point? See [Services · Principal interview · Q55](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck), and [Q57 on architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

#### Monday morning: the first day, the first week, the first month

You do not need a three-month change programme. You need to respond in the first 24 hours so people can see it. And you need to show a change you can measure within a month. This is what you did:

| When | What you did | Why |
|---|---|---|
| **Monday 08:30** | Took the ARB data from the decision log and Azure Boards: 41 decisions, 11-day median, 14 blocked releases | Find the cause before you answer |
| **Monday 10:00** | Called Divya. "You're right. The data says 36 of 41 decisions shouldn't have waited. Here's what I'm changing this week." | Agree with what is true, quickly and clearly |
| **Monday 11:00** | Replied to Vikram's email chain with the data and a one-page plan, with a copy to Divya | Answer in the same place as the complaint, with evidence |
| **Monday 14:00** | Cleared the waiting list: approved every waiting reversible decision by email that afternoon, with comments as advice | Remove the pain now, before you redesign anything |
| **Tuesday** | Published the three tiers as a draft RFC, open for comments for one week | Use your own advice process on your own new design |
| **Wednesday** | Asked two of Divya's tech leads to write the Tier 2 checklist with you | The people who felt the pain help design the fix |
| **Thursday** | Changed the ARB from every two weeks to a 45-minute slot every week, for Tier 3 only | Batching caused the most delay |
| **Friday** | Asked Ritu to add the two most common ARB checks to the pipeline (automatic build and release steps) as guardrails | Turn review comments into automatic checks |

```mermaid
timeline
  title The first 30 days of the governance redesign
  Day 1 : Data pulled : Divya called : Queue cleared
  Week 1 : Three tiers published as an RFC : Tech leads co-author the Tier 2 checklist
  Week 2 : RFC comments folded in : Tiers live for all new decisions
  Week 3 : First pipeline guardrails replace ARB checklist items : ADR template unified
  Week 4 : Decision latency published : Retrospective with Divya's squads
```

After one quarter (illustrative):

- median decision time fell from 11 working days to 3 for Tier 2 and 6 for Tier 3;
- releases blocked by governance fell from 14 to 1;
- teams wrote **more** ADRs, not fewer, because a Tier 1 ADR takes 20 minutes and no meeting.

One of Divya's squads gave each step a score, before and after. A 1 is a bad day:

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

> **Ivory tower alert:** In month 2, the ARB called itself "lightweight". By month 10, it had grown to nine members and met every two weeks. Nobody decided that it should. Governance grows slowly by itself. Every incident adds a check, and nothing ever removes one. Put a **review date** on every governance rule. Measure how long decisions take as seriously as you measure how often you deploy.

> **Boundary check:** tiers move risk. They do not remove it. A bad Tier 1 decision still costs something. That is why you track "decisions reversed within six months". Also, people often think things are easier to undo than they are. A choice of data store is "reversible" only until a year of data is stored in it.

**Edge cases and exceptions:**

- **Choosing the easier tier.** Teams may describe a Tier 3 decision as Tier 1 to skip review. Each month, check a few Tier 1 ADRs, without blame. If the checklist wording is unclear, fix it.
- **Easy to undo today, hard tomorrow.** A new event format is cheap to change when one system reads it, and costly when twelve do. Move a decision to a new tier when more things could be affected.
- **The urgent Tier 3.** A deadline from a vendor cannot wait a week. Allow an extra Tier 3 meeting with three members and the reading material. Record it in the same way.

> **Mini-challenge:** Which tier is each of these?
> - A team wants to replace its Redis cache (fast temporary storage) with Azure Managed Redis (or the current managed Redis offering), inside its own service.
> - Another team wants to change the event format of `PaymentSettled`, which four teams read.
> - A third team wants to move card tokenisation (replacing card numbers with safe codes) to a new vendor.

<details><summary>Answer</summary>

- The cache change is **Tier 1**. It can be undone, it affects one team, and it is a managed service on the paved road.
- The `PaymentSettled` format change is **Tier 2**. It affects more than one team. So the team must ask for advice from the four teams that read it and from an architect. It can still be undone by using versions.
- The tokenisation vendor is **Tier 3**. It is a new vendor for a core capability, it is in PCI DSS scope, and it is costly to undo.

The **results** of a change decide the tier, not the technology.

</details>

### Mentoring senior engineers into architects

**In plain English:** to mentor an engineer into an architect, you help them change. Before, they solve problems themselves. After, they get problems solved through other people.

**The everyday analogy:** a very good surgeon who cannot train younger doctors can only operate on one patient at a time, for their whole career. A surgeon who teaches well helps patients through every surgeon they trained. But surgical training has fixed steps. The path to architect does not. So the mentor has to design the challenging tasks by hand.

Arjun is the hardest and most important person in this chapter, because he is the future. If NexaCorp's architecture depends on you, it fails on the day you leave. Your job is to grow more architects.

The daily page on [coaching and mentoring](#daily-coaching-mentoring) covers [the GROW model](#daily-coaching-mentoring/h-the-grow-model) and [a senior developer who wants to become an architect](#daily-coaching-mentoring/h-scenario-2-a-senior-developer-who-wants-to-become-an-architect). Here we go further. What kind of staff-plus engineer (a level above senior) is Arjun becoming? And what is really stopping him?

#### The four staff-engineer archetypes

Will Larson's book *Staff Engineer* describes four common archetypes (typical types) of staff-plus engineers. They are not ranks. They are different ways to work at the same level:

| Archetype | What they do | Scope | NexaCorp example |
|---|---|---|---|
| **Tech lead** | Guides how one team works and delivers, together with its manager | One team, sometimes a few | The tech lead of Sandeep's checkout team |
| **Architect** | Responsible for direction, quality and method in an important area, across teams | One business area across many teams | The payments architect that the merged platform needs |
| **Solver** | Works deeply on one hard problem at a time, wherever the organisation needs them | One problem after another | Arjun today: the race condition, the code analysis |
| **Right hand** | Gives a senior leader more reach, and acts with their authority across the organisation | All of engineering | Someone who could run a programme across many areas for Vikram |

```mermaid
quadrantChart
  title Staff archetypes, and where Arjun is heading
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
  Arjun today: [0.45, 0.12]
  Arjun in a year: [0.68, 0.58]
```

Arjun is a natural **solver**. He wants to be an **architect**. The difference is not technical knowledge. He has more than enough. The difference is **leverage through other people** (getting more done by helping others). Tanya Reilly's book *The Staff Engineer's Path* describes the staff role as three pillars (main parts):

- big-picture thinking;
- delivering projects;
- helping others improve.

Arjun is excellent at the first, good at the second, and does real harm at the third.

> **Aha!** More people read an architect's code reviews than their code. Every review Arjun writes either helps an engineer grow or makes them smaller. At his level, the review **is** the architecture work, because this is how standards really spread.

#### The feedback conversation

Before any mentoring plan, Arjun needs to hear, clearly and kindly, what his reviews are doing. Use **SBI** (Situation, Behaviour, Impact) from the daily page on [feedback](#daily-feedback), with [Radical Candor](#daily-feedback/h-be-kind-and-honest-at-the-same-time-radical-candor): care about the person and be direct.

> **Situation:** "On the refund pull request from Amit's team last Tuesday…"
> **Behaviour:** "…you wrote 'This is wrong. Rewrite it,' and 'Did you test this at all?' You didn't say what was wrong or how to fix it."
> **Impact:** "The engineer hasn't sent a pull request to the payments code since. Two others have asked to move teams. You were right about the idempotency bug. But nobody learned **why**. So the next change will have the same bug, and you'll have to catch it again."
> **Then ask:** "What do you want people to take away from your reviews?"

Arjun waits a long time, then answers: "I want them to stop making the same mistakes." This is your way in. His **goal** is good. His **method** works against it. You can solve that by coaching. It is not a fault in his character.

Then give him a clear method to use instead of the old one. **Conventional Comments** (conventionalcomments.org) is a simple rule: start every review comment with a label, and say if it blocks the change:

| Before | After |
|---|---|
| "This is wrong. Rewrite it." | "**issue (blocking):** This idempotency key is generated per retry, so a retried refund creates a second refund. Generate it once per refund request and pass it through. Example in the payouts service, line 84." |
| "Did you test this at all?" | "**question:** I can't see a test for the timeout path. Was that tested elsewhere? If not, could you add one? It's the path that failed in incident 14." |
| "No. See my last comment." | "**suggestion (non-blocking):** We hit this last sprint too. Shall we pair for 20 minutes on it? I think it's worth adding to the payments guide." |

> 🔗 **Deep dive:** how do reviews change when AI writes much of the code? See [Agentic SDLC · Ch 10 · The review redesign](#agentic-change-roi/h-the-review-redesign).

The full six-month plan for Arjun is in the [templates](#h-templates-and-artefacts). Its main idea: give him problems that **can only be solved through other people**. Examples: an RFC that three teams must accept, or a community of practice where he helps the group talk instead of leading it.

> **Boundary check:** mentoring works when the person wants to change. Arjun does, because his goal is good. Sometimes a person still sees no problem after clear feedback. Or the behaviour is harmful, not only unskilled. Then it is a matter for their manager, not a mentor. Mentoring is also not a promise of promotion. Say so at the start.

**Edge cases and exceptions:**

- **The manager does not agree.** If Sandeep expects Arjun to fix urgent problems all the time, the learning tasks will die. Agree protected time with the manager in writing, as Template 3 does.
- **The mentee (the person you mentor) knows more than you.** In his area, Arjun already knows more than you. Teach the skills where you are better (influence, writing, explaining to senior leaders). Introduce him to other people for the rest.

> **Mini-challenge:** Three months into the plan, Arjun's reviews are kind. But he has started to approve everything, including a pull request with the same idempotency bug. What happened, and what do you say?

<details><summary>Answer</summary>

He heard "be kinder" as "lower the standard". Template 3 names this risk. Tell him clearly, using SBI, that the bug must still block the change.

Show him that a blocking comment can be kind: say what is wrong, why, and how to fix it, with the label `issue (blocking)`. The standard stays the same. Only the method has changed.

</details>

### When a strong developer starts to get bored

**In plain English:** a very able person who finishes early and then rewrites working code is often telling you something. The rewriting is a signal. It isn't the whole problem.

**The everyday example:** a skilled cook who only makes toast starts to rearrange the kitchen. The kitchen was fine. The cook needs a harder dish.

Don't offer anything before you ask. In a private talk, find out:

- What part of the work still teaches you something?
- What would you like to be able to do in a year?
- What did you see in that code that made you change it?

Sometimes the rewrite fixes a real weakness. Sometimes home is hard, or the person wants to leave. You can't know without asking.

Then offer growth, not more volume. A second hard ticket of the same kind isn't growth. Try one of these:

1. An open problem with no chosen solution, such as "our releases take too long".
2. Ownership of a design, including agreeing it with other teams.
3. Teaching: mentoring a newer colleague or running reviews.
4. Time for an experiment with a clear question and an end date.

Be clear about the rewriting too. Say what it costs: each change to working code brings risk, review time and testing, and users may gain nothing. Agree a rule, for example "write two lines on the benefit, and get a yes, before a rewrite".

**When not to add challenge:** if the person is tired or has too much on, more stretch will hurt.

**The mistake people make:** they praise the speed and ignore the pattern, until a rewrite breaks something and the first talk is about blame.

### Writing culture: scaling your thinking beyond your calendar

**In plain English:** if your thinking exists only in meetings, it reaches only the people in the room. If you write it down, it reaches everyone, including people who join next year.

**The everyday analogy:** a grandmother who cooks from memory feeds the people at her table. If she writes a recipe book, she also feeds grandchildren she will never meet. Recipes do not need updates, but decision records do. An old, wrong record misleads people more than no record. For example, a guide still says "ask the ARB first", months after the ARB stopped looking at small decisions.

You have 40 working hours a week. NexaCorp has 260 engineers. You cannot be in every design conversation, but your **writing** can. A writing culture (a habit of writing things down) is the best tool an architect has to reach many people.

At NexaCorp, a writing culture means:

- **RFCs** for proposals that affect more than one team (Tier 2 and Tier 3). They are written before the work starts, open for comments, and have a decision date.
- **ADRs** for every important decision, in the code repository next to the code ([Chapter 3](#ea-adr-rfc)).
- **Principles and standards**, short and with reasons, so that teams can make matching decisions without asking.
- **Decision logs and memos** for decisions by senior leaders ([Chapter 10](#ea-exec-communication)).
- **Guides** written by the people who learned something the hard way, not by the EA (enterprise architecture) team.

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

Three habits keep a writing culture alive:

1. **Write to think, not only to record.** Most of the value of an RFC is in writing it. If the author cannot explain the trade-offs in two pages, they do not understand them yet.
2. **Make writing easy.** One ADR template, not three. A Tier 1 ADR is half a page. If writing is hard work, people stop doing it, or do it after the fact.
3. **Read and reply where people can see it.** Nothing kills a writing culture faster than RFCs with no comments. In the first quarter, you comment yourself on every Tier 2 RFC in the payments area within two days.

**Worked example:** in month 12, Arjun writes an RFC on payments idempotency. Engineers in all seven teams that own payment code read it. It gets 31 comments in a week.

Two of them change the design. You are not in any of those conversations. In month 14, a new team joins the payments area.

Its lead reads the RFC and the ADR that came from it in twenty minutes. The team then ships code that follows the rules, without a meeting. The writing is working without you.

> **Boundary check:** writing spreads reasons, not trust. Some talks must happen face to face first and be written down after. Examples are bad news, a sensitive change of team structure, or anything about a person.

**Edge cases and exceptions:**

- **People who think best by talking.** Some excellent engineers find writing hard. Let them talk it through with a colleague who writes the draft. Give credit to both.
- **Writing used as a weapon.** A 12-page reply to a two-page RFC is a way to win by making people tired. Limit the length of replies, and move long disagreements to a call.

> **Mini-challenge:** A Tier 2 RFC gets no comments in its three days. The author takes silence to mean "no objection" and goes ahead. Is this a good sign?

<details><summary>Answer</summary>

The rules allow it, but it is a warning sign. Silence often means that nobody read it, not that everyone agreed. That is why you promised to comment on every payments Tier 2 RFC in the first quarter.

It is also why the advice process names reviewers. If silence becomes common, check that you are asking the right people.

</details>

> **Watch out!** A writing culture is not a culture of documents for their own sake. If people write only to satisfy a process ("the ARB requires a document"), they write long, defensive documents that nobody reads. The 40-page architecture document in Chapter 1 was like this. Writing should be how decisions are **made**, not how they are **defended** afterwards.

### Communities of practice and guilds

**In plain English:** a community of practice is a volunteer group from different teams. They share a skill and keep improving it together. It is how knowledge moves between teams without one central team owning it.

**The everyday analogy:** the bell-ringers (people who ring church bells) in a town come from different churches. They practise together on Tuesdays and keep a shared book of methods. No church leader runs the group. The shared skill holds it together. Bell-ringers come for fun, but engineers have sprint deadlines. So a community needs protected hours, or it slowly dies.

Teams are organised around **products** (stream-aligned teams). But some knowledge is needed by every team: payments correctness, front-end architecture, data engineering, security. **Communities of practice** are how that knowledge travels. For example, one team finds out why a refund was paid twice. Without a community, six other teams find it out again, one after the other.

Etienne Wenger created the term together with Jean Lave. Wenger describes a community of practice with three parts:

- a **domain**: a shared subject of interest (payments correctness);
- a **community**: people who take part and help each other (engineers from every team that works on payments);
- a **practice**: a shared set of tools, stories and ways of working (the payments guide, the idempotency standard, the library of past incidents).

Many organisations call these "guilds". The word became popular after Spotify described its engineering culture in 2012. People from Spotify later said that the model was more a hope than something they fully did. So borrow the idea, not the organisation chart.

| | Community of practice | Platform team | ARB |
|---|---|---|---|
| **Purpose** | Spread knowledge and shared habits | Provide services that teams can use by themselves | Decide high-risk questions that cannot be undone |
| **Membership** | Volunteers, from many teams | A team that does only this | A small group with named members |
| **Authority** | None. Influence through shared habits | Owns the platform | Decides Tier 3 decisions |
| **Output** | Guides, standards, talks, reviewed patterns | Paved road, landing zones | Tier 3 decisions |
| **Team Topologies type** | Closest to an **enabling** role (helping teams learn) | **Platform** team | A way to govern, not a team |
| **Failure mode** | Only talk, with no results | Becomes a queue of tickets | Becomes a bottleneck |

NexaCorp's two competing payments guilds showed the first problem again: one had formed around each of the two duplicate payment services. In month 12, you merged them into one **payments community of practice**. Arjun and an engineer from Amit's team run its meetings together.

"Why two people?" asks Sandeep. "Arjun knows more than all of them."

"That's why," says Amit. "If he runs it alone, my people will sit at the back and say nothing."

This last detail matters. It tells people that the merge is not one team taking over the other.

> **Aha!** Communities of practice spread standards better than orders do. A standard from colleagues feels like **good craft** (doing your work well). A standard from architects feels like **following rules**. The best thing the EA team can do for a community is not to lead it. Give it time, a budget for a meetup every quarter, and a seat at Tier 3 decisions about its subject.

**Worked example:** the first quarter of the merged payments community (illustrative):

- six meetings, one every two weeks;
- people from six of the seven payment teams;
- one shared idempotency standard, used by five teams;
- one incident whose root cause was already in the guide. This became the topic of the next meeting.

The two old guild chat channels were closed, with a note pointing to the new one.

> **Boundary check:** a community has no authority, and it should not have any. It can suggest standards and look after a guide. If a standard must be required, it goes through the normal decision tiers and, where possible, becomes a guardrail.

**Edge cases and exceptions:**

- **One person takes over.** One strong voice can turn a community into a series of lectures. The fix is to take turns leading the meetings, as in Template 5.
- **The community is no longer useful.** If nothing useful comes out for two quarters, close it, as its charter (founding rules) says. A dead community harms the next one.

> **Mini-challenge:** Arjun is the strongest engineer. Why did you not let him lead alone, and instead ask him to run meetings with an engineer from Amit's team?

<details><summary>Answer</summary>

There are three reasons:

- It shows that the merge is not one team taking over the other.
- It gives Amit's team a real voice in the shared standard.
- It makes Arjun practise listening and letting others speak. His reviews lacked this. It is goal 3 in his mentoring plan.

</details>

### Driving culture change across autonomous teams

**In plain English:** culture is "how we really do things here". You cannot order it to change. You change what is easy, what is rewarded and what people see their colleagues doing. Then behaviour follows.

**The everyday analogy:** getting a family to recycle. A lecture does not work. It works when you put the recycling bin next to the rubbish bin, label it and thank the person who empties it. A family can see the bins, but 22 teams cannot see each other. So you have to show good behaviour on purpose.

The tiered governance, the advice process, the writing culture and the merged community of practice all change **how people behave**. You cannot install them like software. The daily page on [introducing change to a team](#daily-introduce-change-team) uses [ADKAR](#daily-introduce-change-team/h-the-adkar-model).

This is Prosci's model of how one person changes: Awareness, Desire, Knowledge, Ability, Reinforcement. In a large company, the model is the same, but each step has to work across 22 teams that you do not manage:

| ADKAR step | The question each engineer asks | What you did at NexaCorp |
|---|---|---|
| **Awareness** (knowing why) | "Why are we changing?" | Showed the ARB data openly at the meeting of all engineers, including the embarrassing 11-day median |
| **Desire** (wanting it) | "What's in it for me?" | Showed squads that they would release the same day for Tier 1 decisions. Gave Divya's tech leads credit for helping design it |
| **Knowledge** (knowing how) | "How do I do it?" | One ADR template, a two-minute tier checklist, and three examples from real NexaCorp decisions |
| **Ability** (being able to) | "Can I actually do it under deadline pressure?" | Open help sessions twice a week for the first month. Arjun and other community members worked with teams on their first Tier 2 RFC |
| **Reinforcement** (keeping it going) | "Will it stick, or is this another initiative?" | Decision times published every month. A "best ADR of the month" mention at the meeting of all engineers. Tier rules checked again after one quarter |

Three things are different about culture change in a large company:

- **Find the early adopters (first users), not the average.** In each of the 22 teams, some engineers start quickly. Let others see them. Engineers copy colleagues, not architects.
- **Change the system, not the people.** The ARB was slow because of its design, not because its members wanted to block things. When many people behave the same way, the cause is in the system.
- **Expect the dip.** Every change makes things a little worse before it makes them better, while people learn. Tell senior leaders in advance, so they do not see the dip as failure.

> **Boundary check:** culture change is slow. Think in quarters, not sprints. And you cannot fake it. Suppose senior leaders keep rewarding the hero who goes around the process. Then every poster and help session is wasted, because people copy what is rewarded, not what is announced.

**Edge cases and exceptions:**

- **People see the dip as failure.** In month 11, Tier 2 decision time went up for a short time while teams learned the advice process. You had warned Vikram, so nobody said "the redesign isn't working".
- **One team refuses.** Do not force it. Let the team see the benefits in the teams near it, and come in its own time. If refusing creates a real risk, it is a Tier 3 or guardrail matter.

> **Mini-challenge:** Engineers say: "I get why, I'd like to, I've read the guide, but on deadline I just skip the ADR". Which ADKAR step is failing?

<details><summary>Answer</summary>

**Ability**. They know why, they want to and they know how. They cannot do it under pressure. The fix is to make it easier: a half-page Tier 1 template, or a pull request check that fills it in partly. Offer to work together on it. Do not explain it again.

</details>

> **Try this Monday:** choose one behaviour you want to change across teams. Write down who already does it well. Ask one of them to show their team's way at the next community of practice meeting. Do not present it yourself.

### Measuring your own impact

**In plain English:** you judge an architect by what the organisation does better, not by what the architect produces.

**The everyday analogy:** a cricket coach scores no runs. You judge the coach by whether the batters improve, and keep improving after the coach leaves. But a batting average is one clear number. An architect's influence is mixed with everyone else's work. So you need several indicators.

This is the uncomfortable question for every enterprise architect: **how do you know you are any good?** You do not ship features. You do not manage a team. If you measure yourself by documents written or meetings attended, you will move towards the ivory tower.

Measure **results in the organisation** instead. Use a mix of leading indicators (early signs) and lagging indicators (results that show later):

| Area | Indicator | NexaCorp month 9 → month 12 (illustrative) |
|---|---|---|
| **Decision quality and speed** | Median decision time by tier | 11 days (all) → 3 days (Tier 2), 6 days (Tier 3) |
| | Decisions reversed within six months | Counted from month 10. 2 so far |
| **Delivery** | DORA metrics (four standard delivery measures) for payments teams | Lead time (time from code to live) 19 → 11 days. Deployments every two weeks → every week |
| **Reliability** | Serious payment incidents per quarter | 6 → 3 |
| **Consistency** | Share of services on the paved road | 41% → 63% |
| | Databases and front-end frameworks in use | 30 and 5 → 24 and 3 (the plan from Chapter 5) |
| **Adoption** | Teams writing ADRs in the standard template | 9 → 19 of 22 |
| **People** | Engineers who led a Tier 2 or 3 decision | 6 → 17 |
| | People you mentored who moved into a bigger role | Arjun (in progress) and one tech lead |
| **Trust** | Divya and Sandeep, asked "is architecture helping you go faster?" | Asked every quarter, in a one-to-one, not a survey |

> **Aha!** The most important measure on that list is **engineers who led a Tier 2 or 3 decision**. If it goes up and decisions stay good, you are building an organisation that does not need you for every decision. That is the job.

> **Watch out!** Do not claim the DORA improvement as your own. The teams improved their own delivery. You changed some of the conditions. Report it as "the payments teams cut lead time from 19 to 11 days", and let Vikram decide what part you played. Taking the credit for team results is the fastest way to lose the influence that helped create them.

> **Boundary check:** when any measure here becomes a target, people can cheat it. Count ADRs, and you will get ADRs about tiny things. Count engineers who lead decisions, and you will get Tier 2 decisions that are approved without thought. Check each number together with a quality check, such as decisions reversed within six months.

**Edge cases and exceptions:**

- **Things that did not happen.** You never see the incident that a good decision prevented. Keep a short list of near misses and costs you avoided, with evidence.
- **Who caused it, in a busy year.** Lead time fell while three other programmes were running. Say "contributed to", and let others judge your share.

> **Mini-challenge:** A year from now, the number of engineers who lead Tier 2 or 3 decisions has gone up from 17 to 30. But decisions reversed within six months have gone up from 2 to 9. Is this good news or bad?

<details><summary>Answer</summary>

It is both, and you should look closer. More people making decisions is the goal. But many more reversals suggests that the advice process does not catch weak decisions, or that new leaders do not get enough help. Before you celebrate either number, look at which decisions were reversed and why.

</details>

## Boundaries, trade-offs and anti-patterns

Nobody sees influence work in your calendar. It looks like coffee.

**Think of it like this:** you can't pull a plant to make it grow. You can give it water and good soil.

> [!IMPORTANT]
> Stay honest when you work with people. Ask yourself if you would be happy for everyone to read your messages.

### When to use it

"You had eleven one-to-ones last week," says Vikram. "When do you do architecture?"

"That was the architecture," you say. "On Thursday, two teams will decide something without me."

Influence work takes time. One-to-ones, pre-wiring, mentoring and communities all take time from design work. The planned, step-by-step way in this chapter is worth it when one of these signs is true:

| Trigger | Threshold (rule of thumb) | What to invest in |
|---|---|---|
| **Team count** | More than about 8–10 teams, or more than one VP of engineering | Stakeholder mapping, pre-wiring, a tiered decision process |
| **Competing senior priorities** | The plans of two VPs depend on the same platform or team | A shared outcome, options and a named decider |
| **Complaints about governance** | Decisions take more than about a week, or releases wait for review | Tiered decisions, advice process, guardrails as code |
| **Shared knowledge** | The same type of mistake appears in three or more teams | A community of practice for that subject |
| **Key-person risk** | Only one person understands a critical area | Mentoring, written decisions, a second architect in that area |
| **Growth stage** | Hiring faster than about 30% a year, so the culture gets weaker | Writing culture and written principles, because passing things on by talk stops working |

### When NOT to use it

| Situation | Why it's wrong | Do this instead |
|---|---|---|
| A startup of 3–5 teams | Everyone talks every day. Formal stakeholder maps and tiers are extra work | Talk, decide, write a short ADR |
| A real crisis (an outage, a security breach) | Influence is too slow. Someone needs to give orders | The incident process, with clear authority. Use influence afterwards |
| A decision that the law or a regulator requires | There is nothing to negotiate | State the requirement and help teams meet it |
| Harmful behaviour (harassment, unsafe practice) | Influence and mentoring are the wrong tools | Take it to the manager and HR (the people department) |
| You do not have the knowledge | Influence without real knowledge is only charm | Find the person who has it, and support their voice |

> **Ivory tower alert:** The new governance can also become an ivory tower. Picture a 30-page "decision framework" with seven tiers and a RACI for each tier. A RACI is a chart of who does and approves what. The NexaCorp version fits on one page and takes two minutes to check. If teams need training to find their tier, the tiers are wrong.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **Influence as manipulation** | Different stories for different people. Secret pre-wiring | Pressure to win a decision | Same facts for everyone. Pre-wire to get ideas. Use the "everyone reads every message" test |
| **Addiction to agreement** | Nothing is decided until everyone agrees | Fear of conflict | A named decider, a deadline and disagree-and-commit |
| **Architect as referee** | You pick the winner between VPs | You are asked to "sort it out" | Shared outcome and options. The responsible senior leader decides |
| **Governance rot** (slow decay) | The "light" ARB slowly gets more members, meetings and checklists again | Every incident adds a check. Nothing removes one | A review date on every rule. Publish decision times |
| **Misuse of the advice process** | Teams "seek advice" by posting at 17:59 on Friday and deciding on Monday | They follow the words of the rule, not its purpose | A real period for replies. Named reviewers. Community habits |
| **Mentoring a copy of yourself** | The person you mentor learns to think exactly like you | You mentor by telling | Coach with questions. Let them learn from other architects |
| **Communities that only talk** | Monthly meetings, no results, fewer people each time | No clear subject or owner | A charter with expected results, a facilitator (meeting leader) and a check every quarter |
| **Hero architect** | Every decision still goes through you, "informally" | It feels quick and it makes you feel important | Count engineers who lead decisions. Refuse to decide things that teams can decide |
| **Keeping the credit** | Team results reported as the success of architecture | Wanting to prove your role is needed | Report results in the teams' names |

> **Watch out!** The hardest mistake to see is **becoming the bottleneck you removed**. After the redesign, teams in NexaCorp's payments area started to send you Tier 1 decisions "just to check". It felt like trust. It was a new queue. Answer the first few. Then start to reply: "This is Tier 1, so it's your call. Here's what I'd consider." Later, stop answering.

### How to choose

> **The rule:** sometimes you need people to act and you cannot order them. Then start from **their** interests, not your position. Make decisions faster by putting them in tiers by risk and reversibility, and send only one-way doors to a board. Grow people by giving them problems that can only be solved through others. If a method makes you more central, it is the wrong one. Choose the method that makes you less necessary.

## Templates and artefacts

These filled templates cover a people map, an influence plan, a mentoring plan, a review redesign and a community charter.

All templates are filled in with NexaCorp content and illustrative numbers. Copy them into your own code repository or wiki. The [template library](#ea-templates) collects these with the other documents from the course.

### Template 1: the stakeholder map

```markdown
# Stakeholder map: wave 2 sequencing (payments consolidation)
Owner: Principal / Enterprise Architect · Updated: month 9, week 2
Decision: the order of wave 2 (payouts vs settlement) and the instant payouts date
Decider: Vikram (CTO) · Decision date: Thursday, month 9 week 3

| Person            | Power | Interest | Stance       | Position                  | Interest beneath it                 | Fear                              | Last deposit                        | Next touchpoint            |
|-------------------|-------|----------|--------------|---------------------------|-------------------------------------|-----------------------------------|-------------------------------------|----------------------------|
| Vikram            | High  | High     | Neutral      | "Sort it out"             | Both VPs succeed; no forced choice  | Losing either VP's trust          | Monthly memo on tranche 1 results   | Mon: options preview       |
| Sandeep           | High  | High     | Sceptic      | Six-week feature freeze   | Fewer 3am pages; team credibility   | Engineers leaving                 | Backed his team to lead wave 2      | Tue: 30 min, his office    |
| Divya             | High  | High     | Sceptic      | Payouts by month 11       | Keep partner promise                | Looking unreliable to the partner | Paved road cut her squads' setup    | Tue: 30 min, then call     |
| Seema             | High  | Medium   | Supporter    | "Hit the tranche 2 gate"  | Return on £500K                     | A second budget ask               | Honest gate 1 report                | Fri: one-line update       |
| Rajesh            | High  | Low      | Unaware      | n/a                       | Partner relationship; no outages    | Hearing of conflict from partner  | n/a                                 | Via Vikram, after decision|
| Sanjay            | High  | Medium   | Supporter    | "No PCI shortcuts"        | Smaller PCI scope; safe cutover     | Card data exposed in cutover      | PCI scope analysis in month 6       | Wed: cutover plan review   |
| Ritu              | Med   | High     | Champion     | "Use the paved road"      | Platform adoption                   | Bespoke infra for payouts         | Reviewed her landing zone in a day  | Wed: platform needs        |
| Amit              | Low   | High     | Neutral      | "My team needs clarity"   | His team's role post-consolidation  | His team seen as "the loser"      | Co-facilitator slot in the CoP      | Thu: after the decision    |

## Coalition and risks
- Likely coalition for option C: Sanjay, Ritu, Seema (if gates hold).
- Biggest risk: Divya commits publicly but escalates privately to Rajesh.
  Mitigation: she makes the partner call herself; Vikram briefs Rajesh.
- Rule for this map: share only what each person would be comfortable seeing.
```

> **Watch out!** A stakeholder map contains honest notes about people's fears. Keep it private to yourself, never in a shared wiki. Write every line as if the person may read it one day. "Fears looking unreliable to the partner" is fair. "Difficult and political" is not.

### Template 2: the influence plan

```markdown
# Influence plan: tiered architecture governance (month 10)

## Outcome I want
Teams make 95% of architecture decisions without the ARB, with decision
latency under 3 working days, and no fall in decision quality.

## Why anyone else should want it
- Divya: releases stop waiting on governance (14 last quarter).
- Sandeep: his tech leads stop spending afternoons in ARB meetings.
- Sanjay: Tier 3 gets a CISO delegate and a pre-read, so stricter where it matters.
- Vikram: fewer escalations about "architecture bottlenecks".
- Teams: same-day releases for Tier 1 decisions.

## Sources of influence I'll use
| Source               | How                                                            |
|----------------------|----------------------------------------------------------------|
| Expertise / evidence | ARB data: 41 decisions, 11-day median, 5 materially improved  |
| Relationships        | Call Divya before replying to her email publicly              |
| Reciprocity          | Clear the pending queue on Monday, before asking for anything |
| Making others succeed| Divya's tech leads co-author the Tier 2 checklist, credited |
| Clarity              | One-page RFC; two-minute tier checklist                        |

## Likely objections and responses
| Objection                                   | From            | Response                                                        |
|---------------------------------------------|-----------------|-----------------------------------------------------------------|
| "You're removing controls"                  | ARB members     | Tier 3 is stricter; Tier 1 is covered by pipeline guardrails    |
| "Teams will make bad decisions"             | Senior architects | Advice is mandatory for Tier 2; we track decisions reversed    |
| "This is just another process"              | Tech leads      | It replaces the old one, and it's one page                      |
| "Why should my ARB seat go?"                | Two ARB members | Join the advice pool for your domain; Tier 3 stays at 5 seats   |

## Sequence
1. Mon: Divya (call) → Vikram (data + plan, Divya copied)
2. Tue: ARB members individually, before the RFC is public
3. Tue: RFC published to all tech leads, 1 week for comments
4. Week 2: tiers live · Week 4: first latency report · Quarter end: review

## How I'll know it worked
Median latency ≤3 days (Tier 2) and ≤7 days (Tier 3); releases blocked
on governance ≤1 a quarter; decisions reversed within 6 months not rising.
```

### Template 3: the mentoring plan for Arjun

```markdown
# Mentoring plan: Arjun, senior engineer → payments architect
Mentor: Principal / Enterprise Architect · Manager: Sandeep (agreed)
Duration: 6 months (month 11 to month 16) · Cadence: 45 min every 2 weeks,
Arjun sets the agenda · Review: with Sandeep at month 13 and month 16

## Where Arjun is today (his words and mine)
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
|                                         | an engineer from Amit's team; attendance holds or grows                 |
| 4. Executive translation                | Writes the gate 2 progress note to Seema (I review, he sends)           |
| 5. Grow someone else                    | Mentors one mid-level engineer from another team                        |

## Stretch assignments
- Month 11: rewrite 5 of his own past review comments as Conventional
  Comments; we discuss them together.
- Month 12: author the payments idempotency RFC (Tier 2). He must seek advice
  from all four consuming teams and respond to every comment.
- Month 13: shadow me in two Tier 3 ARB decisions; then present one himself.
- Month 14: write the gate 2 note for Seema in pounds and months.
- Month 15: run a "lessons from incidents" session for the community, with
  the engineer who stopped contributing as co-presenter (if they want to).

## How we'll work
- Coaching first (questions), mentoring when he lacks the experience (stories).
- Feedback with SBI, in private; praise in public, specifically.
- I'll open doors: introductions to Seema, Sanjay and Ritu.
- He can tell me when my feedback is wrong. I'll ask him to, every month.

## Risks
- He sees "be kinder" as "lower standards". Response: the standard stays;
  the method changes, so the standard spreads instead of depending on him.
- He's pulled back into firefighting. Sandeep protects 30% of his time.
```

> **Aha!** Goal 3 is the clever one. Arjun must run a community together with an engineer from the "other" payment team. This makes him practise listening, letting others speak and building agreement. His reviews lack these skills. And he cares about the result here.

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

> 🔗 **Deep dive:** automatic guardrails replaced some items on the ARB checklist. See [Chapter 7 · Governance as code](#ea-governance). For how to build them, see [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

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
payment code. Facilitators (rotate every 2 quarters): Arjun
(Commerce) and a senior engineer from Amit's team.
Sponsor: Sandeep. Architect liaison: Principal / Enterprise Architect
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

Influence is work between people. But your choice of tools decides if it can grow. The rule is simple: **put decisions, roadmaps (plans over time) and talks where the engineers already work**. Make the data about them visible without extra manual work.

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

Each tool fits a different kind of talk. The features below are general. Check the current docs for your licence and setup.

| Tool | Best for | NexaCorp use |
|---|---|---|
| **GitHub Discussions** | Technical talks next to the code: RFC discussions, questions and answers, Tier 2 advice | An "architecture-advice" category in the platform code repository. Each Tier 2 RFC gets its own discussion, and the ADR links to it |
| **Microsoft Teams** | Daily chat for a community. Meetings. Quick questions | A "Payments CoP" (community of practice) team with channels for incidents, standards and questions |
| **Viva Engage** (formerly Yammer) | Company-wide communities and news that reach people outside engineering | The community "Architecture at NexaCorp" for all of engineering, where decision times and "ADR of the month" are posted |
| **Wiki in Azure DevOps or GitHub** | Guides that last | The payments guide, looked after by the community, with versions controlled by pull requests |

> **Watch out!** A decision made in chat is a lost decision. In the Chapter 3 crisis, a debate about Cosmos DB or Azure SQL was opened three times, because the decision lived in a Teams chat. Use chat for the **talk**, and link to the ADR for the **decision**. A good community rule: "If it's decided, it's in an ADR. If it's not in an ADR, it's not decided."

### Shared roadmaps: Azure Boards and GitHub Projects

It was easier to get Sandeep and Divya to agree because both could see the **same** plan. Most engineering teams at NexaCorp use Azure Boards. A few product squads use GitHub Projects.

- **Azure Boards Delivery Plans** show the work of many teams on one timeline, with the dependencies (what waits for what) between them. The wave 2 plan showed the payouts merge (Sandeep's team) and the instant payouts feature (Divya's squad) as linked items. Both VPs could see the dependency that made option C work.
- **GitHub Projects** offers table, board and roadmap views, with your own fields such as iteration and target date. Divya's squads used a roadmap view with a "consolidation wave" field.
- With either tool, put the **shared outcome** at the top of the plan. For example: "instant payouts on the consolidated payouts service, pilot by month 12, no more than 3 serious incidents a quarter". Then you can link every item back to it.

> **Aha!** A shared roadmap helps with politics as much as with planning. When two VPs can see each other's dependencies, the talk changes from "your team is blocking mine" to "this item blocks both of us". Make dependencies visible **before** you need to negotiate about them.

### DORA metrics from Azure DevOps and GitHub

You used DORA's four key metrics to measure how delivery improved:

- deployment frequency (how often you release);
- change lead time (time from a code change to live);
- change fail rate (share of releases that cause problems);
- failed-deployment recovery time (time to fix a bad release).

"Nice, a league table!" says Sandeep. "Which team is last?"

"That's the one question this page must never answer," you say. "If it does, next month every team has beautiful numbers and the same problems."

Recent DORA reports also discuss rework rate. Check dora.dev for the current set.

- **Azure DevOps:** pipeline runs and environment deployments give deployment frequency. Work-item and commit data give lead time. Failed deployments and linked incident work items give a rough change fail rate and recovery time. Analytics views and OData (a standard data feed) send data to Power BI.
- **GitHub:** the deployments and Actions APIs give the deployment history. Pull request data gives part of the lead time. Issues labelled as incidents can be linked to deployments.
- As far as their usual dashboards go, neither platform shows all four DORA metrics in one built-in dashboard as standard. Teams usually build a Power BI report, or use a tool from the marketplace or an open-source tool. Check the current docs and marketplace before you build your own.

Two rules for an architect who uses DORA metrics:

1. **Use them to learn, never to rank teams.** The DORA research says clearly that these metrics describe a system. If you compare teams with them, people will cheat the numbers.
2. **Add your own governance metric next to them.** Decision time by tier, taken from ADR timestamps in the code repository, belongs on the same Power BI page. If governance slows delivery, people should see it next to the delivery numbers.

> 🔗 **Deep dive:** how are the four metrics defined and measured in a pipeline? See [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics). How do you measure what really matters when AI changes the work? See [Agentic SDLC · Ch 10 · Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters).

### EA repository tools

EA repository tools (catalogues of systems and owners) such as SAP LeanIX and Ardoq can help too. They mostly help by showing ownership: which team owns which application and capability, and which decisions apply to it.

Their exact features differ by product and edition, so check the current docs. The benefit for influence is real but indirect. When anyone can see who owns what, fewer disagreements need an architect to settle them.

See [Chapter 2](#ea-capabilities) for the capability map that these tools hold.

## War stories

Three stories: a board, a guide and an email that you didn't forward.

> [!TIP]
> Meet the people most likely to object first. Ask for their ideas, not their vote.

> **War story: the ARB that voted to abolish itself.** A financial services company had about 30 teams. Its architecture review board had a six-week queue, and people called it "the department of no". A new chief architect did not close it. She asked the board to look at its own last 50 decisions and mark the ones it had really changed. The answer was 7. The board voted to move to an advice process for everything except one-way doors, and to measure its own delay. A year later, the same board members were the most active advisers in the new process. When you attack an institution, people defend it. When you trust them to fix it, they reform it.

> **War story: the brilliant jerk who wasn't.** ("Jerk" means a rude person.) A principal engineer at a fast-growing company was famous for harsh reviews. He was close to losing his job. His mentor saw that every harsh comment was about the same few mistakes: concurrency, retries and idempotency. They agreed that he would write these up as a guide. He would link to it instead of repeating himself. Within two quarters, the guide was the most-read page in the engineering wiki. His reviews had become short and friendly ("see section 3 of the guide; happy to pair"). He was promoted to staff engineer. His anger in reviews had a cause. He had to repeat himself to an organisation that had no memory. Give a blunt (very direct) expert a way to reach many people, and the bluntness often goes away.

> **War story: Divya's second email.** Three months after the governance redesign at NexaCorp, Divya sent another email to Vikram, again with a copy to you. It said that the median time from idea to release in her squads had fallen by a third. It also said that "the architecture advice process is now one of the reasons we're fast, not the reason we're slow". You did not forward it to anyone. Vikram did, to the whole leadership team. Influence is when someone else tells your story.

## Interview corner

The first question is about two leaders who want opposite things from the platform.

**Q: Two VPs want opposite things from the platform, and the CTO asks you to sort it out. What do you do?**

A: I do not pick a winner.

- I meet each VP alone, to understand the interest and the fear under their position.
- Then I write a shared outcome that both could sign.
- I build at least three options and score them against it. Often one of them is an option that neither VP suggested.
- If both accept one option, I confirm it with the CTO and record it as an ADR.
- If not, I show the options to the CTO, who decides. I ask both VPs to disagree and commit, with an agreed review trigger.

There are more cases like this in the [Tier 3 interview bank](#ea-interview-tier3).

**Q: Teams complain that ADRs and the ARB are slowing releases. How would you redesign governance, starting on Monday morning?**

A: On Monday morning, I get the data: how many decisions, how long they waited, how many could be undone, and how many the ARB really changed. I call the person who complained and agree with what is true. Then I clear the waiting list that afternoon.

That week, I publish a tiered model as an RFC:

- decisions that can be undone and affect one team: the team decides, with only an ADR;
- decisions across teams: an advice process with a three-day limit;
- only decisions that cannot be undone, cost a lot or are regulated: a smaller ARB, every week, with reading material sent before.

Checklist items that come up again and again become pipeline and Azure Policy guardrails. I publish decision times every month. Governance gets stricter for the few decisions that matter and lighter for the rest. See the [Tier 1 interview bank](#ea-interview-tier1) for the basics of ADRs and governance.

**Q: How do you mentor a senior engineer who is technically brilliant but harms the team with blunt reviews?**

A: First, I give clear feedback in private, using situation, behaviour and impact. I ask what they want their reviews to achieve. Usually the goal is good and the method works against it.

Then I give them a clear method to use instead, such as Conventional Comments. After that, I give them challenging tasks that can only succeed through other people. Examples: an RFC that other teams must accept, or running a community of practice together with someone.

I measure success by whether the people they review grow, not only by whether the code is right.

**Q: How do you measure your impact as an enterprise architect when you don't ship features or manage anyone?**

A: By results in the organisation. I look at decision time by tier, DORA trends in the areas I worked on, incidents and use of the paved road. Most of all, I count the engineers who lead important decisions without me.

Every quarter, I also ask the VPs if architecture is helping them go faster. I do not count documents or meetings, and I report team results in the teams' names.

**Q: What's the difference between disagree-and-commit and simply following orders?**

A: Four conditions. First, the disagreement was really heard. Second, the decider and their reasons are clear. Third, there is a review trigger that gives a proper way to raise it again. Fourth, people can see the commitment, with no "management made us do it".

Without these, people only give in. They agree in public and resist in private. There is more in the [Tier 2 interview bank](#ea-interview-tier2).

## Check your understanding

1. Which source of influence is the strongest, and why?

<details><summary>Answer</summary>

**Making others successful.** When an architect's work makes people reach **their** goals more easily, those people defend the architect's decisions, even in meetings the architect is not in.

</details>

2. What's the difference between a position and an interest? Use wave 2.

<details><summary>Answer</summary>

A position is what someone asks for (Sandeep: a six-week freeze). An interest is why they ask (fewer alerts at 3am, keeping his engineers). Option C met the interests of both VPs, but gave neither of them their position.

</details>

3. The ARB took a median of 11 working days and changed 5 of 41 decisions. What do you change first on Monday?

<details><summary>Answer</summary>

Get the data, agree with the person who complained on what is true, and clear the waiting list the same day. Then put decisions in tiers by risk and reversibility, so that only one-way doors go to a smaller ARB that meets every week.

</details>

4. What four conditions make disagree-and-commit legitimate?

<details><summary>Answer</summary>

The disagreement was really heard, the decider and reasons are clear, there is a review trigger, and people can see the commitment. Without these, people are only giving in.

</details>

5. Your mentee is brilliant but discourages people. Which kind of stretch assignment helps most?

<details><summary>Answer</summary>

A task that can only succeed through other people, such as an RFC that other teams must accept, or running a community together with someone. Technical problems alone would only make the solver habit stronger.

</details>

## Key takeaways

- An enterprise architect has **responsibility without authority**. Influence comes from expertise, relationships, reciprocity, making others successful and clarity. The strongest of these is **making others successful**.
- Keep an **influence bank account**: make deposits before you need to make withdrawals.
- Map stakeholders by **power, interest, stance, the interest under the position, and fear**. The fears tell you which options will work.
- **Pre-wire** to get ideas, not votes. Start with the people most likely to object, and tell everyone what you heard.
- Politics is how people with different interests decide together. Use the **"everyone reads every message"** test to stay ethical.
- Help competing VPs agree with a **shared outcome** and options, and let the responsible senior leader decide. Never be the referee.
- **Disagree and commit** needs four conditions: disagreement heard, decider clear, a review trigger and visible commitment. It applies to you too.
- When people call governance a bottleneck, **find the cause with data**. Then **put decisions in tiers by risk and reversibility**: team decides, advice process, ARB only for one-way doors. Turn repeated checks into automatic guardrails and **publish decision times**.
- Grow architects by giving them problems that **can only be solved through other people**. Arjun moves from Solver to Architect through reviews that teach, an RFC that others accept and a community that he helps to run.
- **Writing culture** and **communities of practice** carry your thinking further than your own calendar can. Use ADKAR to plan culture change, and change the system instead of blaming people.
- Measure your impact by how many good decisions happen **without you**.

## Next steps

- [Interview bank · Tier 3, executive scenarios](#ea-interview-tier3)
- [The NexaCorp story and cross-link map](#ea-story)

## Sources

- Allan R. Cohen and David L. Bradford, *Influence Without Authority* (Wiley; 3rd edition 2017).
- Robert B. Cialdini, *Influence: The Psychology of Persuasion* (Harper Business; new and expanded edition 2021).
- Roger Fisher, William Ury and Bruce Patton, *Getting to Yes* (Penguin), on interests versus positions.
- Aubrey L. Mendelow, "Environmental Scanning: The Impact of the Stakeholder Concept" (1981), where the power–interest grid comes from.
- Andrew Harmel-Law, "Scaling the Practice of Architecture, Conversationally" (martinfowler.com, 2021), and *Facilitating Software Architecture* (O'Reilly, 2024), on the architecture advice process.
- Jeff Bezos, Amazon shareholder letters (especially 2015 on one-way and two-way door decisions, and 2016 on "disagree and commit"). Described only in general here.
- Will Larson, *Staff Engineer: Leadership beyond the management track* (2021), and staffeng.com, for the four archetypes.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Kim Scott, *Radical Candor* (St. Martin's Press, 2017), and the Center for Creative Leadership's Situation–Behavior–Impact model.
- Conventional Comments (conventionalcomments.org).
- Etienne Wenger, *Communities of Practice: Learning, Meaning, and Identity* (Cambridge University Press, 1998), and Jean Lave and Etienne Wenger, *Situated Learning* (1991).
- Henrik Kniberg and Anders Ivarsson, "Scaling Agile @ Spotify with Tribes, Squads, Chapters & Guilds" (2012). Read it knowing that Spotify engineers later said the model was more a hope than reality.
- Jeffrey M. Hiatt, *ADKAR: A Model for Change in Business, Government and our Community* (Prosci, 2006).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and DORA research at dora.dev.
- The Open Group, *The TOGAF Standard, 10th Edition* (2022), on architecture governance and stakeholder management.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io.
- Microsoft Learn: Azure Boards Delivery Plans, Azure DevOps Analytics and Power BI integration, Azure Policy, and the Cloud Adoption Framework (Govern and Organize methodologies).
- GitHub Docs: GitHub Discussions, GitHub Projects, and the deployments API.
- Microsoft Learn and Microsoft 365 documentation for Microsoft Teams and Viva Engage.
