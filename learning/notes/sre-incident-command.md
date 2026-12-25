---
title: Chapter 8 · Calm incident command and on-call
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay turned a confused 76-minute SEV1 card-network slowdown into an incident practice it can repeat. It covers a SEV1 to SEV4 severity matrix, the Incident Commander, Tech Lead, Communications Lead and Scribe roles, the first 15 minutes, war-room rules, how often to update the status page and templates for it, escalation, handovers, on-call health and alert budgets, measuring and automating toil, runbook automation with Azure Automation, Logic Apps and Functions, and Azure SRE Agent as an assistant that a person supervises.
---

Twenty-two clever people are on one call. Three of them give orders, and two of the orders don't fit together. Outside, merchants wait for a single sentence. After this page, you can run a call like that calmly: who decides, who repairs, who talks, and what happens in the first 15 minutes.

## Learning objectives

After reading this page, you'll be able to:

- Choose a severity level for an incident
- Explain the roles of the Incident Commander, Tech Lead, Communications Lead and Scribe
- Follow the steps of the first 15 minutes
- Write status updates and hand over to another person
- Reduce toil and keep on-call healthy

## In short

An incident (an urgent problem that harms customers) needs a small team that exists only for a short time, to stop the harm. Like any team, it fails without clear roles, one person who decides, and a regular rhythm of updates.

Most long outages are not long because the problem was hard. They are long because nobody was in charge, everyone debugged at once, and people who needed news did not get it.

**Incident command** is the fix. It copies the Incident Command System (ICS) of the emergency services, as adapted by Google's SRE practice and most experienced on-call teams:

- **One Incident Commander (IC)** owns the incident and makes the decisions. The IC does not debug.
- **A Tech Lead** (also called the ops lead) leads the investigation. All changes to production go through this person.
- **A Communications Lead** owns every update: status page, merchants, senior managers.
- **A Scribe** writes down the timeline, decisions and actions.

Around these roles there are some tools:

- a **severity matrix** (a table of levels) that decides how big the response is;
- a script for the **first 15 minutes**;
- **war-room etiquette** (rules of behaviour during a live incident);
- a regular **status page** schedule with ready-made templates;
- clear **escalation** (asking for more help) paths;
- **handovers** that do not lose information.

The second half of this chapter is about the people on call (the people who get the alerts). **On-call health** means a reasonable amount of work, an **alert budget** (a limit on alerts), fair (and legal) pay, and a schedule that does not depend on heroes.

**Toil** is manual, repeated work that a machine could do and that grows with the business. PulsePay measures it and then automates it with Azure Automation, Logic Apps or Azure Functions. A person always approves anything risky.

**Azure SRE Agent**, generally available since March 2026, can help with investigation, but it is an assistant to the IC, not a replacement.

