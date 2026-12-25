---
title: Chapter 9 · Blameless postmortems and chaos engineering
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay replaced a postmortem that blamed a person with a blameless review that finds contributing factors and fixes to the system. It tracks action items with their own SLOs, and then tests resilience on purpose with GameDays and Azure Chaos Studio experiments (added delay, killed AKS pods through Chaos Mesh, and zone and region failover practice), each with a hypothesis, a steady state, a small blast radius and conditions for stopping.
---

Picture a document in which every sentence is true. It has a summary, a cause and four actions, and the same outage could still come back next week. After this chapter, you can write the review that would stop it. And you can plan a small failure of your own, by daylight, with a stop button in your hand.

## Learning objectives

After reading this page, you'll be able to:

- Explain why blame hides the facts
- Find contributing factors instead of one root cause
- Write action items that get finished
- Plan a chaos experiment with a hypothesis, a small blast radius and stop rules
- Run a GameDay with your team

## In short

An incident is the most expensive lesson your system will ever give you. You have already paid for it with lost checkouts, angry merchants and a tired on-call engineer. A **postmortem** (a written review after an incident) is how you collect the lesson.

A **blameless** postmortem (one that blames no person) is how you make sure the lesson is true.

The main ideas of this chapter:

1. **Blame hides information.** People closest to an incident may expect to be punished. Then they stop telling you what they saw, what they thought and what almost went wrong. The next incident comes with no warning.
   Blameless does not mean nobody is responsible. It means the question changes from "who did this?" to "what in our system made this look like a sensible thing to do?"
2. **There is rarely one root cause.** Real outages need several conditions at the same time. These are a trigger, a missing protection, a slow way of noticing and a confusing dashboard.
   The **5 Whys** method (ask "why?" five times) is good for starting a discussion. But it follows one line of causes, and often stops at a person. Look for **contributing factors** (all the things that helped cause it) instead. Fix the ones you can fix cheaply and for good.
3. **"Human error" is where the investigation starts, not where it ends.** Fix the system (safety limits, checks, canaries, safer defaults). This is better than fixing behaviour (checklists, training, "be more careful"). System fixes still work at 3 AM with a tired engineer.
4. **Action items need their own SLO.** A postmortem whose action items never close is only a ceremony, not learning. PulsePay measures closing times and repeated incidents with exact numbers.
5. **Chaos engineering is the postmortem you do before the incident.** You write what you expect about the **steady state** (normal behaviour). You add a realistic fault (delay, a killed pod, a lost zone). You keep the **blast radius** (what can be affected) small. You decide **abort conditions** (when to stop) before you start, and you watch your SLIs. **GameDays** make this a team exercise.
6. **Azure Chaos Studio** runs these faults on Azure resources. It is not retiring. Its newer "Workspaces and Scenarios" model is now generally available (Microsoft Learn, November 2026). The classic experiments now get only critical fixes. Plan for this change, and check the current docs before you build on either model.

This chapter ends PulsePay's story. In month 8, a draft that blames a person almost destroys eight months of work. You will rewrite it, publish the blackout postmortem that PulsePay never wrote, and then go and look for the next outage on purpose.

