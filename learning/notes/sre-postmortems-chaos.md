---
title: Chapter 9 · Blameless postmortems and chaos engineering
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay replaced a blame-heavy postmortem with a blameless review that finds contributing factors and systemic fixes, tracks action items with their own SLOs, and then proves its resilience on purpose with GameDays and Azure Chaos Studio experiments (latency injection, AKS pod kills through Chaos Mesh, and zone and region failover drills), each with a hypothesis, a steady state, a small blast radius and abort conditions.
---

## In short

An incident is the most expensive lesson your system will ever teach you. You have already paid for it in lost checkouts, angry merchants and a tired on-call engineer. A **postmortem** is how you collect the lesson. A **blameless** postmortem is how you make sure the lesson is true.

The core ideas of this chapter:

1. **Blame hides information.** If the people closest to an incident expect to be punished, they stop telling you what they saw, what they assumed and what nearly went wrong. Your next incident then arrives without warning. Blameless does not mean nobody is accountable. It means the question changes from "who did this?" to "what about our system made this the reasonable thing to do?"
2. **There is rarely one root cause.** Real outages need several conditions at once: a trigger, a missing guardrail, a slow detector and a confusing dashboard. The **5 Whys** method is useful for starting a conversation, but it follows one chain and tends to stop at a person. Look for **contributing factors** instead, and fix the ones you can fix cheaply and permanently.
3. **"Human error" is where the investigation starts, not where it ends.** Systemic fixes (guardrails, validation, canaries, safer defaults) beat procedural fixes (checklists, training, "be more careful") because they still work at three in the morning with a tired engineer.
4. **Action items need their own SLO.** A postmortem with action items that never close is a ritual, not a learning system. PulsePay tracks closure times and repeat incidents as hard numbers.
5. **Chaos engineering is the postmortem you run before the incident.** You state a hypothesis about **steady state**, inject a real-world fault (latency, a killed pod, a lost zone), keep the **blast radius** small, define **abort conditions** in advance, and watch your SLIs. **GameDays** turn this into a team exercise.
6. **Azure Chaos Studio** runs those faults on Azure resources. It is not retiring. Its newer "Workspaces and Scenarios" model is now generally available (Learn, November 2026), and classic experiments now get critical fixes only. Plan for that change, and check the current docs before you build on either model.

This chapter closes PulsePay's story. In month 8, a blame-heavy draft nearly undoes eight months of work. You'll rewrite it, publish the blackout postmortem PulsePay never wrote, and then go looking for the next outage on purpose.