> 🔗 **Deep dive:** security incidents follow a similar but different process, with forensics and duties to inform authorities. See [Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle) and [Template 4: Incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix). Messaging playbooks for 3 AM are in [The 3 AM playbook](#messaging-operations/h-7-the-3-am-playbook). Every SEV1 and SEV2 is followed by a blameless postmortem (a review that blames no person), covered in [Chapter 9](#sre-postmortems-chaos).

## Words you need

| Word | Simple meaning |
|---|---|
| Incident | An urgent problem that harms customers or money |
| Severity (SEV1 to SEV4) | How serious the incident is. SEV1 is the worst. |
| Incident Commander (IC) | The one person who leads and decides |
| Bridge / war room | The voice call and chat channel used during an incident |
| Page | An urgent alert that wakes the on-call person |
| Acknowledge | Confirm "I have seen the alert" |
| Mitigation | An action that reduces the harm, even without a full fix |
| Failover | Switching to a backup system or route |
| Rollback | Going back to the previous version |
| Acquirer | The bank that sends card payments to the card networks |
| Status page | A public page that tells customers about problems |
| Runbook | Written steps for a known task |
| Postmortem | A written review after the incident |
| Toil | Repeated manual work that could be automated |
| Rota | The schedule that says who is on call and when |

## The 3:00 AM outage

Everybody in this story is good at their job. Count how often that helps.

Not every 3 AM outage happens at 3 AM. This one started at 17:48 on payday Friday (the day people get their salary). At this hour, PulsePay's merchants take more card payments than at any other hour of the month.

At 17:52 Anjali is standing on a crowded train on the way home. Her phone buzzes twice: "Checkout SLO, fast burn, Sev1 alert". She gets off at the next stop, opens her laptop on a bench on the platform and connects it to her phone's internet.

Around her, half of London is buying dinner with a card. Within 15 minutes, about one in six of those payments, if it goes through PulsePay, will fail.

At the worst moment, checkout's technical success rate was 84%. Against the 99.9% SLO from [Chapter 4](#sre-slos), a 16% error rate is a burn rate of 160. That means errors use the error budget 160 times too fast.

At that speed, a whole 30-day error budget lasts 30 × 24 ÷ 160 = **4.5 hours**. Every minute of confusion that evening cost real money.

### Month 6, Friday 17:48: one card scheme slows down

PulsePay sends card authorisations (requests to approve a payment) through two acquirers. These are the banks that connect merchants to the card networks; the [Finance track explains the four-party card model](#fin-payments/h-the-four-party-card-model). Each card scheme (card network) has a primary acquirer and a secondary (backup) one.

For one of the two large schemes, call it **scheme B**, the primary is acquirer 1.

At 17:48, acquirer 1's connection to scheme B became bad. Authorisations did not simply fail. They became slow: p99 went from 600 ms to 9 seconds, and about 39% reached the timeout of `payments-svc`.

Retries added more load. The technical success rate of card payments on scheme B fell from 99.6% to **61%**. Across all of checkout, it fell to **84%**.

Where does 84% come from?

- Scheme B had about 41% of the card volume that evening (illustrative).
- Scheme A stayed at about 99.6%.
- The mix is 0.41 × 61% + 0.59 × 99.6% ≈ **84%**.

One scheme that fails badly can push the *whole* checkout below the SEV1 line. This is why the severity changed during the incident.

"So is it slow, or is it broken?" a support agent asks.

For a customer who looks at a turning wheel, that's the same thing.

### 17:52 to 18:42: fifty minutes without a status update

The fast-burn page reached **Anjali** at 17:52. She acknowledged it in a minute, opened the incident channel and wrote "checkout errors rising, investigating". That was the last clear thing that happened for some time.

```mermaid
timeline
  title Month 6, the payday SEV1 as it actually happened
  section First half hour
    17.48 : Acquirer 1 to scheme B degrades
    17.52 : Fast-burn page to Anjali
    17.55 : Bridge opens, six people join
    18.05 : Pankaj orders a deploy freeze and a rollback
    18.08 : Vikram joins and questions engineers directly
    18.12 : Manoj chases high CPU on the AKS nodes
  section Second half hour
    18.20 : Unrelated checkout-api release rolled back
    18.24 : Cold caches add a burst of errors
    18.31 : Amit's query isolates scheme B on acquirer 1
    18.38 : Acquirer 1 status page confirms degradation
    18.42 : First PulsePay status page post
  section Recovery
    18.50 : Hand-edited routing config breaks scheme A for three minutes
    18.58 : Corrected edit routes scheme B to acquirer 2
    19.04 : Checkout technical success back above 99.5 percent
```

*Seventy-six minutes of harm to customers. The fix took eight minutes once the right person had the right proof. In the other sixty-eight minutes, the company got in its own way.*

"Do we wait, or do we change something?" somebody asks on the call.

"Wait," says one voice. "Change it," says another, at the same moment.

The review listed what went wrong:

- **Twenty-two people joined the bridge** (the call), and nobody was in charge. Three people gave instructions, and two of the instructions disagreed.
- **Pankaj**, Head of Operations, ordered a deploy freeze (no new releases) and a rollback of the newest `checkout-api` release within 13 minutes. It was an understandable reaction, but there was no proof for it. The rollback restarted every `checkout-api` pod, cleared their in-memory caches and added a burst of errors on top of the real problem.
- **Divya**, Head of Product, asked for an ETA (expected time of the fix) every five minutes. Each question took an engineer away from the investigation to say "we don't know yet".
- **Vikram**, the CTO, joined at 18:08. He wanted to help, so he asked engineers directly what they saw. Four separate conversations started at the same time.
- **Manoj** spent twenty minutes on high CPU on the AKS nodes (servers). This was only a *symptom*: retries against a slow acquirer were using the CPU.
- **Kavya**, who owns the status page, got emails from merchants and had nothing to tell them. Nobody had told her what was broken. The first public post went up at **18:42, fifty minutes after the page**, and said only "investigating".
- **Amit**, who knows the payments path best, found the proof at 18:31 with the query by scheme and acquirer from [Chapter 7](#sre-kql). Then he fixed it by editing a JSON routing document by hand in Azure App Configuration, during a SEV1, with twenty people talking. The first edit had a typing mistake that broke scheme A routing for three minutes.
- **Nobody kept a timeline.** The review rebuilt it from chat logs and Grafana notes, and argued for two days about when things happened.

### Monday: "we had twenty-two people and no one in charge"

Vikram started the review with the line above. Then he said the more important thing: "That includes me. I made it worse by joining the bridge and asking questions. Tell me where I should be next time."

Amit's hand edit was the riskiest moment of the evening. The review said clearly that Amit did the right thing with the only tool he had. Changing the route to a secondary acquirer is a known task that happens again and again.

PulsePay had left it as a manual JSON edit with no checking, no approval and no record. The system let a typing mistake reach production under pressure. That is a toil problem and an automation problem, not an Amit problem.

Month 5's ticket-sale outage ([Chapter 7](#sre-kql)) went well because three people at 3 AM organised themselves around Kiran. At 17:48 on payday, with the whole company awake and watching, this did not work. The findings became the plan for this chapter:

1. **No roles.** → ICS roles, with a schedule of trained ICs.
2. **No severity definition.** It took 20 minutes for anyone to say "this is a SEV1". → A severity matrix with PulsePay's own rules.
3. **No script for the first 15 minutes.** → A sequence that everyone practises.
4. **No rhythm for updates.** → A status page schedule and templates owned by Kavya.
5. **Leaders got involved in the wrong way.** → A channel for leaders, fed by the Comms Lead.
6. **A risky manual fix.** → Runbook automation with approval and safety limits.
7. **Anjali was on her fourth night page that week.** → On-call health and an alert budget.

```mermaid
pie title Where the 76 minutes went
  "Waiting for someone to take charge" : 18
  "Chasing symptoms such as CPU and the release" : 26
  "Finding evidence for the real cause" : 12
  "Deciding and applying the fix" : 12
  "Recovering from the rollback and the typo" : 8
```

*A split from the review (illustrative). Less than a third of the outage was spent on the real problem.*

## How it works under the hood

A good incident needs less cleverness than you'd think, and more order. Here is that order, piece by piece.

> [!IMPORTANT]
> The Incident Commander does not debug. Their job is to decide and to keep everyone organised.

### The analogy: a fire scene, not a debate

Think of a house fire. The first fire engine does not hold a meeting. The senior officer says "I'm in command", looks at the size of the fire, asks for more engines if needed, and gives out jobs.

One crew uses the hose, another searches the rooms, and someone keeps people back and talks to the press. The officer in command does not pick up a hose. If a more senior officer arrives, command is passed on clearly, out loud, with a short summary.

That is the Incident Command System, and it fits software incidents almost exactly. The fire is the outage. The hose crews are the engineers.

The person who talks to the press is the Communications Lead. The officer in command is the IC. The most important rule is the same: **the person in command does not fight the fire.**

**In plain English:** an incident needs one person whose only job is to keep the whole response going in the same direction. Everyone else gets a smaller job. So nobody has to think about both "fix this" and "run this".

But at a fire, everyone can see the fire. On a call, most people see only their own dashboard. This is why an incident needs a Scribe and a regular update rhythm that a fire crew does not need.

> **Boundary check:** incident command organises people. It does not find the cause, and it cannot replace missing telemetry or a missing backup path. On payday it would have saved most of the 68 wasted minutes. The eight minutes of real fixing would still need Amit's query and a second acquirer.

### Severity: how big a response?

Severity answers one question: **how much of the company do we wake up?** It is based on the harm to customers and the business, never on how interesting the bug is. For example, a strange bug that nobody can explain is still a SEV4 if no customer feels it. PulsePay's matrix has four levels (in full in [Template 1](#sre-incident-command/h-template-1-the-pulsepay-severity-matrix)):

- **SEV1**: wide harm to customers, or money at risk. All four roles, leaders informed, status page updated within 10 minutes.
- **SEV2**: serious but partial harm (one card scheme, one region, one large merchant), or a fast-burn SLO page. IC and Tech Lead, with the Comms Lead ready.
- **SEV3**: limited harm, or harm that grows slowly. The on-call engineer owns it, usually in working hours.
- **SEV4**: no harm to customers yet. A ticket.

```mermaid
flowchart TD
  A["Alert or report"] --> Q1{"Money moving wrongly?<br/>double charge, lost payout"}
  Q1 -->|"yes"| S1["SEV1"]
  Q1 -->|"no"| Q2{"Checkout technical success<br/>under 95 percent for 5 min?"}
  Q2 -->|"yes"| S1
  Q2 -->|"no"| Q3{"One scheme, region or large<br/>merchant degraded, or fast burn?"}
  Q3 -->|"yes"| S2["SEV2"]
  Q3 -->|"no"| Q4{"Slow burn or limited<br/>customer impact?"}
  Q4 -->|"yes"| S3["SEV3"]
  Q4 -->|"no"| S4["SEV4"]
  S2 --> R["Reassess every 30 min<br/>upgrade fast, downgrade slowly"]
  S1 --> R
```

*Correct money matters more than anything else. When you are not sure, choose the higher severity. Sending extra people home is cheap; adding people late is not.*

Three rules make the matrix work:

1. **Declare early, declare high.** The on-call engineer may declare any severity alone. Nobody is criticised for a SEV1 that turns out to be a SEV2.
2. **A person decides the severity, not an alert label.** Azure Monitor alert rules have their own severities, Sev0 to Sev4, which describe the *alert*. The fast-burn rule is an Azure Sev1 alert. The on-call engineer uses the matrix to decide whether the incident is SEV1 or SEV2. Keep the two sets of words clearly different (PulsePay writes incidents as "SEV1" and alerts as "Sev1 alert").
3. **Severity can change.** The IC checks it again at every update. On payday, the scheme B incident was a SEV2 for its first eight minutes (one scheme). It became a SEV1 when overall checkout success fell below 95%.

**In plain English:** severity is the size of the alarm bell. A small bell brings the on-call engineer. A big bell brings the IC, the Comms Lead and the CTO's attention. You choose the bell by how badly merchants are hurt, not by how strange the bug looks.

**The everyday comparison:** an emergency room treats patients by danger, not by arrival time. A quiet patient with chest pain goes before a loud one with a hurt ankle. But incidents sometimes fix themselves in ten minutes, so teams want to wait and see. The matrix is there so that nobody does.

**Worked example: payday, classified minute by minute** (the overall numbers are illustrative points on the real curve):

| Time | What the on-call engineer sees | The matrix says |
|---|---|---|
| 17:52 | Fast-burn page on the checkout SLO | SEV2 at least |
| 17:55 | Scheme B 70%; overall checkout 96% | SEV2: one scheme degraded |
| 17:58 | Overall falls to 94% | SEV2, and the 5-minute SEV1 clock starts |
| 18:03 | Under 95% for five minutes | **SEV1**: page the Comms Lead, tell the CTO |
| 19:04 | Overall back above 99.5% | Stay SEV1 in Monitoring; downgrade slowly |

On the real payday it took about 20 minutes for anyone to say "SEV1". Those were the minutes between Kavya needing to know and Kavya knowing.

> **Boundary check:** severity decides how many people you wake. It says nothing about how hard the bug is, whose fault it is or how fast it will be fixed. Do not make the number of incidents at each severity a team target (KPI), or people will start to declare low.

**Edge cases and exceptions:**

- **You cannot measure the harm.** If the telemetry pipeline is down during business hours, you cannot prove checkout is fine. Treat "we can no longer see checkout" as at least a SEV2.
- **One large merchant is 100% down, but the overall rate is 99.8%.** The average hides that merchant. That is exactly why the matrix has a row for one large (enterprise) merchant.
- **Two incidents at once.** Open a second incident with its own IC. Join them only when proof shows one cause.

> **Mini-challenge:** at 02:10 on a Sunday, checkout is at 99.95%. A merchant writes that 31 of their payouts were sent twice overnight. Nothing has paged. What severity?
>
> <details><summary>Answer</summary>
>
> SEV1. The first question in the flowchart is "money moving wrongly?", and double payouts are exactly that. A healthy checkout does not matter here. Declaring high costs a few people an hour of sleep. If the cause turns out to affect only one merchant, the IC lowers the severity.
>
> </details>

### The four roles

```mermaid
flowchart TD
  IC["Incident Commander<br/>decides, delegates, keeps the clock"]
  IC --> TL["Tech Lead<br/>directs investigation and changes"]
  IC --> CL["Communications Lead<br/>status page, merchants, execs"]
  IC --> SC["Scribe<br/>timeline, decisions, actions"]
  TL --> E1["Payments engineers"]
  TL --> E2["Platform engineer"]
  TL --> E3["Fraud engineer"]
  CL --> SP["Status page"]
  CL --> EX["Exec channel"]
  CL --> MS["Merchant success team"]
```

*Every line goes both ways. Engineers talk to the Tech Lead, leaders talk to the Communications Lead, and the IC talks to the leads.*

**Incident Commander.** The IC owns the incident from the moment it is declared until it is solved. Their job:

- set and announce the severity;
- give the other roles to people by name;
- set the goal ("restore scheme B authorisations", not "find the root cause");
- decide when the Tech Lead offers choices, especially risky ones (failover, rollback, refusing some traffic to protect the rest);
- watch the time: "next update at 18:30", "we've been on this theory for 15 minutes, what's the alternative?";
- protect the people working from interruptions;
- hand over command clearly if they need to leave or the incident is longer than they can work;
- say when it is over and make sure the postmortem has a date.

The IC must **not** debug, type commands or read logs in detail. When the IC starts to debug, nobody watches the whole incident. At PulsePay, the IC schedule is separate from the engineering on-call schedule.

It has Kiran, you, two senior engineers and, after training, Pankaj. Pankaj's habit (stop changes, make things stable) is useful in the IC role, once it has to pass through the Tech Lead's proof.

**Tech Lead (ops lead).** The most experienced engineer for the failing area. They lead the investigation: who looks at what, which theories to follow, and when to stop following one. They suggest mitigations to the IC, with the risks. For example: "We can move scheme B to acquirer 2. The risk is a mistake in the routing."

**All changes to production go through them.** This stops two engineers from doing a rollback and a failover at the same time. On payday, this would have been Amit from 17:55.

**Communications Lead.** Owns every message that leaves the war room: the status page, contacts with large merchants, the leaders' channel, and the support team's ready-made replies. They get facts from the IC at fixed times and put them into words that customers understand.

This is Kavya's role, with a trained deputy from the merchant success team.

**Scribe.** Writes a record with times of observations, decisions, actions and owners in the incident document. The timeline is used in the postmortem, but its first job is during the incident: a person who joins late reads the notes instead of interrupting.

At PulsePay, the on-call engineer who opened the incident often gives the IC role to someone on the IC schedule. The engineer then becomes the Scribe, because they already know the first ten minutes.

**Subject-matter experts** (specialists, such as Manoj for AKS or someone from the fraud team) join when the Tech Lead asks, and leave when they are done. **Leaders** do not join the call by default. They join the leaders' channel, where the Communications Lead posts updates every 15 minutes during a SEV1.

If a leader has information or authority that the incident needs (approving a costly mitigation, calling the acquirer's CEO), they talk to the IC. For long SEV1s, PulsePay also names a **leaders' contact person**, usually Pankaj.

This person keeps leaders' questions away from the room and brings decisions that need authority.

> **Aha!** The roles are about *attention*, not seniority. The IC can be junior to everyone on the call. What makes them the IC is that all their attention is on the whole incident, while everyone else looks at one part. Google's SRE book calls this "clear lines of command". The result is that an incident with fifteen people goes faster than one with thirty.

**In plain English:** four people, four jobs. One decides, one fixes, one talks, one writes things down. Nobody does two at once.

**The everyday comparison:** a restaurant kitchen at 20:00. The head chef calls out orders and checks plates but never cooks. The floor manager talks to the guests, so no guest walks into the kitchen to ask about their food.

But a kitchen knows its menu before the evening starts. An incident creates its menu as it goes, so the IC must keep giving each theory a time limit.

**Worked example: the same three moments, with and without roles.**

| Moment | What happened on payday | What happens with roles |
|---|---|---|
| 18:05, the rollback | Pankaj orders a `checkout-api` rollback on the call | He suggests it to the IC, who asks the Tech Lead for proof. Amit: "Only scheme B is failing; a checkout release doesn't explain that." The answer is no, and the burst of errors at 18:24 from empty caches never happens. |
| 18:08, the CTO joins | Vikram asks engineers questions; four conversations start | Vikram reads the leaders' channel and asks the Comms Lead one question there |
| 18:12, the CPU theory | Manoj spends twenty minutes on node CPU | The Tech Lead gives it five minutes. CPU went up after 17:48 and follows the number of retries: a symptom. Closed by 18:17. |

> **Boundary check:** roles do not make anyone cleverer; they stop people getting in each other's way. They cost a few minutes and four people's evenings, which is why in a SEV3 one person does all of them. If few people are available at night, fill IC and Tech Lead first. Page the Comms Lead as soon as customers can see anything.

**Edge cases and exceptions:**

- **Only two people are awake.** The on-call engineer is IC and Scribe; the other is Tech Lead. The IC still does not debug.
- **The IC and the Tech Lead disagree.** The IC decides, but the Tech Lead can ask for a time limit to test their idea. The Scribe writes down both views, which keeps the postmortem honest.
- **A person with a role must leave.** They hand over out loud. A role that nobody holds is worse than one held badly, because everyone thinks someone has it.

> **Mini-challenge:** at 18:20 Manoj says: "CPU is at 85% on the payments nodes. I'm scaling the node pool from 6 to 12." You are the IC. What do you say?
>
> <details><summary>Answer</summary>
>
> "Manoj, wait. Amit, as Tech Lead, do you want that change?" Changes go through the Tech Lead. The proof says high CPU is a symptom of retries. More pods means more connections to an acquirer that is already struggling, costs money, and does not touch the cause. The IC does not need to know this. The IC only needs to make sure that someone with proof decides first.
>
> </details>

### The first 15 minutes

The first 15 minutes decide how long the rest takes. PulsePay uses the same sequence for every SEV1 and SEV2. Everyone on the schedule practises it in GameDays (practice incidents, [Chapter 9](#sre-postmortems-chaos)).

```mermaid
sequenceDiagram
  autonumber
  participant AM as Azure Monitor
  participant OC as Anjali on call
  participant ICR as Kiran IC rota
  participant TL as Amit Tech Lead
  participant CL as Kavya Comms Lead
  participant SP as Status page
  participant EX as Exec channel
  AM->>OC: Fast-burn page at minute 0
  OC->>OC: Acknowledge and open the board
  OC->>ICR: Declare SEV2 and open the incident channel at minute 3
  ICR->>OC: I am IC, you are Scribe
  ICR->>TL: You are Tech Lead, objective is restore card auths
  ICR->>CL: You are Comms Lead, SEV2 card payments degraded
  CL->>SP: Investigating post at minute 8
  TL->>ICR: Scheme B on acquirer 1 failing, options are wait or fail over
  ICR->>ICR: Upgrade to SEV1 as checkout falls under 95 percent
  CL->>EX: SEV1 summary and next update time at minute 12
  ICR->>TL: Approve failover of scheme B to acquirer 2
  TL->>ICR: Failover running, watching technical success
  CL->>SP: Identified post with next update time at minute 15
```

*Minutes 0 to 15 of a replay of the payday incident. Roles are named in the first five minutes. The status page is updated before anyone knows the cause. The IC makes the decision to fail over.*

Minute by minute:

| Minute | Who | What |
|---|---|---|
| 0–2 | On call | Acknowledge the page. Open the on-call board. Is it real? Are customers affected? |
| 2–4 | On call | Declare a severity using the matrix. Open the incident channel with the bot (`/incident sev2 card payments degraded`). Page the IC schedule for SEV1 or SEV2. |
| 4–6 | IC | "I'm the IC." Name the Tech Lead, Comms Lead and Scribe. State the goal. Set the time between updates. |
| 6–10 | Comms Lead | First status page post ("investigating") within 10 minutes of the declaration, even with no cause. First post in the leaders' channel. |
| 6–12 | Tech Lead | Run the forensics funnel from [Chapter 7](#sre-kql). Check "what changed". Give theories to named people, each with a time limit. |
| 10–15 | IC | Hear the options from the Tech Lead. Choose a mitigation. Check the severity again. Confirm the time of the next update. |

**In plain English:** the first 15 minutes follow a script. So nobody has to think about *how to work* while they think about the problem.

**The everyday comparison:** pilots practise "aviate, navigate, communicate" (fly, find your way, talk) for an engine failure, so they keep the order even when afraid. But pilots talk to the outside world last.

Merchants are like passengers who cannot look out of the window. So the first status post goes out by minute 10, before anyone knows the cause.

**Worked example: payday, what happened compared with a replay** (minute 0 is the 17:52 page):

| Minute | Actual payday | Replay with the script |
|---|---|---|
| 3 | Call opens; no roles | SEV2 declared, IC schedule paged |
| 6 | Everyone reports from their own dashboard | Kiran is IC; Amit, Kavya and Anjali have roles |
| 8 | Nothing public | "Investigating" on the status page |
| 10 | Theories in parallel | The table by scheme and acquirer from the evidence runbook is in the channel |
| 11 | Still no severity | SEV1: under 95% for five minutes |
| 13 | Pankaj orders a rollback | The IC chooses between waiting and failing over |

In the replay, nobody needs to be cleverer. The replay only needs the proof to arrive before the opinions.

> **Boundary check:** the script gets the right people looking at the right proof; it does not find the cause. If there is no mitigation by minute 15, the IC reviews the options. Which general mitigations do we have (fail over, roll back a change we can blame, refuse some traffic), and what does each cost?

**Edge cases and exceptions:**

- **The page is real but harmless.** A broken synthetic (automatic) test pages, and checkout is fine. Declare SEV4, close it in five minutes, and make a ticket for the owner of the alert rule.
- **The harm started before the page.** Write down both times (17:48 and 17:52). The gap is a measure of detection for [Chapter 5](#sre-burn-rate/h-detection-time-from-first-principles).
- **A merchant reports it first,** as in week 1. The script starts from the report.

> **Mini-challenge:** minute 9. Kavya says: "I don't want to post yet, we don't know what's wrong." What does the IC say?
>
> <details><summary>Answer</summary>
>
> "Post 'investigating' now, with the time of the next update." That is a complete update: PulsePay knows about the problem, and merchants know when to check again. Silence makes them think that nobody has noticed.
>
> </details>

### Capture the evidence before you restart

A restart often ends the symptom. It also wipes the memory, connections and queues that could explain it. Then the same incident returns.

Suppose PulsePay's cache node sits at full CPU. A restart drops every connection and gives a few calm minutes. Nobody learns that one very popular key caused it.

Before restarting, spend a few agreed minutes collecting:

- a memory dump or thread dump, if the process is stuck
- connection counts, queue lengths and the busiest keys or queries
- recent changes and the exact times of symptoms

Put the steps in a script or runbook, so a tired person can run them in one go. Set a time limit, such as three minutes. If users are being badly harmed and capture would delay the fix, restart anyway. If you have several copies, take one out of traffic, keep it for study and restart the others.

Treat dumps as sensitive, because they can hold card data or passwords. Store them with limited access.

You know it works when the next review has facts, not guesses. Also treat repeated restarts for the same symptom as one open problem with an owner.

### War-room etiquette

The war room is the incident channel and, for SEV1 and SEV2, also a voice call. Its rules protect the attention of the people who are fixing the problem.

```mermaid
mindmap
  root((War-room etiquette))
    Speak
      Say who you are and your role
      Lead with the fact then the ask
      Use names not here or someone
      Close the loop with done or blocked
    Listen
      Mute when not speaking
      No side conversations on the bridge
      Read the scribe notes before asking
    Act
      Changes only through the Tech Lead
      Announce before you touch production
      One theory per person with a time box
    Behave
      No blame and no why did you
      Executives use the exec channel
      Leave when your task is done
      Hand over out loud
```

*Pinned at the top of every incident channel. The most valuable line is "changes only through the Tech Lead".*

These are the important rules, each with an example from payday:

- **Say it before you touch production.** "I'm about to roll back `checkout-api` to the previous release, objections in 30 seconds." Imagine someone had said this on payday. Another person would have asked "why?", and nobody had proof.
- **Facts first, then the request.** "Scheme B auth p99 is 9 seconds on acquirer 1 and normal on acquirer 2. I'd like approval to fail over." Not "I think it might be the acquirer, what do people think?"
- **Report back.** Every action given to someone gets a "done" or "blocked" reply, and the Scribe writes it down.
- **No ETAs on request.** The IC gives the time of the next *update*, not the time of the fix, until a mitigation is in progress. Divya's ETA questions every five minutes now go to the leaders' channel, where the Comms Lead answers on schedule.
- **Leave when you are done.** A call with 22 people has 18 who should be somewhere else. The IC thanks people and releases them clearly.
- **Words without blame, during the incident.** Ask "What did the system let us do?" not "who did this?" The postmortem cannot be blameless if the war room was not.

> **Watch out!** The most senior person on the call attracts everyone's attention. If the CTO joins, everyone starts reporting to the CTO and the IC loses control. Vikram himself proposed PulsePay's rule. Leaders join the leaders' channel. If they join the call, they say who they are and "I'm listening, the IC is in charge."

**In plain English:** a few strict habits about who speaks, when and through whom, so the people fixing the problem can think.

**The everyday comparison:** radio in air traffic control. Name, one short message, repeat back the instruction. Nobody chats, because a talkative pilot can block an emergency call. The radio allows only one speaker at a time. A video call lets everybody talk, so the rules must do the radio's job.

**Worked example: one conversation, before and after.**

| Before | After |
|---|---|
| "Has anyone looked at the acquirer? I think maybe it's them? What does everyone think?" | "Amit, Tech Lead. Scheme B p99 is 9 seconds on acquirer 1 and normal on acquirer 2. I'd like approval to fail over." |
| Three people answer at once | IC: "Approved. Run the routing runbook. Next update 19:00." Scribe: "18:52 Decision, failover approved, Kiran." |

> **Boundary check:** the rules protect attention but cannot replace missing knowledge. If used too strictly, they silence the quiet engineer who has the answer. At each review point, the IC asks the quiet people "anything we're missing?"

**Edge cases and exceptions:**

- **Decisions made on the call never reach the channel.** People who join late read the channel. The Scribe writes every decision there within a minute.
- **A decision made in a private message** has not happened until the IC says it again in the channel.

### The status page rhythm

Customers forgive outages much more easily than silence. On payday, merchants heard nothing for 50 minutes. The account managers of large merchants heard about it from their merchants first.

The fix is a **cadence** (a regular rhythm). The Comms Lead posts by the clock, whether or not there is news. "We're still working on it, next update at 18:30" is a real update.

It tells merchants that someone is working on it and when to check again.

```mermaid
gantt
  title SEV1 communication cadence from declaration
  dateFormat HH:mm
  axisFormat %H:%M
  section Status page
    Investigating post within 10 min   :milestone, 00:10, 0m
    Update every 30 min or on change   :active, 00:10, 90m
    Monitoring post after mitigation   :milestone, 01:20, 0m
    Resolved post                      :milestone, 01:50, 0m
  section Exec channel
    First summary                      :milestone, 00:12, 0m
    Update every 15 min                :active, 00:12, 98m
  section Enterprise merchants
    Direct contact within 30 min       :milestone, 00:30, 0m
    Follow-up with each public update  :active, 00:30, 80m
```

*The clock, not the news, drives updates. Leaders get updates twice as often as the public. Large merchants hear from a named person, not only from the status page.*

Kavya's rules for every public update:

1. **Describe the harm in merchant words.** "Some card payments are failing or slow for one card network" is better than "elevated latency in the authorisation path".
2. **Say what is affected and what is not.** "Payment links, payouts and other card networks are working normally."
3. **Always give the time of the next update.** Never give an ETA for the fix unless the fix is already applied and things are recovering.
4. **Do not blame partners in public.** "An upstream provider" is enough. The relationship with the acquirer is handled in private.
5. **Use UK time and write the time zone** in the text, because merchants are in the UK and the EU.
6. **The Comms Lead writes, and the IC approves** the first post and any post that changes the description of the harm. After that, normal "still investigating" updates need no approval.

The templates are in [Template 3](#sre-incident-command/h-template-3-communications-templates).

**In plain English:** a status update is a promise made to a clock. You post when you said you would, even if you can only say "still working on it".

**The everyday comparison:** "The 18:15 to Leeds is delayed. Next announcement at 18:30." Passengers can accept a delay; an empty board makes them angry. But train passengers have nowhere else to go. Merchants can switch to a backup provider, so the post must say clearly what is and is not affected.

**Worked example: the payday posts, replayed** (the real technical timeline, as in Template 2; only the communication changes):

| Time | Post | Trigger |
|---|---|---|
| 18:05 | Investigating | 10 minutes after declaration |
| 18:33 | Identified: one card network, rerouting | Evidence at 18:31 |
| 19:00 | Rerouting applied, recovering | Failover at 18:58 |
| 19:06 | Monitoring | Above 99.5% at 19:04 |
| 19:34 | Resolved | Stable for 30 minutes |

This is five posts instead of the one on the real evening, and none of them needed the root cause.

> **Boundary check:** the status page speaks to everyone at once. It does not meet contracts that require a direct message to a named merchant. It also does not meet legal duties for security and data incidents. Those have their own time limits.

**Edge cases and exceptions:**

- **A wrong post.** Post a correction; never change it silently. Someone has a screenshot of both.
- **Only some merchants are affected.** Use components (card networks, payment links, payouts), so merchants who are not affected can see that they are fine.

> **Mini-challenge:** at 18:35 Divya asks Kavya to add "fixed within 30 minutes". The failover is not approved yet. What is wrong?
>
> <details><summary>Answer</summary>
>
> It is an ETA for a fix that has not started, which breaks rule 3. If the failover is rejected or goes wrong (as the 18:50 hand edit did), the promise is broken in public. Kavya gives the time of the next update instead.
>
> </details>

### Escalation: who next, and when

Escalation (asking for more help) has two directions. **Vertical** escalation brings in more authority: the IC, the Head of Operations, the CTO. **Functional** escalation brings in more knowledge: the team that owns a failing service, the acquirer, Microsoft support. For example, Vikram can approve an expensive decision, but only the acquirer can look into the acquirer's systems.

```mermaid
flowchart LR
  P["Page"] --> PR["Primary on call"]
  PR -->|"no ack in 5 min"| SE["Secondary on call"]
  SE -->|"no ack in 5 min"| SL["SRE lead"]
  PR -->|"SEV1 or SEV2"| ICR["IC rota"]
  ICR -->|"SEV1"| HO["Head of Operations"]
  HO -->|"money at risk or over 60 min"| CTO["CTO"]
  ICR --> OT["Owning team on call"]
  ICR --> AQ["Acquirer priority line"]
  ICR --> MS["Microsoft support<br/>per support plan"]
```

*Vertical escalation works on timers and severity. Functional escalation works on proof. The IC decides both once there is an IC.*

PulsePay's rules:

- **Acknowledgement timers** escalate automatically: after 5 minutes to the secondary (backup on-call), and after 5 more to the SRE lead.
- **Escalate early, not as a last step.** Asking for help at minute 10 is a strength. Every responder may escalate without permission.
- **Functional escalation follows proof.** The ownership lookup query from [Chapter 7](#sre-kql)'s library tells the IC which team's on-call to page.
- **Suppliers need a contract and a phone number.** Escalation to the acquirer went badly on payday. The priority phone line was in a document that nobody could find.
  Now the incident channel template pins each acquirer's priority contact and the response times in the contract. For Azure, the support case severity depends on your support plan. Know your plan before you need it.
- **Escalation is not blame.** Paging the Head of Operations means "this needs more authority", not "someone failed".

**In plain English:** escalation is how an incident gets more help. It gets more authority for big decisions, and more experts for problems that the people in the room cannot solve. Timers make it automatic. Proof makes it reach the right people.

**The everyday comparison:** a hospital at night: nurse, then junior doctor, then more senior doctor, then specialist, each called if the one before does not answer. But in a hospital, going up brings knowledge and authority together. In an incident they are separate: the CTO has authority but not the acquirer's logs.

**Worked example: a Sunday 03:10 page (illustrative).**

- The primary person's phone is on silent.
- At 03:15 the page moves automatically to the secondary.
- The secondary acknowledges at 03:17, declares SEV2 (payouts delayed) and pages the IC.
- At 03:24 the ownership lookup points to `payout-worker`, and the IC pages that team.

Time to acknowledge was 7 minutes, more than the 5-minute target. This is not a telling-off, only information. If it happens twice in a month, the on-call group checks phone settings and the paging policy.

> **Boundary check:** escalation brings people, not answers. Paging three teams "just in case" creates the 22-person call again. Escalate up for decisions and sideways for proof.

**Edge cases and exceptions:**

- **Acknowledged, then silence.** Acknowledging stops the timer, not the incident. If the IC hears nothing for 15 minutes, they ask the person by name.
- **Every team says "not us".** The IC gives temporary ownership to the team whose telemetry shows the first symptom, until proof moves it elsewhere.

### Handovers: never lose state

Incidents can last longer than people can work. An IC who has worked for two hours makes worse decisions. On-call turns also change on schedule, even if something is broken. For example, the week ends on Monday at 10:00, and a queue that is still too long doesn't care. Both are handovers, and both lose information unless they have a structure.

```mermaid
stateDiagram-v2
  [*] --> Detected
  Detected --> Declared: on call sets severity
  Declared --> Mitigating: IC sets objective
  Mitigating --> Mitigating: IC handover with summary
  Mitigating --> Monitoring: mitigation applied
  Monitoring --> Mitigating: impact returns
  Monitoring --> Resolved: stable for agreed period
  Resolved --> PostIncident: postmortem scheduled
  PostIncident --> [*]
```

*In the IC handover, the incident does not change state, only its owner. This is why it must be said out loud and written down.*

**IC handover** (during an incident), always spoken on the call and written by the Scribe:

1. "I'm handing IC to Pankaj."
2. Current severity and harm, in one sentence.
3. Current goal and work in progress, with owners.
4. Decisions made, and the one decision still open.
5. Times of the next updates (status page and leaders' channel).
6. "Pankaj, do you accept?" "I have IC."

**Shift change handover**, a 15-minute call and a written note. It covers:

- open incidents and their state;
- anything that works badly but is not an incident;
- risky changes planned this week;
- alerts that behaved badly;
- how many pages the person going off duty got (this feeds the alert budget).

PulsePay does it on Mondays at 10:00, never on Fridays, and never during a SEV1. The person going off duty stays until the IC releases them.

> **Interview tip:** when asked "how do you run an incident?", candidates who list technical steps are describing the Tech Lead's job. Candidates who start with "first, someone declares a severity and takes command, then names the other roles and sets an update rhythm" are describing incident command. Staff-level interviewers listen for the second answer.

**In plain English:** a handover is the moment when knowledge moves from one person's head to another's. Anything not said or written then is lost.

**The everyday comparison:** nurses hand over at the patient's bed at shift change, often in a fixed order so nothing is missed. But patients rarely change during a five-minute handover. Incidents can. So the IC who is leaving stays on the call until the new one says "I have IC".

**Worked example (illustrative).** Suppose the incident had gone past 20:00, with Kiran two hours in the role:

```plaintext
IC HANDOVER · 20:05 BST
From Kiran to Pankaj
Severity and impact:   SEV1. Scheme B on acquirer 2, 93%.
Objective:             Keep scheme B above 95% until
                       acquirer 1 confirms recovery.
In flight:             Amit watching acquirer 2, 20:15.
Decisions made:        Failover 18:52. No rollback.
Decision pending:      Fail back tonight, or wait.
Next updates:          status 20:30, exec 20:15
Accepted:              "Pankaj has IC" at 20:07
```

Pankaj spent two minutes reading the Scribe's notes before accepting. This is cheaper than repeating a decision that was already made.

> **Boundary check:** a handover passes on what is known, not things that nobody wrote down. And never hand over in the middle of a change. Finish it, or hand it over clearly as "in flight, owned by Amit".

> **Mini-challenge:** at 19:58 Kiran hands the IC role to Pankaj while Amit's failback (moving traffic back) is half done. What is wrong?
>
> <details><summary>Answer</summary>
>
> The new IC does not know whether to wait, continue or undo it. Kiran should keep the IC role until the failback is checked. Or she should list it as "in flight, owned by Amit, verify by 20:10", so that Pankaj's first decision is clear.
>
> </details>

### Regulatory incident reports and legal privilege

A serious outage at a financial firm may need reports to a regulator. That work has its own clock, readers and owner. Don't leave it to the engineer fixing the fault.

In the EU, DORA is a law on digital resilience for financial firms. A major incident needs an initial report within 4 hours of being classed as major. It must normally also arrive within 24 hours of the firm noticing. If the incident is classed as major later than that, only the 4 hours apply. An intermediate report follows within 72 hours of the initial one. A final report is due within a month of the latest intermediate report. Weekend rules vary, so confirm them with compliance.

So the incident plan needs a named compliance contact, a classification check early on, and a timeline of facts with times.

**Legal privilege** can keep some legal advice and related papers private. It depends on the country and the case, so ask the legal team how to work. Writing "privileged" on a file doesn't make it so.

Keep three documents apart: the factual timeline, the regulator's reports, and the legal team's advice. Keep the blameless review about how the system allowed the fault, and write facts without guesses about blame.

Run a drill on a weekend. Check that someone can classify and draft a first report in time.

### On-call health: the pager is a load-bearing human

Anjali's payday page was her fourth night page that week. In month 3 she got 400 Slack alerts a night ([Chapter 5](#sre-burn-rate) reduced that to a few pages a week). Month 6 showed the next problem. Even good pages, when too frequent, wear people out. Tired people make mistakes like the one at 18:50.

Think of the on-call engineer as a **bridge with a weight limit**. The limit is not about courage. Go over it again and again, and the structure fails, usually at the worst moment.

```mermaid
journey
  title Anjali's on-call week, month 3 versus month 7
  section Month 3
    Monday night, 60 Slack alerts: 1: Anjali
    Wednesday, misses the real page in the noise: 1: Anjali
    Friday, third night page, no time off: 1: Anjali
  section Month 7
    Monday handover with a written note: 4: Anjali
    Wednesday night, one page, clear runbook: 3: Anjali
    Thursday, late start after the night page: 4: Anjali
    Friday, alert review removes a noisy rule: 5: Anjali
```

*The same person and the same service, with a different system around her. The scores are Anjali's own, from the on-call survey in month 7.*

The four parts of on-call health:

**1. Load.** Measure it; do not guess it. The Google SRE book says operational work should take at most about half of an SRE's time, and on-call at most about a quarter.

It also says that more than a couple of incidents in a 12-hour shift leaves no time to handle them well or follow up. PulsePay's targets, set by Kiran and Pankaj:

| Measure | Target | Month 6 | Month 8 |
|---|---|---|---|
| Pages per on-call week (all hours) | ≤ 5 | 14 | 4 |
| Pages between 22:00 and 07:00 per week | ≤ 2 | 6 | 1 |
| Pages that needed no action | 0 (each one starts a review of the rule) | 5 | 0 |
| Rota size (people sharing primary) | ≥ 6 | 4 | 7 |
| Weeks on primary per person per quarter | ≤ 3 | 4 | 2 |

**2. The alert budget.** This idea comes from error budgets. Each on-call group gets a budget of **pages per on-call week**. PulsePay's budget is five, with at most two at night. Every page is reviewed at the Monday handover.

- A page that needed no action, or could wait until morning, is a bug in the alerting.
- The owner of the alert must fix it before the next week: change the threshold, turn it into a ticket, or delete it.
- If the budget is exceeded two weeks in a row, that team does alerting work before feature work. This is the same as when a used-up error budget puts reliability work first.

The alert budget stops the 400 alerts of month 3 from coming back, one "just in case" rule at a time.

**3. Schedule design and follow-the-sun.** A **follow-the-sun** schedule passes on-call between offices that are about 8 to 12 hours apart in time. So everyone is on call during their own working day, and nobody is woken at night.

It is the best option if you can have it. It needs two or three real engineering offices that own the same services, share tools and runbooks, and hand over well every day. An "office" that is one contractor in a far time zone is not follow-the-sun.

It is paying outside people for night shifts, with a handover problem.

PulsePay is only in the UK and EU. Its engineering offices are one hour apart, so follow-the-sun is not possible. Its answer is:

- make night pages rare (the alert budget);
- make night pages short (runbooks and automation);
- share the load widely (a group of seven, with a secondary);
- pay fairly.

If PulsePay opens an office far enough away to own services by day, the design will change. Until then, pretending would be worse than an honest schedule with one location.

**4. Pay and recovery (general).** Being on call is work, even when no alert arrives. Common fair patterns are:

- a fixed payment for each on-call period;
- extra pay or time off for incidents outside working hours;
- a **rest rule**: after a night page, start late the next day; after a long night incident, take the day off.

The details depend on your work contracts and on local law about working time and rest. Agree them with HR and check local rules; do not copy another company's plan. PulsePay writes its policy in the on-call handbook, so nobody has to ask.

> **War story:** *The hero schedule.* One PulsePay engineer had worked at an earlier company. There, one senior engineer was "unofficially always on call", because only she understood the settlement batch job.
> She answered every page for two years, then left with two weeks' notice. The first settlement incident after she left lasted nine hours.
> **Lesson:** a schedule that depends on one person is not a schedule. Put the expert on call with others, write the runbooks, and treat "only X can fix this" as a top risk.

There is one difference from the bridge: you can see a bridge fail. People fail quietly, with slower acknowledgements and typing mistakes like the one at 18:50. So PulsePay watches the survey score and the time to acknowledge, not only the number of pages.

**Worked example: Anjali's week in month 6.**

- She got 14 pages, 6 at night. The budget is 5 and 2.
- 5 pages needed no action. Each one became a fix for the owner of the rule.
- The budget was broken two weeks in a row, so alerting work came before features.

The schedule maths is also simple. A quarter has 13 weeks. With 4 people, that is about 3.25 weeks each, so some do four (month 6). With 7 people, it is about 1.9, so two each (month 8).

> **Boundary check:** the alert budget limits useless alerts, not incidents. A real SEV1 pages even when the budget is used up. Never delay a real page to meet the number; fix the rules that caused the useless ones.

**Edge cases and exceptions:**

- **A schedule that is too quiet.** People lose skills and runbooks get out of date; [GameDays](#sre-postmortems-chaos/h-gamedays) keep people practised.
- **One service causes most pages.** Send them to the on-call group of the team that owns it, not to a central group that cannot fix it.

> **Mini-challenge:** the payments team got 4 pages last week, inside the budget. But 3 came from one rule that kept switching on and off, and needed no action. Is this healthy?
>
> <details><summary>Answer</summary>
>
> No. The budget is a maximum, not a goal. The target is that 100% of pages need action. Fix the unstable rule before next week.
>
> </details>

### Toil: the work that grows with you

The Google SRE book defines **toil** as work to run a live service that tends to be:

- **manual and repetitive**;
- **automatable** (a machine could do it);
- **tactical** (reacting, not planning);
- **without lasting value**;
- and that **grows in a straight line as the service grows**.

Not all operations work is toil. Designing a new alerting plan is engineering. Sending failed payouts from the dead-letter queue (a holding place for failed messages) again by hand every morning is toil.

The test is the last point: if PulsePay signs twice as many merchants, does the work double?

- Re-sending dead letters: yes.
- Editing acquirer routing by hand: yes, because more merchants mean more volume and more routing changes.
- Answering merchants' "is checkout down?" tickets: yes.

That is toil.

**Measuring it.** PulsePay kept a **toil log** for two weeks. It recorded every operations task over five minutes: its category, how long it took, and whether a page, a ticket or a schedule started it ([Template 5](#sre-incident-command/h-template-5-toil-log-and-automation-scoring)). The result for the operations and SRE team:

```mermaid
pie title Two-week toil log, operations and SRE hours by category
  "Manual acquirer routing changes" : 14
  "Re-driving dead-lettered payouts" : 22
  "Restarting stuck payout-worker pods" : 9
  "Is it down tickets from merchants" : 18
  "Evidence gathering for incidents" : 12
  "Certificate and secret renewals" : 6
  "Access requests" : 11
```

*Ninety-two hours of toil in two weeks: about 42% of the team's time (illustrative). Pankaj had guessed 15%.*

**Formula:** toil percentage = toil hours ÷ total team working hours. PulsePay's 42% was under Google's maximum of 50%, but far above the team's goal of 30%, and it rose with the number of merchants.

**Choosing what to automate.** Not every toil task should be automated. Automation has its own cost: code to maintain, permissions to protect, new ways to fail. For example, a script that can change the routing can also change it wrongly, and faster than any person. PulsePay scores each task by **how often × how long × risk of human mistake**, compared with the **effort to automate it safely**:

```mermaid
quadrantChart
  title Toil items, where to automate first
  x-axis Rare --> Frequent
  y-axis Easy to automate --> Hard to automate
  quadrant-1 Automate in stages
  quadrant-2 Leave manual with a runbook
  quadrant-3 Quick wins later
  quadrant-4 Automate now
  Acquirer routing switch: [0.6, 0.45]
  Payout DLQ re-drive: [0.9, 0.3]
  Payout-worker restarts: [0.7, 0.15]
  Is it down tickets: [0.85, 0.35]
  Incident evidence gathering: [0.55, 0.2]
  Cert renewals: [0.3, 0.25]
  Access requests: [0.75, 0.7]
  Annual DR failover: [0.05, 0.85]
```

*Restarting the payout-worker is easy to automate but dangerous: an automatic restart hides the leak that causes the problem. Fix the cause, then automate what is left.*

Three principles:

1. **Remove the work before you automate it.** A connection leak caused the payout-worker restarts. [The Messaging track's DLQ chapter](#messaging-failures/h-dead-letter-queues-the-lost-property-office) explains how to re-send dead letters. Fixing the leak removed nine hours of toil with no runbook.
2. **Automate the safe, frequent and boring tasks first.** Collecting proof during incidents only reads data, happens often and saves minutes in every incident.
3. **Automate risky operations in steps:** written runbook → a script that a person runs → automation that a person approves → fully automatic with safety limits. The acquirer routing switch is at step 3: automated, but a person (the IC) approves each run.

"Is it down?" tickets are mostly a communication problem. A status page that is updated on time, and that merchants can subscribe to, removes most of them.

**In plain English:** toil is the boring operations work that grows with the business. With double the merchants, you have double the work. If you ignore it, it uses up all the team's time.

**The everyday comparison:** washing dishes by hand in a restaurant that gets busier. A dishwashing machine is automation. But first ask why every pan comes back burnt: fixing the recipe removes the work.

And a dishwasher cannot burn down the restaurant. Automation with access to production can, so risky tasks are automated in steps.

**Worked example: checking the 42%.**

- 92 ÷ 0.42 ≈ 219, so the team logged about 220 working hours in the two weeks.
- If merchants grow 4% a month (illustrative), and toil grows with them, 92 hours becomes 92 × 1.04⁶ ≈ 116 in six months.
- That is 53% of the same team: over Google's maximum, without one bad week that anyone would notice.
- Remove the restarts (9 hours) and the DLQ re-sending (22 hours) completely, and the two weeks fall to 61 hours. That is about 28%, under the 30% goal.

> **Boundary check:** not all operations work is toil. Incident response, capacity planning and the alert review need judgement. When you automate judgement, you get things like the automatic restart that hid a leak for six weeks.

**Edge cases and exceptions:**

- **Automation that becomes toil.** A weak script that needs a fix every week has moved the toil, not removed it. Record its maintenance too.
- **Toil you must keep.** Some access reviews are done by people on purpose, for audit. Make them faster with better proof, not automatic.

> **Mini-challenge:** which of these is toil? (a) Designing the payouts SLO. (b) Renewing each merchant's custom-domain certificate by hand. (c) The Monday alert review.
>
> <details><summary>Answer</summary>
>
> Only (b): it is manual, repeated and grows with every merchant who adds a domain. (a) has lasting value. (c) needs judgement and gets smaller as alerting improves.
>
> </details>

### Production readiness review: before you carry the pager

A **production readiness review** (PRR) is a check that a service can be run safely, done before it goes live or before the on-call team takes it over. Without it, the first incident is where you find the missing alert. The idea comes from Google's SRE practice.

**An everyday example:** before you rent out a flat, someone checks the smoke alarm, the fuse box and the spare key. It's much cheaper than finding out during a fire.

A small review works like this:

1. The service team fills in a one-page checklist a few weeks before launch.
2. A reviewer from another team reads the design and asks "what happens when this fails?"
3. Each gap gets an owner and a date. A few gaps block the launch; most don't.
4. The team proves the key answers, for example by rolling back once.
5. The review is repeated after a big change.

The table below is a starting checklist.

| Area | Question | Proof to ask for |
|---|---|---|
| Objective | What's the SLO, and who owns it? | A written SLO |
| Alerts | Who is paged, and for what symptom? | A test page that arrived |
| Recovery | How do you undo a release? | A rollback that was timed |
| Dependencies | What if each one is slow or down? | A timeout and fallback list |
| Capacity | What's the expected peak, and what breaks first? | A load test result |
| Operations | Can a stranger fix it at 03:00? | A runbook another person followed |

**Worked example:** a team wants to launch a new refunds service in two weeks. The review finds no timeout on the bank call and no rollback plan for the database change. Those two block the launch. A missing dashboard doesn't, and gets a date.

**When to use it, and when not.** Use it for services that customers or money depend on. An internal report can use a five-line version. Don't turn it into a long approval board, or teams will avoid it.

**The mistake people make:** treating it as a form with ticks. "We have alerts" is not proof. Ask to see one fire. The second mistake is a review the day before launch, when nobody can change anything.

### Runbook automation on Azure

A **runbook** is a written procedure for a known situation: symptoms, checks, actions, how to check it worked, and how to undo it. Automation turns the reliable parts into code. Then the person at 3 AM makes decisions instead of typing commands. For example, the first queries have already run when Anjali opens the channel.

Azure gives you three main building blocks. An Azure Monitor alert can start all three through an **action group** (a list of things to do when an alert fires). An action group can call an Automation runbook, a Logic App, an Azure Function or a webhook.

With the **common alert schema** option, every receiver gets the same JSON format.

| | Azure Automation runbooks | Logic Apps | Azure Functions |
|---|---|---|---|
| What it is | PowerShell or Python scripts that the Automation service runs | Workflows built with little code, with hundreds of connectors | Code in .NET, Python, Node.js and more that runs when an event happens |
| Best for | Changes to Azure resources, scheduled maintenance, your own servers through hybrid workers | Steps with people involved: approvals, Teams or email, tickets | Logic that needs real code, tests and libraries; fast, exact actions |
| Identity | Managed identity on the Automation account | Managed identity on the Logic App | Managed identity on the Function app |
| Plans to know | Check the current docs for supported runtime versions | Consumption (multitenant, one workflow per resource) or Standard (single-tenant, many workflows) | Flex Consumption (GA, Linux only); Linux Consumption gets no new features and retires after 30 September 2028 |
| PulsePay uses it for | Evidence collection runbook | Approval flow for acquirer failover | The guarded routing switch itself |

> **Why Logic Apps for the approval, and not Functions?** The flow posts a card, waits for a person and then calls the switch. Logic Apps has over 1,400 connectors, Teams among them, and each run can be read step by step. It counts every action, but an incident is rare. The hard part stays a function, with tests. **I'd change when** the rules grow so much that nobody can read the picture. [Duel in detail](#why-functions/h-functions-or-logic-apps)

```mermaid
flowchart LR
  AL["Azure Monitor<br/>scheme success alert"] --> AG["Action group<br/>common alert schema"]
  AG --> AA["Azure Automation<br/>evidence runbook"]
  AA --> LAW["Log Analytics"]
  AG --> LA["Logic Apps<br/>approval workflow"]
  LA --> CH["Incident channel<br/>approval card to IC"]
  CH -->|"approved"| FN["Azure Functions<br/>guarded routing switch"]
  FN --> AC["App Configuration<br/>routing keys"]
  FN --> LAW
  KV["Key Vault"] -. "no secrets needed,<br/>managed identity" .-> FN
```

*Collecting proof only reads data, and runs automatically on every alert. The routing change waits for the IC to approve. Every step is written to the workspace, so the Scribe's timeline fills itself.*

Safety limits (guardrails) that make automation safe to use under pressure:

- **Use a fixed list, not free text.** The routing Function accepts a scheme and a target acquirer from a fixed list. It checks the new settings before writing them. The typing mistake of 18:50 is now impossible.
- **Limit how often it runs.** At most one routing change per scheme every 30 minutes, so an unstable alert cannot make the routing switch back and forth.
- **A person approves anything that changes customer traffic,** with the proof attached to the approval card.
- **Safe to repeat and to undo.** Running it twice does nothing extra. Switching back uses the same Function with the other acquirer.
- **Least privilege** (only the access that is needed). The Function's managed identity can write only the routing keys, in one App Configuration store.
- **Record everything** in the workspace, so the postmortem timeline is exact.
- **Test it in GameDays.** Automation that only runs in real incidents will fail in real incidents ([Chapter 9](#sre-postmortems-chaos)).

> **Watch out!** Automatic repair can hide problems. A Function that restarts a pod whenever memory passes a limit keeps a service looking "healthy" while a memory leak grows for weeks. Every automatic action should record an event that someone reviews. If the same automation runs every day, that is a bug report, not a success.

**In plain English:** runbook automation turns the reliable steps of a known procedure into code. So the person at 3 AM decides and clicks, instead of typing JSON from memory.

**The everyday comparison:** a bank's printed transfer form with tick boxes, and a second signature for large amounts. Nobody can tick "acquirer-l" with a letter L. But a form cannot act by itself.

Automation can, so it also needs a limit on how often it runs and a record of what it did.

**Worked example: payday with the automation (illustrative replay).**

- Scheme B fails from 17:48.
- At about 17:55, the next five-minute check of the scheme alert sees scheme B on acquirer 1 well under 90%, and the alert fires.
- By 17:57 the file of proof is in the channel.
- By 17:58 the approval card is waiting for the IC.
- Kiran approves at 18:04 after Amit checks the proof.
- The Function writes one setting, and `payments-svc` reads it within about 30 seconds.

The harm lasts about 20 minutes instead of 76, with no typing mistake and a record at every step.

> **Boundary check:** automation runs a *known* procedure. A new kind of failure still needs people. A runbook that is never practised outside real incidents will fail in one. Automation does not make a bad decision good; it only does it faster.

**Edge cases and exceptions:**

- **Both acquirers are bad.** "The other acquirer" would move traffic from bad to bad. The card must show the current success rate of the target, and the IC says no if it is also failing.
- **One alert, many values.** If three schemes fail at once, the rule fires once for each combination. Group them into one card per incident, or the IC gets too many approval requests.

### Azure SRE Agent: an assistant for the IC, not an IC

**Azure SRE Agent** became generally available in March 2026 (announced on 10 and 11 March 2026). It is billed in Azure Agent Units, and got a 30-day trial in August 2026. Some FAQ pages on Microsoft Learn may still say "preview".

Trust the general availability announcement, and check the current docs for exact features, supported resources, regions and price. In short, it is an operations service that uses AI. It can investigate alerts and incidents across Azure resources.

It reads metrics, logs and resource settings, summarises what it finds, and suggests (or, with permission, takes) mitigation steps.

Used well, it is a fast junior responder that never gets tired. Used badly, it is a very sure voice on the call with access to production.

```mermaid
sequenceDiagram
  participant AM as Azure Monitor
  participant AG as SRE Agent
  participant SC as Scribe
  participant IC as Incident Commander
  participant TL as Tech Lead
  AM->>AG: Alert fired on checkout SLO
  AG->>AG: Read logs, metrics and recent changes
  AG->>SC: Summary with evidence links and confidence
  SC->>IC: Agent summary added to the timeline
  AG->>IC: Proposed mitigation, fail over scheme B
  IC->>TL: Is the evidence sound
  TL->>IC: Confirmed by the scheme by acquirer query
  IC->>AG: Approved, run the routing runbook
  AG->>IC: Runbook done, technical success recovering
```

*The agent collects and suggests; people check and decide. Its summary goes to the Scribe and its suggestions go to the IC. The Tech Lead checks its proof before anything changes.*

PulsePay's rules for the agent:

1. **Read-only by default.** It starts with reader access. Changes go through the same approved runbooks that people use, never direct access to resources.
2. **The IC approves every action** that changes production. The agent never declares a severity, never takes command and never posts to the status page.
3. **Proof, not only conclusions.** Its summaries must link the queries and charts that support them. The Tech Lead checks them before acting.
4. **Try it on SEV3 and SEV4 first.** PulsePay used it for six weeks on less serious incidents and GameDays. They compared its findings with the human investigation before letting it help on SEV1 and SEV2.
5. **Measure it like a team member.** Count how often its first theory was right, how often it was very sure but wrong, and how much time it saved.

> **Interview tip:** if asked whether AI agents will replace on-call engineers, the strong answer is about responsibility and checking. An agent can make the collecting of proof shorter. But a responsible person must decide about changes to production and own the communication. Name the controls: least privilege, approval steps, audit records and testing on past incidents.

**In plain English:** an AI assistant reads your Azure telemetry and settings much faster than a person and suggests what is wrong. It is good at collecting proof. It is never the person in charge.

**The everyday comparison:** a fast, well-read junior doctor who can order every test and summarise the results, but needs a senior doctor's signature before surgery. And the agent knows only what it can read.

So it can be very sure and still wrong about things it cannot see, such as the inside of an acquirer's systems.

**Worked example: the six-week trial (illustrative).**

- On 23 SEV3 and SEV4 incidents, the agent's first theory matched the people's final finding 14 times (61%).
- It was very sure but wrong 3 times, each time because the cause was outside what it could see.
- The median (middle) time to a first summary of proof was 4 minutes, compared with 11 for the on-call engineer.

The decision: let it help on SEV1 and SEV2, read-only, with its summaries marked "agent" in the timeline.

> **Boundary check:** speed only helps if someone checks the proof. The agent takes no responsibility and cannot talk to merchants. Its features and price change quickly, so check the current docs.

**Edge cases and exceptions:**

- **Log content cannot be trusted.** Telemetry can contain text that an attacker controls, such as a user agent string (the browser's name). An AI reader might treat it as an instruction. Keep the agent read-only and check its claims with the raw queries.
- **It suggests an action outside the runbooks.** Say no. If it is really useful, add it to the runbook library later, after a review.

> **Mini-challenge:** at 18:00 the agent says "root cause: high CPU on AKS nodes, recommend scale-out" (add more servers). What happens next?
>
> <details><summary>Answer</summary>
>
> The Scribe writes it down as a theory, not a finding. The IC gives the Tech Lead five minutes to test it. CPU rose after the acquirer became slow, and it follows the retries. So it is a symptom, and the scale-out is rejected. It is Manoj's 20-minute detour, only faster. The protection is the same.
>
> </details>

### Roll back first, prove the cause later

During harm, your first job is to stop it, not to explain it. If a release went out shortly before the trouble, and rolling it back is quick and safe, do that. You don't need proof first.

**An everyday example:** water drips right after you turn on a new tap. You close the tap, then look at the pipes.

Ask before you roll back:

- Does the start time fit the release?
- Is the rollback safe, or did the release change data in a way old code can't read?
- What evidence disappears, and can you save it in a minute or two?

A change can harm a part that its author never touched. Services and pages often share things: one database connection pool, one thread pool or one cache. For illustration, a new report page holds each connection for two seconds. Checkout then waits for a free connection, while the database itself looks quiet. "My code doesn't call checkout" doesn't rule it out.

Then work in this order: save quick evidence, say what you'll do, change **one** thing, and watch the error rate for an agreed time. If it doesn't improve, you've learned something. Move to your second idea.

Don't roll back every recent change at once. You then can't tell which one mattered, and each change carries its own risk.

This is different from rolling back with no link to the symptom, only to be doing something. You need a reason, such as timing or a shared resource, but not certainty.

**The mistake people make:** debating the cause for thirty minutes while a two-minute rollback waits.

### Agree the slow-supplier plan before the incident

A supplier you call, such as a fraud check, will be slow one day. What you do then is a business decision. It shouldn't be made differently by each team at 3 a.m.

**An everyday example:** a shop's card machine stops. Staff need one rule: take cash only, or accept small card sales and take the risk.

The options each have a price:

| While the supplier is slow | You gain | You risk |
|---|---|---|
| Wait longer | Full checks | Customers give up; your own services queue |
| Fail closed (refuse) | No unchecked payments | Lost sales |
| Fail open (allow) | Sales continue | More fraud |
| Allow under limits, check later | A middle way | Some loss, and more work |

Agree it like this:

1. Name who owns the risk, usually a business leader with the risk team.
2. Set limits for each case, such as amount or customer history.
3. Set one time budget and one trigger for switching.
4. Build the rule once, in a shared library or service, so teams don't each invent it.
5. Say how to switch back, and what to recheck afterwards.
6. Practise it.

Different business lines may need different limits. That's fine if each is a written choice from the same method, and not an accident of a default timeout.

**The mistake people make:** letting a developer's timeout value decide how much fraud the company accepts.

## Boundaries, trade-offs and anti-patterns

The full process costs a few minutes and several people's evenings. So use it where that is a good price.

### When to use it

- **Full ICS roles for every SEV1 and SEV2**, even when one person could fix the technical problem. The roles cost a few minutes. Not having them cost PulsePay an hour on payday.
- **A small version for SEV3**: the on-call engineer is IC, Tech Lead and Scribe, writes a short timeline, and calls for help if the problem grows.
- **Planned risky changes** (a database failover practice, moving to a new acquirer) also benefit from an IC and Comms Lead. It is a planned incident.
- **Alert budgets** as soon as more than one person is on call. **Toil logs** once every three months, or when operations work seems to be growing.

### When NOT to use it

"Then let's open an incident for every alert," Pankaj says. "Just to be safe."

"In month 3, that would have been 400 incidents in one night," Anjali says. "Who leads the first one?"

- **Not for every alert.** If every page becomes an incident, the 400-alert problem becomes 400 incidents. The on-call engineer handles pages. Incidents are declared using the severity matrix.
- **Not as a show.** A 12-person call with named roles for a SEV4 wastes 12 people's evenings. Match the response to the severity.
- **Not to reach 99.999%.** No incident process makes a 99.99% promise to merchants possible on a platform built for 99.9% ([Chapter 4](#sre-slos)). Incident command makes outages shorter; it does not change the architecture.
- **Not numbers that only look good.** "Mean time to resolve" over all incidents mixes five-minute problems with day-long outages, and rewards closing tickets early. Track time to mitigate for SEV1 and SEV2, and the trend of pages per shift.
- **Not automation just to have it.** Automating a restart that hides a leak, or a failover that nobody has tested, adds risk.

### Hard boundaries and costs

Look at the second row first. Nobody should lead for the first time at 17:52 on payday.

| Boundary | Why it matters |
|---|---|
| People | A healthy schedule needs enough people, so each is primary on-call only a few weeks every three months. With fewer than about six, work and tiredness grow quickly. |
| Training | An untrained IC is worse than no IC. PulsePay trains ICs in two GameDays and one real incident where they watch an IC, before they take the role alone. |
| Depending on suppliers | The acquirer's problem was outside PulsePay's control. Incident command cannot fix it; a tested backup path can. |
| Legal and contract messages | Some merchant contracts require a notice within a fixed time, and security or data incidents have legal duties. Have a lawyer review the message templates once, in advance. |
| Automation permissions | Every runbook identity is a possible way for an attacker. Give each one only the exact resources and actions it needs. |
| AI help | The features and price of Azure SRE Agent change. Check the current docs, start read-only and keep a person approving changes. |
| Separate status page | Host the status page outside your own platform, or it goes down when you do. |

## Templates, formulas and queries

Copy these documents, and fill them in before you need them.

### Template 1: the PulsePay severity matrix

"Scheme B is bad, and checkout has been at 94% for two minutes," Anjali says in the first practice. "SEV1?"

"Read the row," Kiran says. "Under 95% for *five* minutes. So it's a SEV2, and your clock is running."

| | **SEV1** | **SEV2** | **SEV3** | **SEV4** |
|---|---|---|---|---|
| **Customer impact** | Checkout technical success under 95% for 5+ minutes; or payouts stopped for all merchants for 15+ minutes; or money moving wrongly at large scale (double charges, lost payouts) | One card scheme, acquirer, region or large merchant working badly; or checkout 95–99% for 10+ minutes; or a fast-burn SLO page | Slow-burn SLO alert; one small merchant; internal tools working badly; customers see no effect yet | No effect on customers; a problem that almost happened; a problem of looks only |
| **Example** | Payday scheme B, once checkout fell under 95% | Payday scheme B, first eight minutes | `payout-worker` retry anomaly from Chapter 7 | A dashboard tile showing stale data |
| **Roles** | IC from IC rota, Tech Lead, Comms Lead, Scribe | IC, Tech Lead; Comms Lead if customer-visible | On-call engineer owns all roles | Ticket owner |
| **Who is paged** | On call, secondary, IC rota, Comms Lead | On call, IC rota | On call (working hours where possible) | Nobody |
| **Status page** | First post within 10 min of declaration; then every 30 min or on change | First post within 15 min if customer-visible; then every 60 min | Only if merchants are affected | None |
| **Exec channel** | Every 15 min; CTO informed immediately | Every 30 min; Head of Operations informed | Daily summary if open | None |
| **Enterprise merchants** | Named contact within 30 min | If affected, within 60 min | On request | None |
| **Postmortem** | Required, within 5 working days, blameless | Required, within 5 working days | Lightweight review if it recurs | Optional |

Security incidents where data may be exposed also follow the security response process at the same time ([Severity: how big is this?](#sec-devsecops/h-severity-how-big-is-this)).

### Template 2: incident timeline (the Scribe's document)

The incident channel bot creates this document when an incident is declared. The Scribe fills it in during the incident. Times are UK time, with the time zone written.

```plaintext
INCIDENT  INC-2026-0612 · SEV1 · Card payments failing for one card scheme
Status    Mitigating | Monitoring | Resolved
IC        Kiran                 Tech Lead   Amit
Comms     Kavya                 Scribe      Anjali
Channel   #inc-2026-0612        Bridge      (link)
Start of impact     17:48 BST (from telemetry, confirmed later)
Detected            17:52 BST (fast-burn page)
Declared            17:55 BST as SEV2, upgraded 18:03 BST to SEV1
Mitigated           18:58 BST (scheme B routed to acquirer 2)
Resolved            19:34 BST (stable for 30 minutes)

IMPACT (one paragraph, merchant language, updated as it changes)
  About 39% of scheme B card authorisations failed or timed out. Overall checkout
  technical success fell to 84%. Payment links, payouts and scheme A unaffected.

TIMELINE
  Time   | Type        | Entry                                              | Who
  17:52  | Observation | Fast-burn page, checkout SLO, 1 h and 5 m windows  | Anjali
  17:55  | Decision    | Declared SEV2, IC paged                            | Anjali
  17:58  | Role        | Kiran IC, Amit Tech Lead, Kavya Comms              | Kiran
  18:03  | Decision    | Upgraded to SEV1, checkout under 95%               | Kiran
  18:31  | Observation | Scheme B p99 9 s on acquirer 1, normal on acq 2    | Amit
  18:52  | Decision    | Approved failover of scheme B to acquirer 2        | Kiran
  18:58  | Action      | Routing runbook run, change ID RT-0441              | Amit
  19:04  | Observation | Technical success above 99.5%                      | Amit

  Types: Observation, Hypothesis, Decision, Action, Role, Comms, Escalation

ACTIONS IN FLIGHT
  Owner  | Action                                   | Due    | Status
  Amit | Watch scheme B on acquirer 2 for 30 min  | 19:34  | Done

COMMS LOG
  18:05 status page Investigating · 18:12 exec update · 18:30 enterprise emails ...

FOLLOW-UPS FOR THE POSTMORTEM (not fixed now)
  - Routing change was manual; automate with approval and validation
```

*Filled in from the rebuilt payday timeline, with the roles PulsePay would give today. On the real payday, nobody wrote anything down until 18:44.*

### Template 3: communications templates

Kavya saves these as drafts in the status page tool. So the Comms Lead only fills in the gaps, and does not have to write under pressure.

"Write 'elevated authorisation latency for scheme B'," Amit suggests.

"My merchants sell shoes," Kavya says. "I write 'some card payments are slow'."

**Status page: Investigating** (within 10 minutes of a SEV1, 15 of a SEV2)

```plaintext
Title: Card payments failing for some customers
We're investigating failures and delays affecting some card payments made through
PulsePay checkout. Other payment methods, payment links and payouts are working
normally. Our engineers are working on it now.
Next update by [time] [UK time zone].
```

**Status page: Identified**

```plaintext
Title: Card payments failing for one card network
We've identified the cause: an upstream provider is experiencing problems processing
payments for one card network. Some card payments on that network are failing or
taking longer than usual. We're routing these payments through an alternative
provider.
Next update by [time] [UK time zone].
```

**Status page: Still investigating** (when the clock says update and there's no news)

```plaintext
We're continuing to work on the issue affecting some card payments. We don't have
new information yet. Payment links and payouts remain unaffected.
Next update by [time] [UK time zone].
```

**Status page: Monitoring**

```plaintext
We've applied a fix and card payments are succeeding normally again. We're
monitoring closely. If your customers saw a failed payment between [start] and
[end], they can retry; no successful payment was charged twice.
Next update by [time] [UK time zone].
```

**Status page: Resolved**

```plaintext
This incident is resolved. Between [start] and [end] [UK time zone], some card
payments on one card network failed or were delayed. All payments are now
processing normally. We'll publish a summary of what happened and what we're
changing within [n] working days.
```

**Exec channel update** (every 15 minutes for SEV1)

```plaintext
[SEV1] INC-2026-0612 · update [n] · [time]
Impact now:   Checkout technical success 84% (normal 99.9%). Scheme B failing.
Trend:        Stable | Worsening | Improving
Doing now:    Failing over scheme B to acquirer 2, IC approved at 18:52.
Decision needed from execs: None | [specific decision]
Next update:  [time]
IC: Kiran · Comms: Kavya
```

**Enterprise merchant email** (named contact, within 30 minutes of a SEV1 that affects them)

```plaintext
Subject: PulsePay incident affecting card payments, [date]
Hi [name],
Since [start time], some card payments on one card network have been failing or
slow through PulsePay. We estimate about [x]% of your card payments in this period
were affected. We're switching those payments to an alternative provider now.
I'll update you by [time], and our public status page has live updates: [link].
[Comms Lead name], PulsePay
```

Rules for every template:

- no partner names in public;
- no guessing about the root cause before the postmortem;
- no promise of an ETA for the fix;
- always give the next update time;
- the IC approves any change to the description of the harm.

### Template 4: handovers

**IC handover (spoken, then written by the Scribe):**

```plaintext
IC HANDOVER · [time]
From [name] to [name]
Severity and impact:   [one sentence]
Objective:             [one sentence]
In flight:             [action, owner, expected time] ...
Decisions made:        [list]
Decision pending:      [the one thing the new IC must decide next]
Next updates:          status page [time], exec channel [time]
Accepted:              "[new IC] has IC" at [time]
```

**Weekly rota handover (Mondays 10:00):**

```plaintext
ON-CALL HANDOVER · week [n]
Outgoing: [name]   Incoming: [name]   Secondary: [name]
Open incidents and their state:
Degraded but not an incident:
Risky changes scheduled this week:
Pages this week: [count] (night: [count]) against budget 5 (night 2)
Pages that needed no action, and the rule owner asked to fix each:
Runbooks used, and any that were wrong:
Anything the incoming person should watch:
```

### Template 5: toil log and automation scoring

```plaintext
TOIL LOG (two weeks, every operational task over 5 minutes)
Date | Person | Task | Category | Minutes | Trigger (page/ticket/schedule) | Toil? (Y/N)

SCORING (per category, after two weeks)
Frequency per month (F) | Minutes each (M) | Error risk 1-3 (R) | Automation effort days (E)
Value score = F x M x R / 60      (hours of risk-weighted toil per month)
Priority    = Value score / E     (higher first)
Eliminate-first check: can the cause be removed instead of automated?
Stage: 1 runbook | 2 script | 3 approved automation | 4 automatic with guardrails
```

**Worked example (illustrative).**

- Acquirer routing switch: F = 6 per month, M = 25 minutes, R = 3 (the payday typing mistake), E = 5 days. Value = 6 × 25 × 3 ÷ 60 = **7.5**; priority = 7.5 ÷ 5 = **1.5**.
- Re-sending payout dead letters (DLQ): F = 40, M = 15, R = 2, E = 8. Value = 40 × 15 × 2 ÷ 60 = **20**; priority = 20 ÷ 8 = **2.5**.

By score, the DLQ task goes first.

"But a typing mistake in the routing has just made a SEV1 longer," Kiran says. "I want that one first."

So the routing switch was moved ahead. The score should help this kind of judgement, not replace it.

### Template 6: monthly on-call health review

| Measure | Formula | PulsePay target |
|---|---|---|
| Pages per on-call week | count of paging alerts ÷ weeks | ≤ 5 |
| Night pages per week | pages 22:00–07:00 ÷ weeks | ≤ 2 |
| Actionable page ratio | pages that needed action ÷ all pages | 100% |
| Time to acknowledge (p90) | page sent → acknowledged | ≤ 5 min |
| Time to mitigate, SEV1 and SEV2 (median) | impact start → mitigation applied | Trending down |
| Toil share | toil hours ÷ team hours | ≤ 30% |
| Weeks on primary per person per quarter | rota schedule | ≤ 3 |
| On-call survey score | 1–5, anonymous, monthly | ≥ 3.5 |

The survey matters as much as the numbers. A schedule can meet every target and still make people unhappy if pages are confusing or runbooks are wrong.

**Worked example: month 8 (illustrative).** Four weeks, 16 pages, 4 at night. That is 4 pages a week and 1 night page a week, and all needed action. p90 time to acknowledge was 3 minutes, toil about 28%, survey 3.9.

"Every row is green," Pankaj says. "Then we're finished."

"Then we have time for the comments in the survey," Kiran says. That's where the next problem usually appears first.

## Azure and code implementation

Every step that a machine can do safely is one less thing to remember in a bad hour.

> [!CAUTION]
> Keep a person in charge of any assistant. It can collect evidence faster, but it doesn't replace the Incident Commander.

The biggest engineering action from the payday review was the acquirer failover. A JSON document edited by hand became a switch that an alert starts, the IC approves, and the system checks and records. The runbook that collects proof and the alert budget query belong to it.

### 1. The alert and the action group (Bicep)

The alert fires when the technical success of any card scheme on any one acquirer falls below 90% over ten minutes, with enough requests to mean something. It uses the same scheme-by-acquirer logic as the exec board in [Chapter 7](#sre-kql).

```bicep
param location string = resourceGroup().location
param workspaceId string
param automationAccountId string
@secure()
param evidenceWebhookUri string      // Automation webhook URI is a secret; pass it from Key Vault in the pipeline
param approvalLogicAppId string
@secure()
param approvalCallbackUrl string     // Logic App trigger callback URL carries a signature; treat as a secret

// Shape only — check the current docs for API versions and receiver properties.
resource ag 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-pulsepay-acquirer-routing'
  location: 'global'
  properties: {
    groupShortName: 'pp-routing'
    enabled: true
    automationRunbookReceivers: [
      {
        name: 'collect-evidence'
        automationAccountId: automationAccountId
        runbookName: 'Collect-IncidentEvidence'
        webhookResourceId: '${automationAccountId}/webhooks/wh-collect-evidence'
        serviceUri: evidenceWebhookUri
        isGlobalRunbook: false
        useCommonAlertSchema: true
      }
    ]
    logicAppReceivers: [
      {
        name: 'routing-approval'
        resourceId: approvalLogicAppId
        callbackUrl: approvalCallbackUrl
        useCommonAlertSchema: true
      }
    ]
  }
}

resource schemeAlert 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'sqr-scheme-success-by-acquirer'
  location: location
  properties: {
    displayName: 'Card scheme technical success under 90% on one acquirer'
    severity: 1
    enabled: true
    scopes: [ workspaceId ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT10M'
    criteria: {
      allOf: [
        {
          // The rule's window is applied for you, so the query has no TimeGenerated filter.
          query: '''
AppDependencies
| where AppRoleName == "payments-svc" and Name == "authorise"
| extend Scheme = tostring(Properties.CardScheme), Acquirer = tostring(Properties.Acquirer)
| summarize Attempts = sum(ItemCount), Errors = sumif(ItemCount, Success == false) by Scheme, Acquirer
| where Attempts > 200
| extend SuccessPct = 100.0 * (Attempts - Errors) / Attempts
'''
          timeAggregation: 'Minimum'
          metricMeasureColumn: 'SuccessPct'
          dimensions: [
            { name: 'Scheme', operator: 'Include', values: [ '*' ] }
            { name: 'Acquirer', operator: 'Include', values: [ '*' ] }
          ]
          operator: 'LessThan'
          threshold: 90
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [ ag.id ] }
  }
}
```

This alert does not page anyone by itself, because the checkout burn-rate alert already pages. It **starts the runbooks**. So when the on-call engineer opens the incident channel, the proof is attached and an approval card is waiting for the IC.

**Edge cases and exceptions:**

- **Quiet hours.** Because of `Attempts > 200`, a scheme that fails completely at 03:00 with 150 attempts never fires this rule. This is on purpose, because small numbers are unreliable. The checkout burn-rate page is the safety net.
- **Both acquirers fail for one scheme.** The rule fires once per acquirer. The approval workflow must notice that the "other" acquirer is also failing.

### 2. The evidence runbook (Azure Automation, PowerShell)

It only reads data, it is fast, and it is safe to run on every alert. It runs the first-look queries from the [Chapter 7 query library](#sre-kql/h-the-query-library) and saves the results where the incident channel can link to them. It uses the Automation account's managed identity (no connection strings).

```powershell
param([object] $WebhookData)
$ErrorActionPreference = 'Stop'

Connect-AzAccount -Identity | Out-Null
$essentials  = ($WebhookData.RequestBody | ConvertFrom-Json).data.essentials
$workspaceId = Get-AutomationVariable -Name 'LawWorkspaceId'      # workspace customer ID, not a secret
$stamp       = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')

$queries = [ordered]@{
  'Failures by service, 30 min' = 'AppRequests | where TimeGenerated > ago(30m) | summarize Failed = sumif(ItemCount, Success == false), Total = sum(ItemCount) by AppRoleName | order by Failed desc | take 6'
  'Scheme by acquirer, 30 min'  = 'AppDependencies | where TimeGenerated > ago(30m) | where AppRoleName == "payments-svc" and Name == "authorise" | summarize Attempts = sum(ItemCount), Errors = sumif(ItemCount, Success == false) by Scheme = tostring(Properties.CardScheme), Acquirer = tostring(Properties.Acquirer)'
  'Leaf dependencies'           = 'LeafDeps()'
  'Deployments, 12 hours'       = 'Deployments_CL | where TimeGenerated > ago(12h) | project TimeGenerated, Service, Version, PreviousVersion | order by TimeGenerated desc'
  'Control-plane changes'       = 'AzureActivity | where TimeGenerated > ago(6h) | where CategoryValue == "Administrative" | project TimeGenerated, Caller, OperationNameValue, ResourceGroup | order by TimeGenerated desc | take 20'
}

$report = @("Evidence for alert '$($essentials.alertRule)' fired at $($essentials.firedDateTime)")
foreach ($name in $queries.Keys) {
  $result  = Invoke-AzOperationalInsightsQuery -WorkspaceId $workspaceId -Query $queries[$name]
  $report += "`n## $name`n"
  $report += ($result.Results | Format-Table -AutoSize | Out-String -Width 220)
}

$path = Join-Path $env:TEMP "evidence-$stamp.md"
$report | Out-File -FilePath $path -Encoding utf8
$ctx = New-AzStorageContext -StorageAccountName 'stpulsepayincidents' -UseConnectedAccount
Set-AzStorageBlobContent -Context $ctx -Container 'evidence' -File $path -Blob "evidence-$stamp.md" | Out-Null
Write-Output "evidence-$stamp.md"
```

The identity needs **Log Analytics Reader** on the workspace and **Storage Blob Data Contributor** on that one container. Check the current docs for the supported PowerShell versions in Azure Automation.

### 3. The guarded routing switch (Azure Functions, C#)

`payments-svc` reads its routing table from Azure App Configuration and reloads it every 30 seconds. The Function changes exactly one key, `routing:<scheme>:primary`, to one of two allowed values. It has a rate limit and optimistic concurrency (it writes only if nobody else changed the value first).

App Configuration data roles apply to a whole store. So PulsePay keeps routing keys in a separate store (`appcs-pulsepay-routing`), and gives the Function's managed identity **App Configuration Data Owner** on that store only.

```csharp
// Program.cs (isolated worker)
using Azure.Data.AppConfiguration;
using Azure.Identity;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

var host = new HostBuilder()
    .ConfigureFunctionsWorkerDefaults()
    .ConfigureServices(services => services.AddSingleton(_ => new ConfigurationClient(
        new Uri(Environment.GetEnvironmentVariable("ROUTING_APPCONFIG_ENDPOINT")!),
        new ManagedIdentityCredential(ManagedIdentityId.FromUserAssignedClientId(
            Environment.GetEnvironmentVariable("ROUTING_CLIENT_ID")!)))))
    .Build();

host.Run();
```

```csharp
// AcquirerRoutingSwitch.cs
using System.Net;
using System.Text.Json;
using Azure;
using Azure.Data.AppConfiguration;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;
using Microsoft.Extensions.Logging;

public sealed record RoutingRequest(string Scheme, string TargetAcquirer, string IncidentId, string ApprovedBy);

public sealed class AcquirerRoutingSwitch(ConfigurationClient config, ILogger<AcquirerRoutingSwitch> log)
{
    private static readonly HashSet<string> Schemes = ["scheme-a", "scheme-b"];
    private static readonly HashSet<string> Acquirers = ["acquirer-1", "acquirer-2"];
    private static readonly TimeSpan MinInterval = TimeSpan.FromMinutes(30);
    private const string Label = "prod";

    // Anonymous at the function level because App Service authentication (Microsoft Entra)
    // sits in front: only the approval Logic App's managed identity is allowed to call it.
    [Function("AcquirerRoutingSwitch")]
    public async Task<HttpResponseData> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post")] HttpRequestData req)
    {
        var request = await JsonSerializer.DeserializeAsync<RoutingRequest>(
            req.Body, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        if (request is null
            || !Schemes.Contains(request.Scheme)
            || !Acquirers.Contains(request.TargetAcquirer)
            || string.IsNullOrWhiteSpace(request.IncidentId)
            || string.IsNullOrWhiteSpace(request.ApprovedBy))
        {
            return await Reply(req, HttpStatusCode.BadRequest,
                "Rejected: scheme, acquirer, incident ID and approver are all required and must be known values.");
        }

        string key = $"routing:{request.Scheme}:primary";
        ConfigurationSetting current = await config.GetConfigurationSettingAsync(key, Label);
        string previous = current.Value;

        if (previous == request.TargetAcquirer)
            return await Reply(req, HttpStatusCode.OK, $"No change: {request.Scheme} already uses {previous}.");

        if (current.LastModified is { } lastChange && DateTimeOffset.UtcNow - lastChange < MinInterval)
            return await Reply(req, HttpStatusCode.Conflict,
                $"Rejected: {key} changed at {lastChange:HH:mm} UTC, inside the 30-minute limit.");

        current.Value = request.TargetAcquirer;
        try
        {
            // onlyIfUnchanged uses the ETag from the read: if anyone changed the key since, this fails.
            await config.SetConfigurationSettingAsync(current, onlyIfUnchanged: true);
        }
        catch (RequestFailedException ex) when (ex.Status == (int)HttpStatusCode.PreconditionFailed)
        {
            return await Reply(req, HttpStatusCode.Conflict, $"Rejected: {key} was changed by someone else. Re-read and re-approve.");
        }

        // Structured audit event: lands in AppTraces and on the incident timeline.
        log.LogWarning(
            "RoutingChanged {Scheme} from {Previous} to {Target} for {IncidentId}, approved by {ApprovedBy}",
            request.Scheme, previous, request.TargetAcquirer, request.IncidentId, request.ApprovedBy);

        return await Reply(req, HttpStatusCode.OK,
            $"{request.Scheme} now routes to {request.TargetAcquirer} (was {previous}). payments-svc picks it up within about 30 seconds.");
    }

    private static async Task<HttpResponseData> Reply(HttpRequestData req, HttpStatusCode code, string message)
    {
        var res = req.CreateResponse(code);
        await res.WriteStringAsync(message);
        return res;
    }
}
```

Switching back (failback) is the same call with the other acquirer. The IC approves it after the acquirer confirms that it has recovered. PulsePay runs the Function on Flex Consumption; check the current Functions docs for plan details in your region.

**Edge cases and exceptions:**

- **The rate limit blocks a fast failback.** Say acquirer 2 starts to fail at 19:10. The Function will not switch back until 19:28, 30 minutes after the 18:58 change. This is the cost of stopping back-and-forth switching.
  PulsePay's emergency path: the IC and Tech Lead together run the step-2 script. It writes the same audit record and is reviewed in the postmortem.
- **Someone edits the key by hand during the switch.** The ETag (version tag) check turns the write into a 409 error. So the Function never silently overwrites a person's change. The IC reads the value again and approves again.
- **`payments-svc` does not pick up the change.** The Function only writes the setting. The Tech Lead checks the effect in telemetry, not in the Function's reply.

### 4. The approval workflow (Logic Apps)

The Logic App connects the alert to the IC. This is the outline (shape only: connector action names and data formats differ, so check the current Logic Apps and Teams connector docs):

1. **Trigger:** HTTP request from the action group, with the common alert schema.
2. **Parse** `data.alertContext` to get the failing `Scheme` and `Acquirer` dimensions; choose the other acquirer as the target.
3. **Find the open incident** for the last hour from the incident tool's API. If there is none, post to the on-call channel and stop (no automation without an incident and an IC).
4. **Post an approval card** in the incident channel. It has the link to the runbook's proof and the suggested change ("route scheme B to acquirer 2"). It has Approve or Reject buttons that only the IC group can use.
5. **Wait** for an answer, for up to 15 minutes. If none comes, do nothing.
6. **On Approve:** call the Function with the Logic App's managed identity, passing scheme, target, incident ID and approver's name.
7. **Post the Function's reply** to the channel, where the Scribe's timeline picks it up.

PulsePay uses **Logic Apps Standard** for this. It keeps the workflow single-tenant (not shared with other customers) and lets it run inside the same virtual network as the Function.

### 5. Measuring the alert budget (KQL)

Azure Resource Graph keeps a history of recent alerts. So the Monday handover can count pages per rule without another tool. Resource Graph supports only part of KQL and keeps alerts for a limited time (check the current docs for both).

If a function is not supported, send alert events to the workspace and run the same logic there.

```kusto
alertsmanagementresources
| where type =~ "microsoft.alertsmanagement/alerts"
| extend Essentials = properties.essentials
| extend Fired    = todatetime(Essentials.startDateTime),
         Severity = tostring(Essentials.severity),
         Rule     = tostring(Essentials.alertRule)
| where Fired > ago(7d) and Severity in ("Sev0", "Sev1")
| summarize Pages = count() by Rule
| order by Pages desc
```

Pages are the alerts sent to a receiver that pages a person. At PulsePay, these are Azure alert severities Sev0 and Sev1.
The night split is UTC 21:00 to 06:00, which is about UK 22:00 to 07:00 in summer. It is calculated in the workspace version of the query, where all date functions are available.

> **Boundary check:** an alert that stays active for three hours counts as one page here, even if repeated messages woke Anjali three times. When the numbers seem low, count the messages in the paging tool too.

### 6. Azure SRE Agent: a cautious rollout

The exact setup steps, permissions and price of Azure SRE Agent change faster than this page. Check the current docs before you start. PulsePay's rollout followed rules that do not depend on these details:

1. **Give it a small area.** Start with the resource groups of one service (`payments-svc`), not the whole subscription.
2. **Reader first.** Grant read access to resources, metrics and `law-pulsepay-prod`; no write permissions in the pilot.
3. **Connect it to the incident process, not to paging.** Its findings go to the incident channel for the Scribe; it does not page anyone.
4. **Changes only through runbooks.** When PulsePay later allowed actions, the agent could *ask for* the routing switch through the same approval card as a person. It never calls App Configuration directly.
5. **Test it on past incidents.** Replay the payday and month-5 incidents in a GameDay. Compare its first theory and its time to proof with the people's ([Chapter 9](#sre-postmortems-chaos)).
6. **Watch the cost.** It's billed in Azure Agent Units; Seema added it to the monthly FinOps review ([the FinOps chapter explains the why](#ea-finops)).

### Production checklist

- [ ] The severity matrix is published, and every on-call engineer can declare any severity without asking permission.
- [ ] An IC schedule exists, separate from engineering on-call, with trained members and a deputy.
- [ ] The incident bot creates the channel, the timeline document and the pinned etiquette in one command.
- [ ] Status page templates are pre-approved by legal; the status page is hosted outside PulsePay's platform.
- [ ] The exec channel exists, and executives know it's where they go first.
- [ ] Acquirer and Azure support escalation contacts are pinned in the incident template; the support plan is known.
- [ ] IC and rota handover templates are used, and rota handovers happen on Mondays, never mid-SEV1.
- [ ] Alert budget: pages per week and night pages are reviewed every Monday; pages that needed no action become fixes.
- [ ] At least six people on the primary schedule, with a secondary; a rest rule after night pages; a written pay policy.
- [ ] Toil is logged for two weeks every quarter; the top items have owners and stages.
- [ ] Every automated runbook uses a managed identity, an allow-list, a rate limit, approval for traffic changes and an audit event.
- [ ] Azure SRE Agent (if used) is read-only by default, scoped narrowly, and evaluated against past incidents.
- [ ] Every SEV1 and SEV2 has a blameless postmortem within five working days ([Chapter 9](#sre-postmortems-chaos)).

## War stories

Nobody in these stories was careless. Each of them wanted to save time. Read the lesson after each one.

Supplier problems like the payday one are not unusual. In June 2018, a hardware failure in one of Visa's European data centres made card payments fail across Europe for hours. Visa later explained this in a letter to the Treasury Committee of the UK House of Commons.

Every payments company one day finds that another company's outage becomes its own. The difference is how calmly they respond.

> **War story:** *The IC who took the keyboard.* At an earlier company, an experienced IC saw a query that she knew was wrong. She took over the investigation "just for a minute". For the next 25 minutes nobody watched the time, nobody updated the status page, and two engineers made changes that conflicted. **Lesson:** if the IC must do hands-on work, they first hand over command out loud. Otherwise the IC's job is to ask "who's checking that?", not to check it.

> **War story:** *All systems operational.* A company's status page was updated automatically by health checks on its own load balancer. During a regional outage, the load balancer, the checks and the status page were all in the failed region. So the page stayed green for 70 minutes while merchants could not take payments. **Lesson:** host the status page somewhere else, and make a person (the Comms Lead) responsible for what it says. Automation can suggest a status; a person publishes it.

> **War story:** *The healthiest service in the building.* A Function restarted a worker automatically whenever its memory passed 85%. The service's availability looked perfect for six weeks. Then a traffic peak made the leak grow faster than the restarts, and the worker kept crashing during the busiest hour of the quarter. The Function had run 1,900 times, and nobody had looked. **Lesson:** every automatic action records an event that someone reviews. An automatic fix that runs every day is a bug report.

## Interview corner

"I'd debug," a candidate says to Q1. "I'm the best engineer on the call."

"Good," the interviewer says. "And who's leading?"

Say what you would do, in order. Then compare with the model answer.

**Q1. You're paged for a SEV1 and you're the most experienced engineer on the bridge. Do you debug or take command?**

Whichever role is not covered, but never both. If nobody has taken command, I take it and say so. I name a Tech Lead, Comms Lead and Scribe, and set the goal and the update rhythm.

Then my value is coordination: putting time limits on theories, protecting the people working, approving mitigations and keeping updates on time.

If my technical knowledge is essential, it is better to give the IC role to someone else from the IC schedule and act as Tech Lead. The failure to avoid is an IC who debugs: nobody watches the whole incident, updates stop and changes conflict.

**Q2. How would you design a severity matrix for a payments company?**

Base it on harm to customers and the business, not technical symptoms, with rules that people can check in a minute:

- limits for checkout technical success;
- whether a whole scheme, acquirer or region is affected;
- whether payouts are delayed;
- above all, whether money is moving wrongly (double charges, lost payouts), which is always the top severity.

For each level, give the roles, who is paged, when and how often the status page is updated, updates to leaders and postmortem rules. Add rules: anyone on call can declare, declare high and lower it later, and check again at each update. Keep it separate from alert severities, which describe alerts, not incidents.

**Q3. What is toil, how do you measure it, and how do you choose what to automate?**

Toil is operations work that is manual, repetitive, automatable, reactive, without lasting value, and that grows in line with the service. I would keep a two-week toil log, sort it into categories and calculate toil as a share of team hours. I would aim well below the 50% maximum that Google's SRE book suggests.

To choose priorities, I score how often × how long × risk of mistakes, against the effort to automate safely. Then I remove work before I automate it (fix the leak, do not automate the restart).

I automate read-only and frequent tasks first. I take risky operations through steps: runbook, script, approved automation, then fully automatic with safety limits.

**Q4. How would you introduce an AI operations agent such as Azure SRE Agent without adding risk?**

As a helper in the incident process, not a member with authority. It starts with a small area and read-only permissions. It gives its findings to the Scribe with links to the proof. Any change to production goes through the same approved and recorded runbooks that people use, and the IC approves it.

I would try it on less serious incidents and GameDays first. I would measure how often its first theory was right, how often it was very sure but wrong, and how much time it saved.

I would also track its cost. And I would check the current documentation, because the features and price of these services change quickly.

## Check your understanding

1. **Recall:** what are the four incident roles, and which one must never debug?

<details><summary>Answer</summary>

Incident Commander, Tech Lead, Communications Lead and Scribe. The IC never debugs, because then nobody watches the whole incident.

</details>

2. **What happens if** checkout is at 96% for twenty minutes because one scheme is failing?

<details><summary>Answer</summary>

SEV2: one scheme is working badly, and the overall rate is above 95%. If the overall rate falls below 95% for five minutes, it becomes SEV1, and the Comms Lead and CTO join.

</details>

3. **Which would you choose:** an "investigating" post at minute 8, or a post with the cause at minute 30?

<details><summary>Answer</summary>

Minute 8. The clock drives updates, not the news. Merchants who hear nothing for 30 minutes think that nobody has noticed.

</details>

4. **What happens if** the CTO joins the bridge and questions engineers directly?

<details><summary>Answer</summary>

Separate conversations start, and the IC loses control of the call. Leaders use the leaders' channel. On the call they say "I'm listening, the IC is in charge".

</details>

5. **Recall:** what one test separates toil from other operations work?

<details><summary>Answer</summary>

Whether it grows in line with the service: if the number of merchants doubles, does the work double?

</details>

6. **Which would you choose** for acquirer routing: fully automatic failover on the alert, or automation the IC approves?

<details><summary>Answer</summary>

Automation that the IC approves, for now. It changes customer traffic, could move it to a second acquirer that is also failing, and has no history of success yet. Fully automatic is step 4. It must be earned through GameDays and real runs.

</details>

## Key takeaways

1. **An incident needs a team structure.** You need one IC who does not debug and a Tech Lead who owns changes. You also need a Comms Lead who owns every message and a Scribe who owns the record.
2. **Severity is about harm and money.** A person decides it, using a published matrix. Declare early, declare high.
3. **The first 15 minutes are a script:** acknowledge, declare, assign roles, post the first status update, run the forensics funnel, decide.
4. **The clock drives communication.** First public post within 10 minutes of a SEV1, then every 30 minutes; executives every 15, through the exec channel, not the bridge.
5. **Handovers are spoken and written.** IC handovers mid-incident, rota handovers on Mondays.
6. **On-call health is engineering:** an alert budget, enough people to share the load, rest rules and fair pay. Use follow-the-sun only if you really have the offices.
7. **Measure toil, remove it, then automate it in steps,** with managed identities, fixed lists, rate limits, approvals and audit records.
8. **Azure SRE Agent can make proof collection faster.** Keep it read-only by default, behind the same approvals as people, and judge it like a new team member.

## Next steps

- [Chapter 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos)
- [Chapter 7 · KQL for production forensics](#sre-kql)

## Sources

- Google, *Site Reliability Engineering* (sre.google/sre-book): chapters on managing incidents, being on call, eliminating toil and emergency response
- Google, *The Site Reliability Workbook* (sre.google/workbook): chapters on incident response, on-call and alerting on SLOs
- US Federal Emergency Management Agency: [National Incident Management System and the Incident Command System](https://www.fema.gov/emergency-managers/nims)
- PagerDuty: [Incident Response documentation](https://response.pagerduty.com/) (roles, the IC's responsibilities and severity levels; a widely used public reference)
- Microsoft Learn: [Action groups](https://learn.microsoft.com/azure/azure-monitor/alerts/action-groups) and [Common alert schema](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-common-schema)
- Microsoft Learn: [Log search alert rules](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-types) and [Azure Resource Graph alerts queries](https://learn.microsoft.com/azure/governance/resource-graph/samples/samples-by-category)
- Microsoft Learn: [Azure Automation runbooks](https://learn.microsoft.com/azure/automation/automation-runbook-types) and [Managed identities in Azure Automation](https://learn.microsoft.com/azure/automation/enable-managed-identity-for-automation)
- Microsoft Learn: [Logic Apps Standard vs Consumption](https://learn.microsoft.com/azure/logic-apps/single-tenant-overview-compare) and [Azure Functions hosting options](https://learn.microsoft.com/azure/azure-functions/functions-scale)
- Microsoft Learn: [Azure App Configuration](https://learn.microsoft.com/azure/azure-app-configuration/overview) and [dynamic configuration refresh](https://learn.microsoft.com/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core)
- Microsoft Tech Community: [Announcing general availability for the Azure SRE Agent](https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682) (March 2026)
- Visa Europe: letter to the House of Commons Treasury Committee on the 1 June 2018 card payments disruption (published by the Committee, June 2018)
- Google SRE book: [The evolving SRE engagement model](https://sre.google/sre-book/evolving-sre-engagement-model/)
- EUR-Lex: [Commission Delegated Regulation (EU) 2025/301, DORA incident report time limits](https://eur-lex.europa.eu/eli/reg_del/2025/301/oj)