> 🔗 **Deep dive:** [Chapter 8](#sre-incident-command) covers the incident itself (roles, severities, the war room and status updates). The Messaging track has a short introduction to [blameless postmortems](#messaging-operations/h-blameless-postmortems) and [failover drills](#messaging-operations/h-9-failover-drills) for brokers. The Services track has a quick tour of [Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio). This chapter goes deeper on both.

## Words you need

| Word | Simple meaning |
|---|---|
| Postmortem | A written review after an incident |
| Blameless | It looks for problems in the system, not a person to punish |
| Trigger | The event that started the incident |
| Contributing factor | A condition that helped cause the incident or made it worse |
| Near-miss | Something that almost became an incident |
| Action item | A task with an owner and a date, to fix a problem |
| Psychological safety | People can admit mistakes without fear |
| Guardrail | A safety limit that stops a dangerous action |
| Canary | A new version tested on a small part of the traffic |
| Chaos engineering | Adding faults on purpose to test the system |
| Fault injection | Causing a failure on purpose, such as extra delay |
| Blast radius | How much can be affected if something goes wrong |
| Steady state | What "normal" looks like, measured |
| GameDay | A planned team exercise with faults |
| Failover | Switching to a backup |

## The 3:00 AM outage

It's month 8, and the nights at PulsePay have become calm. Then comes one week with a phone at night, a careful draft and a short message.

### Month 8, Tuesday 03:07: the fix nobody reported

The most dangerous document PulsePay writes all year is not a settings file or a deployment script. It is a two-page draft in the shared drive. It has a tidy summary, a bold label that says **Root cause: human error**, and an engineer's name in its first sentence.

Within one day of being shared, it has cost PulsePay one incident record and one of its best reviewers of settings changes. Nobody has noticed yet.

It starts, as these things often do, with a page at night.

At 03:07 on a Tuesday in month 8, Anjali's phone buzzes. It is a real page, from the payouts burn-rate alert that you and Kiran built in month 3. Anjali is on call.

She has had some calmer months. The number of alerts has fallen from 400 a night to two or three a week, so when the phone rings now, it usually matters.

The `payout-worker` has stopped taking messages from the `payouts` queue. The chart of queue length goes up in a straight line. The worker pods are running and healthy according to their health checks, but they do nothing.

Anjali reads the worker's logs. At 02:58 the Service Bus client reported a lost link, and after that there is nothing. She restarts the deployment.

The queue starts to empty at 03:41. By 04:10 the backlog (the waiting messages) is gone.

Then she does something that was normal at PulsePay eight months earlier. She closes the page, writes "transient, restarted" (a short-lived problem) in the alert's comment box, and goes back to bed. No incident record. No message to the payouts team. No ticket.

About 640 payouts missed the 15-minute target that night. The payouts SLO (99.5% completed within 15 minutes) lost a clear part of its monthly budget.

### Month 8, Wednesday 10:00: the draft

In the same week, Vikram, PulsePay's CTO, is preparing for the board's risk committee. The committee wants a written report of every major incident of the year, with causes and actions. This is part of a review of operational resilience (the ability to keep running).

There is a clear gap. The **week-1 blackout** was never written up. This was the 45 minutes when checkouts failed for PulsePay's merchants and 15 engineers argued on a call.

At the time, everyone was too busy fixing what it had shown.

Pankaj, Head of Operations, offers that his team will write it. They are careful and fast. By Wednesday morning a draft is in the shared drive. Its summary says:

> **Root cause:** human error. Backend engineer Amit pushed an untested configuration change to production in the middle of the night without operations approval, cutting the acquirer connection limit and causing a checkout outage.
>
> **Actions:**
> 1. Amit to complete configuration-management training.
> 2. All production configuration changes to require written approval from the Head of Operations.
> 3. No production changes outside business hours.
> 4. Engineers reminded to test changes properly before deploying.

Every fact in that summary is true. Amit did change the connection limit. The change did reach production at 02:44.

It did cause the outage. And the document is almost completely useless. A sensible engineer made a one-line change meant for a sandbox (test system). The document explains nothing about why it could cut PulsePay's checkout capacity. It fell to about half of that night's demand across the UK and EU.

And nothing in its list of actions would have stopped it.

Pankaj is not being cruel. He learnt operations at a company where every incident report ended with a name and a disciplinary note, and he believes that this is what responsibility looks like. He has also wanted a deploy freeze (no releases) since week 1, and the draft gives him one.

### Wednesday 16:30: two quiet consequences

By the afternoon, about 30 people have read the draft. Two things happen that nobody connects at first.

Amit sends Kiran a short message: "Can you take me off the approvers list for payments-svc config? I'd rather not be the name on the next one." He is one of the three people who best understand the database layer of the payments service.

Kiran is doing her weekly review of the payouts SLO dashboard and sees the dip on Tuesday night. She searches the incident log and finds nothing. She asks Anjali, who tells her the truth at once.

She restarted the worker and it worked. After reading the draft that morning, she did not want her name in a document like that for a lost connection that she could not explain.

That is the real crisis of month 8. It is not an outage. It is the first sign of a team that is learning to **hide things**.

Tuesday's near-miss (something that almost became an incident) was a lost Service Bus link that the worker never recovered from. If nobody investigates, it will happen again, probably at a busy time.

```mermaid
timeline
  title Month 8, one week
  section Tuesday
    02.58 : Service Bus link lost, payout-worker stops draining
    03.07 : Payouts burn-rate page reaches Anjali
    03.41 : Anjali restarts the worker, queue drains
    04.10 : Backlog cleared, page closed as transient, no record
  section Wednesday
    10.00 : Blackout postmortem draft names Amit as root cause
    16.30 : Amit asks to leave the approvers list
    17.10 : Kiran finds an SLO dip with no incident record
  section Friday
    09.00 : Vikram asks two questions
```

### Friday 09:00: Vikram's two questions

Vikram has read the draft, heard about the restart and spoken to Amit. He calls you, Kiran and Pankaj into his office.

> **Vikram:** "I'm not taking this draft to the board. Not because it's wrong, but because it doesn't answer the only two questions they'll ask. One: will this happen again? Two: how would we know before our merchants do?"

He turns to Pankaj.

> **Vikram:** "Pankaj, I know you wrote what you thought I'd want. That's on me as much as you. We never told anyone what a good postmortem looks like."

Then to you.

> **Vikram:** "You have two weeks. I want the blackout written up properly and a template everyone uses. I want a way to know the actions actually get done. And I want a plan to find the next blackout before it finds us."

### What you write on the whiteboard

You walk back to the team area with Kiran and write four lines on the whiteboard:

1. **Rewrite the blackout postmortem.** Blameless, contributing factors, actions that change the system. Amit reads it before anyone else. (The story of the night itself is in [Chapter 1](#sre-pillars) and [the PulsePay story](#sre-story).)
2. **Publish a template and a process.** When we write one, who reviews it, where it is kept.
3. **Track the actions like an SLO.** Owners, due dates, the share that gets closed, repeated incidents.
4. **Start chaos engineering.** One GameDay this month, then Chaos Studio experiments. Begin with the lost link of the payout-worker.

Pankaj reads it and, to his credit, says: "Put my name next to item 2. If we're changing how this works, operations should own the process."

## How it works under the hood

You can learn from a failure after it has happened, or before. A blameless review does the first. **Chaos engineering** does the second: you cause a small, controlled failure to learn how your system reacts.

> [!IMPORTANT]
> Treat "human error" as the start of the investigation. Ask why the action made sense at the time.

### Why blame makes systems less safe

Think of your production system as a road network. Your engineers are drivers who notice near-misses. Examples are a junction where cars almost crash every week, or a sign hidden behind a hedge. If every driver who reports a near-miss gets a fine, the reports stop.

The junction does not get safer. It only gets quieter, until someone dies there.

Aviation (air travel) learnt this many years ago. Pilots can report their own mistakes and near-misses to private reporting systems. In many of these systems, an honest and quick report protects them from punishment for the mistake, but not for deliberate or reckless acts.

The result is a very large flow of information about how accidents almost happen. That is why so few of them really happen.

The same thing works in your organisation:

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

Both circles make themselves stronger. The blame circle gets worse at every turn, because each punishment teaches people to share less. The learning circle gets better, because each blameless review teaches people that sharing is safe and useful. Anjali's quiet restart is what the first turn of the blame circle looks like.

> **Aha!** Blame does not only feel bad. It **destroys data**. Within 24 hours, the draft about Amit cost PulsePay the incident record for the stopped payout-worker. A document caused a real loss of information about the system.

The safety researcher Sidney Dekker calls the two attitudes the **old view** and the **new view** of human error. In the old view, people are the weak part of a system that is otherwise safe, and the fix is to control them with rules and punishment.

In the new view, people are what keeps a complex system safe at all: they keep adjusting for the gaps that the designers left. Errors are signs of trouble deeper in the system, so they are where you start to look.

**In plain English:** if people are punished for being near a failure, they stop telling you about failures. The failures continue; you just stop hearing about them until a big one arrives.

But a road junction does not change while you are not looking. Software does. PulsePay releases changes every day. So a near-miss that nobody reported on Tuesday may be a different, worse failure by Friday. Hidden information gets out of date faster in software than on roads.

**A worked example: what one document cost in a week.** This is what the draft that blames removed from PulsePay's view, within days of being shared:

| Before the draft | After the draft | What was lost |
|---|---|---|
| Anjali would have opened an incident for the payout stall | "Transient, restarted" in a comment box | The only record of a failure that will repeat |
| Amit approved `payments-svc` config changes | Asked to be removed from the approvers list | One of three people who understand the database layer, no longer reviewing |
| People said on their own "I changed something, could that be it?" | Nobody has tested this yet, but people learnt the lesson | The kind of sentence that ended the blackout at 03:27 |

None of these losses appears on a dashboard. For example, no chart shows the question that Amit no longer asks in a review. That is why blame is so expensive: its cost is information that you never see.

> **Boundary check:** blameless does not mean no criticism. A blameless review can, and should, say clearly that a change was risky, a runbook was ignored or a decision was poor. But it does not stop there, and it does not punish the person. The test: would the document read the same if a different, equally good engineer had been on shift?

> **Mini-challenge:** rewrite each sentence from the draft so that it keeps the fact and removes the blame. (a) "Amit pushed an untested configuration change." (b) "Engineers to be reminded to test changes properly." (c) "No production changes outside business hours."
>
> <details><summary>Answer</summary>
>
> (a) "A configuration change meant for the sandbox profile reached production. Profiles merged in an order that was not written down. Nothing showed the final value for each environment."
>
> (b) Replace the reminder with a tool: "CI checks configuration values for each environment and shows the real difference in every pull request."
>
> (c) Replace the time rule with a limit on the blast radius: "Configuration is released through the canary pipeline with automatic rollback, at any hour."
>
> Each new sentence keeps the fact and moves the action to something that works on a bad night.
>
> </details>

### Psychological safety: the input to every postmortem

Amy Edmondson, who studies teams at Harvard, defines **psychological safety** as a shared belief that it is safe to take personal risks in the team. You can admit a mistake, ask a "stupid" question or disagree with a senior person, without being shamed or punished.

Her early research found something surprising: the hospital teams that **reported more errors** were the better teams. They did not make more mistakes. They were willing to talk about them.

Google studied what makes its teams work well (Project Aristotle) and found something similar: psychological safety mattered most.

The sociologist (a person who studies society) Ron Westrum gives a useful way to describe an organisation. He describes three cultures, based on how information moves:

| Westrum type | How information flows | What happens to messengers | What happens after failure |
|---|---|---|---|
| **Pathological** (based on power) | Kept back to get an advantage | "Shot" (punished) | Someone is blamed |
| **Bureaucratic** (based on rules) | Goes through official paths, slowly | Ignored | Justice, by the rules |
| **Generative** (based on results) | People look for it actively | Trained and thanked | Investigation |

The DORA research programme (the State of DevOps reports) has found again and again that generative cultures go with better software delivery and better operations. PulsePay in week 1 was bureaucratic, and moved towards pathological under stress. The draft pulls it the wrong way.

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

This is Edmondson's model with two directions. The draft is in the **anxiety zone**: very high standards, very low safety. People work hard and hide problems.

The **comfort zone** (safe but no standards) is no better: that is the team that writes "no actions needed" on every review. You want the **learning zone**. There it is safe to say "I pushed a config change at 02:44, could that be it?" **and** everyone expects the system to get better afterwards.

> **Watch out!** Blameless does not mean there are never consequences. Deliberate damage, repeatedly and knowingly avoiding controls, or harmful acts are matters for managers and HR, handled in private. The postmortem process is for the 99.9% of cases, where good people did sensible things in a system that let them fail. If you mix the two, the process is destroyed.

**In plain English:** psychological safety means people in the team can say "I got this wrong" or "I think you're wrong" without fear of what happens next. With it, bad news moves fast.

**The everyday comparison:** an operating room that uses a safety checklist for surgery. Before the first cut, even the most junior nurse is expected to speak if something looks wrong, and the senior surgeon is expected to stop and listen. The checklist works not because of the paper, but because it makes speaking up normal.

> **Boundary check:** psychological safety is not comfort or politeness. A team where nobody disagrees because everyone gets on well is in Edmondson's comfort zone, not the learning zone. And you cannot just announce it. A CTO who says "we're blameless now" changes nothing until people see what happens to the first person who admits a mistake.

**Edge cases and exceptions:**

- **Safety is local.** Inside one company, one manager's team can be generative while the next team is bureaucratic. Measure and fix it team by team, not with one survey score for the whole company.
- **Senior people set the mood.** Pankaj's draft did not come from bad intent; it came from the habits of an old employer. When a senior leader acts on the old view, fix it with a private talk and a better template, as Vikram did. A public correction would teach everyone that there is a new person to fear.
- **Contractors and new people feel it least.** They feel the least right to speak up. PulsePay's facilitators (meeting leaders) ask them directly in reviews, so politeness does not hide what they saw.

### The postmortem lifecycle

A postmortem is a small project with a clear life cycle. This is PulsePay's, which you will publish as part of the process that Pankaj now owns.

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

- **Triggered.** Clear rules, so nobody has to decide whether an incident "deserves" one. At PulsePay, these need one:
  - any SEV1 or SEV2;
  - any incident that uses more than 20% of a service's monthly error budget;
  - any data loss or security exposure;
  - any page where the on-call engineer had to invent a solution with no runbook;
  - **any near-miss that someone finds interesting**.

  Anyone can start one.
- **Drafting.** One owner, usually someone close to the incident but **not** necessarily the person whose change started it. The owner builds the timeline from chat logs, deployment history and telemetry, then talks to the people involved one by one.
- **Review.** A 45-minute meeting, led by the SRE lead or a trained facilitator. The goal is to understand more deeply, not to approve a judgement.
- **Published.** Everyone in engineering can read it. Openness is the point. For example, a colleague in another team can check whether their own worker has the same weak health check.
- **Tracking.** Action items go into the normal task list with priorities and due dates, and they are measured.

Anjali reads the rules twice. "Do I have to write twelve pages because I restarted a worker?"

"No," you say. "Five short parts, twenty minutes, and no meeting unless somebody asks for one."

"And who decides whether my night deserves a review?"

"Nobody. The list decides. We don't understand that lost link, so it's an interesting near-miss."

**The everyday comparison:** a hospital's regular meeting to review deaths and serious problems. Cases are chosen by clear rules, one doctor prepares the case, the department reviews it together, and changes in practice are followed. Nobody can decide in private that their own case does not need discussion.

**A worked example: Anjali's near-miss through the life cycle.** The stopped payout-worker, after Kiran found it:

| State | When | What happened |
|---|---|---|
| Triggered | Wednesday 17:10 | Kiran starts it: the dip used a clear part of the payouts budget, and it is a near-miss that nobody understood |
| Drafting | Thursday | Anjali owns it, with the short template, because she was closest and wants to |
| Review | Not needed | Short path: Kiran reads it; nobody asks for a meeting |
| Published | Friday | PM-2026-031, readable by all of engineering |
| Tracking | Month 8 | One action: cause the stall again at GameDay 1. It closed when the experiment caused it again and the fix was released |

> **Boundary check:** the life cycle costs time, and the cost grows with severity. A SEV1 postmortem takes days; a near-miss should take twenty minutes. If small reviews are as heavy as big ones, people stop starting small ones, and you lose the cheapest lessons.

**Edge cases and exceptions:**

- **Incidents that involve several teams.** When three teams played a part, nobody owns it automatically. PulsePay's rule: the SRE lead names one owner within a working day, usually from the team whose service users saw failing.
- **Security and fraud incidents.** These may involve legal privilege (legal protection of documents) or the police. The postmortem still happens, but only a small group can read it, and the lawyers agree on what is written.
- **The owner leaves.** A postmortem whose owner moves to another team stays in Drafting for ever. Pass on the ownership clearly, like any other task.

### The 5 Whys, and where it breaks

The **5 Whys** comes from Toyota's production system. You state the problem and ask "why?" again and again, until you reach something you can fix. It is simple, fast and much better than nothing. This is the version of Pankaj's team for the blackout:

```mermaid
flowchart TB
  W0["Checkouts failed for 45 minutes"] --> W1["Why? payments-svc could not<br/>get acquirer connections"]
  W1 --> W2["Why? The limit was cut<br/>from 200 to 4 per pod"]
  W2 --> W3["Why? Amit changed<br/>the config value"]
  W3 --> W4["Why? He was fixing a<br/>sandbox socket complaint"]
  W4 --> W5["Why? He did not check<br/>which profiles it reached"]
  W5 --> RC["Root cause: human error"]
```

Every step is true, but the chain still fails in four common ways:

1. **It follows one chain.** Real incidents have branches. Why did a sandbox setting reach production? Why did it reach every pod at once? Why did PulsePay learn about it from a merchant, 17 minutes later? Why did the dashboards stay green? Why did it take 40 minutes to find the change? The 5 Whys chooses one path and ignores the others.
2. **It stops at a person.** "Why did Amit not check?" feels like an answer, so people stop. It is not an answer. The order in which configuration profiles (groups of settings) merged was written down nowhere. Nothing showed which environments a change would reach. The change looked like a sandbox fix, because it was meant to be one.
3. **The answer depends on who is asking.** Ask five people and you get five chains. Pankaj's team, because of their past experience, moved towards a person.
4. **It suffers from hindsight** (knowing the result afterwards). Once you know the result, the mistake seems obvious. Before the outage, the change was a one-line difference with a sensible description, which answered a real complaint from the acquirer's sandbox team.

> **Interview tip:** If an interviewer asks about the 5 Whys, do not reject it. Say it is a good **way to start a discussion** and a poor **method of analysis** for complex systems. Then explain why, and describe what you use instead: a timeline, several "whys" at each branch, and contributing factors.

**The everyday comparison:** a child who keeps asking "why?" at bedtime. Each answer is true, the chain has no end, and where it stops depends on when the parent gets tired, not on where the truth is. Investigators stop at a person for the same reason: it feels like an answer, and everyone is tired.

> **Boundary check:** the 5 Whys works well for simple failures with one line of causes in one process. An example: a machine stopped because a fuse blew because a part got too hot. It does not work well in distributed systems, where outages come from several conditions at the same time. Use it to start a discussion, never to finish an analysis.

> **Mini-challenge:** take the blackout and start the 5 Whys from a different symptom: "PulsePay learnt about the outage from a merchant". Where does this chain lead, and what does it tell you about the method?
>
> <details><summary>Answer</summary>
>
> - Why? Nobody at PulsePay got an alert.
> - Why? No alert measured checkout success.
> - Why? Dashboards and alerts were built on CPU and memory.
> - Why? Nobody owned the measures of reliability that users feel.
> - Why? There was no SLO practice.
>
> This chain ends at a gap in the organisation, not at Amit. The same incident, with a different first symptom, gives a completely different "root cause". That is the weakness of the method: the answer depends on where you start. So you need every branch, not one.
>
> </details>

### Contributing factors, not a root cause

The safety researcher James Reason gave us the **Swiss cheese model**. Every defence in a system (code review, testing, canaries, alerting, dashboards, runbooks) is a slice of cheese with holes in it. Usually the holes do not line up, so a mistake that gets through one slice is stopped by the next.

An accident happens when, for a moment, the holes in all the slices line up.

Richard Cook's short paper *How Complex Systems Fail* says the same thing more strongly. Complex systems always run with some parts broken. A disaster needs several failures. And naming one single "root cause" after an accident is basically wrong.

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

Now the picture is different. Amit's change is the **trigger**, the event that happened to start it. The **conditions** that turned a trigger into a 45-minute blackout are eight separate holes in eight separate slices.

- Remove any one of the holes in change safety, and the value never reaches every production pod at once.
- Remove the holes in detection, and the outage lasts minutes.
- Remove the holes in diagnosis, and someone finds the change in five minutes, not 40.

A useful way to sort factors is to ask four questions about each one:

1. **Did it allow the trigger?** (No checks, no canary.)
2. **Did it make the blast radius bigger?** (Every pod at once, every merchant at once.)
3. **Did it delay detection?** (No SLO alert, dashboards that looked good but showed nothing useful.)
4. **Did it delay recovery?** (Logs without structure, no deployment marker, a 15-person call with no leader.)

> **Aha!** A list of contributing factors does not just spread the blame thinner. It shows that **no single person could have stopped this incident by being more careful**. It also shows that several teams could each have stopped it with a small change to the system. That is a much better position to act from.

**In plain English:** big failures need several things to go wrong at once. Find all of them. You will usually find that some are cheap to fix and could have stopped the whole thing alone.

Where the model fails: the Swiss cheese model shows the slices as independent, with holes that line up by bad luck. In reality the holes are often connected. PulsePay's muted alert channel and its empty checkout dashboard were not two accidents.

Both happened because nobody owned observability. When several factors have the same cause, fix that cause.

> **Boundary check:** more factors does not mean a better postmortem. A list of 30 factors with no priority looks careful and produces nothing, because nobody can act on 30 things. Group them, mark the three or four that would have changed the result most, and give those the P0 (top priority) actions.

**Edge cases and exceptions:**

- **Factors that blame a team.** "The payments team didn't add pool metrics" is blame with a bigger target. Write it as a condition: "no standard required pool metrics, and no template created them."
- **Factors you cannot fix.** "The flash sale ran at night" is true and useful background, but nobody can act on it. Keep it in the timeline or in "where we got lucky", not in the list of factors.
- **Missing defences count.** Half of the blackout's factors are things that did not exist (checks, canary, SLO alert). At every step of the timeline, ask "what defence would we expect here, and why was it not there?"

### "Human error" is where the investigation starts

Dekker's practical advice is to replace "why did he do that?" with **"how did it make sense to him at the time?"**. This is the idea of **local rationality**: people do what seems sensible, given their goals, knowledge and attention at that moment. Your job is to rebuild that moment.

**In plain English:** nobody comes to work planning to cause an outage. If a sensible person did something that turned out badly, the useful question is what made it look sensible, because you can change that.

When you talk to Amit for the rewrite, the story is very different from the draft:

- On the Wednesday of week 1, the acquirer's sandbox team complained that PulsePay's test environment opened too many network connections (sockets) to them. It was a fair complaint, and fixing it was Amit's job that day.
- `payments-svc` read its settings from a shared configuration file with several profiles (sandbox, staging, production), which were merged at start-up. He added `MaxConnectionsPerServer: 4` to the acquirer client settings, meaning it for the sandbox profile.
- The order in which profiles merged had never been written down. In practice, his value also applied to production. Before the change, each production pod could keep 200 connections to the acquirer. After it, four.
- Configuration changes did not go through the deployment pipeline at all. A script sent them to all six `payments-svc` pods at once, with no canary, no automatic rollback and no deployment marker on any dashboard. Image changes and configuration changes looked completely different from outside; only one of them left a record.
- Nothing checked the value. No schema (rule for allowed values) said what a sensible connection limit was for production. Nothing compared the new limit with the about 140 authorisations a second that a flash sale could bring at night.
- At 03:27, on the noisy 15-person incident call, Amit read the chat history and said: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" That was the moment the incident turned.

A useful test for any "human error" finding is the **substitution test**. Replace this person with another good engineer with the same knowledge, in the same conditions. Could they have done the same thing? For Amit, the answer is clearly yes. So the problem is in the conditions.

```mermaid
flowchart TB
  Q["A person's action is<br/>part of the story"] --> S{"Would another competent<br/>person, same context,<br/>plausibly do the same?"}
  S -->|"Yes"| SYS["System problem<br/>fix conditions, guardrails,<br/>defaults and signals"]
  S -->|"No"| K{"Was it a deliberate<br/>violation of a known,<br/>workable rule?"}
  K -->|"No"| SUP["Support problem<br/>training, pairing, tooling,<br/>workload and fatigue"]
  K -->|"Yes, with intent<br/>to harm"| HR["Management matter<br/>handled privately,<br/>outside the postmortem"]
  K -->|"Yes, rule was<br/>unworkable"| RULE["Rule problem<br/>fix the rule"]
```

This decision tree comes from the "just culture" (fair treatment) methods used in healthcare and aviation. It keeps the postmortem honest. Almost every engineering incident takes the left branch.

**The everyday comparison:** a hospital where two medicines come in boxes that look almost the same. A nurse picks the wrong one at 4 AM. You can retrain the nurse, and the next nurse makes the same mistake next month.

Or you change the packaging, keep the medicines apart and add a barcode scan. Then the mistake is very hard for anyone to make.

> **Boundary check:** the substitution test assumes the person had the same knowledge and background as their colleagues. Maybe someone was new, covering a service they did not know, or on their fifth night on call in a row. Then the answer may be "a colleague would not have done it", and the factor is support: training for new people, working in pairs, schedule design. That is still a finding about the system, not about the person.

**Edge cases and exceptions:**

- **Tiredness is a contributing factor.** A decision made at 03:15 after five hours of sleep is a condition of the system. On-call design, handovers and escalation rules ([Chapter 8](#sre-incident-command)) are fair actions from a postmortem.
- **Shortcuts that became normal.** Maybe everyone pushes config with the script because the pipeline is slow. Then the "rule breaking" is the team's normal way of working. This is the "rule was unworkable" branch: fix the rule or the pipeline. Do not pick out the person who used the shortcut on the bad night.
- **Hindsight in the timeline.** Write what people *knew and believed* at each time, not what turned out to be true. "03:15: the team believes `checkout-api` is at fault" is a fact about the investigation, and an important one.

### Systemic fixes over "human error"

When you have the contributing factors, you need fixes. Not all fixes are equal. Workplace safety uses a **hierarchy of controls** (a ranking of types of fix), and it fits software well:

```mermaid
flowchart TB
  E1["1 · Eliminate<br/>remove the hazard entirely"] --> E2["2 · Engineer a guardrail<br/>make the unsafe action impossible or contained"]
  E2 --> E3["3 · Detect fast<br/>an SLO alert or automatic rollback"]
  E3 --> E4["4 · Procedure<br/>a checklist, an approval, a freeze"]
  E4 --> E5["5 · Training and awareness<br/>be more careful"]
```

The higher a fix is, the more reliable it is, because it does not depend on someone remembering the right thing on a bad day. Read the two "Level" columns first. Everything in the draft is a 4 or a 5:

| Contributing factor | Draft's action | Level | Systemic action | Level |
|---|---|---|---|---|
| Connection limit cut to 4 with no check | Amit to attend training | 5 | Value checks per environment: the production acquirer limit must cover the measured peak of parallel requests, with spare room; CI fails if not | 2 |
| Config pushed by a script, no canary | Head of Ops approves every config change | 4 | Configuration goes through the same pipeline as code, with Amit's canary controlled by the SLO (1%, then 10%, then all) and automatic rollback if the error budget burns | 2 and 3 |
| Undocumented profile merge order | (none) | | One file per environment, no hidden merging; every pull request shows how the final settings change in each environment | 1 |
| 17 minutes before PulsePay knew | (none) | | A page on the burn rate of checkout success | 3 |
| 40 minutes to find the change | (none) | | Every deploy and config push puts a marker on every service dashboard and in the incident channel | 3 |
| A change at 02:44 | No changes outside business hours | 4 | Keep releasing, with small changes and fast rollback; stop releases only when the error budget is used up | 3 |

Notice two things. The system actions are more work at the start. And none of them name Amit, because none of them depend on him.

> **Watch out!** "Add an approval step" is the most popular behaviour fix and often the worst. Approvers see a one-line change with a sensible title and approve it, exactly as Amit's reviewer did. You have added delay and a false feeling of safety. If an approval is needed, give the approver something that a machine cannot check: the purpose and the risk, not the format.

**In plain English:** the best fix makes the mistake impossible or harmless. The worst fix asks people to try harder. All other fixes are in between.

**The everyday comparison:** a bread-cutting machine in a bakery. A sign saying "keep fingers clear" is training. A rule that only the head baker may use it is procedure. A cover that stops the blade when the lid opens is engineering. Only the cover works on a busy Saturday morning with a new trainee.

> **Boundary check:** high-level controls cost more and can block too much. A guardrail that stops real work (a rule that rejects a valid but unusual production value) teaches people to go around it. For example, if CI refuses a higher limit an hour before a flash sale, somebody will look for another way in. Every guardrail needs an owner, and a written and recorded way to override it. Otherwise it becomes the next unworkable rule.

> **Mini-challenge:** for Anjali's stopped payout-worker, sort these suggested actions by level (eliminate, guardrail, detect, procedure, training):
> (a) "On-call to check the payouts queue after any Service Bus warning." (b) "The worker's health check reports the processor's state, and the processor restarts itself after fatal errors."
> (c) "Alert when the queue has messages and nothing has completed for 5 minutes." (d) "A runbook page on Service Bus link errors."
>
> <details><summary>Answer</summary>
>
> (a) Procedure: it depends on someone remembering at 3 AM. (b) Guardrail: the failure now repairs itself, or the platform restarts the pod. (c) Detect: it does not stop the stall, but makes it last only minutes. (d) Training, or at best procedure. PulsePay released (b) and (c). This is a healthy mix: a guardrail, plus fast detection for when the guardrail is not enough.
>
> </details>

### Action items that actually close

The most common way that postmortems fail is not blame. It is **follow-through** (doing what was promised). Teams have a good review and write good actions. Then the actions wait in the task list behind new features until the same incident happens again.

**In plain English:** an action item is a promise to change the system. Like any promise, it is only worth as much as your record of keeping it. So you measure how often promises are kept on time.

PulsePay's fix is to treat follow-through as a reliability target with its own SLO:

| Priority | Meaning | Due within | Follow-through SLO |
|---|---|---|---|
| **P0** | Stops a likely repeat of this SEV1 or SEV2 | 14 days | 95% closed on time |
| **P1** | Makes harm or detection time much smaller | 30 days | 90% closed on time |
| **P2** | Useful improvement | 90 days | 75% closed on time, or clearly dropped with a reason |

Three more measures keep it honest:

- **Repeat-incident rate:** the share of incidents whose contributing factors match an open action from an earlier postmortem. For example, the alert for connection pools is still an open action, and a pool fills up again. That's a repeat. This number shows the cost of not closing actions, and Vikram reads it.
- **Action age:** the oldest open P0 and P1 items, per team.
- **Dropped actions:** actions can be dropped, but only with a written reason and the agreement of the service owner. This is healthier than leaving them forgotten.

Every action must have:

- one owner (a person, not a team);
- a due date;
- a priority;
- a link to the postmortem;
- a definition of done that another person can check.

"Improve monitoring" is not an action. "Add an alert on `payments-svc` acquirer connection wait time above 100 ms at p99 for 5 minutes, with a runbook link" is.

```mermaid
pie showData
  title Blackout actions by level of control
  "Eliminate" : 2
  "Engineer a guardrail" : 4
  "Detect faster" : 4
  "Procedure" : 1
  "Training" : 1
```

Of the 12 actions in the rewritten blackout postmortem, ten are in the top three levels. A healthy postmortem has most actions near the top of the ranking. If yours is mostly procedure and training, the review has not gone deep enough.

**The everyday comparison:** a family doctor writes a letter to a specialist, but the appointment is never booked. The finding was right and the plan was good. The patient comes back six months later with the same problem, because nobody owned the booking.

**A worked example: follow-through in one quarter.** In months 6 to 8, PulsePay's postmortems produced 20 P0 actions, 30 P1 and 16 P2 (illustrative):

| Priority | Due in the quarter | Closed on time | On-time rate | Target | Verdict |
|---|---|---|---|---|---|
| P0 | 20 | 19 | 95% | 95% | Met, just |
| P1 | 30 | 25 | 83% | 90% | Breaching: five late |
| P2 | 16 | 10 closed, 3 dropped with reasons | 81% | 75% | Met |

The missed P1 target is the useful line. Four of the five late P1s belong to one team that had three SEV2s that quarter. This means "too busy", not "careless". Vikram's answer is to remove one feature from that team's plan, not to send a reminder.

> **Boundary check:** people can cheat follow-through numbers. Teams can split one hard action into five easy ones, close actions with a weak fix, or set very late due dates. Every quarter, check a few closed actions and ask "would this have stopped the incident?". Also watch the repeat-incident rate, which is much harder to cheat.

**Edge cases and exceptions:**

- **Actions that turn out to be wrong.** Halfway through, the team learns that the planned fix will not work. Drop it with a written reason and add the real one. That is learning, not failure.
- **Actions that depend on another company.** The fix may be with the acquirer. Then the action is "get a promised date from the acquirer and track it", owned by a PulsePay person.

### Chaos engineering: the postmortem you run first

A postmortem learns from a failure you have had. **Chaos engineering** learns from failures you have not had yet, by causing small, controlled ones on purpose.

The best comparison is a **vaccine**. You give a weak form of the danger, in a controlled amount, so the body learns to respond before the real one arrives. A fire drill (practice) is the same idea for people: you do not wait for a fire to find out that a stairway door is locked.

Netflix made this method well known around 2010, when it moved to the cloud. It built Chaos Monkey, a tool that shuts down random production servers during working hours. The idea was not to break things for fun.

Servers were going to fail anyway. Netflix wanted them to fail at 11:00 on a Tuesday, with engineers at their desks, not at 03:00 on a Sunday. Later, the **Principles of Chaos Engineering** (principlesofchaos.org) described the method:

1. Write a hypothesis (a statement to test) about **steady-state behaviour**: a measurable result that shows the system works for users.
2. Change **real-world events**: things that really happen, such as losing a server, delay, a failing dependency and a zone outage.
3. Run experiments **in production**, carefully, because only production has its real traffic, data and settings.
4. **Automate** experiments to run all the time, because systems slowly change.
5. **Keep the blast radius as small as possible.**

The circle looks like this:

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

> **Aha!** The most valuable chaos experiment is the one where **the hypothesis fails**. You have found a real weakness, at a time you chose, with everyone watching and a stop button in your hand. That is the cheapest outage you will ever have.

Pankaj puts down his pen. "I've spent my whole career keeping things running. Now you want to break them on purpose?"

"They break anyway," Kiran says. "The link was lost on a Tuesday at 02:58, and Anjali was alone. I'd like to lose it on a Thursday before lunch, with six of us in the room."

"And if it gets worse than you think?"

"Then anyone says 'abort', and Manoj stops it. No reason needed."

But a vaccine is always a weak dose. A fault added in production is the real thing at full strength for whatever it touches; only the *area* is small. If you kill a pod, that pod is really gone.

The safety comes only from the blast radius and abort conditions, not from a gentle fault.

**A worked example: one experiment, from start to end.** This is the fraud delay experiment from GameDay 1. The fault, times and result are from the GameDay results below. The starting numbers are illustrative:

1. **Steady state:** checkout success 99.95%, p99 about 420 ms, measured over the 30 minutes before (illustrative).
2. **Hypothesis:** if `fraud-svc` is 600 ms slower, checkout p99 stays under 800 ms, because after a 300 ms timeout it uses a score from rules only.
3. **Add the fault:** at 11:15, a 600 ms delay on every `fraud-svc` pod.
4. **Watch:** by 11:16, checkout p99 is 1.6 s. The timeout fires after 300 ms, but the retry policy tries three more times: 4 × 300 ms = 1.2 s spent only on fraud checks.
5. **Abort:** The written limit is 2 s, but the hypothesis has already failed. So Kiran says "abort", Manoj stops the fault, and you confirm that the steady state is back before anyone continues.
6. **Learn:** the "because" part was wrong. The fix is one total time limit for the call, and running the experiment again proves it.

It took twenty minutes, no merchant noticed, and you found a failure that would have turned the next real `fraud-svc` slowdown into a checkout incident.

> **Boundary check:** chaos engineering only finds failures that you thought of adding. It will not find the bug that nobody imagined. For example, nobody in week 1 would have written a card that says "one new label empties our checkout dashboard". A passed experiment proves strength against *that* fault, at *that* size, with *that* day's code. Systems change, so the principles say: automate and repeat.

**Edge cases and exceptions:**

- **Staging can give a false "pass".** Staging has less traffic, smaller pools and filled caches. So a fault that passes there can fail in production. Use staging to catch clear problems, and production, carefully, for the truth.
- **Regulated systems.** A payments company may need agreement from its regulator or acquirer before adding faults to payment paths in production. Agree the area in writing, and start with faults that cannot move money, such as delay on read paths.

### Steady state, hypothesis, blast radius and abort conditions

These four ideas make the difference between chaos **engineering** and just breaking things.

**In plain English:** before you break anything, write down what "working" looks like and what you expect to happen and why. Also write how much you may break, and the exact moment you will stop. Without these four, you are not testing; you are gambling.

**Steady state** is what "working" looks like for the user, written with the SLIs from [Chapter 4](#sre-slos). Not CPU or memory, which stayed green during the whole week-1 blackout. For PulsePay's checkout:

- Checkout success rate at or above 99.9% (5-minute window).
- Checkout p99 latency under 800 ms.
- Payouts completed within 15 minutes at or above 99.5%.

**The hypothesis** is a statement that can be proved wrong, in a fixed form. *"When [fault] happens to [target], [steady-state SLIs] stay within [range], because [mechanism we believe protects us]."*
The "because" part is the important one. It names the protection that you are testing. For example:

> "When `fraud-svc` responds 600 ms slower than normal, checkout success stays at or above 99.9%. Checkout p99 stays under 800 ms, **because** `checkout-api` calls `fraud-svc` with a 300 ms timeout. It then falls back to the rules-only fraud score."

If the hypothesis has no "because", you do not know what you are testing, and you will not learn much when it fails.

**Blast radius** is how much of the system, and how many users, the experiment can affect. You control it with:

- **Area:** one pod, then one node, then one zone; one service, never the whole cluster at first.
- **Traffic:** test traffic only, then a small part of real traffic (through a canary or a feature flag), then all of it.
- **Length:** minutes, not hours.
- **Time:** working hours, with the owning team there, not at peak trading time.
- **Environment:** staging first, production once staging passes.

**Abort conditions** are written **before** the experiment starts. They say exactly when you stop, and they can be measured, not "if it looks bad":

- Checkout success rate below 99.5% for 2 consecutive minutes.
- Checkout p99 above 2 s for 2 consecutive minutes.
- Any SEV2 or above declared anywhere in PulsePay.
- The experiment has used up its share of the error budget (see the maths later in this chapter).
- Anyone on the GameDay call says "abort". No reason needed.

**The everyday comparison:** a medicine trial in a hospital. Before the first dose, the plan says:

- what "healthy" looks like (steady state);
- what the medicine should do and why (hypothesis with a reason);
- how many patients take part (blast radius);
- exactly which side effects stop the trial at once (abort conditions).

Nobody invents the stop rule in the middle because a result looks worrying.

> **Boundary check:** abort conditions are only as fast as the signal behind them. A log search alert on Log Analytics waits for the data to arrive, which can take minutes. So a "2 minutes in a row" rule may fire five or more minutes after the harm starts. For fast stops, use metric alerts (managed Prometheus or platform metrics). Keep log queries for slower, more detailed checks.

**Edge cases and exceptions:**

- **Too little traffic to see anything.** At 03:00, with 200 checkouts a minute, one failure changes the success rate by 0.5%. An abort rule of "below 99.5% for 2 minutes" fires on random noise. Run production experiments when there is enough traffic for stable SLIs, or use counts ("more than 20 failures in 2 minutes") instead of percentages.
- **A real incident starts during the experiment.** Stop at once, even if the incident looks unconnected, and tell the incident commander that an experiment was running. Separating two causes later is much harder than running an experiment again.
- **The hypothesis passes for the wrong reason.** Checkout was fine, but only because the cache was already full and `fraud-svc` was hardly called. Check that the fault really reached the traffic (span attributes, error counts on the faulted dependency) before you say it passed.

> **Mini-challenge:** what is wrong with this experiment card? "Hypothesis: when we kill a Redis node, checkout is fine. Abort if things look bad. Blast radius: production, all traffic, 60 minutes."
>
> <details><summary>Answer</summary>
>
> Almost everything:
>
> - no measurable steady state ("fine" by which SLI?);
> - no "because" part naming what is tested (the fallback to SQL);
> - an abort condition that nobody can judge ("looks bad");
> - the largest possible blast radius for a very long time.
>
> A fixed version: "When one Redis node reboots, checkout success stays at or above 99.9% and p99 under 800 ms. This is because reads go to SQL with a 50 ms cache timeout.
> Abort if success is below 99.5% or p99 above 2 s for two minutes. Staging first, then 10% of production traffic, 10 minutes."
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

Start at the top left: small blast radius, a lot of learning. The lost Service Bus link (Anjali's Tuesday night) is near the top of the list.

### GameDays

A **GameDay** is a planned chaos exercise for the whole team. Think of a fire drill mixed with a training session. A GameDay tests three things at once:

1. **The system:** do timeouts, retries, failover and autoscaling work?
2. **The signals:** do the right alerts fire, do the dashboards show the cause, can you find it with KQL?
3. **The people:** does the on-call engineer find the runbook, does the incident commander take charge, is the status page updated?

The third one is often the most valuable. Many GameDays include a surprise: the fault is added and the on-call engineer is paged without knowing which fault it is. The organisers watch how the response goes.

PulsePay's first GameDay, in month 8, looks like this:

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

The roles are like incident command, with two extra ones:

| Role | Who at GameDay 1 | Job |
|---|---|---|
| **GameDay lead** | Kiran | Owns the plan, the timeline and the decision to abort |
| **Fault operator** | Manoj | Starts and stops faults; nobody else touches Chaos Studio |
| **Observer and scribe** | You | Writes down what happened, what was surprising and every time |
| **On-call responder** | Anjali | Responds as she would to a real page, using real runbooks |
| **Incident commander** | Pankaj | Takes command if anything becomes a real incident |
| **Comms** | Kavya | Has the status page draft ready, in case an abort is needed |

GameDay 1's results:

- **Pod kill:** steady state held. Good, and now automated as a weekly repeat test.
- **Fraud-svc delay:** the hypothesis **failed**. `checkout-api` had a 300 ms timeout on the HTTP client, but the retry policy wrapped it with three retries. So a slow `fraud-svc` became 1.2 s of waiting. Checkout p99 reached 1.6 s within a minute. Kiran didn't wait for the 2 s limit. She said "abort", and Manoj stopped the fault. Fix: one total time limit for the call, not a timeout per attempt. The Design Patterns track covers these patterns in its [circuit breaker, bulkhead, timeout and retry chapter](#dp-resilience).
- **Payout-worker lost link:** the hypothesis **failed**, and the test repeated Anjali's Tuesday stall exactly. The worker's processor stopped after a link error it could not recover from, and never restarted. Its liveness probe (health check) only checked that the HTTP server answered. Fix: the worker now reports the processor's health to the probe and restarts the processor after fatal errors. A new SLI alert fires on "queue has messages and nothing completed for 5 minutes".

Anjali's quiet restart in month 8 became a published near-miss review, a repeated fault and a fix. That is the whole system working.

**In plain English:** a GameDay is a practice for a bad day. The team breaks something on purpose, at a planned time, and practises noticing, finding and fixing it, with the stop button in clear view.

> **Boundary check:** a GameDay tests the people who come. If the only engineer who understands `payout-worker` is in the room, it proves nothing about the night when she is on holiday. Change who responds, and at least once let someone who does not know the service respond using only the runbook.

**Edge cases and exceptions:**

- **Surprise GameDays need agreement.** Paging an on-call engineer with a fault nobody announced can feel like a trick, and that damages the trust this chapter is about. Tell the team that surprise exercises will happen in a certain week, and agree a code word that ends the exercise at once.
- **Confusing the practice with a real problem, and the other way round.** A merchant notices a slow checkout during a GameDay and calls support. Kavya needs to know the GameDay time and the expected symptoms in advance, and support needs a script.
- **Results that are not written down.** A quick talk afterwards with no scribe is forgotten by Monday. The scribe's notes become a short postmortem, with actions tracked like any others.

### Azure Chaos Studio: how it works

**Azure Chaos Studio** is Azure's managed service for chaos engineering. It adds faults to Azure resources, either through the resource's own control plane (management interface) or through an agent on a virtual machine. Its status in late 2026:

- It is **not retiring**.
- A newer model, **Workspaces and Scenarios**, is now **generally available** (Learn, November 2026). It is designed to group the resources you test and run ready-made scenarios, such as a zone outage. Check the current docs for what exactly a workspace and a scenario contain.
- The **`az chaos` CLI** is in **preview**.
- **Experiments**, the first model (now "classic"), get **critical fixes only**.
- Earlier reports gave "late 2026" as the target date for general availability of the new model. Microsoft Learn confirmed it in November 2026. Check the current docs for what each model supports.

Most existing guides and code use the classic model, which has these parts:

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

How the parts fit together:

- **Targets** are a list of allowed resources. First, someone must register a resource as a target (a `Microsoft.Chaos/targets` extension resource on it). Then they turn on specific **capabilities** (for example "pod chaos" on an AKS cluster). Until then, nobody can add a fault to it. This is the first safety control: no target, no fault.
- **Experiments** are Azure resources that describe what to do. They contain **selectors** (which targets) and **steps**, which run one after another. Each step contains **branches**, which run at the same time. Each branch contains **actions**: a fault with a length of time, or a wait.
- The experiment runs with its own **managed identity**, which needs Azure RBAC permissions on each target resource. This is the second safety control: the experiment can only touch what its identity may touch.
- Each run makes a record, and you can **cancel** a running experiment from the portal or the API at any time.

> **Watch out!** This list describes **Experiments (classic)**, the model PulsePay uses today. Microsoft Learn now calls it the old (legacy) model: no new features, critical fixes only.
>
> The current **Workspaces** model has no targets or capabilities on each resource. A Workspace finds every supported resource inside its scope (a subscription, resource group or service group). So the list of allowed things moves to three places: the **scope**, the **role assignments of the Workspace identity**, and **resource targeting** in each Scenario configuration. The Workspace also checks permissions before a run starts.
>
> Workspaces cannot yet run the full classic set of faults, dynamic targeting or scheduled runs. Pod faults inside an AKS cluster go through the Chaos Studio extension for AKS, which is in preview (Learn, November 2026).

**In plain English:** Chaos Studio is a controlled way to break chosen Azure resources. First you mark which resources may be broken and how. Then you write an experiment that says what to break, for how long and in what order. It runs with its own limited permissions.

**The everyday comparison:** fireworks effects in a theatre. The theatre has a licence for which stages may use effects (targets) and which effects each may use (capabilities). The trained technician (the experiment identity) can only fire what the licence allows.

The plan (steps, branches, actions) says what fires when, and the stage manager can stop the show at any moment (cancel).

> **Boundary check:** cancel is not an instant undo. Cancelling a pod kill does not bring the pod back; Kubernetes does that, at its own speed. After cancelling a zone shutdown, servers must still restart and pods must be placed again. Plan for recovery time after a cancel, and include it in your blast-radius estimate.

**Edge cases and exceptions:**

- **Registering targets is a production change.** Adding a `Microsoft.Chaos/targets` resource to the production AKS cluster needs the same review as any other change. This is because it is what makes faults possible on the cluster.
  In Workspaces, the matching changes are making a Workspace's scope wider and giving its identity a new role. Review them in the same way.
- **Permissions that grow.** An experiment identity that gets a wide role "just for this experiment" keeps it. Give access per target at the smallest scope, and check the identity's roles in every three-monthly chaos review.

### Service-direct vs agent-based faults

Chaos Studio has two kinds of fault, and the difference matters for where you can use them.

**In plain English:** some faults are applied from outside, by asking Azure to do something to a resource (shut it down, fail it over). Others need a small program inside the machine that misbehaves when told. Outside faults are simpler and safer; inside faults can do more.

**Service-direct faults** act on the control plane of the Azure resource. Nothing is installed inside your own software. Examples (check the current fault library for exact names and versions):

- **AKS faults through Chaos Mesh:** pod kill, pod failure, network delay, lost packets, DNS errors, HTTP faults, CPU and memory stress, disk faults. Chaos Mesh is a free open-source CNCF project that you install in the cluster with Helm. Chaos Studio creates the Chaos Mesh resources for you.
- **Virtual machine scale set shutdown**, with an optional filter by availability zone. This is the normal way to copy a zone outage for workloads on scale sets (VMSS), including AKS node pools.
- **Azure Cosmos DB failover:** force a region failover on a multi-region account.
- **Network security group rule:** add a deny rule to copy a network split (parts that cannot talk to each other).
- **Key Vault deny access**, **Azure Cache for Redis reboot**, and **Service Bus** entity state changes (for example, disabling a queue).

**Agent-based faults** need the **Chaos Studio agent** (a small program) on a Windows or Linux VM or scale set. The agent runs inside the guest operating system. It can cause faults that the control plane cannot: CPU pressure, memory pressure, network delay, lost packets, DNS failure, killing a process, stopping a service, or disk stress.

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

PulsePay runs almost everything on AKS and Azure Container Apps, so most of its faults are service-direct through Chaos Mesh. A few old batch VMs use agent-based faults. At the time of writing, Azure Container Apps has no Chaos Studio target type of its own (check the current docs).

PulsePay tests its Container Apps in other ways. It adds faults to their dependencies (Service Bus, Redis, Cosmos DB, NSG rules). It also uses faults inside the app that feature flags switch on.

> **Watch out!** Agent-based faults in a VM are only as safe as the agent's ability to remove them. Suppose you add 100% lost packets on the network connection the agent uses to reach Chaos Studio. It may not hear the "stop" command until the fault's own time ends. Always set a short time for network faults, and exclude the agent's own addresses where the fault allows it.

> **Boundary check:** service-direct faults exist only where Azure offers a control-plane action for them. So the fault library, not your imagination, decides what is possible. Agent-based faults can do more, but they add software in the operating system that must be updated, permitted and removed afterwards. Neither kind reaches inside a managed PaaS service. There you add faults at the edges, such as network rules and dependencies.

**The everyday comparison:** testing how a building responds to a fire. Service-direct is like the building team cutting power to one floor from the main electricity panel. Nothing is installed on the floor, and they can only do what the panel allows.

Agent-based is like a person on the floor with a smoke machine. They can create effects the panel cannot, but if the smoke gets into their radio, they cannot hear "stop".

> **Mini-challenge:** for each case, choose service-direct, agent-based or neither:
> (a) prove that `payments-svc` survives losing a pod, (b) copy a lack of CPU on an old batch VM,
> (c) test what happens when `merchant-api` on Container Apps loses its Redis cache, (d) test the behaviour of a closed-source product from a supplier that runs as a VM.
>
> <details><summary>Answer</summary>
>
> (a) Service-direct: a Chaos Mesh pod kill through the AKS target. (b) Agent-based: CPU pressure needs the agent inside the machine. (c) Service-direct, but on the dependency: reboot the Redis target, because Container Apps has no target type of its own. (d) Agent-based only if the supplier allows the agent to be installed. Often the honest answer is "break its network from outside" with an NSG rule, which is service-direct on the network.
>
> </details>

### The PulsePay fault catalogue

This is the first list of faults that you and Manoj build, ordered from safest to boldest:

| Fault | Tool | Real-world event it simulates | Hypothesis (short) |
|---|---|---|---|
| Kill one `payments-svc` pod | Chaos Mesh pod kill | A server fails, runs out of memory, or removes the pod | No checkout errors; the PDB and readiness probes keep enough capacity |
| 600 ms latency on `fraud-svc` | Chaos Mesh network delay | A slow dependency | Checkout changes to the rules-only score within 300 ms |
| DNS errors for `payments-svc` | Chaos Mesh DNS chaos | Problems with CoreDNS (the cluster's name service) | Existing connections continue; new connections retry with growing waits |
| Service Bus link drop for `payout-worker` | NSG deny rule or Chaos Mesh network partition | The message broker fails over or the network blinks | The processor reconnects within 60 s; no payout takes more than 15 minutes |
| Redis reboot | Service-direct Redis fault | Cache node restart | Checkout reads fall through to SQL; p99 stays under 800 ms |
| Zone 1 node pool down | VMSS shutdown filtered by zone | Availability zone outage | Pods reschedule to zones 2 and 3; success rate holds at 99.9% |
| Cosmos DB region failover | Service-direct Cosmos DB fault | A regional database outage | Reading merchant profiles continues from the second region |
| Region failover drill | Runbook with Front Door and a SQL failover group | A regional outage | Checkout recovers in the second region within the RTO (recovery time target) |

Zone and region failures need some extra words.

- A **zone failure** experiment proves the claim "we're zone-redundant", which most teams make and few have tested. The mechanism (pods spread over zones, PodDisruptionBudgets, readiness probes and clean shutdown) is covered in the Kubernetes track's [pod lifecycle chapter](#k8s-pod-lifecycle). See especially [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) and [the termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors).
- A **region failover drill** (practice) proves your disaster recovery plan, including the data layer and DNS. The maths of combined SLAs, RPO (how much data you may lose) and RTO, and the levels of disaster recovery, are in the Azure track's [BCDR chapter](#az-bcdr). It has its own [DR drills and runbooks](#az-bcdr/h-dr-drills-and-runbooks) section.

This chapter covers how to watch these drills and keep them safe.

> **Boundary check:** a list ordered from safest to boldest is a plan, not a promise. Each row's hypothesis is only a belief until the experiment has passed. A row that passed six months ago may fail today after a library upgrade. Run the safe rows again automatically, and run the bold ones on a schedule linked to changes in the architecture.

### Safety controls

People learn to trust chaos engineering slowly, and can stop trusting it in one afternoon. These safety controls keep PulsePay's programme alive:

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

**In plain English:** people accept chaos experiments only if everyone trusts that they cannot get out of control. The controls create that trust: limits before, a stop button during, and a check that everything recovered after.

**The everyday comparison:** a planned, controlled fire in a forest. Rangers choose a calm day, cut gaps so the fire cannot spread and keep water ready. One person's only job is to stop it if the wind changes. Nobody judges the fire by how exciting it was.

Some details are important:

- **Automatic abort is not built in.** At the time of writing, classic Chaos Studio experiments do not stop themselves when an Azure Monitor alert fires. Learn's pages about Workspaces (November 2026) describe cancelling a run, but no stop triggered by an alert either. So check the current docs before you depend on one. PulsePay builds its own: the action group of the abort alert calls a small Function that cancels the running experiment through the API. The code is later in this chapter.
- **Error budget check.** If a service has used all its error budget for the month, no chaos experiments run on it in production. An experiment may use a small part of the budget, but not the last of it.
- **Freeze periods.** No experiments during peak trading times (Black Friday week, for a payments company) or while any incident is active.
- **Separate duties.** The platform team creates the experiment identity. Adding a new production target needs a pull request that the service owner approves. Developers cannot break a service they do not own. For example, the payments team cannot add `fraud-svc` as a target without a yes from the fraud team.
- **Markers.** Every experiment run writes its ID and time window onto Grafana dashboards and into a custom table in `law-pulsepay-prod`. So nobody thinks a GameDay is a real incident, and later nobody thinks a real incident was a GameDay.

> **Try this yourself:** choose one claim your team makes about resilience ("we're zone-redundant", "we survive a Redis restart", "the queue consumer reconnects"). Write it as a hypothesis with a "because" part, a steady-state SLI, a blast radius and two abort conditions. If you cannot write the "because", you have found your first problem without running anything.

**Edge cases and exceptions:**

- **Controls that exist only on paper.** Suppose a code change removes the role of the abort Function's managed identity. The Function then fails silently on the day you need it. Test the whole abort path every three months, not only once.
- **Experiments in a shared cluster.** A fault on a server in a shared node pool affects every team's pods on it, not only the target service. Use separate node pools for experiments, or limit faults to pods and network.
- **Budget checks with old data.** The error budget check reads data that is some minutes old. If an experiment already ran that day, check again; do not trust the morning's number.

### Actions that really close the gap

A ticket marked "done" shows that a task was finished. It doesn't show that the weakness is gone.

**An everyday example:** you write "check the smoke alarm" on a calendar. Ticking the date doesn't prove that the alarm sounds.

When an incident or a game day gives you a finding, write the action so it can be tested:

| Weak action | Stronger action |
|---|---|
| Check certificates monthly | Renew automatically, and an outside check alerts on days left |
| Be careful with failover | Change the setting, then rerun the failover test |

Each finding needs four things:

1. **A number**: how often it could happen and what it would cost, even roughly.
2. **One owner** with time to do it.
3. **A date**.
4. **A retest** that proves the fix. Close the ticket only after it passes.

The number matters because fixes compete with features. "Improve retries" loses. "A lost queue could stop payouts for three hours, about 60,000 pounds (illustrative)" can be compared.

When the same failure returns, read the old review first. Ask what it believed and why the action didn't work. Was this item on the list at all? Did a person have to remember? Did anyone test the action? Then look for siblings: if a certificate expired, check keys, domains and licences too.

Agree a share of each sprint for this work, and show open findings to the leader who owns the risk. Accepting one is allowed, but in writing.

**The mistake people make:** ten actions from every review. Few, strong and tested beats many and forgotten.

### Did the change help, or only the evening?

At 18:00 you make the connection pool larger. At 18:30 the errors are gone. But at 18:15 people also went home, and the traffic fell by half. Two things changed, so you don't know which one helped.

**An everyday example:** you take a tablet for a headache and also lie down for an hour. Next time you'll take the tablet, although perhaps the rest did it.

You can still find out:

1. **Compare at equal load.** Don't put 17:30 beside 19:00. Take a minute with 800 requests a second before the change, and one with 800 after it.
2. **Compare with the same evening last week.** If the errors also ended at 18:30 without your change, it was the evening.
3. **Look at the cause itself.** If the pool was the problem, the waiting time for a connection must fall, not only the errors.
4. **Go back to the old value on a few copies** at the same time of day, if that's safe. Both groups then have the same traffic.
5. **Repeat it in a test.** Send the busy-hour load to the old setting, and then to the new one.

A supervisor or a large customer may ask you to prove that it can't come back. Nobody can prove "never". You can show this: the same load, **with the old fault added on purpose**, and the service stays inside its limit. Keep the test, run it before each large release, and show the results with their dates.

Until then, write "probably" in the report, and keep the action open.

**The mistake:** you write "fixed by the larger pool" on the same evening. The real cause waits for the next busy day, and now nobody looks for it.

### One cause hiding behind many incidents

Each review looks at one incident, so each gets a local fix. When many reviews are read together, a shared cause can appear.

**An everyday example:** one flat tyre is bad luck. Twenty flat tyres in one car park means you sweep the car park, not buy twenty stronger tyres.

Study a set of reviews like this:

1. Choose a period and read what happened, not only the "root cause" box.
2. Tag each incident with a few labels: trigger, what let it spread, how it was found and what ended it.
3. Check the labels with a second reader, so they mean the same thing.
4. Count, and weigh by harm (minutes and customers).
5. Look for a condition that repeats across different teams.

For illustration, 180 reviews show 180 different triggers. But in 55 of them, a call had no timeout or retried without limit. Teams fixed their own call each time.

The better fix is to change the **shared default**. Give one client library or platform setting a safe timeout, limited retries and a circuit breaker (it stops calls to a failing service). New services get it without doing anything. Teams can override it, with a reason.

Then measure. Count the incidents with that label in the next quarter, and check how many services use the new default.

**The mistake people make:** answering a shared cause with a new checklist. Each team must then remember it, and some won't. A default works when people forget.

### A test must keep the real limits

Testing each service alone, with fakes for its neighbours, finds faults inside one service. It can't find a fight over something they share.

**An everyday example:** each cook practises alone in an empty kitchen. On Saturday, they all need the one oven.

A fake answers at once and never runs out of connections. So thirty green tests can hide one database, gateway or bank link that all thirty use. Also run the **whole path**: the real journey, the real shared parts and the expected peak mix, in a safe environment with test data.

Start below the peak and rise in steps. Watch the shared limits. Agree stop rules before you begin.

Sometimes you can't load a supplier's system. Then simulate it:

1. Copy its real behaviour from your logs: response times, slow cases and errors.
2. Make the simulator enforce the supplier's **rate limit** (calls allowed per second).
3. Test what you do when it's slow, refusing or down.

A simulator can't raise the real limit. Design for it with a queue, a cache of recent answers or a plan to prepare results early. Put the limit, the expected peak and the warning time for a big change in the contract, and ask the contract team to word it.

For illustration, a supplier allows 50 calls a second and your peak needs 200. No test of your code fixes that. The gap must be solved in the design or the agreement.

**The mistake people make:** a simulator that always answers in 20 ms. It tests your hopes, not the supplier.

## Boundaries, trade-offs and anti-patterns

A long review for every small alert makes people tired. An experiment on a weak system makes an outage. So first ask whether today is the right day.

> [!WARNING]
> Never run a chaos experiment without a clear stop condition. A test that you can't stop can cause a real outage.

### When to use it

**Blameless postmortems:**

- After every incident that meets your rules for one, including near-misses. Near-misses are cheaper lessons than outages.
- When the same kind of incident keeps happening. A review of several postmortems together often finds a factor that no single review could find. For example, three small incidents may all have a health check that sees only the process.
- When a customer, regulator or board asks what happened. A good postmortem answers them better than a blame report, because it explains **why it will not happen again**.

**Chaos engineering:**

- When you have made a resilience claim that you have not tested: zone redundancy, failover, retries, fallbacks.
- When a postmortem action says "we fixed X". An experiment that repeats the first failure is the best proof of the fix.
- When your SLOs, alerts and runbooks exist. Chaos without observability (the ability to see what happens inside) is just breaking things.
- When you prepare for a busy period (Black Friday) or a big architecture change (a new region).

### When NOT to use it

Manoj likes the new idea a little too much. "Let's switch off a whole zone tonight," he says. "Real traffic, and we tell nobody. Then we'll know the truth."

"Yes, and our merchants will know it too," Kiran says. "What's normal? What do you expect, and why? When do we stop?"

Manoj thinks for a moment. "One pod," he says. "On Thursday."

Sometimes even one pod is too much, or the wrong tool:

- **Chaos without steady-state signals.** If your dashboards show CPU and memory but not checkout success and p99, you cannot tell whether an experiment hurt users. PulsePay was like this in week 1. It is the same mistake as a **dashboard that only looks good**: lots of green, no meaning. Fix observability first.
- **Chaos when the error budget is used up.** You would spend reliability that you no longer have. Fix the known problems first.
- **Chaos on a system you know is weak.** You may already know the payout-worker does not reconnect. Then fix it first, and run the experiment to prove the fix. Do not run an experiment only to watch a failure you already know.
- **Production chaos before staging chaos.** Start where a mistake is cheap.
- **Chaos that creates too much telemetry.** Do not turn on 100% trace sampling or debug logs for every experiment "to be safe". You will create again the trace bill of week 3 and the Log Analytics bill of month 4. Tag experiment traffic and use your normal sampling. Add a temporary sampling rule for the target service only if you need it.
- **Experiment labels with very many values.** Do not add `experiment_run_id` as a Prometheus label on every metric. That is the `MerchantId` mistake again with a new name. Use markers and a separate small table.
- **Testing for 99.999%.** A service with a 99.9% SLO does not need region failover experiments every week. Match the depth of chaos testing to the SLO. Chasing 99.999% resilience with chaos is as excessive as chasing 99.999% availability.
- **Postmortems just for show.** A 12-page postmortem for a two-minute problem that hurt nobody wastes time and makes people fear the process. Use a short template for small incidents.
- **Postmortems used to judge people.** Never use postmortems, or the number of incidents a person was part of, in performance reviews. As soon as you do, the reports stop.

### Hard boundaries and costs

- **Chaos Studio does not cover everything.** Not every Azure service has a target type. Check the fault library and the list of supported resource types before you design an experiment around a service.
- **Chaos Studio pricing** is based on target actions during experiment runs. No numbers are given here; check the pricing page.
- **The model is changing.** Classic experiments get only critical fixes, and Workspaces and Scenarios is now generally available. Keep experiment definitions in source control as data, so you can move them. Avoid building a lot of automation on preview-only APIs, such as the Chaos Studio extension for AKS.
- **Chaos Mesh is software that you run.** On AKS you install and upgrade Chaos Mesh yourself. Some of its parts have high privileges (its daemon needs access to the host to add network and disk faults). So limit which namespaces it may target, and keep it updated.
- **A zone-down test is only close to real.** Shutting down the VMSS machines of one zone copies the loss of compute there. It does not copy the loss of zone storage, networking or platform services in that zone. Real zone outages can be more complicated.
- **Region failover affects data for real.** You can force a failover of an Azure SQL failover group or Cosmos DB. This can lose recent writes, if copying is asynchronous (delayed) and the failover is forced, not planned. Use planned failovers for drills, unless you want to test data loss handling on purpose.
- **Postmortems cost time.** A full SEV1 review costs PulsePay about two to three working days of one person, from start to end (illustrative). That is cheap compared with another blackout. It is expensive if you do it for every alert.
- **Blameless has legal limits.** Regulated firms may have to keep certain records. Some incidents (fraud, security attacks) involve legal privilege or the police. Agree with lawyers how to handle postmortems for those incidents. The Security track's [secure SDLC and incident response chapter](#sec-devsecops) covers the security side.

## Templates, formulas and queries

Copy what you need: one finished review, two empty forms, and the queries that keep promises visible.

### The PulsePay week-1 blackout postmortem, complete

You and Kiran write this postmortem in month 8, and Amit reads it first. It replaces the draft. It is long on purpose: it is the example that every PulsePay team now copies.

[Chapter 1](#sre-pillars) tells the story of the night. Here it is written the way a postmortem should be. Merchant counts, payment volumes and failure counts are illustrative.

Before anyone else saw it, Amit read it and asked for one change. He wanted his name in the timeline at 03:27, where he connected his change to the outage. "If we're doing this properly, I want people to see that saying it out loud helped."

---

#### PM-2026-001 · Checkout failures for 45 minutes after an acquirer connection limit change

| Field | Value |
|---|---|
| **Status** | Published, actions in tracking |
| **Severity** | SEV1 |
| **Incident window** | Week 1, Thursday, 02:47 to 03:32 UK time (45 minutes) |
| **Services affected** | `payments-svc` (cause), `checkout-api` (where shoppers saw failures) |
| **Services not affected** | `payout-worker`, `merchant-api` read paths, `notification-worker` |
| **Postmortem owner** | Kiran (SRE lead) |
| **Contributors** | Amit, Anjali, Manoj, Pankaj, Kavya, the principal SRE |
| **Review meeting** | Month 8, Tuesday; facilitated by the principal SRE |
| **Written** | Month 8. The incident was not formally reviewed at that time. This document was rebuilt from chat logs, the log of the configuration push script, support tickets and telemetry that was still kept. Some times are accurate to within a minute. |

**Summary**

At 02:44 on Thursday of week 1, a configuration change meant for the sandbox profile reached **production** too. Configuration profiles merged in an order that was not written down. The change reduced the maximum connections from `payments-svc` to the card acquirer from 200 to 4 per pod.

A script sent the change to all six pods at once, outside the deployment pipeline, with no canary and no deployment marker.

A fashion merchant's flash sale and night traffic from the EU brought about 140 authorisations a second, but six pods with four connections each could handle about 69. Requests waited in a queue inside `payments-svc` until the 10-second timeout of `checkout-api` returned 504 errors to shoppers.

Retries made the queue longer. CPU went down and memory stayed the same, so every dashboard stayed green.

PulsePay heard about the incident from a merchant's phone call, 17 minutes after it started. Finding the cause took 23 more minutes. The fix was a rollback of the configuration change.

**Impact**

| Measure | Value (illustrative unless stated) |
|---|---|
| Duration | 45 minutes (02:47 to 03:32) |
| Shape | About half of authorisations could be handled; the rest waited and timed out, and shoppers' retries added load |
| Checkout attempts that failed | about 170,000, including retries |
| Merchants with at least one failed checkout | about 1,300, mostly the flash-sale merchant and EU merchants trading at night |
| Payment volume that failed at first attempt | about £3.4m; an estimated 55% was retried successfully after recovery |
| Checkout availability SLO (99.9% per 30 days, 43.2-minute budget) | About **104%** of the month's budget, if each of the 45 minutes counts as a bad minute (45 ÷ 43.2). Counted by requests it is much higher: about 170,000 failed attempts against a budget of 30,000 failures (about 570%). The conclusion is the same. [Chapter 4](#sre-slos) compares the two ways of counting |
| Merchant support contacts | about 300 in the following 24 hours |
| Status page | Not updated during the incident |
| Data loss | None. Failed authorisations were not completed; no money moved |
| Payouts | Not affected; `payout-worker` doesn't call the acquirer |

**Timeline** (UK time, week 1)

| Time | Event |
|---|---|
| Wed, daytime | The acquirer's sandbox team reports that PulsePay's test environment opens too many network connections to them. Amit takes the task. |
| Wed, afternoon | Amit adds `MaxConnectionsPerServer: 4` to the acquirer client part of the shared configuration file of `payments-svc`, meaning it for the sandbox profile. A colleague reviews the one-line change. No check knows what a sensible production value is, or which profiles the value will reach. |
| Thu 02:44 | The configuration push script sends the change to all six production `payments-svc` pods at once. It runs outside the deployment pipeline: no canary, no automatic rollback, no deployment marker. |
| 02:47 | Demand is about 140 authorisations a second. Capacity is now about 69. Requests wait in a queue for a connection inside `payments-svc`. |
| 02:50 | `checkout-api` calls start hitting their 10-second timeout and return 504s. Shoppers retry. `payments-svc` CPU **drops** from 31% to 18%; memory stays at 41%. |
| 02:51 | Free-text log lines `Error calling acquirer: The operation was canceled.` reach about 500 a minute. No alert watches for them. |
| 02:52 | The alerts channel gets its usual night noise (about 400 alerts a night). Everyone muted it weeks ago. |
| 02:58 | The flash-sale merchant phones PulsePay support. |
| 03:04 | Support escalates to the on-call engineer, Anjali. **PulsePay aware: 17 minutes after impact began.** |
| 03:09 | Anjali opens a bridge call. |
| 03:15 | Fifteen engineers have joined. Nobody is named incident commander. Infrastructure dashboards are green. The "Checkout health" dashboard shows "No data" (as it has for two weeks). The `checkout-api` trace stops at the edge of `payments-svc`. |
| 03:15 to 03:22 | People on the call argue whether the problem is `checkout-api`, `payments-svc` or the acquirer. The `payments-svc` team points out that CPU is at 18%. |
| 03:22 | `checkout-api` is restarted. Failures get worse for about two minutes while new pods start up. |
| 03:27 | **Amit joins, reads the chat history and says:** "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" **Cause identified: 40 minutes after impact began.** |
| 03:29 | The configuration change is rolled back with the push script. |
| 03:32 | Pods take the old value again, the queue empties and checkouts succeed again. **Harm ends: 45 minutes.** |

**Contributing factors**

We found no single root cause. Together, these conditions turned a sensible one-line change into a 45-minute outage.

*Factors that allowed the trigger*

1. **Hidden merging of profiles.** Sandbox, staging and production settings were in one shared file, merged at start-up in an order that nobody had written down. A value meant for one profile could silently apply to all of them.
2. **No check of configuration values.** A production limit on acquirer connections must cover the peak number of parallel calls. Nothing knew this. The peak is about 140 a second × 0.35 s ≈ 49 calls at once, spread over six pods, plus spare room. A limit of 4 was a valid format.
3. **Review could not show the risk.** The change was one line, meant to fix a real sandbox problem. Nothing in the review showed the final value for each environment. Any reviewer would have approved it.

*Factors that widened the blast radius*

4. **Configuration did not go through the release safety checks.** Code went through a pipeline. Configuration went through a script that changed every pod at once, with no canary, no automatic rollback and no record that responders could see.
5. **Every checkout waits for `payments-svc`.** There was no reduced-service mode, so less capacity in `payments-svc` became failed checkouts for every merchant.

*Factors that delayed detection*

6. **No SLO alerts about users.** No alert measured checkout success. Noise in the alert channel hid everything else, and the channel was muted.
7. **Dashboards measured machines, not users or how full things were.** CPU and memory stayed green. CPU even **fell**, which looked like good news. Nothing measured how much of the connection pool was used or how long the queue was.

*Factors that delayed diagnosis and recovery*

8. **Logs without structure.** The acquirer errors were free text with no merchant, trace ID, pool name or waiting time, mixed with the logs of every other service.
9. **A metric with too many values emptied the key dashboard.** A `MerchantId` label was added two weeks before. The intention was good: the sales team could see a chart per merchant. It made the queries of the checkout dashboard fail.
10. **Broken traces.** `payments-svc` used a different tracing SDK from `checkout-api`. So traces stopped exactly at the place where the problem was.
11. **Changes could not be seen during the incident.** The responders had no view of recent deployments and configuration pushes across services.
12. **No incident command structure.** Fifteen people joined. Nobody was asked to lead, to investigate `payments-svc` in particular, or to communicate. A restart of the wrong service, which seemed sensible, made things worse.
13. **No customer communications role.** The status page wasn't updated.

**What went well**

- After people suspected the change, it was confirmed and rolled back within two minutes, and recovery followed within five.
- Amit said that his change might be the cause, in front of 15 people, on a stressful call in the middle of the night. That one action ended the incident. We want everyone to feel safe to do exactly this.
- Anjali opened a call within five minutes of being told, although she had weeks of tiredness from alerts.
- No money moved wrongly. Failed authorisations failed cleanly.

**Where we got lucky**

- The change arrived at night. At the UK evening peak, demand is higher (for example, about 1.6 times the flash-sale level), so the failure would have been worse and faster.
- The flash-sale merchant phoned. Without that call, nobody at PulsePay might have noticed until morning.
- Amit was still awake and saw the call. If he had been asleep, finding the cause would probably have taken much longer.
- `payout-worker` does not call the acquirer, so payouts were not affected. That separation was by chance, not by design.

**Action items**

| ID | Action | Level | Priority | Owner | Due | Status |
|---|---|---|---|---|---|---|
| A1 | One configuration file per environment, no hidden profile merging; CI shows the final configuration per environment | Eliminate | P0 | Manoj | Done month 2 | Closed |
| A2 | Rules for `payments-svc` configuration with allowed ranges per environment (production acquirer limit at least 50 per pod); CI enforces this for every service | Guardrail | P0 | Amit | Done month 2 | Closed |
| A3 | Pull requests show how the final configuration changes in each environment, so reviewers see which environments change | Guardrail | P1 | Manoj | Done month 3 | Closed |
| A4 | Configuration goes through the deployment pipeline with the canary controlled by the SLO (1%, 10%, then all) and automatic rollback if the budget burns; the push script is removed | Guardrail | P0 | Amit | Done month 2 | Closed |
| A5 | Sandbox and production are deployed in separate steps, with a waiting period between them to watch for problems | Eliminate | P1 | Manoj | Done month 3 | Closed |
| A6 | Checkout success-rate and p99 SLOs with multi-window burn-rate paging | Detect | P0 | Kiran | Done month 3 | Closed |
| A7 | Structured logging and one OpenTelemetry setup across services, so traces cross `payments-svc` | Detect | P1 | Kiran | Done month 3 | Closed |
| A8 | A limit on the number of label values per metric; CI rejects IDs with no limit, such as `MerchantId`, as metric labels | Guardrail | P1 | Manoj | Done month 2 | Closed |
| A9 | Deployment and configuration markers on every service dashboard, and a "recent changes" panel in the incident channel | Detect | P1 | Manoj | Done month 4 | Closed |
| A10 | Metrics for use and waiting time, with alerts, for every connection pool (acquirer, SQL, HTTP clients) | Detect | P1 | Amit | Month 9 | Open |
| A11 | Incident command roles, severity matrix and status-page duty (see [Chapter 8](#sre-incident-command)) | Procedure | P0 | Pankaj | Done month 6 | Closed |
| A12 | Postmortem facilitator training for six engineers, including blameless interviewing | Training | P2 | Kiran | Month 10 | Open |

Most of these actions were finished between month 1 and month 6, as part of the SRE programme, before this postmortem was written. They are listed here so the link between incident and action is clear.

**Lessons**

1. A change is only as safe as its **weakest** way of reaching production. Ours was configuration.
2. Waiting does not use CPU. If nothing measures how full things are and what users feel, the first alert is a phone call from a merchant.
3. The person closest to the change is the most valuable person on the incident call. Make it safe for them to speak.

**Supporting queries:** see the KQL in the templates section of this chapter, run on `law-pulsepay-prod` for the time of the incident.

---

That is the document that Vikram takes to the board. The chair of the risk committee asks one question: "What's the status of A10?" That is the right question.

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
    03.27 : Amit connects his change
  section Recovery
    03.29 : Change rolled back
    03.32 : Checkout recovered
```

### The blank postmortem template

Copy this into your wiki. The headings are fixed, so postmortems can be searched and compared. Delete the guidance in italics as you write.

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

A **short template** for SEV3 incidents and near-misses keeps the process cheap: summary, impact, short timeline, contributing factors (bullet list), actions. It takes twenty minutes to write, and there is no review meeting unless someone asks for one.

Anjali's stopped payout-worker was written up with the short template as PM-2026-031, a near-miss, and it was used in GameDay 1.

### Running the review meeting

The review meeting is where a blameless culture is won or lost. Rules for the facilitator:

1. **Start with the prime directive.** Norm Kerth's "prime directive" for team reviews works well. Whatever we find, we believe that everyone did the best job they could, given what they knew at the time, their skills, the resources available and the situation.
2. **No "should have" about people.** "He should have tested it" becomes "what would have let anyone test this?". "She should have noticed" becomes "what would have made this easy to notice?".
3. **Ask "how", not "why".** "Why did you do that?" sounds like blame. "How did you decide what to do next?" invites a story.
4. **Look for the second story.** The first story is "Amit changed a value". The second story is how several things combined: the merge order of the shared file, a one-line review, the push script and the green dashboards.
5. **Protect the people closest to the incident.** Talk to them in private first. Let them review the document before it is published.
6. **End with actions and owners**, ordered using the hierarchy of controls.

**The everyday comparison:** an air accident investigator talking to a pilot. The investigator's job is not to get a confession. It is to see the cockpit as the pilot saw it at that moment: which lights were on, what the checklist said, what the radio said.

Every question that sounds like blame makes the picture less accurate.

> **Boundary check:** a facilitator can protect the meeting but not the whole organisation. If a manager later uses something said in the review against someone, no meeting method will rebuild the trust. The process needs a clear rule, supported by leaders, that review content is never used in performance or disciplinary decisions.

> **Interview tip:** You may be asked "how do you run a blameless postmortem?" Describe a real meeting technique (the prime directive, "how did it make sense at the time", the substitution test).
> Also describe a real follow-through method (action SLOs, repeat-incident rate). Most candidates only describe the document.

### Action-item follow-through: tracking and KQL

PulsePay's action items are in Azure Boards with a `postmortem` tag, a priority field and a due date. A small scheduled job copies them every day into a custom Log Analytics table, `PostmortemActions_CL`, through the Logs Ingestion API.

So the same workbook that shows SLOs also shows follow-through. The column names below are PulsePay's own choices.

Follow-through SLO by priority, for actions due in the last 90 days:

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

The oldest open P0 and P1 actions per team, for the weekly review:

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

Repeat-incident rate: incidents whose tagged contributing factors match an open action from an earlier postmortem. PulsePay tags each contributing factor with a short code (`cfg-no-validation`, `no-slo-alert` and so on) in a second table, `PostmortemFactors_CL`:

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

Vikram points at the team with the most rows. "What's wrong with them?"

"Perhaps nothing," Kiran says. "They may simply have had the most incidents to learn from. Use this to see late promises, not to rank teams."

### The chaos experiment card

Every experiment, from a GameDay exercise to an automatic weekly run, starts as a one-page card in the code repository, next to the experiment definition:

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

"So you want to spend my error budget on purpose?" Divya asks. She needs it for new releases.

"A little of it," you say. "And you'll know how much before we start."

The checkout SLO is 99.9% per 30 days:

- Total budget: 30 × 24 × 60 × 0.001 = **43.2 minutes** of full outage, or 0.1% of requests.
- PulsePay's rule: chaos experiments may use at most **10%** of a service's monthly budget, so **4.32 minutes** for checkout. And none at all if more than 50% of the budget is already used that month.

This is how to turn that into an abort limit for a 20-minute experiment that affects 10% of checkout traffic:

- Use requests, not minutes. PulsePay handles about 30 million checkout requests in 30 days (illustrative), about 11.6 a second on average. The 0.1% budget is **30,000 failed checkouts**. The chaos share (10%) is **3,000**.
- The experiment reaches 10% of traffic for 20 minutes at average traffic: 11.6 × 0.1 × 1,200 seconds ≈ **1,390 checkouts** at risk.
- Even if every one of them failed, the experiment would use 1,390 ÷ 30,000 ≈ **4.6%** of the monthly budget, below the 10% limit. So this experiment fits, with room to repeat it once.
- If you ran the same fault on 100% of traffic, about 13,900 failures would be at risk, 46% of the month's budget. That is not a chaos experiment; it is an outage that you planned.

The general formula:

```plaintext
budget_fraction_at_risk = (exposed_traffic_share × duration_seconds × request_rate)
                          ÷ (period_seconds × request_rate × (1 − SLO))
                        = (exposed_traffic_share × duration_seconds)
                          ÷ (period_seconds × (1 − SLO))
```

With 10% of traffic, 1,200 seconds, a 30-day period (2,592,000 seconds) and a 99.9% SLO: (0.1 × 1,200) ÷ (2,592,000 × 0.001) = 120 ÷ 2,592 = **4.6%**. The request rate drops out of the formula. So you can easily calculate this in your head before a GameDay.

> **Boundary check:** the formula assumes average traffic, and that the experiment's failures are the only ones in that time. At the lunchtime peak, traffic is several times the average, so the same 20 minutes reaches several times as many checkouts. For example, at three times the average, 4.6% becomes about 14%, and the experiment no longer fits. Use the expected traffic for the real time slot. Also subtract what this month's incidents have already used before you decide that the experiment fits.

> **Mini-challenge:** `payout-worker` has a 99.5% SLO over 30 days. You want to run a 15-minute experiment in production that drops the Service Bus link and affects 100% of payout processing. What share of the monthly payouts error budget is at risk if every payout in that time misses its target?
>
> <details><summary>Answer</summary>
>
> (1.0 × 900) ÷ (2,592,000 × 0.005) = 900 ÷ 12,960 ≈ **6.9%**. This fits inside a 10% limit, but only just, and only if the budget is not already half used.
> In practice, PulsePay runs this experiment on one of the three worker copies first (about 2.3% at risk). The reason is that merchants see a payout that misses its 15-minute target as a delay.
>
> </details>

### KQL for steady state and abort checks

A steady-state check before and during an experiment: checkout success rate and p99 per minute.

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

The abort rule as a log search alert (checked every minute over the last 2 minutes). It fires if both minutes break either limit.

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

Compare experiment traffic with normal traffic. PulsePay tags requests that go through a faulted dependency with a span attribute, `chaos.experiment_id`. It appears in `Properties` (a dynamic column) in `AppRequests`:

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

Chaos Studio's own experiment markers: if you send the diagnostic logs of the experiment resource to the workspace, its run events go into a resource-specific table or `AzureDiagnostics`. Table and column names differ between API versions, so treat this as shape only and check the current docs:

```kusto
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.CHAOS"
| project TimeGenerated, Resource, OperationName, ResultType
| order by TimeGenerated desc
```

## Azure and code implementation

Everything below is for PulsePay's production cluster `aks-pulsepay-prod-uks` in UK South, with UK West as the disaster recovery region. API versions and fault names change often in Chaos Studio, and the service is moving to a new model.

So treat every Bicep and REST example here as **shape only — check the current docs** before you deploy it.

### 1. Install Chaos Mesh on AKS, limited to opted-in namespaces

Chaos Studio's AKS faults use Chaos Mesh, which you install yourself. PulsePay turns on the namespace filter of Chaos Mesh, so it can only touch namespaces that carry a clear annotation (a label that opts them in). This is a free safety control.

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

Registering targets is the list of what is allowed. Here, the AKS cluster gets three Chaos Mesh capabilities, and the payments Cosmos DB account gets failover. Nothing else in the subscription can be faulted.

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

The experiment identity then needs Azure RBAC on each target:

- for Chaos Mesh faults, a role that can create Chaos Mesh resources in the cluster (the docs name an AKS cluster admin role);
- for VM scale set shutdown, a VM contributor role on the scale set;
- for Cosmos DB failover, a Cosmos DB operator role on the account.

Give these at the smallest scope, and check the current docs for the exact roles.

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

The `jsonSpec` is a Chaos Mesh definition. `mode: 'one'` picks one matching pod at random. `fixed` with a `value`, `fixed-percent` and `all` make the blast radius bigger step by step.

### 4. Latency injection: 600 ms on `fraud-svc`

It has the same shape, with a network delay definition. This is the GameDay 1 experiment that found the timeout multiplied by retries.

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

Two warnings. First, `mode: 'all'` on `fraud-svc` affects every caller of `fraud-svc`, not only checkout. You accept that blast radius.

Second, a network delay on the pods also slows their outgoing calls, including to their own database. This can make the fault worse than "fraud-svc is slow". Read the Chaos Mesh docs about the `direction` and `target` options if you need to narrow it.

### 5. Zone failure: shut down one zone of the AKS node pool

AKS node pools are VM scale sets in the cluster's node resource group. The VMSS shutdown fault of Chaos Studio can filter machines by availability zone, which copies the loss of compute in one zone.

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

Watch these while it runs. Watch checkout SLIs, and pods going to `Pending` and then starting again in zones 2 and 3. Watch the node count of the cluster autoscaler. Check whether every service's PodDisruptionBudget and topology spread rules worked as designed.

The [pod lifecycle chapter](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) explains why a sudden shutdown skips the clean shutdown path that drains and PDBs protect. That is exactly why you test it.

> **Watch out!** VMSS shutdown affects compute only. It does not touch zone-redundant Azure SQL, Redis or Service Bus. To test how the data layer behaves when a zone fails, you need separate faults or a planned failover. Read each service's zone redundancy docs to know what a real zone loss does.

### 6. Region failover drill: a runbook, not a single fault

There is no single "fail the region" button. A region drill is a runbook of planned failovers, each watched with its own SLIs. PulsePay's drill in month 10 moves checkout from UK South to UK West:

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

Service Bus needs its own plan. The classic geo-disaster recovery alias copies **only the structure** (queues, topics, subscriptions), not the messages. So payouts in progress stay in the old namespace until it comes back.

Newer geo-replication options copy messages too; check their current status and limits in the docs. The maths of combined SLAs and the levels of disaster recovery are in [the Azure BCDR chapter](#az-bcdr/h-the-dr-ladder-four-strategies-and-what-they-cost). The Messaging track has [failover drills](#messaging-operations/h-9-failover-drills) for brokers.

In a region drill, you measure more than "did it work":

| Measure | How | PulsePay target (illustrative) |
|---|---|---|
| Achieved RTO | First failed checkout to first sustained 99.9% minute in UK West | Under 30 minutes |
| Achieved RPO | Last committed transaction in UK South vs first in UK West, reconciled | Zero for planned failover |
| Telemetry continuity | Did traces, logs and alerts keep flowing from UK West into `law-pulsepay-prod`? | No gap over 2 minutes |
| Runbook accuracy | Steps that failed, were missing or needed a person who was not there | No surprises by the third drill |

Teams often forget telemetry continuity. Your only Log Analytics workspace, OTel Collector gateway or Grafana may be in the region you are leaving. Then your first real region outage is also an observability outage. The [Tier 3 interview bank](#sre-interview-tier3) works through this design question in detail.

**In plain English:** a region drill moves real production traffic to your second region on purpose, step by step. It proves that the disaster recovery plan works and measures how long it really takes.

**The everyday comparison:** a hospital practises moving one ward to another building. Moving the patients is the easy part to imagine. The hard parts are the ones nobody practises.
Do the records follow the patients? Do the phones still ring in the right place? Are the people who know the procedure working that day?

> **Mini-challenge:** in the month-10 drill, the first failed checkout is at 10:02, and the first stable 99.9% minute in UK West is at 10:26. Log Analytics shows no data from UK West between 10:09 and 10:16. Did the drill pass?
>
> <details><summary>Answer</summary>
>
> Not completely. The measured RTO is 24 minutes, within the 30-minute target. But telemetry continuity failed: a gap of 7 minutes against a target of 2. Also, the gap is inside the recovery time, so the 24 minutes is less certain than it looks. Record the RTO as met and telemetry continuity as failed, and give the gap a P1 action. A drill that finds a gap is a successful drill.
>
> </details>

### 7. Start, watch and cancel an experiment

Experiments are started and cancelled through Azure Resource Manager. The `az chaos` CLI that wraps these calls is in **preview**. So PulsePay's pipelines call the REST API through `az rest`, which is stable and easy to audit:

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

If you try the preview CLI, run `az chaos --help` to see the current commands; names may change before general availability.

### 8. Automatic abort: alert, action group, Function, cancel

The abort query from the templates section runs as a log search alert every minute. Its action group calls a Function over HTTP. The Function cancels any chaos experiments that are running. Its managed identity may cancel experiments in `rg-pulsepay-chaos` and nothing else.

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

Test the abort path before you depend on it. Run a harmless experiment, fire the alert by hand, and confirm that the cancel happens within two minutes. An abort that was never tested is only a hope, not a control.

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

Sometimes an experiment affects only part of the traffic (for example, a fault inside the app behind a feature flag). Then tag the affected requests, so you can compare the two groups. PulsePay puts the experiment ID into **baggage** where the fault is added, so it travels with the trace. Each service copies it onto its own spans.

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

Where the fault is added (in `checkout-api`, behind a flag):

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

Then make sure that experiment traces survive sampling, **without** raising sampling to 100%. PulsePay's OTel Collector gateway, owned by Manoj, keeps every trace that has this attribute:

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

The `chaos.experiment_id` attribute is a span attribute with only a few values, so it is safe. It must **not** become a Prometheus metric label with an ID for each run.

### 10. Annotate Grafana from a small runs table

Every experiment start and stop writes one row to a custom table, `ChaosRuns_CL`, through the Logs Ingestion API (the pipeline step that calls `start` also writes the row). In `amg-pulsepay`, each service dashboard has an annotation (marker) query on the Azure Monitor data source:

```kusto
ChaosRuns_CL
| where TimeGenerated between ($__timeFrom() .. $__timeTo())
| project TimeGenerated, EndTime, ExperimentId, Target, Summary
```

Now every SLI panel shows a shaded area during an experiment. Nobody opens an incident for a GameDay, or ignores a real incident as "probably the GameDay".

### Production checklist

**Postmortems**

- [ ] Written rules for when a postmortem is needed, including near-misses; anyone can start one.
- [ ] A full template and a short template, in the wiki, with fixed headings.
- [ ] A named owner per postmortem, and a draft within 5 working days.
- [ ] Trained facilitators; the prime directive read at the start of every review.
- [ ] Contributing factors grouped by trigger, blast radius, detection and recovery; never "root cause: human error".
- [ ] Actions sorted by the hierarchy of controls, each with one owner, a due date and a priority.
- [ ] Follow-through SLOs (P0 95% in 14 days, P1 90% in 30 days, P2 75% in 90 days) on a dashboard that leaders see.
- [ ] Repeat-incident rate measured monthly.
- [ ] Postmortems published to all of engineering; never used in performance reviews.
- [ ] The people closest to the incident review the document before it's published.

**Chaos engineering**

- [ ] Steady-state SLIs and dashboards exist for every service you experiment on.
- [ ] Chaos Mesh namespace filter on; only namespaces that opted in can be faulted.
- [ ] Targets registered through IaC (infrastructure as code) with the service owner's approval; capabilities turned on one by one.
- [ ] A separate experiment identity with least-privilege roles per target.
- [ ] An experiment card with hypothesis, "because" clause, blast radius and abort conditions for every experiment.
- [ ] Automatic abort (alert, action group, cancel) tested end to end.
- [ ] Error-budget gate: no production chaos on a service with more than 50% of its monthly budget spent.
- [ ] Experiment annotations on dashboards and a `ChaosRuns_CL` record for every run.
- [ ] Zone failure tested at least every three months; region failover practised at least twice a year, including telemetry continuity.
- [ ] Experiment definitions in source control, so moving from classic experiments to Workspaces and Scenarios is a move, not a rewrite.

## War stories

In each of these stories, somebody's command is only the beginning. Look for what was waiting behind it: a tool, a backup, a stop button.

> **War story:** *The typo that was not the cause.* In 2017, a large cloud storage service in one US region was down for several hours. An engineer followed a standard written procedure and ran a command to remove a few servers. A typing mistake in the input removed far more. The provider's public summary did not stop at the typo. It looked at the tool that allowed too much capacity to be removed too fast. It looked at parts of the system that had not been fully restarted for years and took much longer than expected to recover. And it looked at a status dashboard that itself depended on the failing service. The actions were safer tools and faster recovery, not retraining one person. **Lesson:** the best public postmortems treat the human action as the start of the story. (Source: AWS, *Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region*, 2017.)

> **War story:** *Five backup methods, and none of them working.* Also in 2017, a company that hosts code lost hours of data from its production database. An engineer was working late on a data copying problem under heavy load, and ran a delete command on the wrong server. The company showed its recovery live and published a detailed postmortem. The surprising finding was not the command. Several backup and copying methods had been failing silently or were set up wrongly, so the newest usable copy was hours old. **Lesson:** "where we got lucky" and "what we thought was protecting us" matter as much as the trigger. Recovery methods need their own tests: chaos experiments and restore practice. (Source: GitLab, *Postmortem of database outage of January 31*, 2017.)

> **War story:** *The delay fault that lasted longer than its stop button.* A team ran an agent-based network delay fault on some VMs, with a length of 60 minutes "to be safe".
> The exclusion list did not include the address that the chaos agent used to talk to the control plane. The fault slowed the agent's own checks so much that the cancel command took many minutes to arrive. The team ended up restarting VMs by hand.
> **Lesson:** keep faults short (you can always run them again). Exclude the agent's own traffic where the fault allows it. Test your abort path on a harmless experiment first.

## Interview corner

Practise explaining blameless reviews and safe testing. Try your answer before you read the model.

**Q1. What does "blameless" actually mean, and isn't it just avoiding accountability?**

Blameless means the review assumes people acted sensibly with what they knew. It looks for the conditions in the system that made a harmful action easy and a harmful result possible.

It does not remove responsibility; it puts it where it helps. Teams are responsible for fixing the system, and action items have owners and due dates with their own SLO.

The practical reason is information. If people expect punishment, they hide mistakes and near-misses, and you lose the data that prevents the next incident. Truly harmful or reckless acts are rare, and managers handle them privately, outside the postmortem.

**Q2. Your CEO reads a postmortem that says "root cause: human error". What do you tell them?**

"Human error" is where the investigation should start. I would ask how the action made sense at the time, and use the substitution test (would another good engineer have done the same in that situation?). Then I would look for contributing factors: missing checks, a release path without a canary, slow detection, confusing dashboards.

Then I would order the fixes using the hierarchy of controls: first remove the danger or add a built-in guardrail, then detection, and procedure and training last. At PulsePay, a "human error" draft about a connection limit change became twelve actions, and none of them depended on that engineer being more careful.

**Q3. Walk me through designing a chaos experiment for a payments API.**

Choose a real risk, ideally from a postmortem or a map of dependencies: for example, the fraud service becoming slow.

- **Steady state**, in user words: checkout success at 99.9% or above and p99 under 800 ms.
- **Hypothesis** with a "because": checkout holds because the fraud call has a 300 ms total time limit and then uses a score from rules only.
- **Blast radius**: staging first, then 10% of production traffic through a flag, for 20 minutes, not at peak time.
- **Error budget cost**: (0.1 × 1,200) ÷ (2,592,000 × 0.001) ≈ 4.6% of the month's budget.
- **Abort conditions**: success below 99.5% or p99 above 2 s for two minutes, or anyone says stop.

Automate the abort with an alert that cancels the experiment. Tag the affected traffic so you can compare the groups. If the hypothesis fails, stop, and treat it like an incident review with actions.

**Q4. Service-direct vs agent-based faults in Azure Chaos Studio: what's the difference, and which would you use on AKS?**

Service-direct faults act through the resource's control plane, with nothing installed in your software. Examples: Cosmos DB failover, VM scale set shutdown (optionally by zone), NSG rules, and AKS faults that Chaos Studio runs through Chaos Mesh.

Agent-based faults need the Chaos Studio agent installed in a VM's operating system. They can do things the control plane cannot, like CPU pressure, killing processes and network delay inside the machine.

On AKS I would use the Chaos Mesh faults (pod kill, network delay, DNS faults, stress), with its namespace filter on. I would add VMSS shutdown filtered by zone to copy a zone outage.

I would also say that the model is changing. Workspaces and Scenarios is now generally available, the `az chaos` CLI is in preview, and classic experiments get only critical fixes. So I keep definitions in source control and avoid depending heavily on preview APIs.

## Check your understanding

1. The draft's action list is "training, approvals, no night-time changes, reminders". Using the hierarchy of controls, what's wrong with it?

<details><summary>Answer</summary>

Every action is at the bottom of the hierarchy (procedure and training). So none of them would have stopped the change reaching production.
A healthy list starts with removing the danger and adding guardrails (one file per environment, value checks, config through the canary pipeline). It adds detection (SLO paging, change markers).

</details>

2. Apply the substitution test to Amit's change. What does the answer tell you?

<details><summary>Answer</summary>

Another good engineer, with the same unwritten merge order and no view of changes per environment, would very likely have done the same. So the problem is in the conditions, and the fixes belong there.

</details>

3. Why is "Root cause: human error" a poor finding even when the human action is real?

<details><summary>Answer</summary>

It stops the investigation at the first person, hides the contributing factors that turned one action into an outage, and teaches everyone to stop reporting. The action is the start of the story, not the end.

</details>

4. You want to run a 10-minute fault on 20% of checkout traffic, with a 99.9% SLO over 30 days. What share of the month's budget is at risk if every exposed request fails?

<details><summary>Answer</summary>

(0.2 × 600) ÷ (2,592,000 × 0.001) = 120 ÷ 2,592 ≈ 4.6%. This is the same as 10% for 20 minutes, because traffic share × time is what matters.

</details>

5. An abort rule is a Log Analytics query evaluated every minute. Why might it fire later than you expect, and what would you use for a fast abort?

<details><summary>Answer</summary>

Log data can take minutes to arrive, so the query sees the damage late. For fast stops, use metric alerts on managed Prometheus or platform metrics, and keep log queries for more detailed checks.

</details>

6. A Chaos Mesh network delay on `fraud-svc` with `mode: 'all'` makes checkout slower than the hypothesis predicted, even with the timeout fix in place. Name one reason the blast radius might be bigger than intended.

<details><summary>Answer</summary>

The delay also applies to the pods' outgoing traffic, including the calls of `fraud-svc` to its own database. So the service gets slower than "600 ms added". Also, every caller of `fraud-svc` is affected, not only checkout. Make the blast radius smaller with the `direction` and `target` options of Chaos Mesh.

</details>

## Key takeaways

1. **Blame destroys data.** One document that blamed a person cost PulsePay an incident record within a day. You need psychological safety to see what happens in your system.
2. **Contributing factors, not a root cause.** Group them by what allowed the trigger, made the blast radius bigger, delayed detection and delayed recovery.
3. **"Human error" starts the investigation.** Ask how it made sense at the time, and apply the substitution test.
4. **Fix the system, high in the hierarchy.** Remove and guard before you detect; detect before you add procedures; train last.
5. **Follow-through has an SLO.** Owners, due dates, on-time closure by priority, and the repeat-incident rate.
6. **Chaos engineering is a controlled experiment.** It needs a steady state in user terms, a hypothesis with a "because" and a small blast radius. It needs written abort conditions, and an error-budget allowance worked out in advance.
7. **GameDays test people and signals as well as systems.** Run them with roles, a scribe and a talk straight afterwards.
8. **Azure Chaos Studio isn't retiring, but it is changing.** Workspaces and Scenarios is now generally available; classic experiments get critical fixes only. Keep experiments as code.
9. **Test zone and region failure for real,** including whether your telemetry survives the failover.
10. **The best postmortem ends with an experiment** that proves the fix.

## Next steps

- [Chapter 8 · Calm incident command and on-call](#sre-incident-command)
- [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos)

## Sources

- Google, *Site Reliability Engineering* (O'Reilly, 2016), especially the chapters on postmortem culture and on managing incidents. Also *The Site Reliability Workbook* (O'Reilly, 2018), the chapter on postmortem culture: https://sre.google/books/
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