> 🔗 **Deep dive:** the incident itself (roles, severities, the war room and status updates) is covered in [Chapter 8](#sre-incident-command). The Messaging track has a short introduction to [blameless postmortems](#messaging-operations/h-blameless-postmortems) and [failover drills](#messaging-operations/h-9-failover-drills) for brokers, and the Services track has a quick tour of [Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio). This chapter goes deeper on both.

## The 3:00 AM outage

### Month 8, Tuesday 03:07: the fix nobody reported

The most dangerous document PulsePay produces all year isn't a config file or a deployment script. It's a two-page draft in the shared drive with a tidy summary, a bold label that says **Root cause: human error**, and an engineer's name in its first sentence. Within a day of being shared it has cost PulsePay one incident record and one of its best config reviewers, and nobody has noticed yet.

It starts, as these things do, with a page in the night.

At 03:07 on a Tuesday in month 8, Anjali Wagh's phone buzzes. It's a real page, from the payouts burn-rate alert you and Sayali Jog built in month 3. Anjali is on call. She has had a calmer few months: the alert count is down from 400 a night to two or three a week, and when the phone goes off now, it usually matters.

The `payout-worker` has stopped draining the `payouts` queue. The queue depth chart climbs in a straight line. The worker pods are running, healthy by their probes, and doing nothing. Anjali reads the worker's logs and sees the Service Bus client reporting a lost link at 02:58, followed by silence. She restarts the deployment. The queue starts draining at 03:41. By 04:10 the backlog is gone.

Then she does something that, eight months earlier, would have been normal at PulsePay. She closes the page, writes "transient, restarted" in the alert's comment box, and goes back to bed. No incident record. No message to the payouts team. No ticket.

About 640 payouts missed the 15-minute target that night. The payouts SLO (99.5% completed within 15 minutes) took a visible bite out of its monthly budget.

### Month 8, Wednesday 10:00: the draft

The same week, Sharad Gharpure, PulsePay's CTO, is preparing for the board's risk committee. The committee wants every major incident of the year written up, with causes and actions, as part of an operational resilience review. There's an obvious gap. The **week-1 blackout**, the 45 minutes when checkouts failed across PulsePay's merchants and 15 engineers argued on a call, was never formally written up. At the time, everyone was too busy fixing what it had exposed.

Chandrakant Mahale, Head of Operations, volunteers his team to write it. They are thorough and quick. By Wednesday morning a draft is in the shared drive. Its summary reads:

> **Root cause:** human error. Backend engineer M. Bhagwat pushed an untested configuration change to production in the middle of the night without operations approval, cutting the acquirer connection limit and causing a checkout outage.
>
> **Actions:**
> 1. M. Bhagwat to complete configuration-management training.
> 2. All production configuration changes to require written approval from the Head of Operations.
> 3. No production changes outside business hours.
> 4. Engineers reminded to test changes properly before deploying.

Every fact in that summary is true. Mandar Bhagwat did change the connection limit. The change did reach production at 02:44. It did cause the outage. And the document is almost entirely useless, because it explains nothing about why a sensible engineer's one-line change, meant for a sandbox, could cut PulsePay's checkout capacity to about half of that night's demand across the UK and EU, and nothing in its action list would have stopped it.

Chandrakant isn't being cruel. He learnt operations in a company where every incident report ended with a name and a disciplinary note, and he believes that's what accountability looks like. He also wants a deploy freeze, as he has since week 1, and the draft gives him one.

### Wednesday 16:30: two quiet consequences

By the afternoon, the draft has been read by about 30 people. Two things happen that nobody connects at first.

Mandar sends Sayali a short message: "Can you take me off the approvers list for payments-svc config? I'd rather not be the name on the next one." He is one of the three people who understand the payments service's database layer best.

Sayali, looking at the payouts SLO dashboard for her weekly review, notices the overnight dip on Tuesday. She searches the incident log for it and finds nothing. She asks Anjali, who tells her the truth straight away: she restarted the worker, it worked, and after reading the draft that morning she didn't fancy her name in a document like that for a lost connection she couldn't explain.

That's the real month-8 crisis. Not an outage, but the first signs of a team learning to **hide things**. The near-miss on Tuesday was a lost Service Bus link that the worker never recovered from. If nobody investigates, it will come back, probably during peak hours.

```mermaid
timeline
  title Month 8, one week
  section Tuesday
    02.58 : Service Bus link lost, payout-worker stops draining
    03.07 : Payouts burn-rate page reaches Anjali
    03.41 : Anjali restarts the worker, queue drains
    04.10 : Backlog cleared, page closed as transient, no record
  section Wednesday
    10.00 : Blackout postmortem draft names Mandar as root cause
    16.30 : Mandar asks to leave the approvers list
    17.10 : Sayali finds an SLO dip with no incident record
  section Friday
    09.00 : Sharad asks two questions
```

### Friday 09:00: Sharad's two questions

Sharad has read the draft, heard about the restart and spoken to Mandar. He calls you, Sayali and Chandrakant into his office.

> **Sharad:** "I'm not taking this draft to the board. Not because it's wrong, but because it doesn't answer the only two questions they'll ask. One: will this happen again? Two: how would we know before our merchants do?"

He turns to Chandrakant.

> **Sharad:** "Chandrakant, I know you wrote what you thought I'd want. That's on me as much as you. We never told anyone what a good postmortem looks like."

Then to you.

> **Sharad:** "You have two weeks. I want the blackout written up properly, a template everyone uses, a way to know the actions actually get done, and a plan to find the next blackout before it finds us."

### What you write on the whiteboard

You walk back to the team area with Sayali and write four lines on the whiteboard:

1. **Rewrite the blackout postmortem.** Blameless, contributing factors, systemic actions. Mandar reviews it before anyone else sees it. (The story of the night itself is told in [Chapter 1](#sre-pillars) and [the PulsePay story](#sre-story).)
2. **Publish a template and a process.** When we write one, who reviews it, where it lives.
3. **Track the actions like an SLO.** Owners, due dates, closure rate, repeat incidents.
4. **Start chaos engineering.** One GameDay this month, Chaos Studio experiments after that. Begin with the payout-worker's lost link.

Chandrakant reads it and, to his credit, says: "Put my name next to item 2. If we're changing how this works, operations should own the process."

## How it works under the hood

### Why blame makes systems less safe

Think of your production system as a road network, and your engineers as the drivers who notice near-misses: the junction where people nearly crash every week, the sign that's hidden by a hedge. If every driver who reports a near-miss gets a fine, the reports stop. The junction doesn't get safer. It just gets quieter, until someone dies there.

Aviation learnt this decades ago. Pilots can report their own mistakes and near-misses to confidential reporting systems, and in many schemes an honest, timely report protects them from penalty for the mistake itself, though not from wilful or reckless acts. The result is a huge flow of information about how accidents almost happen, which is why so few of them actually do.

The mechanism in your organisation works the same way:

```mermaid
flowchart LR
  subgraph blame["The blame loop"]
    B1["Incident"] --> B2["Find who did it"]
    B2 --> B3["Punish or retrain<br/>the person"]
    B3 --> B4["People hide mistakes<br/>and near-misses"]
    B4 --> B5["Less information<br/>about real risks"]
    B5 --> B1
  end
  subgraph learn["The learning loop"]
    L1["Incident or near-miss"] --> L2["Ask how it made sense<br/>at the time"]
    L2 --> L3["Find contributing<br/>factors in the system"]
    L3 --> L4["Fix guardrails,<br/>defaults and signals"]
    L4 --> L5["People report early<br/>and in detail"]
    L5 --> L1
  end
```

Both loops are self-reinforcing. The blame loop gets darker every turn because each punishment teaches people to share less. The learning loop gets richer because each blameless review teaches people that sharing is safe and useful. Anjali's quiet restart is what the first turn of the blame loop looks like.

> **Aha!** Blame doesn't just feel bad. It **destroys data**. The draft about Mandar cost PulsePay the incident record for the payout-worker stall within 24 hours. That's a measurable loss of observability, caused by a document.

The safety researcher Sidney Dekker calls the two attitudes the **old view** and the **new view** of human error. In the old view, people are the weak link in an otherwise safe system, and the fix is to control them with rules and punishment. In the new view, people are what makes a complex system safe at all: they constantly adapt to gaps the designers left. Errors are symptoms of trouble deeper in the system, so they're where you start looking.

**In plain English:** if people get punished for being near a failure, they stop telling you about failures. The failures keep happening; you just stop hearing about them until a big one arrives.

Where the analogy breaks: a road junction doesn't change while you're not looking. Software does. PulsePay ships changes daily, so a near-miss nobody reported on Tuesday may be a different, worse failure by Friday. Hidden information goes stale faster in software than on roads.

**A worked example: what one document cost in a week.** Count what the blame-heavy draft removed from PulsePay's view, within days of being shared:

| Before the draft | After the draft | What was lost |
|---|---|---|
| Anjali would have opened an incident for the payout stall | "Transient, restarted" in a comment box | The only record of a recurring failure mode |
| Mandar approved `payments-svc` config changes | Asked to be removed from the approvers list | One of three people who understand the database layer, out of the review path |
| People volunteered "I changed something, could that be it?" | Nobody tested that yet, but the lesson was learnt | The sentence that ended the blackout at 03:27 |

None of those losses shows on a dashboard, which is what makes blame so expensive: its cost is information you never see.

> **Boundary check:** blameless isn't the same as uncritical. A blameless review can, and should, say plainly that a change was risky, a runbook was ignored or a decision was poor. What it doesn't do is stop there, or attach a penalty to the person. The test is whether the document would read the same if a different, equally competent engineer had been on shift.

> **Mini-challenge:** rewrite each sentence from the draft so it keeps the fact and drops the blame. (a) "M. Bhagwat pushed an untested configuration change." (b) "Engineers to be reminded to test changes properly." (c) "No production changes outside business hours."
>
> <details><summary>Answer</summary>
>
> (a) "A configuration change intended for the sandbox profile reached production, because profiles merged in an undocumented order and nothing showed the effective value per environment." (b) Replace the reminder with a mechanism: "CI validates configuration values per environment and renders the effective diff in every pull request." (c) Replace the time rule with blast-radius control: "Configuration ships through the canary pipeline with automatic rollback, at any hour." Each rewrite keeps the fact and moves the action to something that works on a bad night.
>
> </details>

### Psychological safety: the input to every postmortem

Amy Edmondson, who studies teams at Harvard, defines **psychological safety** as a shared belief that the team is safe for interpersonal risk-taking: you can admit a mistake, ask a "stupid" question or challenge a senior person without being humiliated or punished. Her early research found something surprising: the hospital teams that **reported more errors** were the better teams. They weren't making more mistakes. They were willing to talk about them.

Google's research into what makes its teams effective (Project Aristotle) reached a similar conclusion: psychological safety was the factor that mattered most.

The sociologist Ron Westrum gives you a useful way to place an organisation. He describes three cultures by the way information flows:

| Westrum type | How information flows | What happens to messengers | What happens after failure |
|---|---|---|---|
| **Pathological** (power-oriented) | Hoarded for advantage | "Shot" | Scapegoating |
| **Bureaucratic** (rule-oriented) | Flows through channels, slowly | Neglected | Justice, by the rules |
| **Generative** (performance-oriented) | Actively sought | Trained and thanked | Inquiry |

The DORA research programme (the State of DevOps reports) has repeatedly linked generative cultures to better software delivery and operational performance. PulsePay in week 1 was bureaucratic, drifting towards pathological under stress. The draft pulls it the wrong way.

```mermaid
quadrantChart
  title Where PulsePay's teams sit
  x-axis Low psychological safety --> High psychological safety
  y-axis Low accountability --> High accountability
  quadrant-1 Learning zone
  quadrant-2 Anxiety zone
  quadrant-3 Apathy zone
  quadrant-4 Comfort zone
  Week 1 ops call: [0.2, 0.35]
  Month 8 draft: [0.15, 0.7]
  Month 8 target: [0.8, 0.8]
  Pre-SRE payments team: [0.6, 0.3]
```

This is Edmondson's two-axis model. The draft sits in the **anxiety zone**: very high standards, very low safety. People work hard and hide problems. The **comfort zone** (safe but no standards) is no better; that's the team that writes "no actions needed" on every review. You want the **learning zone**, where it's safe to say "I pushed a config change at 02:44, could that be it?" **and** everyone expects the system to get better afterwards.

> **Watch out!** Blameless is not the same as consequence-free. Wilful sabotage, repeated deliberate bypassing of controls, or malicious acts are matters for management and HR, handled privately. The postmortem process deals with the 99.9% of cases where good people did reasonable things in a system that let them fail. Mixing the two destroys the process.

**In plain English:** psychological safety means people on the team can say "I got this wrong" or "I think you're wrong" without fearing what happens next. It's the condition under which bad news travels fast.

**The everyday analogy:** an operating theatre that uses a surgical safety checklist. Before the first cut, the most junior nurse is expected to speak if something looks wrong, and the consultant is expected to stop and listen. The checklist works not because of the paper, but because it makes speaking up the normal thing to do.

> **Boundary check:** psychological safety isn't comfort or politeness. A team where nobody challenges anything because everyone gets along is in Edmondson's comfort zone, not the learning zone. And it can't be declared: a CTO saying "we're blameless now" changes nothing until people see what happens to the first person who admits a mistake.

**Edge cases and exceptions:**

- **Safety is local.** One manager's team can be generative while the team next door is bureaucratic, inside the same company. Measure and fix it team by team, not with one company-wide survey score.
- **Senior people set the temperature.** Chandrakant's draft didn't come from malice; it came from a past employer's norms. When a senior leader models the old view, the fix is a private conversation and a better template, as Sharad did, not a public correction that teaches everyone a new person to fear.
- **Contractors and new joiners feel it least.** They have the least standing to speak up. PulsePay's facilitators ask them directly in reviews, so their observations aren't lost to politeness.

### The postmortem lifecycle

A postmortem is a small project with a clear life cycle. Here's PulsePay's, which you'll publish as part of the process Chandrakant now owns.

```mermaid
stateDiagram-v2
  [*] --> Triggered: incident meets criteria
  Triggered --> Drafting: owner assigned within 1 working day
  Drafting --> Review: draft within 5 working days
  Review --> Drafting: reviewers ask for more depth
  Review --> Published: approved by SRE lead and service owner
  Published --> Tracking: action items in the backlog
  Tracking --> Closed: all P0 and P1 actions done
  Tracking --> Escalated: action breaches its SLO
  Escalated --> Tracking: new owner or date agreed
  Closed --> [*]
```

The rules behind each state:

- **Triggered.** Clear criteria, so nobody has to decide whether an incident "deserves" one. At PulsePay: any SEV1 or SEV2; any incident that consumes more than 20% of a service's monthly error budget; any data loss or security exposure; any page where the on-call engineer had to improvise without a runbook; and **any near-miss someone thinks is interesting**. Anyone can trigger one.
- **Drafting.** One owner, usually someone close to the incident but **not** necessarily the person whose change triggered it. The owner gathers the timeline from chat logs, deployment history and telemetry, then interviews the people involved one by one.
- **Review.** A 45-minute meeting. The SRE lead or a trained facilitator runs it. The goal is to deepen understanding, not to approve a verdict.
- **Published.** Readable by the whole engineering organisation. Openness is the point.
- **Tracking.** Action items live in the normal backlog with priorities and due dates, and they're measured.

**In plain English:** a postmortem is a small project: someone owns it, it has deadlines, it's reviewed, it's published, and its actions are chased until they're done.

**The everyday analogy:** a hospital's morbidity and mortality meeting. A case is selected by clear criteria, one clinician prepares it, the department reviews it together, and changes to practice are tracked. Nobody gets to decide privately that their own case doesn't need discussing.

**A worked example: Anjali's near-miss through the lifecycle.** The payout-worker stall, once Sayali found it:

| State | When | What happened |
|---|---|---|
| Triggered | Wednesday 17:10 | Sayali triggers it: the dip spent a visible slice of the payouts budget, and it's a near-miss nobody understood |
| Drafting | Thursday | Anjali owns it, with the lightweight template, because she was closest and wants to |
| Review | Not needed | Lightweight path: Sayali reads it; nobody asks for a meeting |
| Published | Friday | PM-2026-031, readable by all of engineering |
| Tracking | Month 8 | One action: reproduce the stall at GameDay 1. It closed when the experiment reproduced it and the fix landed |

> **Boundary check:** the lifecycle costs time, and that cost grows with severity. A SEV1 postmortem takes days; a near-miss should take twenty minutes. If your process makes small reviews as heavy as big ones, people stop triggering small ones, and you lose the cheapest lessons.

**Edge cases and exceptions:**

- **Incidents that cross teams.** When three teams contributed, nobody owns it by default. PulsePay's rule: the SRE lead names one owner within a working day, usually from the team whose service users saw failing.
- **Security and fraud incidents.** These may involve legal privilege or law enforcement. The postmortem still happens, but with a restricted audience and legal's agreement on what's written down.
- **The owner leaves.** A postmortem whose owner moves team stalls in Drafting for ever. Ownership transfers explicitly, like any other work item.

### The 5 Whys, and where it breaks

The **5 Whys** comes from Toyota's production system. You state the problem and ask "why?" repeatedly until you reach something you can fix. It's simple, fast and much better than nothing. Here's Chandrakant's team's version for the blackout:

```mermaid
flowchart TB
  W0["Checkouts failed for 45 minutes"] --> W1["Why? payments-svc could not<br/>get acquirer connections"]
  W1 --> W2["Why? The limit was cut<br/>from 200 to 4 per pod"]
  W2 --> W3["Why? Mandar changed<br/>the config value"]
  W3 --> W4["Why? He was fixing a<br/>sandbox socket complaint"]
  W4 --> W5["Why? He did not check<br/>which profiles it reached"]
  W5 --> RC["Root cause: human error"]
```

Every step is true, and the chain still fails in four predictable ways:

1. **It follows one chain.** Real incidents branch. Why did a sandbox setting reach production? Why did it reach every pod at once? Why did PulsePay learn about it from a merchant, 17 minutes in? Why did the dashboards stay green? Why did it take 40 minutes to find the change? The 5 Whys picks one path and ignores the others.
2. **It stops at a person.** "Why did Mandar not check?" feels like an answer, so people stop. It isn't. The order in which configuration profiles merged was written down nowhere. Nothing showed which environments a change would reach. The change looked like a sandbox fix, because that's what it was meant to be.
3. **The answer depends on who's asking.** Ask five people and you'll get five chains. Chandrakant's team, primed by experience, walked towards a person.
4. **It's hindsight-biased.** Once you know the outcome, the "obvious" mistake seems obvious. Before the outage, the change was a one-line diff with a sensible description, answering a real complaint from the acquirer's sandbox team.

> **Interview tip:** If an interviewer asks about the 5 Whys, don't dismiss it. Say it's a good **conversation starter** and a poor **analysis method** for complex systems, then explain why, and describe what you use instead: a timeline, multiple "whys" at each branch, and contributing factors.

**The everyday analogy:** a child asking "why?" at bedtime. Each answer is true, the chain is endless, and where it stops depends on when the parent gets tired, not on where the truth is. Investigators stop at a person for the same reason: it feels like an answer, and everyone's tired.

> **Boundary check:** the 5 Whys works well for simple, linear failures in a single process, such as a machine that stopped because a fuse blew because a bearing overheated. It breaks down in distributed systems, where outages come from several conditions overlapping. Use it to start a conversation, never to finish an analysis.

> **Mini-challenge:** take the blackout and start the 5 Whys from a different symptom: "PulsePay learnt about the outage from a merchant". Where does that chain lead, and what does that tell you about the method?
>
> <details><summary>Answer</summary>
>
> Why? Nobody at PulsePay was alerted. Why? No alert measured checkout success. Why? Dashboards and alerts were built on CPU and memory. Why? Nobody owned user-facing reliability signals. Why? There was no SLO practice. That chain ends at an organisational gap, not at Mandar. Same incident, different starting symptom, completely different "root cause". That's the method's weakness: the answer depends on where you start, so you need every branch, not one.
>
> </details>

### Contributing factors, not a root cause

The safety researcher James Reason gave us the **Swiss cheese model**. Every defence in a system (code review, testing, canaries, alerting, dashboards, runbooks) is a slice of cheese with holes in it. Usually the holes don't line up, so a mistake that passes one slice is stopped by the next. An accident happens when, for a moment, the holes in every slice line up.

Richard Cook's short paper *How Complex Systems Fail* makes the same point more bluntly: complex systems run in a degraded mode all the time, catastrophe needs multiple failures, and post-accident attribution to a single "root cause" is fundamentally wrong.

So instead of one root cause, you look for **contributing factors**, grouped by type:

```mermaid
flowchart LR
  T["Trigger<br/>limit 200 to 4 per pod"] --> O["Week-1 blackout<br/>45 minutes"]
  subgraph change["Change safety"]
    C1["Config pushed by script<br/>no canary, no rollback"]
    C2["No range validation<br/>on connection limits"]
    C3["Undocumented profile<br/>merge order"]
  end
  subgraph detect["Detection"]
    D1["No checkout<br/>success-rate SLO alert"]
    D2["Dashboards showed<br/>CPU and memory only"]
  end
  subgraph diagnose["Diagnosis"]
    G1["Pool waits unmeasured,<br/>logs unstructured"]
    G2["Checkout dashboard blank<br/>from MerchantId series"]
    G3["No deployment marker<br/>for config pushes"]
  end
  C1 --> O
  C2 --> O
  C3 --> O
  D1 --> O
  D2 --> O
  G1 --> O
  G2 --> O
  G3 --> O
```

Now the picture is different. Mandar's change is the **trigger**, the thing that happened to set it off. The **conditions** that turned a trigger into a 45-minute blackout are eight separate holes in eight separate slices. Remove any one of the change-safety holes and the value never reaches every production pod at once. Remove the detection holes and the outage lasts minutes. Remove the diagnosis holes and someone finds the change in five minutes rather than 40.

A useful way to sort factors is to ask four questions of each one:

1. **Did it allow the trigger?** (No validation, no canary.)
2. **Did it widen the blast radius?** (Every pod at once, every merchant at once.)
3. **Did it delay detection?** (No SLO alert, vanity dashboards.)
4. **Did it delay recovery?** (Unstructured logs, no deployment marker, a 15-person call with no commander.)

> **Aha!** Listing contributing factors doesn't spread blame thinner. It shows that **no single person could have prevented this incident by being more careful**, and that several teams could each have prevented it with a modest change to the system. That's a much better position to act from.

**In plain English:** big failures need several things to go wrong at once. Find all of them, and you'll usually discover that some are cheap to fix and would have stopped the whole thing on their own.

Where the analogy breaks: the Swiss cheese model draws the slices as independent, with holes that line up by bad luck. In practice holes are often correlated. PulsePay's muted alert channel and its blank checkout dashboard weren't two coincidences: both came from nobody owning observability. When several factors share a cause, fix the shared cause.

> **Boundary check:** more factors isn't a better postmortem. A list of 30 factors with no priority looks thorough and produces nothing, because nobody can act on 30 things. Group them, mark the three or four that would have changed the outcome most, and give those the P0 actions.

**Edge cases and exceptions:**

- **Factors that blame a team.** "The payments team didn't add pool metrics" is blame with a bigger target. Write it as a condition: "no standard required pool metrics, and no template generated them."
- **Factors you can't fix.** "The flash sale ran at night" is true and useful context, but it isn't actionable. Keep it in the timeline or "where we got lucky", not in the factor list.
- **Absent defences count.** Half of the blackout's factors are things that didn't exist (validation, canary, SLO alert). Ask "what defence would we expect here, and why wasn't it there?" at every step of the timeline.

### "Human error" is where the investigation starts

Dekker's practical advice is to replace "why did he do that?" with **"how did it make sense to him at the time?"** This is the principle of **local rationality**: people do what seems reasonable given their goals, their knowledge and their attention at that moment. Your job is to reconstruct that moment.

**In plain English:** nobody comes to work planning to cause an outage. If a sensible person did something that turned out badly, the useful question is what made it look sensible, because that's what you can change.

When you interview Mandar for the rewrite, the story is very different from the draft:

- On the Wednesday of week 1, the acquirer's sandbox team complained that PulsePay's test environment opened too many sockets to them. It was a reasonable complaint, and fixing it was Mandar's job that day.
- `payments-svc` read its settings from a shared configuration file with several profiles (sandbox, staging, production) that were merged at start-up. He added `MaxConnectionsPerServer: 4` to the acquirer client settings, intending it for the sandbox profile.
- The order in which profiles merged had never been written down. In practice, his value applied to production as well. Before the change, each production pod could hold 200 connections to the acquirer. After it, four.
- Configuration changes didn't go through the deployment pipeline at all. A script pushed them, to all six `payments-svc` pods at once, with no canary, no automatic rollback and no deployment marker on any dashboard. Image changes and configuration changes looked completely different from the outside; only one of them left a trace.
- Nothing checked the value. No schema said what a sensible connection limit was for production, and nothing compared the new limit with the roughly 140 authorisations a second that a flash sale could bring at night.
- At 03:27, on the noisy 15-person incident call, Mandar read the chat history and said: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" That was the moment the incident turned.

A useful test for any "human error" finding is the **substitution test**: if you replaced this person with another competent engineer with the same knowledge, under the same conditions, could they have done the same thing? For Mandar, the answer is clearly yes. So the problem is in the conditions.

```mermaid
flowchart TB
  Q["A person's action is<br/>part of the story"] --> S{"Would another competent<br/>person, same context,<br/>plausibly do the same?"}
  S -->|"Yes"| SYS["System problem<br/>fix conditions, guardrails,<br/>defaults and signals"]
  S -->|"No"| K{"Was it a deliberate<br/>violation of a known,<br/>workable rule?"}
  K -->|"No"| SUP["Support problem<br/>training, pairing, tooling,<br/>workload and fatigue"]
  K -->|"Yes, with intent<br/>to harm"| HR["Management matter<br/>handled privately,<br/>outside the postmortem"]
  K -->|"Yes, rule was<br/>unworkable"| RULE["Rule problem<br/>fix the rule"]
```

This decision tree, adapted from the "just culture" algorithms used in healthcare and aviation, keeps the postmortem honest. Almost every engineering incident takes the left branch.

**The everyday analogy:** a hospital where two drugs come in near-identical boxes. A nurse picks the wrong one at 4 AM. You can retrain the nurse, and the next nurse will make the same mistake next month. Or you change the packaging, store the drugs apart and add a barcode scan, and the mistake becomes very hard to make for anyone.

> **Boundary check:** the substitution test assumes the person had the same knowledge and context as their peers. If someone was new, covering an unfamiliar service or working their fifth night of on-call in a row, the answer may be "a peer wouldn't have done it", and the factor is support: onboarding, pairing, rota design. That's still a system finding, not a personal one.

**Edge cases and exceptions:**

- **Fatigue is a contributing factor.** A decision made at 03:15 after five hours of sleep is a system condition. On-call design, handovers and escalation rules ([Chapter 8](#sre-incident-command)) are legitimate actions from a postmortem.
- **Normalised shortcuts.** If everyone pushes config with the script because the pipeline is slow, the "violation" is the team's normal practice. That's the "rule was unworkable" branch: fix the rule or the pipeline, don't single out whoever was using the shortcut on the bad night.
- **Hindsight in the timeline.** Write what people *knew and believed* at each timestamp, not what turned out to be true. "03:15: the team believes `checkout-api` is at fault" is a fact about the investigation, and an important one.

### Systemic fixes over "human error"

Once you have contributing factors, you need fixes. Not all fixes are equal. Occupational safety uses a **hierarchy of controls**, and it maps neatly onto software:

```mermaid
flowchart TB
  E1["1 · Eliminate<br/>remove the hazard entirely"] --> E2["2 · Engineer a guardrail<br/>make the unsafe action impossible or contained"]
  E2 --> E3["3 · Detect fast<br/>an SLO alert or automatic rollback"]
  E3 --> E4["4 · Procedure<br/>a checklist, an approval, a freeze"]
  E4 --> E5["5 · Training and awareness<br/>be more careful"]
```

The higher the fix, the more reliable it is, because it doesn't depend on someone remembering to do the right thing on a bad day. Here's how the draft's actions and your actions compare:

| Contributing factor | Draft's action | Level | Systemic action | Level |
|---|---|---|---|---|
| Connection limit cut to 4 with no check | Mandar to attend training | 5 | Schema validation per environment: the production acquirer limit must cover measured peak concurrency with headroom; CI fails otherwise | 2 |
| Config pushed by a script, no canary | Head of Ops approves every config change | 4 | Configuration ships through the same pipeline as code, with Mandar's SLO-gated canary (1%, then 10%, then all) and automatic rollback on burn | 2 and 3 |
| Undocumented profile merge order | (none) | | One file per environment, no implicit merging; a rendered "effective configuration" diff per environment on every pull request | 1 |
| 17 minutes before PulsePay knew | (none) | | Checkout success-rate burn-rate paging | 3 |
| 40 minutes to find the change | (none) | | Every deploy and config push writes a marker onto every service dashboard and into the incident channel | 3 |
| A change at 02:44 | No changes outside business hours | 4 | Keep shipping, with small changes and fast rollback; freezes only when the error budget is exhausted | 3 |

Notice two things. The systemic actions are more work up front. And none of them name Mandar, because none of them depend on him.

> **Watch out!** "Add an approval step" is the most popular procedural fix and often the worst. Approvers see a one-line diff with a sensible title and approve it, exactly as Mandar's reviewer did. You've added delay and a false sense of safety. If an approval is necessary, give the approver something to check that a machine can't: intent and risk, not syntax.

**In plain English:** the best fix makes the mistake impossible or harmless. The worst fix asks people to try harder. Everything else sits in between.

**The everyday analogy:** a bread slicer in a bakery. A sign saying "keep fingers clear" is training. A rule that only the head baker may use it is procedure. A guard that stops the blade when the lid lifts is engineering. The guard is the only one that works on the busy Saturday morning with a new apprentice.

> **Boundary check:** high-level controls cost more and can over-constrain. A guardrail that blocks legitimate work (a schema that rejects a valid but unusual production value) teaches people to bypass it. Every guardrail needs an owner and a documented, audited override, or it becomes the next unworkable rule.

> **Mini-challenge:** for Anjali's payout-worker stall, classify these proposed actions by level (eliminate, guardrail, detect, procedure, training): (a) "On-call to check the payouts queue after any Service Bus warning." (b) "The worker's health probe reports the processor's state, and the processor restarts itself on fatal errors." (c) "Alert when the queue has messages and nothing has completed for 5 minutes." (d) "A runbook page on Service Bus link errors."
>
> <details><summary>Answer</summary>
>
> (a) Procedure: it depends on someone remembering at 3 AM. (b) Guardrail: the failure now repairs itself, or the platform restarts the pod. (c) Detect: it doesn't prevent the stall, but it shortens it to minutes. (d) Training, at best procedure. PulsePay shipped (b) and (c), which is the healthy shape: a guardrail plus fast detection for when the guardrail isn't enough.
>
> </details>

### Action items that actually close

The most common way postmortems fail isn't blame. It's **follow-through**. Teams hold a good review, write good actions, and then the actions sit in the backlog behind feature work until the same incident happens again.

**In plain English:** an action item is a promise to change the system. Like any promise, it's worth only as much as the record of keeping it, so you measure how often promises are kept on time.

PulsePay's fix is to treat follow-through as a reliability target with its own SLO:

| Priority | Meaning | Due within | Follow-through SLO |
|---|---|---|---|
| **P0** | Prevents a likely repeat of this SEV1 or SEV2 | 14 days | 95% closed on time |
| **P1** | Reduces impact or detection time significantly | 30 days | 90% closed on time |
| **P2** | Useful improvement | 90 days | 75% closed on time, or explicitly dropped with a reason |

Three more measures keep it honest:

- **Repeat-incident rate:** the share of incidents whose contributing factors match an open action from an earlier postmortem. This is the number that shows the cost of not closing actions, and it's the one Sharad reads.
- **Action age:** the oldest open P0 and P1 items, by team.
- **Dropped actions:** actions can be dropped, but only with a written reason and the service owner's agreement. That's healthier than letting them rot.

Every action must have one owner (a person, not a team), a due date, a priority, a link to the postmortem, and a definition of done that someone else could verify. "Improve monitoring" isn't an action. "Add an alert on `payments-svc` acquirer connection wait time above 100 ms at p99 for 5 minutes, with a runbook link" is.

```mermaid
pie showData
  title Blackout actions by level of control
  "Eliminate" : 2
  "Engineer a guardrail" : 4
  "Detect faster" : 4
  "Procedure" : 1
  "Training" : 1
```

The pie above is the profile of the rewritten blackout postmortem's 12 actions. A healthy postmortem is heavy at the top of the hierarchy. If yours is mostly procedure and training, the review hasn't gone deep enough.

**The everyday analogy:** a GP's referral letter that never gets booked. The diagnosis was right and the plan was sound, and the patient is back six months later with the same problem, because nobody owned making the appointment happen.

**A worked example: one quarter's follow-through.** In months 7 to 9, PulsePay's postmortems produced 20 P0 actions, 30 P1 and 16 P2 (illustrative):

| Priority | Due in the quarter | Closed on time | On-time rate | Target | Verdict |
|---|---|---|---|---|---|
| P0 | 20 | 19 | 95% | 95% | Met, just |
| P1 | 30 | 25 | 83% | 90% | Breaching: five late |
| P2 | 16 | 10 closed, 3 dropped with reasons | 81% | 75% | Met |

The P1 breach is the useful line. Four of the five late P1s belong to one team that had three SEV2s that quarter, which says "overloaded", not "careless". Sharad's response is to move one feature off that team's roadmap, not to send a reminder.

> **Boundary check:** follow-through metrics can be gamed. Teams can split one hard action into five easy ones, close actions with a weak fix, or set generous due dates. Review a sample of closed actions each quarter and ask "would this have stopped the incident?", and watch the repeat-incident rate, which is much harder to game.

**Edge cases and exceptions:**

- **Actions that turn out to be wrong.** Halfway through, the team learns the planned fix won't work. Drop it with a written reason and add the real one; that's learning, not failure.
- **Actions owned by another company.** If the fix lives with the acquirer, the action is "get a committed date from the acquirer and track it", owned by a PulsePay person.

### Chaos engineering: the postmortem you run first

A postmortem learns from the failure you've had. **Chaos engineering** learns from failures you haven't had yet, by causing small, controlled versions of them on purpose.

The best analogy is a **vaccine**. You introduce a weakened form of the threat, in a controlled dose, so the body learns to respond before the real thing arrives. A fire drill is the same idea for people: you don't wait for a fire to learn that the east stairwell door is locked.

The discipline was popularised by Netflix around 2010, when it moved to the cloud and built Chaos Monkey to terminate production instances at random during working hours. The idea wasn't to break things for fun. Instances were going to fail anyway; Netflix wanted them to fail at 11:00 on a Tuesday, with engineers at their desks, rather than at 03:00 on a Sunday. The **Principles of Chaos Engineering** (principlesofchaos.org) later set out the method:

1. Build a hypothesis around **steady-state behaviour**: a measurable output that shows the system is working for users.
2. Vary **real-world events**: things that really happen, such as instance loss, latency, dependency failure and zone outages.
3. Run experiments **in production**, carefully, because only production has production's traffic, data and configuration.
4. **Automate** experiments to run continuously, because systems drift.
5. **Minimise the blast radius.**

The loop looks like this:

```mermaid
flowchart LR
  P1["Pick a risk<br/>from postmortems,<br/>dependency maps, FMEA"] --> P2["Define steady state<br/>SLIs and their<br/>normal range"]
  P2 --> P3["Write the hypothesis<br/>steady state holds<br/>when the fault happens"]
  P3 --> P4["Set blast radius<br/>and abort conditions"]
  P4 --> P5["Inject the fault"]
  P5 --> P6{"Steady state<br/>held?"}
  P6 -->|"Yes"| P7["Confidence gained<br/>widen scope or automate"]
  P6 -->|"No"| P8["Found a weakness<br/>stop, fix, treat like<br/>an incident review"]
  P7 --> P1
  P8 --> P1
```

> **Aha!** The most valuable chaos experiment is the one where **the hypothesis fails**. You've found a real weakness, at a time of your choosing, with everyone watching and a stop button in your hand. That's the cheapest outage you'll ever have.

**In plain English:** chaos engineering means breaking a small piece of your system on purpose, while you're watching and ready to stop, to check that it copes the way you believe it does.

Where the analogy breaks: a vaccine is always a weakened dose. A fault injected into production is the real thing at full strength for whatever it touches; only the *scope* is small. Kill a pod and that pod is really gone. The safety comes entirely from blast radius and abort conditions, not from the fault being gentle.

**A worked example: one experiment, start to finish.** The fraud-latency experiment from GameDay 1 (fault, timings and outcome from the GameDay results above; the baseline figures are illustrative):

1. **Steady state:** checkout success 99.95%, p99 about 420 ms, measured over the previous 30 minutes (illustrative).
2. **Hypothesis:** with `fraud-svc` 600 ms slower, checkout p99 stays under 800 ms, because the 300 ms timeout falls back to the rules-only score.
3. **Inject:** 11:15, 600 ms delay on every `fraud-svc` pod.
4. **Observe:** by 11:16, checkout p99 is 1.6 s. The timeout fires after 300 ms, but the retry policy tries three more times: 4 × 300 ms = 1.2 s spent on fraud alone.
5. **Abort:** Ninad stops the fault at the abort threshold, and you confirm steady state has returned before anyone moves on.
6. **Learn:** the "because" clause was wrong. The fix is a total time budget for the call, and a re-run proves it.

Twenty minutes, no merchant noticed, and a failure mode that would otherwise have turned the next real `fraud-svc` slowdown into a checkout incident.

> **Boundary check:** chaos engineering only finds failures you thought to inject. It won't find the bug nobody imagined, and a passing experiment proves resilience to *that* fault, at *that* scale, on *that* day's code. Systems drift, which is why the principles say automate and repeat.

**Edge cases and exceptions:**

- **Staging lies politely.** Staging has less traffic, smaller pools and warm caches, so a fault that passes there can fail in production. Use staging to catch the obvious, and production, carefully, for the truth.
- **Regulated systems.** A payments company may need its regulator's or its acquirer's comfort before production fault injection on payment paths. Agree the scope in writing, and start with faults that can't move money, such as latency on read paths.

### Steady state, hypothesis, blast radius and abort conditions

These four ideas are what separate chaos **engineering** from simply breaking things.

**In plain English:** before you break anything, write down what "working" looks like, what you expect to happen and why, how much you're allowed to break, and the exact moment you'll stop. Without those four, you're not experimenting; you're gambling.

**Steady state** is what "working" looks like from the user's side, expressed with the SLIs you defined in [Chapter 4](#sre-slos). Not CPU or memory, which were green throughout the week-1 blackout. For PulsePay's checkout:

- Checkout success rate at or above 99.9% (5-minute window).
- Checkout p99 latency under 800 ms.
- Payouts completed within 15 minutes at or above 99.5%.

**The hypothesis** is a falsifiable statement in a fixed form: *"When [fault] happens to [target], [steady-state SLIs] stay within [range], because [mechanism we believe protects us]."* The "because" clause is the important part: it names the resilience mechanism you're testing. For example:

> "When `fraud-svc` responds 600 ms slower than normal, checkout success stays at or above 99.9% and checkout p99 stays under 800 ms, **because** `checkout-api` calls `fraud-svc` with a 300 ms timeout and falls back to the rules-only fraud score."

If the hypothesis has no "because", you don't know what you're testing, and you won't learn much when it fails.

**Blast radius** is how much of the system, and how many users, the experiment can affect. You control it with:

- **Scope:** one pod, then one node, then one zone; one service, never the whole cluster at first.
- **Traffic:** synthetic traffic only, then a small percentage of real traffic (through a canary or a feature flag), then all of it.
- **Duration:** minutes, not hours.
- **Time:** working hours, with the owning team present, outside peak trading.
- **Environment:** staging first, production once staging passes.

**Abort conditions** are written **before** the experiment starts. They say exactly when you stop, and they're measurable, not "if it looks bad":

- Checkout success rate below 99.5% for 2 consecutive minutes.
- Checkout p99 above 2 s for 2 consecutive minutes.
- Any SEV2 or above declared anywhere in PulsePay.
- The experiment has consumed its error-budget allowance (see the maths later in this chapter).
- Anyone on the GameDay call says "abort". No justification needed.

**The everyday analogy:** a hospital drug trial. Before the first dose, the protocol says what "healthy" looks like (steady state), what the drug should do and why (hypothesis with mechanism), how many patients take part (blast radius), and exactly which side effects stop the trial at once (abort conditions). Nobody invents the stopping rule halfway through because a result looks worrying.

> **Boundary check:** abort conditions are only as fast as the signal behind them. A log search alert over Log Analytics waits for ingestion, which can take minutes, so a "2 consecutive minutes" rule may fire five or more minutes into the damage. For fast aborts, use metric alerts (managed Prometheus or platform metrics) and keep log queries for the slower, richer checks.

**Edge cases and exceptions:**

- **Too little traffic to see anything.** At 03:00, 200 checkouts a minute means one failure moves the success rate by 0.5%. An abort on "below 99.5% for 2 minutes" fires on noise. Run production experiments at times with enough traffic for the SLIs to be stable, or use counts ("more than 20 failures in 2 minutes") instead of ratios.
- **A real incident starts mid-experiment.** Abort at once, even if the incident looks unrelated, and tell the incident commander that an experiment was running. Untangling two overlapping causes later is far harder than re-running an experiment.
- **The hypothesis passes for the wrong reason.** Checkout held, but only because the cache happened to be warm and `fraud-svc` was barely called. Check that the fault actually reached the traffic (span attributes, error counts on the faulted dependency) before you claim a pass.

> **Mini-challenge:** what's wrong with this experiment card? "Hypothesis: when we kill a Redis node, checkout is fine. Abort if things look bad. Blast radius: production, all traffic, 60 minutes."
>
> <details><summary>Answer</summary>
>
> Almost everything. There's no measurable steady state ("fine" according to which SLI?), no "because" clause naming the mechanism under test (the fallback to SQL), an abort condition nobody can evaluate ("looks bad"), and the largest possible blast radius for the longest sensible time. A fixed version: "When one Redis node reboots, checkout success stays at or above 99.9% and p99 under 800 ms, because reads fall through to SQL with a 50 ms cache timeout. Abort if success is below 99.5% or p99 above 2 s for two minutes. Staging first, then 10% of production traffic, 10 minutes."
>
> </details>

```mermaid
quadrantChart
  title Choosing the next chaos experiment
  x-axis Small blast radius --> Large blast radius
  y-axis Low learning value --> High learning value
  quadrant-1 Do later, with more safety
  quadrant-2 Do first
  quadrant-3 Automate as a regression check
  quadrant-4 Do not do
  Kill one payments-svc pod: [0.15, 0.6]
  Fraud-svc latency 600 ms: [0.3, 0.85]
  Service Bus link drop: [0.35, 0.9]
  Zone 1 node pool down: [0.65, 0.8]
  Full region failover: [0.9, 0.95]
  Random CPU pressure: [0.4, 0.2]
  Delete prod database: [0.95, 0.1]
```

Start in the top-left: small blast radius, high learning value. The Service Bus link drop (Anjali's Tuesday night) goes near the top of the list.

### GameDays

A **GameDay** is a planned, team-wide chaos exercise. Think of it as a fire drill crossed with a training session. A GameDay tests three things at once:

1. **The system:** do timeouts, retries, failover and autoscaling work?
2. **The signals:** do the right alerts fire, do the dashboards show the cause, can you find it with KQL?
3. **The people:** does the on-call engineer find the runbook, does the incident commander take charge, does the status page get updated?

The third one is often the most valuable. Many GameDays are run with a "surprise" element: the fault is injected and the on-call engineer is paged without knowing which fault it is, while the organisers watch how the response unfolds.

PulsePay's first GameDay, run in month 8, looks like this:

```mermaid
gantt
  title GameDay 1, month 8, Thursday
  dateFormat HH:mm
  axisFormat %H:%M
  section Prepare
    Brief, roles, abort rules          :a1, 10:00, 30m
    Steady-state check                 :a2, after a1, 15m
  section Experiments
    Kill one payments-svc pod          :e1, 10:45, 15m
    Fraud-svc latency 600 ms           :e2, 11:15, 20m
    Payout-worker link drop            :e3, 11:50, 25m
  section Close
    Restore and verify steady state    :c1, 12:15, 15m
    Hot debrief                        :c2, 12:30, 30m
```

The roles mirror incident command, with two additions:

| Role | Who at GameDay 1 | Job |
|---|---|---|
| **GameDay lead** | Sayali Jog | Owns the plan, the timeline and the abort decision |
| **Fault operator** | Ninad Sapre | Starts and stops faults; nobody else touches Chaos Studio |
| **Observer and scribe** | You | Records what happened, what was surprising and every timestamp |
| **On-call responder** | Anjali Wagh | Responds as she would to a real page, using real runbooks |
| **Incident commander** | Chandrakant Mahale | Takes command if anything turns into a real incident |
| **Comms** | Ashwini Kher | Has the status-page draft ready, in case an abort is needed |

GameDay 1's results:

- **Pod kill:** steady state held. Good, and now automated as a weekly regression experiment.
- **Fraud-svc latency:** hypothesis **failed**. `checkout-api` had a 300 ms timeout on the HTTP client, but the retry policy wrapped it with three retries, so a slow `fraud-svc` turned into 1.2 s of waiting. Checkout p99 hit 1.6 s within a minute. Ninad stopped the fault at the abort threshold. Fix: a total time budget for the call, not a per-attempt timeout. The resilience patterns are covered in the Design Patterns track's [circuit breaker, bulkhead, timeout and retry chapter](#dp-resilience).
- **Payout-worker link drop:** hypothesis **failed**, and reproduced Anjali's Tuesday stall exactly. The worker's processor stopped after an unrecoverable link error and never restarted, while its liveness probe only checked that the HTTP server answered. Fix: the worker now reports processor health to its probe and restarts the processor on fatal errors, and a new SLI alert fires on "queue has messages and nothing completed for 5 minutes".

Anjali's quiet restart in month 8 became a published near-miss review, a reproduced fault and a fix. That's the whole system working.

**In plain English:** a GameDay is a rehearsal for a bad day: the team breaks something on purpose, at a planned time, and practises noticing, diagnosing and fixing it, with the stop button in plain sight.

> **Boundary check:** a GameDay tests the people who turn up. If the only engineer who understands `payout-worker` is in the room, the exercise proves nothing about the night she's on holiday. Rotate responders, and at least once let someone who doesn't know the service respond using only the runbook.

**Edge cases and exceptions:**

- **Surprise GameDays need consent.** Paging an on-call engineer with an unannounced fault can feel like a trick, which damages exactly the trust this chapter is about. Tell the team that surprise exercises will happen in a given week, and agree a code word that ends the exercise at once.
- **Mistaking the drill for the real thing, and back.** A merchant notices a slow checkout during a GameDay and calls support. Ashwini needs to know the GameDay window and the expected symptoms in advance, and support needs a script.
- **Results that aren't written down.** A hot debrief without a scribe evaporates by Monday. The scribe's notes become a lightweight postmortem, with actions tracked like any other.

### Azure Chaos Studio: how it works

**Azure Chaos Studio** is Azure's managed chaos engineering service. It injects faults into Azure resources, either by calling the resource's own control plane or through an agent on a virtual machine. Status, as of late 2026:

- It is **not retiring**.
- A newer model, **Workspaces and Scenarios**, is now **generally available** (Learn, November 2026). It's designed to group the resources you test and run ready-made scenarios such as a zone outage. Check the current docs for exactly what a workspace and a scenario contain.
- The **`az chaos` CLI** is in **preview**.
- **Experiments**, the original model (now "classic"), get **critical fixes only**.
- Earlier reports gave "late 2026" as the general availability target for the new model; Learn confirmed general availability in November 2026. Check the current docs for what each model supports.

The classic model, which most existing guidance and code uses, has these parts:

```mermaid
flowchart LR
  subgraph exp["Chaos experiment"]
    MI["Experiment identity<br/>managed identity"]
    SEL["Selectors<br/>which targets"]
    ST["Steps run in order<br/>branches run in parallel<br/>actions are faults or delays"]
  end
  subgraph tgt["Onboarded target"]
    T1["Target extension<br/>on the resource"]
    T2["Capabilities<br/>which faults are allowed"]
  end
  MI -->|"RBAC on the resource"| AKS["Azure Kubernetes Service"]
  ST --> T1
  T1 --> T2
  T2 -->|"service-direct"| AKS
  T2 -->|"service-direct"| COS["Azure Cosmos DB"]
  T2 -->|"agent-based"| VM["VM scale set<br/>with chaos agent"]
  ST -.->|"logs and events"| LA["Log Analytics"]
```

How the pieces fit:

- **Targets** are an allowlist. A resource can't be faulted until someone onboards it as a target (a `Microsoft.Chaos/targets` extension resource on it) and enables specific **capabilities** (for example "pod chaos" on an AKS cluster). This is the first safety control: no target, no fault.
- **Experiments** are Azure resources that describe what to do. They contain **selectors** (which targets), and **steps**, which run in sequence. Each step contains **branches**, which run in parallel, and each branch contains **actions**: a fault with a duration, or a delay.
- The experiment runs as its own **managed identity**, which needs Azure RBAC permissions on each target resource. This is the second safety control: the experiment can only touch what its identity is allowed to touch.
- Each run produces an execution record, and you can **cancel** a running experiment from the portal or the API at any time.

> **Watch out!** This list describes **Experiments (classic)**, the model PulsePay runs today. Learn now calls it the legacy model: no new features, critical fixes only. In the current **Workspaces** model there are no per-resource targets or capabilities. A Workspace discovers every supported resource inside its scope (a subscription, resource group or service group), so the allowlist moves to three places: the **scope**, the **Workspace identity's role assignments**, and **resource targeting** in each Scenario configuration. The Workspace also checks permissions before a run starts. Workspaces can't yet run the full classic fault library, dynamic targeting or scheduled runs, and in-cluster AKS pod faults go through the Chaos Studio extension for AKS, which is in preview (Learn, November 2026).

**In plain English:** Chaos Studio is a controlled way to break specific Azure resources. You first mark which resources may be broken and how, then write an experiment that says what to break, for how long, in what order, and it runs with its own limited permissions.

**The everyday analogy:** pyrotechnics at a theatre. The venue licenses which stages may have effects at all (targets) and which effects each may use (capabilities). The licensed technician (the experiment identity) can only fire what the licence allows. The cue sheet (steps, branches, actions) says what fires when, and the stage manager can stop the show at any moment (cancel).

> **Boundary check:** cancel isn't instant undo. A cancelled pod kill doesn't bring the pod back; Kubernetes does that, at its own pace. A cancelled zone shutdown leaves nodes to restart and pods to reschedule. Plan for recovery time after cancel, and include it in the blast-radius estimate.

**Edge cases and exceptions:**

- **Onboarding is a production change.** Adding a `Microsoft.Chaos/targets` resource to the production AKS cluster should go through the same review as any other change, because it's what makes the cluster faultable at all. In Workspaces, the equivalent changes are widening a Workspace's scope and granting its identity a new role; review those the same way.
- **Identity drift.** An experiment identity granted a broad role "just for this experiment" keeps it. Grant per target at the narrowest scope, and review the identity's role assignments as part of every quarterly chaos review.

### Service-direct vs agent-based faults

Chaos Studio has two kinds of fault, and the difference matters for where you can use them.

**In plain English:** some faults are applied from outside, by asking Azure to do something to a resource (shut it down, fail it over). Others need a small program running inside the machine to misbehave on command. Outside faults are simpler and safer; inside faults can do more.

**Service-direct faults** run against the Azure resource's control plane. No software is installed inside your workload. Examples (check the current fault library for exact names and versions):

- **AKS faults through Chaos Mesh:** pod kill, pod failure, network delay, packet loss, DNS errors, HTTP faults, CPU and memory stress, IO faults. Chaos Mesh is an open-source CNCF project that you install in the cluster with Helm; Chaos Studio creates Chaos Mesh custom resources for you.
- **Virtual machine scale set shutdown**, optionally filtered by availability zone: the standard way to simulate a zone outage for VMSS-backed workloads, including AKS node pools.
- **Azure Cosmos DB failover:** force a region failover on a multi-region account.
- **Network security group rule:** add a deny rule to simulate a network partition.
- **Key Vault deny access**, **Azure Cache for Redis reboot**, and **Service Bus** entity state changes (for example, disabling a queue).

**Agent-based faults** need the **Chaos Studio agent** installed on a Windows or Linux VM or scale set. The agent runs inside the guest OS and can inject faults the control plane can't, such as CPU pressure, memory pressure, network latency, packet loss, DNS failure, killing a process, stopping a service, or a disk IO stress.

```mermaid
sequenceDiagram
  autonumber
  participant Op as Fault operator
  participant CS as Chaos Studio
  participant ARM as Azure Resource Manager
  participant AKS as AKS with Chaos Mesh
  participant Agent as Chaos agent on a VM
  Op->>CS: Start experiment
  CS->>ARM: Check experiment identity has RBAC on targets
  Note over CS,AKS: Service-direct fault
  CS->>AKS: Create PodChaos resource through the cluster API
  AKS-->>CS: Pod killed, Chaos Mesh reports status
  Note over CS,Agent: Agent-based fault
  Agent->>CS: Poll for work using its managed identity
  CS-->>Agent: Inject 200 ms network latency for 10 minutes
  Agent-->>CS: Fault applied, heartbeat continues
  Op->>CS: Cancel
  CS->>AKS: Delete PodChaos resource
  CS-->>Agent: Stop fault on next poll
```

PulsePay runs almost entirely on AKS and Azure Container Apps, so most of its faults are service-direct through Chaos Mesh. A few legacy batch VMs use agent-based faults. Azure Container Apps doesn't have a Chaos Studio target type of its own at the time of writing (check the current docs); PulsePay tests its Container Apps workloads by faulting their dependencies instead (Service Bus, Redis, Cosmos DB, NSG rules) and with in-app fault injection behind feature flags.

> **Watch out!** Agent-based faults inside a VM are only as safe as the agent's ability to remove them. If you inject 100% packet loss on the network interface the agent uses to reach Chaos Studio, it may not hear the "stop" command until the fault's own duration expires. Always set a short duration on network faults, and exclude the agent's endpoints where the fault supports it.

> **Boundary check:** service-direct faults only exist where Azure exposes a control-plane action for them, so the fault library, not your imagination, sets the menu. Agent-based faults reach further but put software in the guest OS that must be patched, permitted and removed afterwards. Neither reaches inside a managed PaaS service; there you fault the edges, such as network rules and dependencies.

**The everyday analogy:** testing a building's fire response. Service-direct is the facilities team cutting power to one floor from the main switchboard: nothing installed on the floor, and they can only do what the switchboard allows. Agent-based is a person on the floor with a smoke machine: they can create effects the switchboard can't, but if the smoke gets into their own radio, they can't hear "stop".

> **Mini-challenge:** for each scenario, choose service-direct, agent-based or neither: (a) prove `payments-svc` survives losing a pod, (b) simulate CPU starvation on a legacy batch VM, (c) test what happens when Container Apps' `merchant-api` loses its Redis cache, (d) test the behaviour of a closed-source vendor appliance running as a VM.
>
> <details><summary>Answer</summary>
>
> (a) Service-direct: a Chaos Mesh pod kill through the AKS target. (b) Agent-based: CPU pressure needs the agent inside the guest. (c) Service-direct, but on the dependency: reboot the Redis target, because Container Apps has no target type of its own. (d) Agent-based only if the vendor allows the agent to be installed; often the honest answer is "fault its network from outside" with an NSG rule, which is service-direct on the network.
>
> </details>

### The PulsePay fault catalogue

Here's the starter catalogue you and Ninad build, ordered from safest to boldest:

| Fault | Tool | Real-world event it simulates | Hypothesis (short) |
|---|---|---|---|
| Kill one `payments-svc` pod | Chaos Mesh pod kill | Node failure, OOM kill, eviction | No checkout errors; the PDB and readiness probes keep capacity |
| 600 ms latency on `fraud-svc` | Chaos Mesh network delay | A slow dependency | Checkout falls back to the rules-only score inside 300 ms |
| DNS errors for `payments-svc` | Chaos Mesh DNS chaos | CoreDNS trouble | Cached connections continue; new connections retry with backoff |
| Service Bus link drop for `payout-worker` | NSG deny rule or Chaos Mesh network partition | Broker failover or network blip | Processor reconnects within 60 s; no payout breaches 15 minutes |
| Redis reboot | Service-direct Redis fault | Cache node restart | Checkout reads fall through to SQL; p99 stays under 800 ms |
| Zone 1 node pool down | VMSS shutdown filtered by zone | Availability zone outage | Pods reschedule to zones 2 and 3; success rate holds at 99.9% |
| Cosmos DB region failover | Service-direct Cosmos DB fault | Regional database outage | Merchant profile reads continue from the secondary region |
| Region failover drill | Runbook plus Front Door and SQL failover group | Regional outage | Checkout recovers in the secondary region within the RTO |

Zone and region failure deserve a word of their own. A **zone failure** experiment proves the claim "we're zone-redundant", which most teams make and few have tested. The mechanism (pods spreading across zones, PodDisruptionBudgets, readiness probes and graceful termination) is covered in the Kubernetes track's [pod lifecycle chapter](#k8s-pod-lifecycle), especially [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) and [the termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors). A **region failover drill** proves your disaster recovery plan, including the data layer and DNS. The maths of composite SLAs, RPO and RTO and the DR ladder are in the Azure track's [BCDR chapter](#az-bcdr), with its own [DR drills and runbooks](#az-bcdr/h-dr-drills-and-runbooks) section. This chapter covers the observability and safety side of running those drills.

> **Boundary check:** a catalogue ordered from safest to boldest is a plan, not a promise. Each row's "hypothesis" is a belief until the experiment has passed, and a row that passed six months ago may fail today after a library upgrade. Re-run the safe rows automatically, and the bold ones on a schedule tied to architecture changes.

### Safety controls

Chaos engineering earns trust slowly and can lose it in one afternoon. These are the controls that keep PulsePay's programme alive:

```mermaid
flowchart TB
  subgraph before["Before"]
    S1["Target allowlist<br/>only onboarded resources"]
    S2["Least-privilege<br/>experiment identity"]
    S3["Written hypothesis,<br/>abort rules and owner"]
    S4["Error budget check<br/>no chaos when budget is spent"]
  end
  subgraph during["During"]
    S5["Short fault durations"]
    S6["Automatic abort<br/>on SLO alert"]
    S7["Human stop button<br/>anyone can call abort"]
    S8["Experiment ID on<br/>dashboards and traces"]
  end
  subgraph after["After"]
    S9["Verify steady state<br/>restored"]
    S10["Debrief and actions<br/>like a postmortem"]
  end
  before --> during
  during --> after
```

**In plain English:** chaos experiments are only acceptable if everyone trusts that they can't get out of hand. The controls are what earn that trust: limits before, a stop button during, and a check that everything recovered after.

**The everyday analogy:** a controlled burn in a forest. Rangers choose a calm day, cut firebreaks first, keep water ready, and post someone whose only job is to call it off if the wind changes. Nobody judges the burn by how exciting it was.

Some details matter:

- **Automatic abort isn't built in.** At the time of writing, classic Chaos Studio experiments don't stop themselves when an Azure Monitor alert fires. Learn's Workspaces pages (November 2026) document cancelling a run, but no alert-triggered stop either, so check the current docs before you rely on one. PulsePay builds its own: the abort alert's action group calls a small Function that cancels the running experiment through the API. The code is later in this chapter.
- **Error budget gating.** If a service has spent its error budget for the month, no chaos experiments run against it in production. Experiments are allowed to spend a small slice of the budget; they're not allowed to spend the last of it.
- **Change freeze interaction.** No experiments during peak trading periods (Black Friday week, for a payments company) or during an active incident anywhere.
- **Separation of duties.** The experiment identity is created by the platform team, and onboarding a new production target needs a pull request approved by the service owner. Developers can't fault a service they don't own.
- **Annotations.** Every experiment run writes its ID and time window onto Grafana dashboards and into a custom table in `law-pulsepay-prod`, so nobody mistakes a GameDay for a real incident, and nobody later mistakes a real incident for a GameDay.

> **Try this yourself:** pick one claim your team makes about resilience ("we're zone-redundant", "we survive a Redis restart", "the queue consumer reconnects"). Write it as a hypothesis with a "because" clause, a steady-state SLI, a blast radius and two abort conditions. If you can't write the "because", you've found your first finding without running anything.

**Edge cases and exceptions:**

- **Controls that only exist on paper.** An abort Function whose managed identity lost its role after a refactor will fail silently on the day you need it. Test the full abort path every quarter, not just once.
- **Experiments in a shared cluster.** A node-level fault on a shared node pool affects every team's pods on those nodes, not only the target service. Use dedicated node pools for experiments, or restrict faults to pod and network scope.
- **Budget checks that read stale data.** The error-budget gate reads data that's minutes old. Re-check after any earlier experiment that day, rather than trusting the morning's reading.

## Boundaries, trade-offs and anti-patterns

### When to use it

**Blameless postmortems:**

- After every incident that meets your trigger criteria, including near-misses. Near-misses are cheaper lessons than outages.
- When the same kind of incident keeps happening. A thematic review across several postmortems often finds the factor no single review could.
- When a customer, regulator or board asks what happened. A good postmortem answers them better than a blame report because it explains **why it won't happen again**.

**Chaos engineering:**

- When you've made a resilience claim you haven't tested: zone redundancy, failover, retries, fallbacks.
- When a postmortem action says "we fixed X". An experiment that reproduces the original failure is the best proof of the fix.
- When your SLOs, alerts and runbooks are in place. Chaos without observability is just breaking things.
- When you're preparing for a peak (Black Friday) or a big architectural change (a new region).

### When NOT to use it

- **Chaos without steady-state signals.** If your dashboards show CPU and memory but not checkout success and p99, you can't tell whether an experiment hurt users. That was PulsePay in week 1, and it's the same mistake as a **vanity dashboard**: lots of green, no meaning. Fix observability first.
- **Chaos when the error budget is spent.** You'd be spending reliability you no longer have. Fix the known problems first.
- **Chaos on a system you know is fragile.** If you already know the payout-worker doesn't reconnect, fix it first, then run the experiment to prove the fix. Don't run an experiment just to watch a known failure.
- **Production chaos before staging chaos.** Start where a mistake is cheap.
- **Telemetry-heavy chaos.** Don't switch on 100% trace sampling or debug logs for every experiment "to be safe". You'll recreate the week-3 trace bill and the month-4 Log Analytics bill. Tag experiment traffic and use your normal sampling, plus a temporary sampling rule for the target service only if you need it.
- **High-cardinality experiment labels.** Don't add `experiment_run_id` as a Prometheus label on every metric. That's the `MerchantId` mistake again, with a new name. Use annotations and a separate small table instead.
- **Testing for 99.999%.** A service with a 99.9% SLO doesn't need region-failover experiments every week. Match chaos depth to the SLO. Chasing 99.999% resilience with chaos is the same overkill as chasing 99.999% availability.
- **Postmortem theatre.** A 12-page postmortem for a two-minute blip that hurt nobody wastes people's time and makes them dread the process. Use a lightweight template for small incidents.
- **Postmortems as performance reviews.** Never use postmortems, or the number of incidents someone was involved in, in performance reviews. The moment you do, the reports stop.

### Hard boundaries and costs

- **Chaos Studio coverage is not universal.** Not every Azure service has a target type. Check the fault library and the list of supported resource types before you design an experiment around a service.
- **Chaos Studio pricing** is based on target actions during experiment runs. No numbers here; check the pricing page.
- **The model is changing.** Classic experiments get critical fixes only, and Workspaces and Scenarios is now generally available. Keep experiment definitions in source control as data so you can move them, and avoid building deep automation on preview-only APIs such as the Chaos Studio extension for AKS.
- **Chaos Mesh is your software.** On AKS you install and upgrade Chaos Mesh yourself. It runs privileged components (its daemon needs host-level access to inject network and IO faults), so restrict which namespaces it may target and keep it patched.
- **Zone-down simulation is an approximation.** Shutting down VMSS instances in one zone simulates compute loss in that zone. It doesn't simulate loss of zonal storage, networking or the platform services in that zone. Real zone outages can be messier.
- **Region failover has real data consequences.** Forcing an Azure SQL failover group or Cosmos DB failover can lose recent writes if replication is asynchronous and you use a forced (not planned) failover. Use planned failovers for drills unless you're deliberately testing data-loss handling.
- **Postmortems cost time.** A thorough SEV1 review costs PulsePay roughly two to three person-days, end to end (illustrative). That's cheap compared with a repeat of the blackout. It's expensive if you do it for every alert.
- **Blameless has legal limits.** Regulated firms may be required to keep certain records, and some incidents (fraud, security breaches) involve legal privilege or law enforcement. Agree with legal how postmortems for those incidents are handled; the Security track's [secure SDLC and incident response chapter](#sec-devsecops) covers the security side.

## Templates, formulas and queries

### The PulsePay week-1 blackout postmortem, complete

This is the postmortem you and Sayali write in month 8, with Mandar as the first reviewer. It replaces the draft. It's long on purpose: it's the example every PulsePay team now copies. The night itself is told in [Chapter 1](#sre-pillars); here it's written up the way a postmortem should be. Merchant counts, payment volumes and failure counts are illustrative.

Before anyone else saw it, Mandar read it and asked for one change. He wanted his name in the timeline at 03:27, where he connected his change to the outage. "If we're doing this properly, I want people to see that saying it out loud helped."

---

#### PM-2026-001 · Checkout failures for 45 minutes after an acquirer connection limit change

| Field | Value |
|---|---|
| **Status** | Published, actions in tracking |
| **Severity** | SEV1 |
| **Incident window** | Week 1, Thursday, 02:47 to 03:32 UK time (45 minutes) |
| **Services affected** | `payments-svc` (cause), `checkout-api` (where shoppers saw failures) |
| **Services not affected** | `payout-worker`, `merchant-api` read paths, `notification-worker` |
| **Postmortem owner** | Sayali Jog (SRE lead) |
| **Contributors** | Mandar Bhagwat, Anjali Wagh, Ninad Sapre, Chandrakant Mahale, Ashwini Kher, the principal SRE |
| **Review meeting** | Month 8, Tuesday; facilitated by the principal SRE |
| **Written** | Month 8. The incident wasn't formally reviewed at the time; this document was reconstructed from chat logs, the configuration push script's log, support tickets and retained telemetry. Some timings are accurate to within a minute. |

**Summary**

At 02:44 on Thursday of week 1, a configuration change intended for the sandbox profile reduced `payments-svc`'s maximum connections to the card acquirer from 200 to 4 per pod in **production** as well, because configuration profiles merged in an undocumented order. The change was pushed by a script to all six pods at once, outside the deployment pipeline, with no canary and no deployment marker. A fashion merchant's flash sale and overnight EU traffic brought about 140 authorisations a second, but six pods with four connections each could carry about 69. Requests queued inside `payments-svc` until `checkout-api`'s 10-second timeout returned 504s to shoppers, and retries made the queue longer. CPU fell and memory stayed flat, so every dashboard stayed green. PulsePay learnt of the incident from a merchant's phone call 17 minutes after it started. Diagnosis took a further 23 minutes. Recovery was a rollback of the configuration change.

**Impact**

| Measure | Value (illustrative unless stated) |
|---|---|
| Duration | 45 minutes (02:47 to 03:32) |
| Shape | Roughly half of authorisations could be served; the rest waited and timed out, and shopper retries added load |
| Checkout attempts that failed | about 170,000, including retries |
| Merchants with at least one failed checkout | about 1,300, concentrated in the flash-sale merchant and EU merchants trading overnight |
| Payment volume that failed at first attempt | about £3.4m; an estimated 55% was retried successfully after recovery |
| Checkout availability SLO (99.9% per 30 days, 43.2-minute budget) | About **104%** of the month's budget, counting each of the 45 minutes as a bad minute (45 ÷ 43.2). Counted by requests it's far higher, about 170,000 failed attempts against a 30,000-failure budget (roughly 570%), but the conclusion is the same; [Chapter 4](#sre-slos) compares the two ways of counting |
| Merchant support contacts | about 300 in the following 24 hours |
| Status page | Not updated during the incident |
| Data loss | None. Failed authorisations were not completed; no money moved |
| Payouts | Not affected; `payout-worker` doesn't call the acquirer |

**Timeline** (UK time, week 1)

| Time | Event |
|---|---|
| Wed, daytime | The acquirer's sandbox team reports that PulsePay's test environment opens too many sockets to them. Mandar takes the task. |
| Wed, afternoon | Mandar adds `MaxConnectionsPerServer: 4` to the acquirer client section of `payments-svc`'s shared configuration file, intending it for the sandbox profile. A colleague reviews the one-line change. No check knows what a valid production value is, or which profiles the value will reach. |
| Thu 02:44 | The configuration push script rolls the change to all six production `payments-svc` pods at once. It runs outside the deployment pipeline: no canary, no automatic rollback, no deployment marker. |
| 02:47 | Demand is about 140 authorisations a second. Capacity is now about 69. Requests queue for a connection inside `payments-svc`. |
| 02:50 | `checkout-api` calls start hitting their 10-second timeout and return 504s. Shoppers retry. `payments-svc` CPU **drops** from 31% to 18%; memory stays at 41%. |
| 02:51 | Free-text log lines `Error calling acquirer: The operation was canceled.` reach about 500 a minute. No alert watches for them. |
| 02:52 | The alerts channel gets its usual overnight noise (about 400 alerts a night). Everyone muted it weeks ago. |
| 02:58 | The flash-sale merchant phones PulsePay support. |
| 03:04 | Support escalates to the on-call engineer, Anjali. **PulsePay aware: 17 minutes after impact began.** |
| 03:09 | Anjali opens a bridge call. |
| 03:15 | Fifteen engineers have joined. No incident commander is assigned. Infrastructure dashboards are green; the "Checkout health" dashboard shows "No data" (as it has for two weeks); the `checkout-api` trace stops at the `payments-svc` boundary. |
| 03:15 to 03:22 | The call debates whether the problem is `checkout-api`, `payments-svc` or the acquirer. The `payments-svc` team points out that CPU is at 18%. |
| 03:22 | `checkout-api` is restarted. Failures get worse for about two minutes while new pods warm up. |
| 03:27 | **Mandar joins, reads the chat history and says:** "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" **Cause identified: 40 minutes after impact began.** |
| 03:29 | The configuration change is rolled back with the push script. |
| 03:32 | Pods pick up the old value, the queue drains and checkout success recovers. **Impact ends: 45 minutes.** |

**Contributing factors**

We found no single root cause. These conditions, together, turned a reasonable one-line change into a 45-minute outage.

*Factors that allowed the trigger*

1. **Implicit profile merging.** Sandbox, staging and production settings lived in one shared file and merged at start-up in an order nobody had written down. A value meant for one profile could silently apply to all of them.
2. **No validation of configuration values.** Nothing knew that a production acquirer connection limit must cover peak concurrency (about 140 a second × 0.35 s ≈ 49 concurrent calls, spread over six pods, plus headroom). A limit of 4 was syntactically valid.
3. **Review couldn't see the risk.** The diff was one line, aimed at a real sandbox problem. Nothing in the review showed the effective value per environment. Any reviewer would have approved it.

*Factors that widened the blast radius*

4. **Configuration bypassed delivery controls.** Code went through a pipeline. Configuration went through a script that changed every pod at once, with no canary, no automatic rollback and no record visible to responders.
5. **Every checkout depends on `payments-svc` synchronously.** There was no degraded mode, so reduced `payments-svc` capacity became checkout failures for every merchant.

*Factors that delayed detection*

6. **No user-facing SLO alerting.** No alert measured checkout success. The alert channel's noise hid everything else, and was muted.
7. **Dashboards measured resources, not users or saturation.** CPU and memory stayed green. CPU actually **fell**, which looked like good news. Nothing measured the connection pool's utilisation or its wait queue.

*Factors that delayed diagnosis and recovery*

8. **Unstructured logs.** The acquirer errors were free text with no merchant, trace ID, pool name or wait time, mixed with every other service's logs.
9. **A metric cardinality problem blanked the key dashboard.** A well-intentioned `MerchantId` label, added two weeks earlier so the sales team could see a chart per merchant, had made the checkout dashboard's queries fail.
10. **Broken traces.** `payments-svc` used a different tracing SDK from `checkout-api`, so traces stopped at the boundary where the problem was.
11. **Changes weren't visible during the incident.** Responders had no view of recent deployments and configuration pushes across services.
12. **No incident command structure.** Fifteen people joined. Nobody was assigned to lead, to investigate `payments-svc` specifically, or to communicate. A plausible restart of the wrong service made things worse.
13. **No customer communications role.** The status page wasn't updated.

**What went well**

- Once the change was suspected, it was confirmed and rolled back within two minutes, and recovery followed within five.
- Mandar raised the possibility of his change in front of 15 people, on a stressful call in the middle of the night. That single contribution ended the incident. We want everyone to feel safe doing exactly this.
- Anjali opened a bridge within five minutes of being told, despite weeks of alert fatigue.
- No money moved incorrectly. Failed authorisations failed cleanly.

**Where we got lucky**

- The change landed at night. At the UK evening peak, demand is higher (illustratively about 1.6 times the flash-sale level), and the failure would have been worse and faster.
- The flash-sale merchant phoned. Without that call, nobody at PulsePay might have noticed until morning.
- Mandar was still awake and saw the bridge call. If he'd been asleep, diagnosis would probably have taken much longer.
- `payout-worker` doesn't call the acquirer, so payouts were unaffected. That separation was accidental, not designed.

**Action items**

| ID | Action | Level | Priority | Owner | Due | Status |
|---|---|---|---|---|---|---|
| A1 | One configuration file per environment, no implicit profile merging; CI renders the effective configuration per environment | Eliminate | P0 | Ninad Sapre | Done month 2 | Closed |
| A2 | Schema for `payments-svc` configuration with per-environment ranges (production acquirer limit at least 50 per pod); enforced in CI for every service | Guardrail | P0 | Mandar Bhagwat | Done month 2 | Closed |
| A3 | Pull requests show the effective configuration diff per environment, so reviewers see which environments change | Guardrail | P1 | Ninad Sapre | Done month 3 | Closed |
| A4 | Configuration ships through the deployment pipeline with the SLO-gated canary (1%, 10%, then all) and automatic rollback on burn; the push script is retired | Guardrail | P0 | Mandar Bhagwat | Done month 2 | Closed |
| A5 | Sandbox and production deploy in separate stages, with a soak between them | Eliminate | P1 | Ninad Sapre | Done month 3 | Closed |
| A6 | Checkout success-rate and p99 SLOs with multi-window burn-rate paging | Detect | P0 | Sayali Jog | Done month 3 | Closed |
| A7 | Structured logging and one OpenTelemetry setup across services, so traces cross `payments-svc` | Detect | P1 | Sayali Jog | Done month 3 | Closed |
| A8 | Cardinality budget per metric; CI rejects unbounded identifiers such as `MerchantId` as metric labels | Guardrail | P1 | Ninad Sapre | Done month 2 | Closed |
| A9 | Deployment and configuration markers on every service dashboard, and a "recent changes" panel in the incident channel | Detect | P1 | Ninad Sapre | Done month 4 | Closed |
| A10 | Utilisation and wait-time metrics, with alerts, for every connection pool (acquirer, SQL, HTTP clients) | Detect | P1 | Mandar Bhagwat | Month 9 | Open |
| A11 | Incident command roles, severity matrix and status-page duty (see [Chapter 8](#sre-incident-command)) | Procedure | P0 | Chandrakant Mahale | Done month 6 | Closed |
| A12 | Postmortem facilitator training for six engineers, including blameless interviewing | Training | P2 | Sayali Jog | Month 10 | Open |

Most of these actions were completed between month 1 and month 6, as part of the SRE programme, before this postmortem was written. They're recorded here so the link between incident and action is explicit.

**Lessons**

1. A change is only as safe as its **least** protected delivery path. Ours was configuration.
2. Waiting doesn't use CPU. If nothing measures saturation and what users experience, the first alert is a phone call from a merchant.
3. The person closest to the change is the most valuable person on the incident call. Make it safe for them to speak.

**Supporting queries:** see the KQL in this chapter's templates section, run against `law-pulsepay-prod` for the incident window.

---

That's the document Sharad takes to the board. The risk committee's chair asks one question: "What's the status of A10?" That's the right question.

```mermaid
timeline
  title Week 1 blackout, Thursday night
  section Change
    02.44 : Push script sends the limit to all six pods
  section Impact
    02.47 : Requests start queuing for acquirer connections
    02.50 : 504s reach shoppers, retries add load
    02.58 : Flash-sale merchant phones support
  section Diagnosis
    03.04 : Anjali is told
    03.09 : Bridge call opens, no commander
    03.22 : Wrong service restarted
    03.27 : Mandar connects his change
  section Recovery
    03.29 : Change rolled back
    03.32 : Checkout recovered
```

### The blank postmortem template

Copy this into your wiki. The headings are fixed so postmortems can be searched and compared; the guidance in italics is deleted as you write.

```markdown
# PM-YYYY-NNN · <one-line description of user impact, not cause>

| Field | Value |
|---|---|
| Status | Draft / In review / Published / Actions in tracking / Closed |
| Severity | SEV1 / SEV2 / SEV3 / Near-miss |
| Incident window | <start> to <end>, timezone, duration |
| Services affected (cause) | |
| Services affected (impact) | |
| Postmortem owner | <one person> |
| Contributors | <everyone interviewed> |
| Review meeting | <date, facilitator> |

## Summary
_Four to six sentences. What happened, the impact, how it was detected,
how it was resolved. No names as causes._

## Impact
| Measure | Value |
|---|---|
| Duration | |
| Users or merchants affected | |
| Requests or transactions failed | |
| Error budget consumed (% of period) | |
| Data loss | |
| Status page and customer comms | |

## Timeline
_Timestamps with timezone. Facts, not judgements. Include what people
believed at the time, not only what turned out to be true._

| Time | Event |
|---|---|

## Contributing factors
_No single root cause. Group factors by: allowed the trigger, widened
the blast radius, delayed detection, delayed diagnosis or recovery.
For every action by a person, describe the conditions that made it
reasonable at the time._

## What went well

## Where we got lucky
_Things that limited impact by chance, not design. Each one is a
future incident waiting to happen._

## Action items
| ID | Action | Level (eliminate, guardrail, detect, procedure, training) | Priority (P0, P1, P2) | Owner (a person) | Due | Status |
|---|---|---|---|---|---|---|

## Lessons
_Three at most. Written so another team can use them._

## Supporting data
_Links to dashboards, KQL queries, traces, chat logs and change records._
```

A **lightweight template** for SEV3 incidents and near-misses keeps the process cheap: summary, impact, timeline (short), contributing factors (bullets), actions. Twenty minutes to write, no review meeting unless someone asks for one. Anjali's payout-worker stall was written up with the lightweight template as PM-2026-031, near-miss, and it fed GameDay 1.

### Running the review meeting

The review meeting is where blameless culture is won or lost. Rules for the facilitator:

1. **Open with the prime directive.** Norm Kerth's retrospective "prime directive" works well: regardless of what we discover, we understand and truly believe that everyone did the best job they could, given what they knew at the time, their skills and abilities, the resources available, and the situation at hand.
2. **Ban counterfactuals about people.** "He should have tested it" becomes "what would have let anyone test this?". "She should have noticed" becomes "what would have made this noticeable?".
3. **Ask "how", not "why".** "Why did you do that?" sounds like an accusation. "How did you decide what to do next?" invites a story.
4. **Hunt for second stories.** The first story is "Mandar changed a value". The second story is how the shared file's merge order, a one-line review, the push script and the green dashboards combined.
5. **Protect the people closest to the incident.** Interview them privately first. Let them review the document before it's published.
6. **End with actions and owners**, prioritised with the hierarchy of controls.

**The everyday analogy:** an air-accident investigator interviewing a pilot. The investigator's job isn't to get a confession. It's to see the cockpit as the pilot saw it in that moment: which lights were on, what the checklist said, what the radio was saying. Every question that sounds like an accusation makes the picture less accurate.

> **Boundary check:** a facilitator can protect the room but not the organisation. If a manager later uses something said in the review against someone, no facilitation technique will rebuild that trust. The process needs an explicit, leadership-backed rule that review content is never used in performance or disciplinary decisions.

> **Interview tip:** If asked "how do you run a blameless postmortem?", describe a concrete facilitation technique (the prime directive, "how did it make sense at the time", the substitution test) and a concrete follow-through mechanism (action SLOs, repeat-incident rate). Most candidates only describe the document.

### Action-item follow-through: tracking and KQL

PulsePay's action items live in Azure Boards with a `postmortem` tag, a priority field and a due date. A small scheduled job exports them daily to a custom Log Analytics table, `PostmortemActions_CL`, through the Logs Ingestion API, so the same workbook that shows SLOs also shows follow-through. Column names below are PulsePay's own choices.

Follow-through SLO, by priority, for actions due in the last 90 days:

```kusto
PostmortemActions_CL
| where TimeGenerated > ago(1d)                       // latest daily snapshot
| summarize arg_max(TimeGenerated, *) by ActionId
| where DueDate between (ago(90d) .. now())
| extend ClosedOnTime = Status == "Closed" and ClosedDate <= DueDate
| summarize Due = count(), OnTime = countif(ClosedOnTime) by Priority
| extend OnTimePct = round(100.0 * OnTime / Due, 1)
| extend Target = case(Priority == "P0", 95.0, Priority == "P1", 90.0, 75.0)
| extend Breaching = OnTimePct < Target
| order by Priority asc
```

Oldest open P0 and P1 actions, by team, for the weekly review:

```kusto
PostmortemActions_CL
| where TimeGenerated > ago(1d)
| summarize arg_max(TimeGenerated, *) by ActionId
| where Status != "Closed" and Status != "Dropped" and Priority in ("P0", "P1")
| extend DaysOverdue = datetime_diff("day", now(), DueDate)
| where DaysOverdue > 0
| project ActionId, PostmortemId, Team, Owner, Priority, Title, DaysOverdue
| order by DaysOverdue desc
```

Repeat-incident rate: incidents whose tagged contributing factors match an open action from an earlier postmortem. PulsePay tags each contributing factor with a short code (`cfg-no-validation`, `no-slo-alert`, and so on) in a second table, `PostmortemFactors_CL`:

```kusto
let openFactors = PostmortemActions_CL
  | where TimeGenerated > ago(1d)
  | summarize arg_max(TimeGenerated, *) by ActionId
  | where Status != "Closed"
  | project FactorCode, OpenActionId = ActionId, OpenSince = CreatedDate;
PostmortemFactors_CL
| where IncidentStart > ago(180d)
| join kind=leftouter openFactors on FactorCode
| summarize IsRepeat = max(iff(isnotempty(OpenActionId) and IncidentStart > OpenSince, 1, 0)) by PostmortemId
| summarize Incidents = count(), Repeats = sum(IsRepeat)
| extend RepeatRatePct = round(100.0 * Repeats / Incidents, 1)
```

Use these with care. The goal is to make follow-through visible to leadership, not to rank teams. A team with many open actions may simply be the team with the most incidents to learn from.

### The chaos experiment card

Every experiment, from a GameDay exercise to an automated weekly run, starts as a one-page card in the repository next to the experiment definition:

```markdown
# CHX-NNN · <fault> on <target>

Owner:            <person>          Service owner sign-off: <person>
Environment:      staging / production
Linked postmortem or risk: PM-YYYY-NNN or risk register ID

## Steady state (SLIs and normal range)
- <SLI 1>: normal range <x to y>, source <query or dashboard link>
- <SLI 2>: ...

## Hypothesis
When <fault> happens to <target>, <SLIs> stay within <range>,
because <the resilience mechanism we believe protects us>.

## Method
- Fault: <Chaos Studio fault and parameters>
- Blast radius: <pods, nodes, zone, traffic percentage>
- Duration: <minutes>
- Window: <date, time, outside peak>

## Abort conditions (any one stops the experiment)
- <SLI> below <threshold> for <n> minutes
- Any SEV2 or above declared
- Error-budget allowance for this experiment spent
- Anyone calls abort

## Rollback
<how the fault is removed, how steady state is verified>

## Results
- Hypothesis held? yes / no
- Observations, surprises, timings
- Actions (same format and SLOs as postmortem actions)
```

### Error-budget maths for chaos

Chaos experiments in production can cost a little error budget. That's acceptable, as long as you decide the cost in advance.

The checkout SLO is 99.9% per 30 days:

- Total budget: 30 × 24 × 60 × 0.001 = **43.2 minutes** of full outage equivalent, or 0.1% of requests.
- PulsePay's policy: chaos experiments may consume at most **10%** of a service's monthly budget, so **4.32 minutes** equivalent for checkout. And none at all if more than 50% of the budget is already spent that month.

Turning that into an abort threshold for a 20-minute experiment that affects 10% of checkout traffic:

- Work in requests rather than minutes. PulsePay handles an illustrative 30 million checkout requests per 30 days, an average of about 11.6 a second. The 0.1% budget is **30,000 failed checkouts**. The chaos allowance (10%) is **3,000**.
- The experiment exposes 10% of traffic for 20 minutes at average traffic: 11.6 × 0.1 × 1,200 seconds ≈ **1,390 checkouts** at risk.
- Even if every exposed checkout failed, the experiment would spend 1,390 ÷ 30,000 ≈ **4.6%** of the monthly budget, under the 10% allowance. So this experiment fits, with room for one repeat.
- If you ran the same fault on 100% of traffic, it would risk about 13,900 failures, 46% of the month's budget. That's not a chaos experiment; that's an outage you scheduled.

The general formula:

```plaintext
budget_fraction_at_risk = (exposed_traffic_share × duration_seconds × request_rate)
                          ÷ (period_seconds × request_rate × (1 − SLO))
                        = (exposed_traffic_share × duration_seconds)
                          ÷ (period_seconds × (1 − SLO))
```

With 10% exposure, 1,200 seconds, a 30-day period (2,592,000 seconds) and a 99.9% SLO: (0.1 × 1,200) ÷ (2,592,000 × 0.001) = 120 ÷ 2,592 = **4.6%**. The request rate cancels out, which makes this a handy check to do in your head before a GameDay.

> **Boundary check:** the formula assumes average traffic and that the experiment's failures are the only ones in the window. Run it at the lunchtime peak, when traffic is several times the average, and the same 20 minutes exposes several times as many checkouts. Use the expected traffic for the actual time slot, and subtract whatever the month's incidents have already spent before deciding the experiment fits.

> **Mini-challenge:** `payout-worker` has a 99.5% SLO over 30 days. You want to run a 15-minute Service Bus link-drop experiment in production that affects 100% of payout processing. What fraction of the monthly payouts error budget is at risk if every payout in the window misses its target?
>
> <details><summary>Answer</summary>
>
> (1.0 × 900) ÷ (2,592,000 × 0.005) = 900 ÷ 12,960 ≈ **6.9%**. That fits inside a 10% allowance, but only just, and only if the budget isn't already half spent. In practice PulsePay runs this experiment on one of the three worker replicas first (about 2.3% at risk), because a payout missing its 15-minute target is a merchant-visible delay.
>
> </details>

### KQL for steady state and abort checks

Steady-state check before and during an experiment, checkout success rate and p99 per minute:

```kusto
AppRequests
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts"
| summarize
    Total = sum(ItemCount),
    Failed = sumif(ItemCount, Success == false),
    P99Ms = percentile(DurationMs, 99)
    by bin(TimeGenerated, 1m)
| extend SuccessPct = round(100.0 * (Total - Failed) / Total, 3)
| project TimeGenerated, SuccessPct, P99Ms, Total
| order by TimeGenerated asc
```

Abort rule as a log search alert (evaluated every minute over the last 2 minutes): fire if both minutes breach either threshold.

```kusto
AppRequests
| where TimeGenerated > ago(2m)
| where AppRoleName == "checkout-api" and Name == "POST /v1/checkouts"
| summarize
    Total = sum(ItemCount),
    Failed = sumif(ItemCount, Success == false),
    P99Ms = percentile(DurationMs, 99)
    by bin(TimeGenerated, 1m)
| extend SuccessPct = 100.0 * (Total - Failed) / Total
| where SuccessPct < 99.5 or P99Ms > 2000
| summarize BreachingMinutes = count()
| where BreachingMinutes >= 2
```

Compare experiment traffic with normal traffic. PulsePay tags requests that pass through a faulted dependency with a span attribute, `chaos.experiment_id`, which appears in `Properties` (a dynamic column) in `AppRequests`:

```kusto
AppRequests
| where TimeGenerated between (datetime(2026-08-20 11:15) .. datetime(2026-08-20 11:35))
| where AppRoleName == "checkout-api"
| extend Experiment = tostring(Properties["chaos.experiment_id"])
| extend Cohort = iff(isempty(Experiment), "control", "experiment")
| summarize
    Requests = sum(ItemCount),
    SuccessPct = round(100.0 * sumif(ItemCount, Success) / sum(ItemCount), 3),
    P50 = percentile(DurationMs, 50),
    P99 = percentile(DurationMs, 99)
    by Cohort
```

Experiment annotations from Chaos Studio itself: if you send the experiment resource's diagnostic logs to the workspace, its run events land in a resource-specific or `AzureDiagnostics` table. Table and column names vary by API version, so treat this as shape only and check the current docs:

```kusto
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.CHAOS"
| project TimeGenerated, Resource, OperationName, ResultType
| order by TimeGenerated desc
```

## Azure and code implementation

Everything below targets PulsePay's production cluster `aks-pulsepay-prod-uks` in UK South, with UK West as the disaster recovery region. Resource API versions and fault names change often in Chaos Studio, and the service is moving to a new model, so treat every Bicep and REST snippet here as **shape only — check the current docs** before you deploy it.

### 1. Install Chaos Mesh on AKS, limited to opted-in namespaces

Chaos Studio's AKS faults drive Chaos Mesh, which you install yourself. PulsePay turns on Chaos Mesh's namespace filter so it can only touch namespaces that carry an explicit annotation. That's a safety control you get for free.

```bash
helm repo add chaos-mesh https://charts.chaos-mesh.org
helm repo update

# Use a Chaos Mesh version that Chaos Studio supports (check the current docs).
helm upgrade --install chaos-mesh chaos-mesh/chaos-mesh \
  --namespace chaos-testing --create-namespace \
  --version "$CHAOS_MESH_VERSION" \
  --set chaosDaemon.runtime=containerd \
  --set chaosDaemon.socketPath=/run/containerd/containerd.sock \
  --set controllerManager.enableFilterNamespace=true

# Only these namespaces can ever be faulted.
kubectl annotate namespace payments chaos-mesh.org/inject=enabled
kubectl annotate namespace fraud    chaos-mesh.org/inject=enabled
kubectl annotate namespace payouts  chaos-mesh.org/inject=enabled
```

### 2. Bicep: onboard targets and capabilities

Onboarding is the allowlist. Here, the AKS cluster gets three Chaos Mesh capabilities, and the payments Cosmos DB account gets failover. Nothing else in the subscription can be faulted.

```bicep
// Shape only — check current API versions, target names and capability versions.
param location string = resourceGroup().location

resource aks 'Microsoft.ContainerService/managedClusters@2024-05-01' existing = {
  name: 'aks-pulsepay-prod-uks'
}

resource aksTarget 'Microsoft.Chaos/targets@2024-01-01' = {
  name: 'Microsoft-AzureKubernetesServiceChaosMesh'
  scope: aks
  properties: {}
}

resource podChaos 'Microsoft.Chaos/targets/capabilities@2024-01-01' = {
  parent: aksTarget
  name: 'PodChaos-2.1'
}

resource networkChaos 'Microsoft.Chaos/targets/capabilities@2024-01-01' = {
  parent: aksTarget
  name: 'NetworkChaos-2.1'
}

resource dnsChaos 'Microsoft.Chaos/targets/capabilities@2024-01-01' = {
  parent: aksTarget
  name: 'DNSChaos-2.1'
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' existing = {
  name: 'cosmos-pulsepay-merchants'
}

resource cosmosTarget 'Microsoft.Chaos/targets@2024-01-01' = {
  name: 'Microsoft-CosmosDB'
  scope: cosmos
  properties: {}
}

resource cosmosFailover 'Microsoft.Chaos/targets/capabilities@2024-01-01' = {
  parent: cosmosTarget
  name: 'Failover-1.0'
}

// One user-assigned identity for all experiments, granted only what each fault needs.
resource chaosId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-chaos-pulsepay-prod'
  location: location
}
```

The experiment identity then needs Azure RBAC on each target: for Chaos Mesh faults, a role that can create Chaos Mesh resources in the cluster (the docs name an AKS cluster admin role); for VM scale set shutdown, a VM contributor role on the scale set; for Cosmos DB failover, a Cosmos DB operator role on the account. Grant these at the narrowest scope and check the current docs for the exact roles.

### 3. Bicep: an experiment that kills one `payments-svc` pod

```bicep
// Shape only — check the current fault URN, version and parameters.
resource podKill 'Microsoft.Chaos/experiments@2024-01-01' = {
  name: 'chx-003-payments-pod-kill'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${chaosId.id}': {} }
  }
  properties: {
    selectors: [
      {
        type: 'List'
        id: 'aksProd'
        targets: [ { type: 'ChaosTarget', id: aksTarget.id } ]
      }
    ]
    steps: [
      {
        name: 'Kill one payments-svc pod'
        branches: [
          {
            name: 'only'
            actions: [
              {
                type: 'continuous'
                name: 'urn:csci:microsoft:azureKubernetesServiceChaosMesh:podChaos/2.1'
                selectorId: 'aksProd'
                duration: 'PT5M'
                parameters: [
                  {
                    key: 'jsonSpec'
                    value: string({
                      action: 'pod-kill'
                      mode: 'one'
                      selector: {
                        namespaces: [ 'payments' ]
                        labelSelectors: { app: 'payments-svc' }
                      }
                    })
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```

The `jsonSpec` is a Chaos Mesh spec. `mode: 'one'` picks one matching pod at random; `fixed` with a `value`, `fixed-percent` and `all` widen the blast radius step by step.

### 4. Latency injection: 600 ms on `fraud-svc`

The same experiment shape, with a network delay spec. This is the GameDay 1 experiment that found the retry-multiplied timeout.

```bicep
// Inside actions[] — shape only.
{
  type: 'continuous'
  name: 'urn:csci:microsoft:azureKubernetesServiceChaosMesh:networkChaos/2.1'
  selectorId: 'aksProd'
  duration: 'PT10M'
  parameters: [
    {
      key: 'jsonSpec'
      value: string({
        action: 'delay'
        mode: 'all'
        selector: {
          namespaces: [ 'fraud' ]
          labelSelectors: { app: 'fraud-svc' }
        }
        delay: { latency: '600ms', jitter: '50ms', correlation: '100' }
      })
    }
  ]
}
```

Two cautions. First, `mode: 'all'` on `fraud-svc` affects every caller of `fraud-svc`, not only checkout. That's the blast radius you're accepting. Second, a network delay on the pods also slows their outbound calls, including to their own database, which can make the fault more severe than "fraud-svc is slow". Read the Chaos Mesh docs for `direction` and `target` options if you need to narrow it.

### 5. Zone failure: shut down one zone of the AKS node pool

AKS node pools are VM scale sets in the cluster's node resource group. Chaos Studio's VMSS shutdown fault can filter instances by availability zone, which simulates losing compute in one zone.

```bicep
// Shape only. The target is the node pool's VMSS, onboarded with the Shutdown capability.
{
  type: 'continuous'
  name: 'urn:csci:microsoft:virtualMachineScaleSet:shutdown/2.0'
  selectorId: 'userPoolZone1'
  duration: 'PT15M'
  parameters: [ { key: 'abruptShutdown', value: 'true' } ]
}

// The selector, with a zone filter.
{
  type: 'List'
  id: 'userPoolZone1'
  targets: [ { type: 'ChaosTarget', id: userPoolVmssTarget.id } ]
  filter: { type: 'Simple', parameters: { zones: [ '1' ] } }
}
```

What you watch while it runs: checkout SLIs, pods moving to `Pending` and then rescheduling to zones 2 and 3, node count from the cluster autoscaler, and whether every service's PodDisruptionBudget and topology spread constraints behaved as designed. The [pod lifecycle chapter](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) explains why an abrupt shutdown skips the graceful termination path that drains and PDBs protect, which is exactly why you test it.

> **Watch out!** VMSS shutdown is compute only. Zone-redundant Azure SQL, Redis and Service Bus aren't touched by it. If you want to test the data tier's zone behaviour, you need its own faults or a planned failover, and you should read each service's zone-redundancy docs to know what a real zone loss does.

### 6. Region failover drill: a runbook, not a single fault

There's no single "fail the region" button. A region drill is a runbook of planned failovers, each observed with its own SLIs. PulsePay's month-10 drill moves checkout from UK South to UK West:

```bash
# 0. Pre-checks: error budget above 50%, no open SEV1 or SEV2, replication lag inside RPO.
#    Annotate dashboards with the drill ID first.

# 1. Database: planned (no data loss) failover of the payments failover group.
#    Run against the server that will become primary.
az sql failover-group set-primary \
  --name fog-pulsepay-payments \
  --resource-group rg-pulsepay-data-ukw \
  --server sql-pulsepay-ukw

# 2. Cosmos DB: make UK West the write region.
az cosmosdb failover-priority-change \
  --name cosmos-pulsepay-merchants \
  --resource-group rg-pulsepay-data-uks \
  --failover-policies "UK West=0" "UK South=1"

# 3. Traffic: disable the UK South origin in Front Door so all traffic goes to UK West.
az afd origin update \
  --resource-group rg-pulsepay-edge \
  --profile-name afd-pulsepay \
  --origin-group-name og-checkout \
  --origin-name checkout-uks \
  --enabled-state Disabled

# 4. Verify steady state in UK West for 30 minutes, then fail back in reverse order.
```

Service Bus needs its own plan: the classic geo-disaster recovery alias replicates **metadata only** (queues, topics, subscriptions), not messages, so in-flight payouts stay in the old namespace until it comes back. Newer geo-replication options replicate messages too; check their current status and trade-offs in the docs. The composite SLA maths and the DR ladder are in [the Azure BCDR chapter](#az-bcdr/h-the-dr-ladder-four-strategies-and-what-they-cost); the Messaging track has broker-specific [failover drills](#messaging-operations/h-9-failover-drills).

What you measure in a region drill, beyond "did it work":

| Measure | How | PulsePay target (illustrative) |
|---|---|---|
| Achieved RTO | First failed checkout to first sustained 99.9% minute in UK West | Under 30 minutes |
| Achieved RPO | Last committed transaction in UK South vs first in UK West, reconciled | Zero for planned failover |
| Telemetry continuity | Did traces, logs and alerts keep flowing from UK West into `law-pulsepay-prod`? | No gap over 2 minutes |
| Runbook accuracy | Steps that failed, were missing or needed a person who wasn't there | Zero surprises by the third drill |

Telemetry continuity is the one teams forget. If your only Log Analytics workspace, OTel Collector gateway or Grafana instance lives in the region you're failing away from, your first real region outage will also be an observability outage. The [Tier 3 interview bank](#sre-interview-tier3) works through that design question in depth.

**In plain English:** a region drill moves real production traffic to your second region on purpose, step by step, to prove that the disaster recovery plan works and to measure how long it really takes.

**The everyday analogy:** a hospital evacuating one ward to another building as an exercise. Moving the patients is the easy part to picture. The hard parts are the ones nobody rehearses: whether the records follow the patients, whether the phones still ring in the right place, and whether the people who know the procedure are on shift that day.

> **Mini-challenge:** in the month-10 drill, the first failed checkout is at 10:02 and the first sustained 99.9% minute in UK West is at 10:26. Log Analytics shows no data from UK West between 10:09 and 10:16. Did the drill pass?
>
> <details><summary>Answer</summary>
>
> Not fully. The achieved RTO is 24 minutes, inside the 30-minute target. But telemetry continuity failed: a 7-minute gap against a 2-minute target. Worse, the gap falls inside the recovery window, so the 24 minutes is itself less certain than it looks. Record the RTO as met, telemetry continuity as failed, and give the gap a P1 action. A drill that finds a gap is a successful drill.
>
> </details>

### 7. Start, watch and cancel an experiment

Experiments are started and cancelled through Azure Resource Manager. The `az chaos` CLI that wraps these calls is in **preview**, so PulsePay's pipelines call the REST API through `az rest`, which is stable and easy to audit:

```bash
EXP_ID=$(az resource show \
  --resource-group rg-pulsepay-chaos \
  --resource-type Microsoft.Chaos/experiments \
  --name chx-003-payments-pod-kill \
  --query id -o tsv)

# Start (shape only — check the current api-version).
az rest --method post \
  --url "https://management.azure.com${EXP_ID}/start?api-version=2024-01-01"

# Cancel.
az rest --method post \
  --url "https://management.azure.com${EXP_ID}/cancel?api-version=2024-01-01"

# List recent runs and their status.
az rest --method get \
  --url "https://management.azure.com${EXP_ID}/executions?api-version=2024-01-01"
```

If you try the preview CLI, run `az chaos --help` for the current command groups; names may change before it reaches general availability.

### 8. Automatic abort: alert, action group, Function, cancel

The abort query from the templates section runs as a log search alert every minute. Its action group calls an HTTP-triggered Function, which cancels whichever chaos experiments are running. The Function's managed identity has permission to cancel experiments in `rg-pulsepay-chaos` and nothing else.

```csharp
// Azure Functions, .NET isolated worker. Shape only — check the current api-version.
using System.Net.Http.Headers;
using System.Text.Json;
using Azure.Core;
using Azure.Identity;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;
using Microsoft.Extensions.Logging;

public sealed class ChaosAbort(IHttpClientFactory httpFactory, ILogger<ChaosAbort> log)
{
    private const string Api = "2024-01-01";
    private static readonly TokenCredential Credential =
        new ManagedIdentityCredential(Environment.GetEnvironmentVariable("CHAOS_ABORT_CLIENT_ID"));

    [Function("chaos-abort")]
    public async Task<HttpResponseData> Run(
        [HttpTrigger(AuthorizationLevel.Function, "post")] HttpRequestData req)
    {
        // Experiment resource IDs this Function may cancel, from configuration.
        var experiments = Environment.GetEnvironmentVariable("CHAOS_EXPERIMENT_IDS")!
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var token = await Credential.GetTokenAsync(
            new TokenRequestContext(["https://management.azure.com/.default"]), default);
        var http = httpFactory.CreateClient();
        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);

        foreach (var id in experiments)
        {
            // Cancel is safe to call even if the experiment isn't running.
            var resp = await http.PostAsync(
                $"https://management.azure.com{id}/cancel?api-version={Api}", content: null);
            log.LogWarning("Chaos abort requested for {ExperimentId}: {Status}", id, (int)resp.StatusCode);
        }

        var ok = req.CreateResponse(System.Net.HttpStatusCode.OK);
        await ok.WriteStringAsync(JsonSerializer.Serialize(new { cancelled = experiments.Length }));
        return ok;
    }
}
```

Test the abort path itself before you rely on it: run a harmless experiment, fire the alert manually, and confirm the cancel happens within two minutes. An abort that has never been tested is a hope, not a control.

```mermaid
sequenceDiagram
  autonumber
  participant CS as Chaos Studio
  participant App as checkout-api
  participant LA as law-pulsepay-prod
  participant Alert as Abort alert rule
  participant Fn as chaos-abort Function
  participant Op as GameDay lead
  CS->>App: Fault active on fraud-svc, latency 600 ms
  App->>LA: Requests with rising p99
  Alert->>LA: Run abort query every minute
  LA-->>Alert: Two breaching minutes
  Alert->>Fn: Action group webhook
  Fn->>CS: POST cancel for each experiment
  Alert->>Op: Page and Teams message, abort fired
  CS-->>App: Fault removed
  Op->>LA: Confirm steady state restored
```

### 9. Tag experiment traffic with OpenTelemetry

When an experiment affects only part of the traffic (for example, in-app fault injection behind a feature flag), tag the affected requests so you can compare cohorts. PulsePay puts the experiment ID in **baggage** at the point of injection, so it travels with the trace, and each service copies it onto its own spans.

**.NET** (Azure Monitor OpenTelemetry Distro, as PulsePay's services use today):

```csharp
using System.Diagnostics;
using Azure.Monitor.OpenTelemetry.AspNetCore;
using OpenTelemetry;

var builder = WebApplication.CreateBuilder(args);

// Existing services keep the Azure Monitor Distro; no change is required.
// New services may use the Microsoft OpenTelemetry Distro (package Microsoft.OpenTelemetry);
// its registration API differs, so check the current docs for the exact call.
builder.Services.AddOpenTelemetry().UseAzureMonitor();

var app = builder.Build();

// Copy the experiment ID from baggage onto every server span.
app.Use(async (ctx, next) =>
{
    var experimentId = Baggage.GetBaggage("chaos.experiment_id");
    if (!string.IsNullOrEmpty(experimentId))
        Activity.Current?.SetTag("chaos.experiment_id", experimentId);
    await next();
});
```

Where the fault is injected (in `checkout-api`, behind a flag):

```csharp
if (featureFlags.IsEnabled("chaos-fraud-latency", merchantId))
{
    Baggage.SetBaggage("chaos.experiment_id", "CHX-002");
    Activity.Current?.SetTag("chaos.experiment_id", "CHX-002");
    await Task.Delay(TimeSpan.FromMilliseconds(600), ct);
}
```

**Python** (`fraud-svc`):

```python
from azure.monitor.opentelemetry import configure_azure_monitor
from opentelemetry import baggage, trace

# Existing apps: the Azure Monitor Distro. New apps may use the
# microsoft-opentelemetry package instead; check the current docs for its setup call.
configure_azure_monitor()

def tag_experiment() -> None:
    experiment_id = baggage.get_baggage("chaos.experiment_id")
    if experiment_id:
        trace.get_current_span().set_attribute("chaos.experiment_id", str(experiment_id))
```

**Node.js** (`notification-worker`):

```javascript
const { useAzureMonitor } = require("@azure/monitor-opentelemetry");
const { propagation, context, trace } = require("@opentelemetry/api");

// New Node.js apps may use @microsoft/opentelemetry instead (Node 22 or later);
// check the current docs for its setup call.
useAzureMonitor();

function tagExperiment() {
  const bag = propagation.getBaggage(context.active());
  const entry = bag?.getEntry("chaos.experiment_id");
  if (entry) trace.getActiveSpan()?.setAttribute("chaos.experiment_id", entry.value);
}
```

Then make sure experiment traces survive sampling, **without** turning sampling up to 100%. PulsePay's OTel Collector gateway, owned by Ninad, keeps every trace that carries the attribute:

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 100000
    policies:
      - name: keep-chaos-experiments
        type: string_attribute
        string_attribute:
          key: chaos.experiment_id
          values: [".+"]
          enabled_regex_matching: true
      - name: keep-errors
        type: status_code
        status_code:
          status_codes: [ERROR]
      - name: keep-slow
        type: latency
        latency:
          threshold_ms: 800
      - name: baseline
        type: probabilistic
        probabilistic:
          sampling_percentage: 5
```

The `chaos.experiment_id` attribute is a span attribute with a handful of values, so it's safe. It must **not** become a Prometheus metric label with a per-run ID.

### 10. Annotate Grafana from a small runs table

Every experiment start and stop writes one row to a custom table, `ChaosRuns_CL`, through the Logs Ingestion API (the pipeline step that calls `start` also writes the row). In `amg-pulsepay`, each service dashboard has an annotation query against the Azure Monitor data source:

```kusto
ChaosRuns_CL
| where TimeGenerated between ($__timeFrom() .. $__timeTo())
| project TimeGenerated, EndTime, ExperimentId, Target, Summary
```

Now every SLI panel shows a shaded band during an experiment, and nobody opens an incident for a GameDay, or dismisses an incident as "probably the GameDay".

### Production checklist

**Postmortems**

- [ ] Written trigger criteria, including near-misses; anyone can trigger one.
- [ ] A full template and a lightweight template, in the wiki, with fixed headings.
- [ ] A named owner per postmortem, and drafts within 5 working days.
- [ ] Trained facilitators; the prime directive read at the start of every review.
- [ ] Contributing factors grouped by trigger, blast radius, detection and recovery; no "root cause: human error".
- [ ] Actions classified by the hierarchy of controls, each with one owner, a due date and a priority.
- [ ] Follow-through SLOs (P0 95% in 14 days, P1 90% in 30 days, P2 75% in 90 days) on a dashboard leadership sees.
- [ ] Repeat-incident rate measured monthly.
- [ ] Postmortems published to all of engineering; never used in performance reviews.
- [ ] The people closest to the incident review the document before it's published.

**Chaos engineering**

- [ ] Steady-state SLIs and dashboards exist for every service you experiment on.
- [ ] Chaos Mesh namespace filtering on; only opted-in namespaces can be faulted.
- [ ] Targets onboarded through IaC with service-owner approval; capabilities enabled one by one.
- [ ] A dedicated experiment identity with least-privilege roles per target.
- [ ] An experiment card with hypothesis, "because" clause, blast radius and abort conditions for every experiment.
- [ ] Automatic abort (alert, action group, cancel) tested end to end.
- [ ] Error-budget gate: no production chaos on a service with more than 50% of its monthly budget spent.
- [ ] Experiment annotations on dashboards and a `ChaosRuns_CL` record for every run.
- [ ] Zone failure tested at least quarterly; region failover drilled at least twice a year, including telemetry continuity.
- [ ] Experiment definitions in source control, so the move from classic experiments to Workspaces and Scenarios is a migration, not a rewrite.

## War stories

> **War story:** *The typo that wasn't the cause.* In 2017, a large cloud object-storage service in one US region went down for several hours. An engineer, following an established playbook, ran a command intended to remove a small number of servers and mistyped an input, removing far more. The provider's public summary didn't stop at the typo. It focused on the tool that allowed too much capacity to be removed too quickly, on subsystems that hadn't been fully restarted in years and took far longer to recover than expected, and on a status dashboard that itself depended on the failing service. The actions were tooling safeguards and faster recovery, not retraining one person. **Lesson:** the best public postmortems treat the human action as the start of the story. (Source: AWS, *Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region*, 2017.)

> **War story:** *Five backup methods, none of them working.* Also in 2017, a code-hosting company lost hours of production database data after an engineer, working late on a replication problem under heavy load, ran a delete command on the wrong server. The company live-streamed its recovery and published a detailed postmortem. The striking finding wasn't the command. It was that several backup and replication mechanisms had been silently failing or misconfigured, so the most recent usable copy was hours old. **Lesson:** "where we got lucky" and "what we thought was protecting us" are as important as the trigger, and recovery paths need their own tests: chaos experiments and restore drills. (Source: GitLab, *Postmortem of database outage of January 31*, 2017.)

> **War story:** *The latency fault that outlived its stop button.* A team ran an agent-based network latency fault on a set of VMs with a 60-minute duration "to be safe", and an exclusion list that didn't include the endpoint the chaos agent used to talk to the control plane. The fault slowed the agent's own polling so much that the cancel command took many minutes to arrive, and the team ended up restarting VMs by hand. **Lesson:** keep fault durations short (you can always run it again), exclude the agent's own traffic where the fault supports it, and test your abort path on a harmless experiment first.

## Interview corner

**Q1. What does "blameless" actually mean, and isn't it just avoiding accountability?**

Blameless means the review assumes people acted reasonably given what they knew, and looks for the conditions in the system that made a harmful action easy and a harmful outcome possible. It isn't the absence of accountability; it moves accountability to where it's useful. Teams are accountable for fixing the system, and action items have owners and due dates with their own SLO. The practical reason is information: if people expect punishment, they hide mistakes and near-misses, and you lose the data that prevents the next incident. Genuinely malicious or reckless acts are rare and handled privately by management, outside the postmortem.

**Q2. Your CEO reads a postmortem that says "root cause: human error". What do you tell them?**

That "human error" is where the investigation should start. I'd ask how the action made sense at the time, apply the substitution test (would another competent engineer have done the same in that situation?), and look for contributing factors: missing validation, a delivery path without a canary, slow detection, confusing dashboards. Then I'd rank fixes with the hierarchy of controls: eliminate the hazard or add an engineered guardrail first, detection second, procedure and training last. At PulsePay, a "human error" draft about a connection-limit change became twelve actions, and none of them depended on that engineer being more careful.

**Q3. Walk me through designing a chaos experiment for a payments API.**

Pick a real risk, ideally from a postmortem or a dependency map: say, the fraud service becoming slow. Define steady state in user terms: checkout success at 99.9% or above and p99 under 800 ms. Write a hypothesis with a "because": checkout holds because the fraud call has a 300 ms total budget and falls back to a rules-only score. Set the blast radius: staging first, then 10% of production traffic via a flag, for 20 minutes, outside peak. Check the error-budget cost: (0.1 × 1,200) ÷ (2,592,000 × 0.001) ≈ 4.6% of the month's budget. Write abort conditions: success below 99.5% or p99 above 2 s for two minutes, or anyone calls it. Automate the abort through an alert that cancels the experiment. Tag affected traffic so you can compare cohorts. If the hypothesis fails, stop, and treat it like an incident review with actions.

**Q4. Service-direct vs agent-based faults in Azure Chaos Studio: what's the difference, and which would you use on AKS?**

Service-direct faults act through the resource's control plane, with nothing installed in your workload: Cosmos DB failover, VM scale set shutdown (optionally by zone), NSG rules, and AKS faults that Chaos Studio drives through Chaos Mesh. Agent-based faults need the Chaos Studio agent installed in a VM's guest OS and can do things the control plane can't, like CPU pressure, process kills and in-guest network latency. On AKS I'd use the Chaos Mesh faults (pod kill, network delay, DNS chaos, stress), with Chaos Mesh's namespace filter on, plus VMSS shutdown filtered by zone to simulate a zone outage. I'd also mention the model is changing: Workspaces and Scenarios is now generally available, the `az chaos` CLI is in preview, and classic experiments get critical fixes only, so I keep definitions in source control and avoid deep dependence on preview APIs.

## Check your understanding

1. The draft's action list is "training, approvals, no night-time changes, reminders". Using the hierarchy of controls, what's wrong with it?

<details><summary>Answer</summary>

Every action sits at the bottom of the hierarchy (procedure and training), so none of them would have stopped the change reaching production. A healthy list leads with elimination and guardrails (one file per environment, schema validation, config through the canary pipeline) and adds detection (SLO paging, change markers).

</details>

2. Apply the substitution test to Mandar's change. What does the answer tell you?

<details><summary>Answer</summary>

Another competent engineer, with the same undocumented merge order and no per-environment diff, would very plausibly have done the same. So the problem is in the conditions, and the fixes belong there.

</details>

3. Why is "Root cause: human error" a poor finding even when the human action is real?

<details><summary>Answer</summary>

It stops the investigation at the first person, hides the contributing factors that turned one action into an outage, and teaches everyone to stop reporting. The action is the start of the story, not the end.

</details>

4. You want to run a 10-minute fault on 20% of checkout traffic, with a 99.9% SLO over 30 days. What share of the month's budget is at risk if every exposed request fails?

<details><summary>Answer</summary>

(0.2 × 600) ÷ (2,592,000 × 0.001) = 120 ÷ 2,592 ≈ 4.6%, the same as 10% for 20 minutes, because exposure × duration is what matters.

</details>

5. An abort rule is a Log Analytics query evaluated every minute. Why might it fire later than you expect, and what would you use for a fast abort?

<details><summary>Answer</summary>

Log ingestion can take minutes, so the query sees the damage late. Use metric alerts on managed Prometheus or platform metrics for fast aborts, and keep log queries for richer checks.

</details>

6. A Chaos Mesh network delay on `fraud-svc` with `mode: 'all'` makes checkout slower than the hypothesis predicted, even with the timeout fix in place. Name one reason the blast radius might be bigger than intended.

<details><summary>Answer</summary>

The delay applies to the pods' outbound traffic too, including `fraud-svc`'s own database calls, so the service gets slower than "600 ms added", and every caller of `fraud-svc`, not only checkout, is affected. Narrow it with Chaos Mesh's `direction` and `target` options.

</details>

## Key takeaways

1. **Blame destroys data.** A single blame-heavy document cost PulsePay an incident record within a day. Psychological safety is an observability requirement.
2. **Contributing factors, not a root cause.** Group them by what allowed the trigger, widened the blast radius, delayed detection and delayed recovery.
3. **"Human error" starts the investigation.** Ask how it made sense at the time, and apply the substitution test.
4. **Fix the system, high on the hierarchy.** Eliminate and guard before you detect; detect before you add procedure; train last.
5. **Follow-through has an SLO.** Owners, due dates, on-time closure by priority, and the repeat-incident rate.
6. **Chaos engineering is a controlled experiment.** Steady state in user terms, a hypothesis with a "because", a small blast radius, written abort conditions, and an error-budget allowance worked out in advance.
7. **GameDays test people and signals as well as systems.** Run them with roles, a scribe and a hot debrief.
8. **Azure Chaos Studio isn't retiring, but it is changing.** Workspaces and Scenarios is now generally available; classic experiments get critical fixes only. Keep experiments as code.
9. **Test zone and region failure for real,** including whether your telemetry survives the failover.
10. **The best postmortem ends with an experiment** that proves the fix.

## Sources

- Google, *Site Reliability Engineering* (O'Reilly, 2016), especially the chapters on postmortem culture and on managing incidents; and *The Site Reliability Workbook* (O'Reilly, 2018), the chapter on postmortem culture: https://sre.google/books/
- Google SRE Workbook, example postmortem and postmortem culture: https://sre.google/workbook/postmortem-culture/
- Principles of Chaos Engineering: https://principlesofchaos.org/
- Casey Rosenthal and Nora Jones, *Chaos Engineering: System Resiliency in Practice* (O'Reilly, 2020)
- Sidney Dekker, *The Field Guide to Understanding 'Human Error'* (3rd edition, CRC Press, 2014)
- Richard I. Cook, *How Complex Systems Fail* (1998): https://how.complexsystems.fail/
- James Reason, *Human Error* (Cambridge University Press, 1990), the Swiss cheese model
- Amy C. Edmondson, *The Fearless Organization* (Wiley, 2018)
- Ron Westrum, "A typology of organisational cultures", *BMJ Quality and Safety*, 2004
- DORA research programme and State of DevOps reports: https://dora.dev/
- Norman L. Kerth, *Project Retrospectives: A Handbook for Team Reviews* (Dorset House, 2001), the prime directive
- AWS, Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region (2017): https://aws.amazon.com/message/41926/
- GitLab, Postmortem of database outage of January 31 (2017): https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/
- Microsoft Learn, What is Azure Chaos Studio?: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-overview
- Microsoft Learn, Chaos Studio fault and action library: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-fault-library
- Microsoft Learn, Chaos Studio targets and capabilities, and permissions for experiments: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-targets-capabilities and https://learn.microsoft.com/azure/chaos-studio/chaos-studio-permissions-security
- Microsoft Learn, Create a chaos experiment that uses Chaos Mesh faults on AKS: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-tutorial-aks-portal
- Microsoft 365 and Azure message centre, Chaos Studio Workspaces and Scenarios preview (AZ567184) and `az chaos` CLI preview (AZ567225): https://mc.merill.net/message/AZ567184
- Chaos Mesh documentation: https://chaos-mesh.org/docs/
- OpenTelemetry Collector contrib, tail sampling processor: https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor
- Microsoft Learn, Enable Azure Monitor OpenTelemetry (Microsoft OpenTelemetry Distro and Azure Monitor Distro): https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable
- Microsoft Learn, Logs Ingestion API in Azure Monitor: https://learn.microsoft.com/azure/azure-monitor/logs/logs-ingestion-api-overview
- Microsoft Learn, Azure SQL auto-failover groups and Cosmos DB high availability: https://learn.microsoft.com/azure/azure-sql/database/failover-group-sql-db and https://learn.microsoft.com/azure/cosmos-db/high-availability
