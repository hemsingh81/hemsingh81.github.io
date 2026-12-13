---
title: Chapter 8 · Calm incident command and on-call
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay turned a chaotic 76-minute SEV1 card-network degradation into a repeatable incident practice, covering a SEV1 to SEV4 severity matrix, the Incident Commander, Tech Lead, Communications Lead and Scribe roles, the first 15 minutes, war-room etiquette, status page cadence and templates, escalation, handovers, on-call health and alert budgets, measuring and automating toil, runbook automation with Azure Automation, Logic Apps and Functions, and Azure SRE Agent as a human-supervised assistant.
---

## In short

An incident is a short-lived organisation formed to stop customer harm. Like any organisation, it fails without clear roles, a single decision-maker and a communication rhythm. Most long outages aren't long because the problem was hard. They're long because nobody was in charge, everyone debugged at once, and the people who needed to know what was happening didn't.

**Incident command** is the fix. It borrows from the emergency services' Incident Command System (ICS), as adapted by Google's SRE practice and most mature on-call teams:

- **One Incident Commander (IC)** owns the incident and makes the decisions. The IC doesn't debug.
- **A Tech Lead** (also called the ops lead) directs the investigation and is the only route for changes to production.
- **A Communications Lead** owns every update: status page, merchants, executives.
- **A Scribe** keeps the timeline, decisions and actions.

Around those roles sit a **severity matrix** that decides how big the response is, a **first-15-minutes** script, **war-room etiquette**, a **status page cadence** with ready-made templates, clear **escalation** paths, and **handovers** that don't lose state.

The second half of this chapter is about the people who carry the pager. **On-call health** means a sane load, an **alert budget**, fair (and legal) compensation and rotas that don't depend on heroics. **Toil** (manual, repetitive, automatable work that scales with the business) is measured and then automated with Azure Automation, Logic Apps or Azure Functions, always with a human approving anything risky. **Azure SRE Agent**, generally available since March 2026, can assist with investigation, but it's an assistant to the IC, not a replacement.

> 🔗 **Deep dive:** security incidents follow a related but different lifecycle, with forensics and notification duties; see [Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle) and [Template 4: Incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix). Messaging-specific 3 AM playbooks are in [The 3 AM playbook](#messaging-operations/h-7-the-3-am-playbook). The blameless postmortem that follows every SEV1 and SEV2 is [Chapter 9](#sre-postmortems-chaos).

## The 3:00 AM outage

Not every 3 AM outage happens at 3 AM. This one started at 17:48 on payday Friday, when PulsePay's merchants take more card payments than at any other hour of the month.

At 17:52 Anjali Wagh is standing on a crowded train home when her phone buzzes twice: "Checkout SLO, fast burn, Sev1 alert". She gets off at the next stop, opens her laptop on a platform bench and tethers it to her phone. Around her, half of London is buying dinner with a card. Within a quarter of an hour, about one in six of those payments, if it goes through PulsePay, will fail.

At its worst, checkout's technical success sat at 84%. Against the 99.9% SLO from [Chapter 4](#sre-slos), a 16% error rate is a burn rate of 160, and at that pace a whole 30-day error budget lasts 30 × 24 ÷ 160 = **4.5 hours**. Every minute of confusion that evening cost real money.

### Month 6, Friday 17:48: one card scheme slows down

PulsePay sends card authorisations through two acquirers (the banks that connect merchants to the card networks; the [Finance track explains the four-party card model](#fin-payments/h-the-four-party-card-model)). Each card scheme has a primary acquirer and a secondary. For one of the two large schemes, call it **scheme B**, the primary is acquirer 1.

At 17:48, acquirer 1's connection to scheme B degraded. Authorisations didn't fail outright. They got slow: p99 went from 600 ms to 9 seconds, and about 39% hit `payments-svc`'s timeout. Retries added load. Card payments on scheme B fell from a technical success rate of 99.6% to **61%**. Across all of checkout, technical success fell to **84%**.

Where does 84% come from? Scheme B carried about 41% of card volume that evening (illustrative), and scheme A stayed at about 99.6%. The blend is 0.41 × 61% + 0.59 × 99.6% ≈ **84%**. A single scheme failing hard can push the *whole* checkout under the SEV1 line, which is why the severity changed mid-incident.

### 17:52 to 18:42: fifty minutes without a status update

The fast-burn page reached **Anjali Wagh** at 17:52. She acknowledged in a minute, opened the incident channel and posted "checkout errors rising, investigating". That was the last clear thing that happened for a while.

```mermaid
timeline
  title Month 6, the payday SEV1 as it actually happened
  section First half hour
    17.48 : Acquirer 1 to scheme B degrades
    17.52 : Fast-burn page to Anjali
    17.55 : Bridge opens, six people join
    18.05 : Chandrakant orders a deploy freeze and a rollback
    18.08 : Sharad joins and questions engineers directly
    18.12 : Ninad chases high CPU on the AKS nodes
  section Second half hour
    18.20 : Unrelated checkout-api release rolled back
    18.24 : Cold caches add a burst of errors
    18.31 : Mandar's query isolates scheme B on acquirer 1
    18.38 : Acquirer 1 status page confirms degradation
    18.42 : First PulsePay status page post
  section Recovery
    18.50 : Hand-edited routing config breaks scheme A for three minutes
    18.58 : Corrected edit routes scheme B to acquirer 2
    19.04 : Checkout technical success back above 99.5 percent
```

*Seventy-six minutes of customer impact. The fix took eight minutes once the right person had the right evidence; the other sixty-eight were the organisation getting in its own way.*

What went wrong, in the words of the review:

- **Twenty-two people joined the bridge**, and nobody was in charge. Three people gave instructions; two of them contradicted each other.
- **Chandrakant Mahale**, Head of Operations, ordered a deploy freeze and a rollback of the most recent `checkout-api` release within 13 minutes. It was a reasonable instinct with no evidence behind it. The rollback restarted every `checkout-api` pod, emptied in-process caches and added a burst of errors on top of the real problem.
- **Vidya Panse**, Head of Product, asked for an ETA every five minutes. Each question pulled an engineer away from the investigation to say "we don't know yet".
- **Sharad Gharpure**, the CTO, joined at 18:08 and, wanting to help, asked engineers directly what they were seeing. Four parallel conversations started.
- **Ninad Sapre** spent twenty minutes on high CPU on the AKS nodes, which was a *symptom*: retries against a slow acquirer were burning CPU.
- **Ashwini Kher**, who owns the status page, had merchants emailing her and no information to give them. Nobody had told her what was broken. The first public post went up at **18:42, fifty minutes after the page**, and said only "investigating".
- **Mandar Bhagwat**, who knows the payments path best, found the evidence at 18:31 with the scheme-by-acquirer query from [Chapter 7](#sre-kql). Then he fixed it by hand-editing a JSON routing document in Azure App Configuration, during a SEV1, with twenty people talking. The first edit had a typo that broke scheme A routing for three minutes.
- **Nobody kept a timeline.** The review reconstructed it from chat logs and Grafana annotations, and spent two days arguing over when things happened.

### Monday: "we had twenty-two people and no one in charge"

Sharad opened the review with the line above, and then said the more important thing: "That includes me. I made it worse by joining the bridge and asking questions. Tell me where I should be next time."

Mandar's hand edit was the riskiest moment of the evening, and the review was explicit about it: Mandar did the right thing with the only tool he had. A routing change to a secondary acquirer is a known, recurring operation, and PulsePay had left it as a manual JSON edit with no validation, no approval and no audit. The system let a typo reach production under pressure. That's a toil problem and an automation problem, not a Mandar problem.

Month 5's ticket-sale outage ([Chapter 7](#sre-kql)) had gone well because three people at 3 AM organised themselves around Sayali. At 17:48 on payday, with the whole company awake and watching, self-organisation collapsed. The findings became this chapter's agenda:

1. **No roles.** → ICS roles with a trained IC rota.
2. **No severity definition.** It took 20 minutes for anyone to say "this is a SEV1". → A severity matrix with PulsePay criteria.
3. **No first-15-minutes script.** → A sequence everyone rehearses.
4. **No comms rhythm.** → A status page cadence and templates owned by Ashwini.
5. **Exec involvement through the wrong door.** → An exec channel fed by the Comms Lead.
6. **A risky manual fix.** → Runbook automation with approval and guardrails.
7. **Anjali was on her fourth night page that week.** → On-call health and an alert budget.

```mermaid
pie title Where the 76 minutes went
  "Waiting for someone to take charge" : 18
  "Chasing symptoms such as CPU and the release" : 26
  "Finding evidence for the real cause" : 12
  "Deciding and applying the fix" : 12
  "Recovering from the rollback and the typo" : 8
```

*An illustrative split from the review. Less than a third of the outage was spent on the actual problem.*

## How it works under the hood

### The analogy: a fire scene, not a debate

Picture a house fire. The first fire engine to arrive doesn't hold a meeting. The senior officer says "I'm in command", sizes up the fire, asks for more engines if needed, and assigns jobs: this crew on the hose, that crew searching rooms, someone keeping onlookers back and talking to the press. The officer in command doesn't pick up a hose. If a more senior officer arrives, command is handed over explicitly, out loud, with a summary.

That's the Incident Command System, and it maps onto software incidents almost one to one. The fire is the outage. The hose crews are the engineers. The person talking to the press is the Communications Lead. The officer in command is the IC. The most important rule carries across unchanged: **the person in command does not fight the fire.**

**In plain English:** an incident needs one person whose only job is to keep the whole response pointed the same way. Everyone else gets a narrower job, so nobody's attention is split between "fix this" and "run this".

Where the analogy breaks: everyone at a fire can see the fire. On a bridge, most people see only their own dashboard, which is why an incident needs a Scribe and a status rhythm that a fire crew can do without.

> **Boundary check:** incident command organises people. It doesn't diagnose anything, and it can't make up for missing telemetry or a missing failover path. On payday it would have saved most of the 68 wasted minutes, but the eight minutes of real fixing still needed Mandar's query and a second acquirer.

### Severity: how big a response?

Severity answers one question: **how much of the organisation do we wake up?** It's based on customer and business impact, never on how interesting the bug is. PulsePay's matrix (in full in [Template 1](#sre-incident-command/h-template-1-the-pulsepay-severity-matrix)) has four levels:

- **SEV1**: broad customer harm or money at risk. All four roles, executives informed, status page within 10 minutes.
- **SEV2**: significant but partial harm (one card scheme, one region, one large merchant) or a fast-burn SLO page. IC and Tech Lead, Comms Lead on standby.
- **SEV3**: limited or slow-burn impact. On-call owns it, usually in working hours.
- **SEV4**: no customer impact yet. A ticket.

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

*Money correctness beats everything. When in doubt, declare the higher severity: standing down an over-staffed response is cheap; staffing up a late one isn't.*

Three rules make the matrix work:

1. **Declare early, declare high.** The on-call engineer may declare any severity alone. Nobody gets criticised for a SEV1 that turns out to be a SEV2.
2. **Severity is a human decision, not an alert label.** Azure Monitor alert rules have their own severities, Sev0 to Sev4, which describe the *alert*. The fast-burn rule is an Azure Sev1 alert; whether it becomes an incident SEV1 or SEV2 is decided by the on-call engineer against the matrix. Keep the two vocabularies visibly different (PulsePay writes incidents as "SEV1" and alerts as "Sev1 alert").
3. **Severity can change.** The IC reassesses at every update. On payday, the scheme B incident was a SEV2 for its first eight minutes (one scheme), then a SEV1 once overall checkout success fell under 95%.

**In plain English:** severity is the size of the alarm bell. A small bell brings the on-call engineer; a big one brings the IC rota, the comms lead and the CTO's attention. You choose the bell by how badly merchants are hurt, not by how strange the bug looks.

**The everyday analogy:** an emergency department triages by danger, not by arrival time. A quiet patient with chest pain goes ahead of a loud one with a sprained ankle. Where the analogy breaks: incidents sometimes fix themselves in ten minutes, which tempts teams to wait and see. The matrix exists so nobody does.

**Worked example: payday, classified minute by minute** (overall figures are illustrative points on the real curve):

| Time | What the on-call engineer sees | The matrix says |
|---|---|---|
| 17:52 | Fast-burn page on the checkout SLO | SEV2 at least |
| 17:55 | Scheme B 70%; overall checkout 96% | SEV2: one scheme degraded |
| 17:58 | Overall falls to 94% | SEV2, and the 5-minute SEV1 clock starts |
| 18:03 | Under 95% for five minutes | **SEV1**: page the Comms Lead, tell the CTO |
| 19:04 | Overall back above 99.5% | Stay SEV1 in Monitoring; downgrade slowly |

On the real payday it took about 20 minutes for anyone to say "SEV1". Those were the minutes between Ashwini needing to know and Ashwini knowing.

> **Boundary check:** severity decides how many people you wake. It says nothing about how hard the bug is, who's at fault or how fast it will be fixed. Don't turn severity counts into a team KPI, or people will start declaring low.

**Edge cases and exceptions:**

- **You can't measure the impact.** If the telemetry pipeline is down in trading hours, you can't prove checkout is fine. Treat "we've lost sight of checkout" as at least a SEV2.
- **One enterprise merchant is 100% down; overall is 99.8%.** The average hides them, which is exactly why the matrix has a row for one enterprise merchant.
- **Two incidents at once.** Open a second incident with its own IC. Merge them only when evidence shows one cause.

> **Mini-challenge:** at 02:10 on a Sunday, checkout is at 99.95%. A merchant writes in: 31 of their payouts went out twice overnight. Nothing has paged. What severity?
>
> <details><summary>Answer</summary>
>
> SEV1. The first question in the flowchart is "money moving wrongly?", and duplicate payouts are exactly that; healthy checkout is irrelevant. Declaring high costs a few people an hour of sleep. If the cause turns out to be contained to one merchant, the IC downgrades.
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

*Every line is a two-way channel. Engineers talk to the Tech Lead, executives talk to the Communications Lead, and the IC talks to the leads.*

**Incident Commander.** The IC owns the incident from declaration to resolution. Their job:

- set and announce the severity;
- assign the other roles by name;
- set the objective ("restore scheme B authorisations", not "find the root cause");
- make decisions when the Tech Lead presents options, especially risky ones (failover, rollback, shedding load);
- keep time: "next update at 18:30", "we've been on this theory for 15 minutes, what's the alternative?";
- protect the responders from interruptions;
- hand over command explicitly if they need to leave or the incident outlasts them;
- declare the end and make sure the postmortem is scheduled.

The IC must **not** debug, type commands or read logs in detail. The moment the IC starts debugging, nobody is watching the whole incident. At PulsePay, the IC rota is a separate rota from the engineering on-call: Sayali Jog, you, two senior engineers and, after training, Chandrakant. Chandrakant's operational instinct (stop changes, stabilise) is an asset in the IC chair once it has to pass through the Tech Lead's evidence.

**Tech Lead (ops lead).** The most experienced engineer for the failing area. They direct the investigation: who looks at what, which theories to pursue, when to stop pursuing one. They propose mitigations to the IC with their risks. **All changes to production go through them**, which is how you stop two engineers rolling back and failing over at the same time. On payday, that would have been Mandar from 17:55.

**Communications Lead.** Owns every message leaving the war room: the status page, enterprise merchant contacts, the exec channel, support's macros. They pull facts from the IC on a fixed rhythm and translate them into customer language. This is Ashwini's role, with a trained deputy from merchant success.

**Scribe.** Keeps a timestamped record of observations, decisions, actions and owners in the incident document. The timeline feeds the postmortem, but its first job is live: when someone joins late, they read the scribe's notes instead of interrupting. At PulsePay, the on-call engineer who opened the incident often becomes the Scribe after handing IC to someone from the IC rota, because they already know the first ten minutes.

**Subject-matter experts** (Ninad for AKS, someone from the fraud team) join when the Tech Lead asks, and leave when they're done. **Executives** don't join the bridge by default. They join the exec channel, where the Communications Lead posts updates every 15 minutes during a SEV1. If an executive has information or authority the incident needs (approving a costly mitigation, calling the acquirer's CEO), they talk to the IC. For long SEV1s, PulsePay also names an **executive liaison**, usually Chandrakant, who shields the room from executive questions and carries decisions that need authority.

> **Aha!** The roles are about *attention*, not seniority. The IC can be junior to everyone on the bridge. What makes them the IC is that their whole attention is on the incident as a whole, while everyone else's attention is on one part of it. Google's SRE book calls this "clear lines of command"; the effect is that an incident with fifteen people runs faster than one with thirty.

**In plain English:** four people, four jobs. One decides, one fixes, one talks, one writes things down. Nobody does two at once.

**The everyday analogy:** a restaurant kitchen at 20:00. The head chef at the pass calls orders and checks plates but never cooks. The front-of-house manager talks to diners, so no diner wanders into the kitchen asking where their food is. Where the analogy breaks: a kitchen knows its menu before service. An incident writes its menu as it goes, so the IC must keep time-boxing theories.

**Worked example: the same three moments, with and without roles.**

| Moment | What happened on payday | What happens with roles |
|---|---|---|
| 18:05, the rollback | Chandrakant orders a `checkout-api` rollback on the bridge | He suggests it to the IC, who asks the Tech Lead for evidence. Mandar: "Only scheme B is failing; a checkout release doesn't explain that." Declined, and the 18:24 cold-cache burst never happens. |
| 18:08, the CTO joins | Sharad questions engineers; four conversations start | Sharad reads the exec channel and asks the Comms Lead one question there |
| 18:12, the CPU theory | Ninad spends twenty minutes on node CPU | The Tech Lead gives it five minutes. CPU rose after 17:48 and tracks the retry count: a symptom. Closed by 18:17. |

> **Boundary check:** roles don't make anyone cleverer; they stop people colliding. They cost a few minutes and four people's evenings, which is why SEV3 collapses them into one person. If the rota is thin at night, fill IC and Tech Lead first and page the Comms Lead as soon as anything is customer-visible.

**Edge cases and exceptions:**

- **Only two people are awake.** The on-call engineer is IC and Scribe; the other is Tech Lead. The IC still doesn't debug.
- **The IC and the Tech Lead disagree.** The IC decides, but the Tech Lead can ask for a time box. The Scribe records both, which keeps the postmortem honest.
- **A role holder has to leave.** They hand over out loud. A role nobody holds is worse than one held badly, because everyone assumes someone has it.

> **Mini-challenge:** at 18:20 Ninad says: "CPU is at 85% on the payments nodes. I'm scaling the node pool from 6 to 12." You're IC. What do you say?
>
> <details><summary>Answer</summary>
>
> "Ninad, hold that. Mandar, as Tech Lead, do you want that change?" Changes go through the Tech Lead, and the evidence says CPU is a symptom of retries: more pods means more connections to a struggling acquirer, at a cost, without touching the cause. The IC doesn't need to know that; they need to make sure someone with evidence decides first.
>
> </details>

### The first 15 minutes

The first quarter hour decides how long the rest takes. PulsePay's sequence is the same for every SEV1 and SEV2, and everyone on the rota rehearses it in GameDays ([Chapter 9](#sre-postmortems-chaos)).

```mermaid
sequenceDiagram
  autonumber
  participant AM as Azure Monitor
  participant OC as Anjali on call
  participant ICR as Sayali IC rota
  participant TL as Mandar Tech Lead
  participant CL as Ashwini Comms Lead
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

*Minute 0 to 15 on a replay of the payday incident. Roles are named in the first five minutes, the status page is updated before anyone knows the cause, and the decision to fail over is the IC's.*

Minute by minute:

| Minute | Who | What |
|---|---|---|
| 0–2 | On call | Acknowledge the page. Open the on-call board. Is it real? Is it customer-facing? |
| 2–4 | On call | Declare a severity against the matrix. Open the incident channel with the bot (`/incident sev2 card payments degraded`). Page the IC rota for SEV1 or SEV2. |
| 4–6 | IC | "I'm the IC." Name the Tech Lead, Comms Lead and Scribe. State the objective. Set the update rhythm. |
| 6–10 | Comms Lead | First status page post ("investigating") within 10 minutes of declaration, even with no cause. First exec channel post. |
| 6–12 | Tech Lead | Run the forensics funnel from [Chapter 7](#sre-kql). Check "what changed". Assign theories to named people with a time box. |
| 10–15 | IC | Hear options from the Tech Lead. Choose a mitigation. Reassess severity. Confirm the next update time. |

**In plain English:** the first quarter hour is a script, so nobody thinks about *process* while they think about the problem.

**The everyday analogy:** pilots drill "aviate, navigate, communicate" for an engine failure, so the order survives fear. Where the analogy breaks: pilots talk to the outside world last. Merchants are passengers who can't see out of the window, so the first status post goes out by minute 10, before anyone knows the cause.

**Worked example: payday, actual against replay** (minute 0 is the 17:52 page):

| Minute | Actual payday | Replay with the script |
|---|---|---|
| 3 | Bridge opens; no roles | SEV2 declared, IC rota paged |
| 6 | Everyone reports their own dashboard | Sayali is IC; Mandar, Ashwini and Anjali have roles |
| 8 | Nothing public | "Investigating" on the status page |
| 10 | Theories in parallel | The evidence runbook's scheme-by-acquirer table is in the channel |
| 11 | Still no severity | SEV1: under 95% for five minutes |
| 13 | Chandrakant orders a rollback | The IC chooses between waiting and failing over |

The replay needs nobody to be smarter. It needs the evidence to arrive before the opinions do.

> **Boundary check:** the script gets the right people looking at the right evidence; it doesn't find the cause. If there's no mitigation by minute 15, the IC runs an options review: which generic mitigations do we have (fail over, roll back a change we can implicate, shed load), and what does each cost?

**Edge cases and exceptions:**

- **The page is real but harmless.** A broken synthetic test pages and checkout is fine: declare SEV4, close it in five minutes, ticket the rule's owner.
- **Impact started before the page.** Record both times (17:48 and 17:52). The gap is a detection metric for [Chapter 5](#sre-burn-rate/h-detection-time-from-first-principles).
- **A merchant reports it first,** as in week 1. The script starts from the report.

> **Mini-challenge:** minute 9. Ashwini says: "I don't want to post yet, we don't know what's wrong." What does the IC say?
>
> <details><summary>Answer</summary>
>
> "Post 'investigating' now, with the next update time." That's a complete update: PulsePay knows, and merchants know when to check back. Silence makes them assume nobody has noticed.
>
> </details>

### War-room etiquette

The war room is the incident channel plus, for SEV1 and SEV2, a voice bridge. Its rules exist to protect the attention of the people fixing the problem.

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

*Pinned at the top of every incident channel. The single most valuable line is "changes only through the Tech Lead".*

The ones that matter most, with the payday example behind each:

- **Announce before you touch production.** "I'm about to roll back `checkout-api` to the previous release, objections in 30 seconds." Said aloud on payday, someone would have asked "why?", and nobody had evidence.
- **Facts first, then the ask.** "Scheme B auth p99 is 9 seconds on acquirer 1 and normal on acquirer 2. I'd like approval to fail over." Not "I think it might be the acquirer, what do people think?"
- **Close the loop.** Every action assigned gets a "done" or "blocked" back, recorded by the Scribe.
- **No ETAs on request.** The IC gives the next *update* time, not a fix time, until there's a mitigation in progress. Vidya's five-minute ETA questions now go to the exec channel, where the Comms Lead answers them on schedule.
- **Leave when done.** A bridge with 22 people has 18 who should be elsewhere. The IC thanks and releases people explicitly.
- **Blameless language, live.** "What did the system let us do?" not "who did this?" The postmortem can't be blameless if the war room wasn't.

> **Watch out!** The most senior person on the bridge has the strongest gravitational pull. If the CTO joins, everyone starts reporting to the CTO and the IC loses the room. PulsePay's rule, proposed by Sharad himself: executives join the exec channel, and if they join the bridge, they introduce themselves and say "I'm listening, the IC is in charge."

**In plain English:** a few strict habits about who speaks, when and through whom, so the people fixing the problem can hear themselves think.

**The everyday analogy:** air traffic control radio. Call sign, one short message, read back the instruction. Nobody chats on the frequency, because a chatty pilot can block a mayday. Where the analogy breaks: radio allows one speaker at a time by design; a video bridge doesn't, so etiquette has to do the hardware's job.

**Worked example: one exchange, before and after.**

| Before | After |
|---|---|
| "Has anyone looked at the acquirer? I think maybe it's them? What does everyone think?" | "Mandar, Tech Lead. Scheme B p99 is 9 seconds on acquirer 1 and normal on acquirer 2. I'd like approval to fail over." |
| Three people answer at once | IC: "Approved. Run the routing runbook. Next update 19:00." Scribe: "18:52 Decision, failover approved, Sayali." |

> **Boundary check:** etiquette protects attention but can't supply missing expertise, and applied rigidly it silences the quiet engineer who has the answer. At each review, the IC asks the quiet people "anything we're missing?"

**Edge cases and exceptions:**

- **Decisions made in voice never reach the channel.** Late joiners read the channel. The Scribe writes every decision there within a minute.
- **A decision taken in a private message** didn't happen until the IC restates it in the channel.

### The status page rhythm

Customers forgive outages much more readily than silence. On payday, merchants heard nothing for 50 minutes, and the enterprise merchants' account managers heard it from their merchants first. The fix is a **cadence**: the Comms Lead posts on a clock, whether or not there's news. "We're still working on it, next update at 18:30" is a real update; it tells merchants that someone is on it and when to check back.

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

*The clock, not the news, drives updates. Exec updates run twice as often as public ones, and enterprise merchants hear from a named person, not just the status page.*

Ashwini's rules for every public update:

1. **Impact in merchant language.** "Some card payments are failing or slow for one card network" beats "elevated latency in the authorisation path".
2. **Say what's affected and what isn't.** "Payment links, payouts and other card networks are working normally."
3. **Always give the next update time.** Never an ETA for the fix unless the fix is already applied and recovering.
4. **Don't blame partners publicly.** "An upstream provider" is enough; the acquirer relationship is handled privately.
5. **Use UK time with the time zone** in the text, because merchants span the UK and EU.
6. **The Comms Lead writes; the IC approves** the first post and any post that changes the impact statement. After that, routine "still investigating" updates don't need approval.

The templates are in [Template 3](#sre-incident-command/h-template-3-communications-templates).

**In plain English:** a status update is a promise kept on a clock. You post when you said you would, even if all you can say is "still working on it".

**The everyday analogy:** "The 18:15 to Leeds is delayed. Next announcement at 18:30." Passengers can live with a delay; a blank board makes them angry. Where the analogy breaks: rail passengers have nowhere else to go. Merchants can switch to a backup provider, so the post must say clearly what is and isn't affected.

**Worked example: payday's posts, replayed** (the real technical timeline, as in Template 2; only the comms change):

| Time | Post | Trigger |
|---|---|---|
| 18:05 | Investigating | 10 minutes after declaration |
| 18:33 | Identified: one card network, rerouting | Evidence at 18:31 |
| 19:00 | Rerouting applied, recovering | Failover at 18:58 |
| 19:06 | Monitoring | Above 99.5% at 19:04 |
| 19:34 | Resolved | Stable for 30 minutes |

Five posts against the real evening's one, and none needed the root cause.

> **Boundary check:** the status page talks to everyone at once. It doesn't satisfy contracts that require direct notice to a named merchant, or regulatory duties for security and data incidents. Those run on their own clocks.

**Edge cases and exceptions:**

- **A wrong post.** Post a correction; never silently edit. Someone has a screenshot of both.
- **Only some merchants are affected.** Use components (card networks, payment links, payouts) so unaffected merchants can see they're fine.

> **Mini-challenge:** at 18:35 Vidya asks Ashwini to add "fixed within 30 minutes". The failover isn't approved yet. What's wrong?
>
> <details><summary>Answer</summary>
>
> It's an ETA for a fix that hasn't started, breaking rule 3. If the failover is rejected or goes wrong (as the 18:50 hand edit did), the promise breaks in public. Ashwini gives the next update time instead.
>
> </details>

### Escalation: who next, and when

Escalation has two directions. **Vertical** escalation brings in more authority: the IC rota, the Head of Operations, the CTO. **Functional** escalation brings in more expertise: the owning team of a failing service, the acquirer, Microsoft support.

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

*Vertical escalation runs on timers and severity; functional escalation runs on evidence. Both are the IC's call once an IC exists.*

PulsePay's rules:

- **Acknowledgement timers** escalate automatically: 5 minutes to secondary, 5 more to the SRE lead.
- **Escalate early, not as a last resort.** Asking for help at minute 10 is a strength. Every responder may escalate without permission.
- **Functional escalation is evidence-led.** The ownership lookup from [Chapter 7](#sre-kql)'s query library tells the IC which team's on-call to page.
- **Vendors need a contract and a number.** The acquirer escalation worked badly on payday because the priority line was in a document nobody could find. Now each acquirer's priority contact and the contract's response targets are pinned in the incident channel template. For Azure, the support case severity depends on your support plan; know which plan you have before you need it.
- **Escalation is not blame.** Paging the Head of Operations means "this needs more authority", not "someone failed".

**In plain English:** escalation is how an incident gets more help: more authority for big decisions, more expertise for problems outside the room. Timers make it automatic; evidence makes it targeted.

**The everyday analogy:** a hospital ward at night: nurse, then junior doctor, then registrar, then consultant, each called if the last doesn't answer. Where the analogy breaks: on a ward, going up brings expertise and authority together. In an incident they're separate: the CTO has authority but not the acquirer's logs.

**Worked example: a Sunday 03:10 page (illustrative).** The primary's phone is on silent. At 03:15 the page moves to the secondary automatically, who acknowledges at 03:17, declares SEV2 (payouts delayed) and pages the IC rota. At 03:24 the ownership lookup points to `payout-worker`, and the IC pages that team. Time to acknowledge was 7 minutes, over the 5-minute target: not a reprimand, a data point. Two misses in a month, and the rota checks phone settings and the paging policy.

> **Boundary check:** escalation brings people, not answers. Paging three teams "just in case" recreates the 22-person bridge. Escalate vertically for decisions and horizontally for evidence.

**Edge cases and exceptions:**

- **Acknowledged, then silence.** Acknowledging stops the timer, not the incident. If the IC hears nothing in 15 minutes, they check in by name.
- **Every team says "not us".** The IC gives temporary ownership to the team whose telemetry shows the first symptom, until evidence moves it.

### Handovers: never lose state

Incidents outlast people. An IC who has been in the chair for two hours makes worse decisions. On-call rotas change on schedule, whether or not something is burning. Both are handovers, and both lose information unless they're structured.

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

*The IC handover is a self-transition: the incident doesn't change state, only its owner. That's why it has to be said out loud and written down.*

**IC handover** (mid-incident), always spoken on the bridge and written by the Scribe:

1. "I'm handing IC to Chandrakant."
2. Current severity and impact, in one sentence.
3. Current objective and what's in flight, with owners.
4. Decisions made, and the one decision pending.
5. Next update times (status page and exec channel).
6. "Chandrakant, do you accept?" "I have IC."

**Rota handover** (shift change), a 15-minute call plus a written note: open incidents and their state, anything degraded but not an incident, risky changes scheduled this week, alerts that misbehaved, and how many pages the outgoing person took (feeding the alert budget). PulsePay does it on Mondays at 10:00, never on Fridays, and never during a SEV1 (the outgoing on-call stays until the IC releases them).

> **Interview tip:** when asked "how do you run an incident?", candidates who list technical steps are describing the Tech Lead's job. Candidates who start with "first, someone declares a severity and takes command, then names the other roles and sets an update rhythm" are describing incident command. Staff-level interviewers listen for the second answer.

**In plain English:** a handover is the moment state moves from one head to another. Anything not said or written then is lost.

**The everyday analogy:** nurses hand over at the bedside at shift change, often in a fixed format so nothing is skipped. Where the analogy breaks: patients rarely change during a five-minute handover; incidents can, so the outgoing IC stays on the bridge until the new one says "I have IC".

**Worked example (illustrative).** Suppose the incident had run past 20:00, with Sayali two hours in the chair:

```plaintext
IC HANDOVER · 20:05 BST
From Sayali to Chandrakant
Severity and impact:   SEV1. Scheme B on acquirer 2, 93%.
Objective:             Keep scheme B above 95% until
                       acquirer 1 confirms recovery.
In flight:             Mandar watching acquirer 2, 20:15.
Decisions made:        Failover 18:52. No rollback.
Decision pending:      Fail back tonight, or wait.
Next updates:          status 20:30, exec 20:15
Accepted:              "Chandrakant has IC" at 20:07
```

Chandrakant spent two minutes on the Scribe's notes before accepting: cheaper than repeating a decision already made.

> **Boundary check:** a handover moves state, not context that was never captured. And never hand over mid-change: finish it, or hand it over explicitly as "in flight, owned by Mandar".

> **Mini-challenge:** at 19:58 Sayali hands IC to Chandrakant while Mandar's failback is half applied. What's wrong?
>
> <details><summary>Answer</summary>
>
> The new IC doesn't know whether to wait, continue or reverse. Sayali should keep IC until the failback is verified, or list it as "in flight, owned by Mandar, verify by 20:10" so Chandrakant's first decision is explicit.
>
> </details>

### On-call health: the pager is a load-bearing human

Anjali's payday page was her fourth night-time page that week. In month 3 she'd been getting 400 Slack alerts a night ([Chapter 5](#sre-burn-rate) cut that to a handful of pages a week). Month 6 showed the next problem: even good pages, too often, wear people down, and tired people make the 18:50 kind of mistake.

Think of the on-call engineer as a **bridge with a weight limit**. The limit isn't a matter of courage. Exceed it repeatedly and the structure fails, usually at the worst moment.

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

*Same person, same service, different system around her. The scores are Anjali's own, from the month-7 on-call survey.*

The four parts of on-call health:

**1. Load.** Measure it, don't guess it. The Google SRE book argues for capping operational work at about half an SRE's time and on-call time at about a quarter, and observes that more than a couple of incidents in a 12-hour shift leaves no time to handle them properly or follow up. PulsePay's targets, set by Sayali and Chandrakant:

| Measure | Target | Month 6 | Month 8 |
|---|---|---|---|
| Pages per on-call week (all hours) | ≤ 5 | 14 | 4 |
| Pages between 22:00 and 07:00 per week | ≤ 2 | 6 | 1 |
| Pages that needed no action | 0 (each one triggers a rule review) | 5 | 0 |
| Rota size (people sharing primary) | ≥ 6 | 4 | 7 |
| Weeks on primary per person per quarter | ≤ 3 | 4 | 2 |

**2. The alert budget.** Borrowed from error budgets: each rota gets a budget of **pages per on-call week** (PulsePay: five, of which at most two at night). Every page is reviewed in the Monday handover. A page that needed no action, or could have waited until morning, is a bug in the alerting; the alert's owner must fix it (change the threshold, move it to a ticket, delete it) before the next rota. When the budget is exceeded two weeks running, alerting work takes priority over feature work for that team, exactly as a burnt error budget prioritises reliability work. The alert budget is what keeps month 3's 400 alerts from creeping back one "just in case" rule at a time.

**3. Rota design and follow-the-sun.** A **follow-the-sun** rota hands the pager between sites in time zones roughly 8 to 12 hours apart, so everyone is on call during their own working day and nobody is woken at night. It's the gold standard when you have it. It needs two or three real engineering sites that each own the same services, share tooling and runbooks, and hand over well every day. A "site" that is one contractor in a distant time zone isn't follow-the-sun; it's outsourced night shifts with a handover problem.

PulsePay is UK and EU only. Its engineering sites are an hour apart, so follow-the-sun isn't available. Its answer is to make nights rare (the alert budget), make night pages short (runbooks and automation), share the load widely (a rota of seven, with a secondary), and compensate fairly. If PulsePay opens an engineering site far enough away to own services by day, the rota design changes; until then, pretending otherwise would be worse than the honest single-site rota.

**4. Compensation and recovery (generic).** Being on call is work, even when the pager is silent. Common, fair patterns include a fixed allowance per on-call period, additional pay or time off in lieu for out-of-hours incidents, and a **rest rule** (after a night page, start late the next day; after a long night incident, take the day). The details depend on your employment contracts and local law on working time and rest; agree them with HR and check local requirements rather than copying another company's scheme. PulsePay publishes its policy in the on-call handbook, so nobody has to ask.

> **War story:** *The hero rota.* At a previous employer of one of PulsePay's engineers, one senior engineer was "unofficially always on call" because she was the only one who understood the settlement batch. She answered every page for two years, then resigned with two weeks' notice. The first settlement incident after she left lasted nine hours. **Lesson:** a rota that depends on one person isn't a rota. Pair the expert with others on call, write the runbooks down, and treat "only X can fix this" as a top-priority risk.

Where the analogy breaks: a bridge fails visibly; people fail quietly, as slower acknowledgements and 18:50-style typos. That's why PulsePay watches the survey score and time to acknowledge, not just page counts.

**Worked example: Anjali's month-6 week.** 14 pages, 6 at night, against a budget of 5 and 2; 5 needed no action. Each of those five became a fix for the rule's owner, and because the budget had been blown two weeks running, alerting work went ahead of features. The rota maths is just as plain: 13 weeks a quarter ÷ 4 people ≈ 3.25 weeks each, so some do four (month 6); ÷ 7 ≈ 1.9, so two each (month 8).

> **Boundary check:** the alert budget caps noise, not incidents. A real SEV1 pages even when the budget is spent. Never delay a genuine page to hit the number; fix the rules that made the noise.

**Edge cases and exceptions:**

- **A rota that's too quiet.** Skills fade and runbooks rot; [GameDays](#sre-postmortems-chaos/h-gamedays) keep people practised.
- **One service makes most pages.** Route them to the owning team's rota, not a central one that can't fix it.

> **Mini-challenge:** the payments team took 4 pages last week, inside budget, but 3 came from one flapping rule and needed no action. Healthy?
>
> <details><summary>Answer</summary>
>
> No. The budget is a ceiling, not a goal; the actionable-page target is 100%. The flapping rule gets fixed before next week.
>
> </details>

### Toil: the work that grows with you

The Google SRE book defines **toil** as work tied to running a production service that tends to be **manual, repetitive, automatable, tactical, without enduring value, and that scales linearly as the service grows**. Not all operational work is toil. Designing a new alerting strategy is engineering. Manually re-driving dead-lettered payouts every morning is toil.

The test is the last property: if PulsePay signs twice as many merchants, does the work double? Re-driving dead letters: yes. Hand-editing acquirer routing: yes, because more merchants mean more volume on more schemes and more routing changes. Answering "is checkout down?" tickets from merchants: yes. That's toil.

**Measuring it.** PulsePay ran a two-week **toil log**: every operational task over five minutes, its category, its duration and whether it was triggered by a page, a ticket or a schedule ([Template 5](#sre-incident-command/h-template-5-toil-log-and-automation-scoring)). The result for the operations and SRE team:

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

*Ninety-two hours of toil in two weeks: about 42% of the team's time (illustrative). Chandrakant had estimated 15%.*

**Formula:** toil percentage = toil hours ÷ total team working hours. PulsePay's 42% was under Google's 50% ceiling but far above the 30% the team set as its goal, and it was rising with merchant count.

**Choosing what to automate.** Not every toil item deserves automation, and automation has its own cost: code to maintain, permissions to secure, new failure modes. PulsePay scores each item by **frequency × time × risk of human error**, against **effort to automate safely**:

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

*The payout-worker restarts are an easy automation but a dangerous one: automating a restart hides the leak that causes it. Fix the cause, then automate what's left.*

Three principles:

1. **Eliminate before you automate.** The payout-worker restarts were caused by a connection leak; [the Messaging track's DLQ chapter](#messaging-failures/h-dead-letter-queues-the-lost-property-office) explains the re-drive patterns. Fixing the leak removed nine hours of toil without writing a runbook.
2. **Automate the safe, frequent and boring first.** Evidence gathering for incidents is read-only, frequent and saves minutes in every incident.
3. **Automate risky operations in stages:** documented runbook → script a human runs → automation a human approves → fully automatic with guardrails. The acquirer routing switch is at stage 3: automated, but a human (the IC) approves each run.

"Is it down?" tickets are mostly a communication problem: a status page that's updated on time and that merchants can subscribe to removes most of them.

**In plain English:** toil is the boring operations work that grows with the business. Double the merchants, double the job: that's toil, and left alone it eats the team.

**The everyday analogy:** washing up by hand in a restaurant that keeps getting busier. A dishwasher is automation, but first ask why every pan comes back burnt: fixing the recipe is elimination. Where the analogy breaks: a dishwasher can't burn the restaurant down; automation with production access can, which is why risky toil moves through stages.

**Worked example: checking the 42%.** 92 ÷ 0.42 ≈ 219, so the team logged about 220 working hours in the fortnight. If merchants grow 4% a month (illustrative) and toil with them, 92 hours becomes 92 × 1.04⁶ ≈ 116 in six months: 53% of the same team, over Google's ceiling without a single bad week to notice. Remove the restarts (9 hours) and the DLQ re-drive (22 hours) entirely, and the fortnight drops to 61 hours, about 28%, under the 30% goal.

> **Boundary check:** not all operational work is toil. Incident response, capacity planning and the alert review need judgement. Automating judgement is how you get the auto-restart that hid a leak for six weeks.

**Edge cases and exceptions:**

- **Automation that becomes toil.** A brittle script fixed every week has moved the toil, not removed it. Log its upkeep too.
- **Toil you must keep.** Some access reviews stay human by design, for audit. Make them faster and better-evidenced, not automatic.

> **Mini-challenge:** which is toil? (a) Designing the payouts SLO. (b) Renewing each merchant's custom-domain certificate by hand. (c) The Monday alert review.
>
> <details><summary>Answer</summary>
>
> Only (b): manual, repetitive and growing with every merchant who adds a domain. (a) has lasting value; (c) needs judgement and shrinks as alerting improves.
>
> </details>

### Runbook automation on Azure

A **runbook** is a written procedure for a known situation: symptoms, checks, actions, verification and rollback. Automation turns the reliable parts into code, so the human at 3 AM makes decisions instead of typing commands.

Azure gives you three main building blocks. All three can be triggered by an Azure Monitor alert through an **action group**, which can call an Automation runbook, a Logic App, an Azure Function or a webhook, optionally with the **common alert schema** so every receiver sees the same JSON shape.

| | Azure Automation runbooks | Logic Apps | Azure Functions |
|---|---|---|---|
| What it is | PowerShell or Python scripts run by the Automation service | Low-code workflows with hundreds of connectors | Event-driven code in .NET, Python, Node.js and more |
| Best for | Azure control-plane tasks, scheduled maintenance, hybrid servers via hybrid workers | Orchestration with people in the loop: approvals, Teams or email, tickets | Logic that needs real code, tests and libraries; fast, precise actions |
| Identity | Managed identity on the Automation account | Managed identity on the Logic App | Managed identity on the Function app |
| Plans to know | Check the current docs for supported runtime versions | Consumption (multitenant, one workflow per resource) or Standard (single-tenant, many workflows) | Flex Consumption (GA, Linux only); Linux Consumption gets no new features and retires after 30 September 2028 |
| PulsePay uses it for | Evidence collection runbook | Approval flow for acquirer failover | The guarded routing switch itself |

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

*Read-only evidence runs automatically on every alert. The routing change waits for the IC's approval. Every step logs to the workspace, so the Scribe's timeline fills itself.*

Guardrails that make automation safe to run under pressure:

- **Allow-list, don't free-text.** The routing Function accepts a scheme and a target acquirer from a fixed list, and validates the resulting configuration before writing it. The 18:50 typo is now impossible.
- **Rate-limit.** At most one routing change per scheme per 30 minutes, so a flapping alert can't flap the routing.
- **Human approval for anything that changes customer traffic,** with the evidence attached to the approval card.
- **Idempotent and reversible.** Running it twice does nothing extra; failing back is the same Function with the other acquirer.
- **Least privilege.** The Function's managed identity can write only the routing keys, in one App Configuration store.
- **Audit everything** to the workspace, so the postmortem timeline is exact.
- **Test it in GameDays.** Automation that only runs in real incidents will fail in real incidents ([Chapter 9](#sre-postmortems-chaos)).

> **Watch out!** Auto-remediation can hide problems. A Function that restarts a pod whenever memory crosses a threshold will keep a service "healthy" while a memory leak grows for weeks. Every automated action should emit an event that someone reviews; if the same automation fires every day, that's a bug report, not a success story.

**In plain English:** runbook automation turns the reliable steps of a known procedure into code, so the person at 3 AM decides and clicks instead of typing JSON from memory.

**The everyday analogy:** a bank's pre-printed transfer form with tick boxes and a second signature for large sums. Nobody can tick "acquirer-l" with a letter L. Where the analogy breaks: a form can't act on its own; automation can, so it also needs a rate limit and an audit trail.

**Worked example: payday with the automation (illustrative replay).** Scheme B fails from 17:48. About 17:55, the next five-minute evaluation of the scheme alert sees scheme B on acquirer 1 well under 90% and fires. By 17:57 the evidence file is in the channel; by 17:58 the approval card waits for the IC. Sayali approves at 18:04 after Mandar checks the evidence, the Function writes one key, and `payments-svc` picks it up within about 30 seconds. Roughly 20 minutes of impact instead of 76, no typo, and an audit event at every step.

> **Boundary check:** automation runs a *known* procedure. A new failure still needs humans, and a runbook never exercised outside real incidents will fail in one. Automation doesn't make a bad decision good; it executes it faster.

**Edge cases and exceptions:**

- **Both acquirers are degraded.** "The other acquirer" would move traffic from bad to bad. The card must show the target's current success rate, and the IC rejects if it's also failing.
- **One alert, many dimensions.** If three schemes fail at once, the rule fires per combination. Group them into one card per incident, or the IC drowns in approvals.

### Azure SRE Agent: an assistant for the IC, not an IC

**Azure SRE Agent** reached general availability in March 2026 (announced on 10 and 11 March 2026), is billed in Azure Agent Units, and gained a 30-day trial in August 2026. Some Learn FAQ pages may still say "preview"; trust the GA announcement and check the current docs for exact capabilities, supported resources, regions and pricing. Broadly, it's an AI-assisted operations service that can investigate alerts and incidents across Azure resources: reading metrics, logs and resource configuration, summarising what it finds, and proposing (or, with permission, taking) mitigation steps.

Used well, it's a fast, tireless junior responder. Used badly, it's a confident voice on the bridge with production access.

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

*The agent gathers and proposes; humans verify and decide. Its summary goes to the Scribe, its proposals go to the IC, and the Tech Lead checks its evidence before anything changes.*

PulsePay's operating rules for the agent:

1. **Read-only by default.** It starts with reader-level access. Write actions go through the same approved runbooks humans use, never raw access to resources.
2. **The IC approves every action** that changes production. The agent never declares severity, never takes command and never posts to the status page.
3. **Evidence, not conclusions.** Its summaries must link the queries and charts behind them. The Tech Lead verifies before acting.
4. **Pilot on SEV3 and SEV4 first.** PulsePay ran it for six weeks on lower-severity incidents and GameDays, comparing its findings with the human investigation, before allowing it to assist on SEV1 and SEV2.
5. **Measure it like a team member.** Track how often its first hypothesis was right, how often it was confidently wrong, and how much time it saved.

> **Interview tip:** if asked whether AI agents will replace on-call engineers, the strong answer is about accountability and verification: an agent can shorten the evidence-gathering phase, but someone accountable has to decide on changes to production and own the communication. Name the controls: least privilege, approval gates, audit trails and evaluation against past incidents.

**In plain English:** an AI assistant that reads your Azure telemetry and configuration much faster than a person and suggests what's wrong. Good at gathering evidence; never the person in charge.

**The everyday analogy:** a fast, well-read junior doctor who can order every test and summarise the results, but needs the consultant's signature before surgery. Where the analogy breaks: the agent knows only what it can read, so it can be confidently wrong about anything outside that view, such as an acquirer's internals.

**Worked example: the six-week pilot (illustrative).** On 23 SEV3 and SEV4 incidents, its first hypothesis matched the humans' final finding 14 times (61%). It was confidently wrong 3 times, each because the cause was outside its scope. Median time to a first evidence summary was 4 minutes against the on-call engineer's 11. Decision: assist on SEV1 and SEV2, read-only, its summaries marked "agent" in the timeline.

> **Boundary check:** speed is only worth having if someone checks the evidence. The agent carries no accountability and can't talk to merchants, and its capabilities and pricing change quickly; check the current docs.

**Edge cases and exceptions:**

- **Log content is untrusted input.** Telemetry can carry attacker-controlled text, such as a user agent string. An AI reader might treat it as an instruction. Keep the agent read-only and verify its claims against the raw queries.
- **It proposes an action outside the runbooks.** Reject it; if it's genuinely useful, add it to the runbook library through review later.

> **Mini-challenge:** at 18:00 the agent says "root cause: high CPU on AKS nodes, recommend scale-out". What happens next?
>
> <details><summary>Answer</summary>
>
> The Scribe logs it as a hypothesis, not a finding, and the IC gives the Tech Lead five minutes to test it. CPU rose after the acquirer slowed and tracks retries, so it's a symptom and the scale-out is rejected. It's Ninad's 20-minute detour, made faster; the guard is the same.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Full ICS roles for every SEV1 and SEV2**, even when one person could technically fix it. The roles cost a few minutes; their absence cost PulsePay an hour on payday.
- **A lightweight version for SEV3**: the on-call engineer is IC, Tech Lead and Scribe, writes a short timeline, and pulls in help if it grows.
- **Scheduled risky changes** (a database failover drill, an acquirer migration) benefit from an IC and Comms Lead too: it's a planned incident.
- **Alert budgets** as soon as you have more than one person on call. **Toil logs** once a quarter, or whenever operations work feels like it's growing.

### When NOT to use it

- **Not for every alert.** Declaring an incident for each page recreates the 400-alerts problem as 400 incidents. Pages are handled by on-call; incidents are declared against the severity matrix.
- **Not as theatre.** A 12-person bridge with named roles for a SEV4 wastes 12 people's evenings. Scale the response to the severity.
- **Not 99.999% heroics.** No incident process makes a 99.99% merchant promise achievable on a platform built for 99.9% ([Chapter 4](#sre-slos)). Incident command shortens outages; it doesn't change architecture.
- **Not vanity metrics.** "Mean time to resolve" across all incidents mixes five-minute blips with day-long outages and rewards closing tickets early. Track time to mitigate for SEV1 and SEV2, and the trend in pages per shift.
- **Not automation for its own sake.** Automating a restart that hides a leak, or a failover nobody has tested, adds risk.

### Hard boundaries and costs

| Boundary | Why it matters |
|---|---|
| People | A healthy rota needs enough people that each is on primary only a few weeks a quarter; with fewer than about six, load and fatigue rise quickly. |
| Training | An untrained IC is worse than none. PulsePay trains ICs in two GameDays and a shadowed real incident before they hold the role alone. |
| Vendor dependence | The acquirer's degradation was outside PulsePay's control. Incident command can't fix it; a tested secondary path can. |
| Legal and contractual comms | Some merchant contracts require notice within fixed times, and security or data incidents have regulatory duties. Comms templates need legal review once, in advance. |
| Automation permissions | Every runbook identity is an attack path. Scope each to the exact resources and operations it needs. |
| AI assistance | Azure SRE Agent's capabilities and pricing change; check the current docs, start read-only and keep a human approving changes. |
| Status page independence | Host the status page outside your own platform, or it goes down with you. |

## Templates, formulas and queries

### Template 1: the PulsePay severity matrix

| | **SEV1** | **SEV2** | **SEV3** | **SEV4** |
|---|---|---|---|---|
| **Customer impact** | Checkout technical success under 95% for 5+ minutes; or payouts stopped for all merchants for 15+ minutes; or money moving incorrectly at scale (double charges, lost payouts) | One card scheme, acquirer, region or enterprise merchant degraded; or checkout 95–99% for 10+ minutes; or a fast-burn SLO page | Slow-burn SLO alert; one small merchant; internal tools degraded; no customer-visible impact yet | No customer impact; a near miss; cosmetic issue |
| **Example** | Payday scheme B, once checkout fell under 95% | Payday scheme B, first eight minutes | `payout-worker` retry anomaly from Chapter 7 | A dashboard tile showing stale data |
| **Roles** | IC from IC rota, Tech Lead, Comms Lead, Scribe | IC, Tech Lead; Comms Lead if customer-visible | On-call engineer owns all roles | Ticket owner |
| **Who is paged** | On call, secondary, IC rota, Comms Lead | On call, IC rota | On call (working hours where possible) | Nobody |
| **Status page** | First post within 10 min of declaration; then every 30 min or on change | First post within 15 min if customer-visible; then every 60 min | Only if merchants are affected | None |
| **Exec channel** | Every 15 min; CTO informed immediately | Every 30 min; Head of Operations informed | Daily summary if open | None |
| **Enterprise merchants** | Named contact within 30 min | If affected, within 60 min | On request | None |
| **Postmortem** | Required, within 5 working days, blameless | Required, within 5 working days | Lightweight review if it recurs | Optional |

Security incidents with possible data exposure follow the security response process in parallel ([Severity: how big is this?](#sec-devsecops/h-severity-how-big-is-this)).

### Template 2: incident timeline (the Scribe's document)

The incident channel bot creates this document when an incident is declared. The Scribe fills it live; times are UK time with the zone stated.

```plaintext
INCIDENT  INC-2026-0612 · SEV1 · Card payments failing for one card scheme
Status    Mitigating | Monitoring | Resolved
IC        Sayali Jog            Tech Lead   Mandar Bhagwat
Comms     Ashwini Kher          Scribe      Anjali Wagh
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
  17:58  | Role        | Sayali IC, Mandar Tech Lead, Ashwini Comms         | Sayali
  18:03  | Decision    | Upgraded to SEV1, checkout under 95%               | Sayali
  18:31  | Observation | Scheme B p99 9 s on acquirer 1, normal on acq 2    | Mandar
  18:52  | Decision    | Approved failover of scheme B to acquirer 2        | Sayali
  18:58  | Action      | Routing runbook run, change ID RT-0441              | Mandar
  19:04  | Observation | Technical success above 99.5%                      | Mandar

  Types: Observation, Hypothesis, Decision, Action, Role, Comms, Escalation

ACTIONS IN FLIGHT
  Owner  | Action                                   | Due    | Status
  Mandar | Watch scheme B on acquirer 2 for 30 min  | 19:34  | Done

COMMS LOG
  18:05 status page Investigating · 18:12 exec update · 18:30 enterprise emails ...

FOLLOW-UPS FOR THE POSTMORTEM (not fixed now)
  - Routing change was manual; automate with approval and validation
```

*Filled in from the payday reconstruction, with the roles PulsePay would assign today. On the real payday, nobody wrote anything down until 18:44.*

### Template 3: communications templates

Ashwini keeps these in the status page tool as drafts, so the Comms Lead fills blanks rather than writing under pressure.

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
IC: Sayali · Comms: Ashwini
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

Rules attached to every template: no partner names in public; no root-cause speculation before the postmortem; no promise of an ETA for the fix; always the next update time; and the IC approves any change to the impact statement.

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

**Worked example (illustrative).** Acquirer routing switch: F = 6 per month, M = 25 minutes, R = 3 (payday typo), E = 5 days. Value = 6 × 25 × 3 ÷ 60 = **7.5**; priority = 7.5 ÷ 5 = **1.5**. Payout DLQ re-drive: F = 40, M = 15, R = 2, E = 8. Value = 40 × 15 × 2 ÷ 60 = **20**; priority = 20 ÷ 8 = **2.5**. The DLQ re-drive goes first on score; the routing switch was pulled forward anyway because its error risk had just caused a SEV1 extension, which is the kind of judgement the score is meant to inform, not replace.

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

The survey matters as much as the numbers. A rota can hit every target and still be miserable if pages are confusing or runbooks are wrong.

**Worked example: month 8 (illustrative).** Four weeks, 16 pages, 4 at night: 4 a week and 1 night page a week, all needing action. p90 acknowledgement 3 minutes, toil about 28%, survey 3.9. Every row is green, so the review spends its time on the survey's comments, where the next problem usually shows first.

## Azure and code implementation

The payday review's biggest engineering action was the acquirer failover: from a hand-edited JSON document to an alert-triggered, IC-approved, validated, audited switch. This section builds it, plus the evidence runbook and the alert-budget query.

### 1. The alert and the action group (Bicep)

The alert fires when any card scheme's technical success on any one acquirer falls under 90% over ten minutes, with enough volume to mean something. It reuses the scheme-by-acquirer logic from [Chapter 7](#sre-kql)'s exec board.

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

This alert doesn't page on its own: the checkout burn-rate alert already pages. It **starts the runbooks**, so by the time the on-call engineer opens the incident channel, the evidence is attached and an approval card is waiting for the IC.

**Edge cases and exceptions:**

- **Quiet hours.** With `Attempts > 200`, a scheme failing completely at 03:00 on 150 attempts never fires this rule. That's deliberate (small numbers are noisy); the checkout burn-rate page is the safety net.
- **Both acquirers fail for one scheme.** The rule fires once per acquirer, and the approval workflow must notice that the "other" acquirer is also failing.

### 2. The evidence runbook (Azure Automation, PowerShell)

Read-only, fast and safe to run on every alert. It runs the first-look queries from the [Chapter 7 query library](#sre-kql/h-the-query-library) and saves the results where the incident channel can link them, using the Automation account's managed identity (no connection strings).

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

The identity needs **Log Analytics Reader** on the workspace and **Storage Blob Data Contributor** on the one container. Check the current docs for supported PowerShell runtime versions in Azure Automation.

### 3. The guarded routing switch (Azure Functions, C#)

`payments-svc` reads its routing table from Azure App Configuration and refreshes it every 30 seconds. The Function changes exactly one key, `routing:<scheme>:primary`, to one of two allowed values, with a rate limit and optimistic concurrency. App Configuration data-plane roles apply to a whole store, so PulsePay keeps routing keys in a dedicated store (`appcs-pulsepay-routing`) and gives the Function's managed identity **App Configuration Data Owner** on that store only.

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

Failback is the same call with the other acquirer, approved by the IC once the acquirer confirms recovery. PulsePay runs it on Flex Consumption; check the current Functions docs for plan details in your region.

**Edge cases and exceptions:**

- **The rate limit blocks a fast failback.** If acquirer 2 starts failing at 19:10, the Function refuses to switch back until 19:28, 30 minutes after the 18:58 change. That's the price of preventing flapping. PulsePay's break-glass: the IC and Tech Lead together run the stage-2 script, which writes the same audit event and is reviewed in the postmortem.
- **Someone edits the key by hand mid-switch.** The ETag check turns the write into a 409, so the Function never silently overwrites a human. The IC re-reads and re-approves.
- **`payments-svc` doesn't pick it up.** The Function only writes configuration; the Tech Lead verifies the effect in telemetry, not in the Function's reply.

### 4. The approval workflow (Logic Apps)

The Logic App connects the alert to the IC. In outline (shape only: connector action names and payloads vary, so check the current Logic Apps and Teams connector docs):

1. **Trigger:** HTTP request from the action group, with the common alert schema.
2. **Parse** `data.alertContext` to get the failing `Scheme` and `Acquirer` dimensions; choose the other acquirer as the target.
3. **Find the open incident** for the last hour from the incident tool's API; if none exists, post to the on-call channel instead and stop (no automation without an incident and an IC).
4. **Post an approval card** to the incident channel: the evidence link from the runbook, the proposed change ("route scheme B to acquirer 2"), and Approve or Reject buttons restricted to the IC rota group.
5. **Wait** for a response, with a 15-minute timeout that ends in "no action".
6. **On Approve:** call the Function with the Logic App's managed identity, passing scheme, target, incident ID and approver's name.
7. **Post the Function's reply** to the channel, where the Scribe's timeline picks it up.

PulsePay uses **Logic Apps Standard** for this, because it keeps the workflow single-tenant and lets it run inside the same virtual network as the Function.

### 5. Measuring the alert budget (KQL)

Azure Resource Graph keeps recent alert history, so the Monday handover can count pages per rule without another tool. Resource Graph supports a subset of KQL and keeps alerts for a limited period (check the current docs for both); if a function isn't supported, export alert events to the workspace and run the same logic there.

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

Pages are the alerts that route to a paging receiver; at PulsePay that's Azure alert severities Sev0 and Sev1 by convention. The night split (UTC 21:00 to 06:00 approximates UK 22:00 to 07:00 in summer) is computed in the workspace version of the query, where all date functions are available.

> **Boundary check:** a stateful alert that stays fired for three hours counts as one page here, even if repeat notifications woke Anjali three times. When the numbers feel low, count notifications in the paging tool too.

### 6. Azure SRE Agent: a cautious rollout

Exact setup steps, permissions model and pricing for Azure SRE Agent change faster than this page; check the current docs before you start. PulsePay's rollout followed principles that don't depend on the details:

1. **Scope it narrowly.** Start with the resource groups behind one service (`payments-svc`) rather than the subscription.
2. **Reader first.** Grant read access to resources, metrics and `law-pulsepay-prod`; no write permissions in the pilot.
3. **Connect it to the incident flow, not the pager.** Its findings go to the incident channel for the Scribe; it doesn't page anyone.
4. **Write actions only through runbooks.** When PulsePay later allowed actions, the agent could *request* the routing switch through the same approval card as a human, never call App Configuration directly.
5. **Evaluate against history.** Replay the payday and month-5 incidents in a GameDay and compare its first hypothesis and time to evidence against the humans' ([Chapter 9](#sre-postmortems-chaos)).
6. **Watch the cost.** It's billed in Azure Agent Units; Aparna added it to the monthly FinOps review ([the FinOps chapter explains the why](#ea-finops)).

### Production checklist

- [ ] The severity matrix is published, and every on-call engineer can declare any severity without asking.
- [ ] An IC rota exists, separate from engineering on call, with trained members and a deputy.
- [ ] The incident bot creates the channel, the timeline document and the pinned etiquette in one command.
- [ ] Status page templates are pre-approved by legal; the status page is hosted outside PulsePay's platform.
- [ ] The exec channel exists, and executives know it's where they go first.
- [ ] Acquirer and Azure support escalation contacts are pinned in the incident template; the support plan is known.
- [ ] IC and rota handover templates are used, and rota handovers happen on Mondays, never mid-SEV1.
- [ ] Alert budget: pages per week and night pages are reviewed every Monday; non-actionable pages become fixes.
- [ ] Rota of at least six for primary, with a secondary; a rest rule after night pages; a written compensation policy.
- [ ] Toil is logged for two weeks every quarter; the top items have owners and stages.
- [ ] Every automated runbook uses a managed identity, an allow-list, a rate limit, approval for traffic changes and an audit event.
- [ ] Azure SRE Agent (if used) is read-only by default, scoped narrowly, and evaluated against past incidents.
- [ ] Every SEV1 and SEV2 has a blameless postmortem within five working days ([Chapter 9](#sre-postmortems-chaos)).

## War stories

Vendor degradations like payday's aren't exotic. In June 2018, a hardware failure in one of Visa's European data centres caused card payments to fail across Europe for hours, as Visa later set out in a letter to the UK House of Commons Treasury Committee. Every payments company eventually meets a day when someone else's outage becomes theirs; what differs is how calmly they respond.

> **War story:** *The IC who grabbed the keyboard.* At a previous company, an experienced IC saw a query she recognised was wrong and took over the investigation herself "just for a minute". For the next 25 minutes nobody tracked time, nobody updated the status page and two engineers ran conflicting changes. **Lesson:** if the IC must get hands-on, they hand over command out loud first. Otherwise the IC's job is to ask "who's checking that?", not to check it.

> **War story:** *All systems operational.* A company's status page was driven automatically by health probes on its own load balancer. During a regional outage, the load balancer, the probes and the status page all lived in the failed region, so the page showed green for 70 minutes to merchants who couldn't take payments. **Lesson:** host the status page elsewhere, and make a human (the Comms Lead) responsible for what it says. Automation can suggest a status; a person publishes it.

> **War story:** *The healthiest service in the building.* An auto-remediation Function restarted a worker whenever its memory crossed 85%. The service's availability looked perfect for six weeks. Then a traffic peak made the leak outrun the restarts, and the worker crash-looped through the busiest hour of the quarter. The Function had fired 1,900 times, and nobody had looked. **Lesson:** every automated action emits an event someone reviews; a remediation that fires daily is a bug report.

## Interview corner

**Q1. You're paged for a SEV1 and you're the most experienced engineer on the bridge. Do you debug or take command?**

Whichever role isn't covered, but never both. If nobody has taken command, I take it, say so, name a Tech Lead, Comms Lead and Scribe, set the objective and the update rhythm. Then my value is coordination: time-boxing theories, protecting the responders, approving mitigations and keeping communications on schedule. If my technical knowledge is critical, the better move is to give IC to someone else from the IC rota and act as Tech Lead. The failure mode is an IC who debugs: nobody watches the whole incident, comms stop and conflicting changes happen.

**Q2. How would you design a severity matrix for a payments company?**

Base it on customer and business impact, not technical symptoms, with criteria people can check in a minute: checkout technical success thresholds, whether a whole scheme, acquirer or region is affected, whether payouts are delayed, and above all whether money is moving incorrectly (double charges, lost payouts), which is always the top severity. For each level, specify roles, who's paged, status page timing and cadence, exec updates and postmortem requirements. Add rules: anyone on call can declare, declare high and downgrade later, and reassess at each update. Keep it separate from alert severities, which describe alerts, not incidents.

**Q3. What is toil, how do you measure it, and how do you choose what to automate?**

Toil is operational work that's manual, repetitive, automatable, tactical, has no lasting value and grows linearly with the service. I'd run a two-week toil log, categorise it and compute toil as a share of team hours, aiming well under the 50% ceiling Google's SRE book suggests. To prioritise, score frequency × time × error risk against the effort to automate safely. Then eliminate before automating (fix the leak, don't automate the restart), automate read-only and frequent tasks first, and take risky operations through stages: runbook, script, approved automation, then fully automatic with guardrails.

**Q4. How would you introduce an AI operations agent such as Azure SRE Agent without adding risk?**

As an assistant to the incident process, not a participant with authority. Narrow scope, read-only permissions to start, findings delivered to the Scribe with evidence links, and any production change going through the same approved, audited runbooks humans use, with the IC approving. I'd pilot it on lower-severity incidents and GameDays, measure how often its first hypothesis was right or confidently wrong and how much time it saved, and track its cost. I'd also check the current documentation, because capabilities and pricing for these services change quickly.

## Check your understanding

1. **Recall:** what are the four incident roles, and which one must never debug?

<details><summary>Answer</summary>

Incident Commander, Tech Lead, Communications Lead and Scribe. The IC never debugs, because then nobody is watching the whole incident.

</details>

2. **What happens if** checkout is at 96% for twenty minutes because one scheme is failing?

<details><summary>Answer</summary>

SEV2: one scheme degraded, overall above 95%. If overall drops under 95% for five minutes, it becomes SEV1, and the Comms Lead and CTO come in.

</details>

3. **Which would you choose:** an "investigating" post at minute 8, or a post with the cause at minute 30?

<details><summary>Answer</summary>

Minute 8. The clock drives updates, not the news; merchants who hear nothing for 30 minutes assume nobody has noticed.

</details>

4. **What happens if** the CTO joins the bridge and questions engineers directly?

<details><summary>Answer</summary>

Parallel conversations start and the IC loses the room. Executives use the exec channel; on the bridge they say "I'm listening, the IC is in charge".

</details>

5. **Recall:** what single test separates toil from other operations work?

<details><summary>Answer</summary>

Whether it scales linearly with the service: double the merchants, and does the work double?

</details>

6. **Which would you choose** for acquirer routing: fully automatic failover on the alert, or automation the IC approves?

<details><summary>Answer</summary>

IC-approved, for now. It changes customer traffic, could move it onto a second failing acquirer, and has no track record yet. Fully automatic is stage 4, earned through GameDays and real runs.

</details>

## Key takeaways

1. **Incidents are organisations.** One IC who doesn't debug, a Tech Lead who owns changes, a Comms Lead who owns every message, a Scribe who owns the record.
2. **Severity is about impact and money,** decided by a human against a published matrix. Declare early, declare high.
3. **The first 15 minutes are a script:** acknowledge, declare, assign roles, post the first status update, run the forensics funnel, decide.
4. **The clock drives communication.** First public post within 10 minutes of a SEV1, then every 30 minutes; executives every 15, through the exec channel, not the bridge.
5. **Handovers are spoken and written.** IC handovers mid-incident, rota handovers on Mondays.
6. **On-call health is engineering:** an alert budget, a rota big enough to share the load, rest rules and fair compensation. Follow-the-sun only if you really have the sites.
7. **Measure toil, eliminate it, then automate it in stages,** with managed identities, allow-lists, rate limits, approvals and audit.
8. **Azure SRE Agent can speed up evidence gathering.** Keep it read-only by default, behind the same approvals as humans, and evaluate it like a new team member.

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
