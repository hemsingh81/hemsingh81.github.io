---
title: Real-world case studies
track: Daily
date: 2026-12-01
summary: Seven well-documented, public stories (from Google, GitLab, NASA, Knight Capital, Microsoft, Amazon and Pixar) that show why communication, trust and leadership skills matter, and what to do differently on Monday.
---

## In short

Before the US market opened on 1 August 2012, Knight Capital's systems sent staff 97 automated emails flagging an error. Nobody acted on them. About 45 minutes after the opening bell, the firm had lost more than $460 million. The emails worked; the communication didn't.

The skills in this section aren't "soft". In real organisations, they decide whether teams perform, whether incidents become disasters, and whether ideas get heard. These seven cases come from **public, well-documented sources** (listed under each case). For each one you get **what happened**, **the communication lesson**, and **what you can apply in your own work**.

| # | Case | Main lesson | Related skill pages |
|---|---|---|---|
| 1 | Google's Project Aristotle | Psychological safety makes teams effective | Team conflict, Feedback, Presence |
| 2 | GitLab's 2017 database outage | Transparency during a crisis builds trust | Difficult conversations, Meetings and updates |
| 3 | NASA Columbia and the buried slide | Key messages must come first and be clear | Speaking clearly, Articulate |
| 4 | Knight Capital's 45-minute loss | Process and clear ownership prevent disasters | Introducing change, Meetings and updates |
| 5 | Microsoft's growth-mindset culture | Leaders change culture through everyday behaviour | Presence, Introducing change |
| 6 | Amazon's six-page memos | Writing forces clear thinking | Speaking clearly, Meetings and updates |
| 7 | Pixar's Braintrust | Candid feedback, given well, improves work | Feedback, Coaching |

## Case 1: Google's Project Aristotle: what makes a team effective

### What happened

Around 2012, Google's People Operations team began studying **what made some teams more effective than others**. They looked at 180+ teams. They expected the answer to be the right mix of people: skills, seniority, personalities. It wasn't.

They found that **how the team worked together** mattered far more than who was on it. Five factors stood out, and the most important by far was **psychological safety**: team members feel safe to take risks, admit mistakes and ask questions without being embarrassed or punished.

The five factors Google published:
1. **Psychological safety:** can we take risks without feeling insecure or embarrassed?
2. **Dependability:** can we count on each other to do high-quality work on time?
3. **Structure and clarity:** are goals, roles and plans clear?
4. **Meaning:** is the work personally important to each of us?
5. **Impact:** do we believe the work matters?

### The communication lesson

Teams perform when people **speak up**. People speak up when leaders **react well** to questions, mistakes and bad news.

**The everyday analogy:** a team where people speak up is a building with working smoke alarms: you hear about the smouldering bin, not the fire. Where the analogy breaks: alarms don't fear embarrassment, and people do.

### Apply it on Monday

- When someone admits a mistake, **thank them first**: "Thanks for raising it quickly. Let's fix it together."
- In meetings, **ask the quiet people** for their view by name.
- Run **blame-free** retrospectives and post-mortems.
- Say "**I don't know, let's find out**" yourself. It gives others permission to say it too.

> **Boundary check:** psychological safety isn't comfort or low standards. Edmondson pairs it with high accountability; safety without standards gives you a pleasant team that doesn't deliver.

> **Mini-challenge:** in a retro, a junior developer says, "My config change caused Tuesday's errors." A senior replies, "How did you not test that?" Predict the next incident.

<details><summary>Answer</summary>

It's reported later, or not at all. Thank them, then ask "What let an untested change reach production?" That fixes the system, not the person.

</details>

**Sources:** Google re:Work, "Guide: Understand team effectiveness"; Charles Duhigg, "What Google Learned From Its Quest to Build the Perfect Team", *The New York Times Magazine* (February 2016); Amy Edmondson's research on psychological safety (Harvard Business School).

## Case 2: GitLab's 2017 database outage: transparency in a crisis

### What happened

On 31 January 2017, while dealing with a heavy load on its production database, a GitLab engineer accidentally deleted data on the **primary production database server**. When the team turned to its backups, they found that **several backup methods had not been working as expected**. They eventually restored from a copy taken about six hours earlier, so roughly **six hours of data** (such as issues, comments and merge requests) was lost. Code repositories themselves weren't affected.

What made this case famous was **how GitLab communicated**. They:
- shared a **live public document** with their notes while they worked,
- **live-streamed** the recovery on YouTube,
- published a **detailed post-mortem** explaining what went wrong, including their own mistakes, and what they would change.

### The communication lesson

Many companies hide bad news. GitLab chose radical openness. Although the outage itself was serious, many in the developer community **respected the honesty**, and the post-mortem became a widely studied example.

**The everyday analogy:** a pilot who says "We're holding for 20 minutes; I'll update you at 10:30" gets a calm cabin. Silence gets call buttons.

### Apply it on Monday

- When something breaks, **tell people early**, even before you have every answer.
- Give **regular updates on a schedule** ("next update at 10:30"), even if nothing has changed.
- After an incident, write a **clear, blame-free post-mortem**: what happened, impact, root cause, what changes.
- **Test your backups and your rollback plan**. Communication can't fix a missing backup.

**Worked example:** "10:05. Report exports are failing for some users. We know the cause and are restoring last night's data. Next update 10:30, even if nothing changes."

> **Boundary check:** radical openness has limits. During a security incident, don't publish details an attacker could use, and personal data, legal advice and contracts may restrict what you share. Be open about impact and timing, careful about mechanism.

> **Mini-challenge:** at 10:30 you have no news. Skip the update?

<details><summary>Answer</summary>

No. "No change, still restoring, next update 11:00" keeps trust. A missed update reads as "they've lost control".

</details>

> 🔗 **Deep dive:** The update rhythm for live incidents is in [Observability and SRE · Ch 8 · Incident command and on-call — The status page rhythm](#sre-incident-command/h-the-status-page-rhythm).

**Sources:** GitLab, "Postmortem of database outage of January 31" (GitLab blog, February 2017).

## Case 3: NASA Columbia: when the key message is buried

### What happened

In January 2003, during the launch of Space Shuttle Columbia, a piece of foam insulation broke off and struck the shuttle's left wing. While Columbia was in orbit, engineers analysed whether the strike could be dangerous, and presented their analysis to NASA managers in a series of slides.

The **Columbia Accident Investigation Board (CAIB)** later criticised how this analysis was communicated. On one widely discussed slide, the reassuring headline suggested the analysis showed things were fine, while the **crucial caveat** (the test data came from foam pieces far smaller than the one that actually hit) was **buried in small, lower-level bullet points**. The information designer Edward Tufte analysed this slide in detail as an example of how dense slide formats can hide critical meaning.

On 1 February 2003, Columbia broke apart during re-entry, and all seven crew members died. The investigation found the foam strike had damaged the wing.

The causes of the disaster were technical and organisational, and much broader than one slide. But the board explicitly called out the way technical information was presented and communicated as part of the problem.

### The communication lesson

**If the most important point isn't first and clear, decision-makers may never see it.** A misleading headline plus buried caveats is dangerous.

**Worked example (a sketch, not the original wording):** *Before:* "Test data shows our model is conservative." *After:* "We can't rule out serious damage: the debris was far larger than anything we tested."

### Apply it on Monday

- **Lead with the risk**, not the reassurance: "This could be serious, because our tests don't cover this case."
- Make each slide title **a full, honest sentence**.
- Never hide the most important caveat in a sub-bullet.
- When stakes are high, **say it out loud and in writing**, and ask: "Is everyone clear on this risk?"

> **Boundary check:** leading with risk isn't leading with fear. If every update opens with the worst case, people tune out. Say how likely and how bad, so the real alarm stands out.

> **Mini-challenge:** spot the problem in this slide title: "Load test passed", with a footnote saying the test used 10% of peak traffic.

<details><summary>Answer</summary>

The caveat is the headline. Title it: "Load test passed at 10% of peak; peak itself is untested."

</details>

**Sources:** *Columbia Accident Investigation Board Report*, Volume 1 (2003); Edward Tufte, *The Cognitive Style of PowerPoint* (2003, updated 2006).

## Case 4: Knight Capital: losing a fortune in 45 minutes

### What happened

On 1 August 2012, Knight Capital, a major US trading firm, deployed new trading software. The new code was supposed to be installed on **eight servers**, but **one server was missed**. On that server, old, unused code was accidentally reactivated. When trading opened, it began sending huge numbers of unintended orders.

In about **45 minutes**, Knight lost **more than $460 million** (according to the US Securities and Exchange Commission). The firm needed emergency funding and was later acquired.

The SEC's findings described weaknesses in Knight's controls and procedures, including **no adequate written procedures for deployments** and no strong process to check that the release had been applied correctly everywhere.

How one missed server became the loss, and where a release check would have sat:

```mermaid
flowchart TB
  dep["New trading software deployed<br/>meant for eight servers"]
  seven["Seven servers<br/>on the new code"]
  one["One server missed<br/>old, unused code reactivated"]
  check{"Written procedure and a<br/>check on every server?"}
  caught["Missed server found<br/>before trading opens"]
  open["Trading opens"]
  orders["Huge numbers of<br/>unintended orders"]
  loss(["About 45 minutes<br/>more than $460 million lost"])
  dep --> seven
  dep --> one
  one --> check
  check -.->|"what a check would have done"| caught
  check -->|"none in place"| open
  open --> orders --> loss
```

### The communication lesson

A missing **checklist**, unclear **ownership** and no **second-person check** turned a routine release into a disaster. Process is a form of team communication.

The SEC's findings also note those 97 emails before the market opened. They weren't designed as alerts, so nobody owned them. A message nobody is told to read isn't communication.

**The everyday analogy:** a surgical team reads its checklist aloud before the first cut, and a second person confirms each line. Nobody relies on memory.

### Apply it on Monday

- Use a **written release checklist**, and have a second person confirm each step.
- Make **ownership** explicit: "Who confirms all servers are on the new version?"
- Have a **rollback plan** and a clear "stop" decision-maker before go-live.
- Remove **dead code** and unused feature flags.

> **Boundary check:** checklists catch known failure modes, not new ones, and long checklists get ticked without being read. Automate what a script can verify.

**Edge cases and exceptions:**

- **The deploy tool says "success" but one server failed quietly.** Verify from outside: ask each server which version it runs.
- **Automated messages with no owner.** Give every alert a named owner and an action, or switch it off. Noise trains people to ignore the one that matters.

> **Mini-challenge:** your release checklist says "Deploy to all servers ☐". What's wrong?

<details><summary>Answer</summary>

A tick records intent, not proof. Make it "Version check on each of the eight servers shows the new release; second person confirms."

</details>

**Sources:** US Securities and Exchange Commission, Administrative Proceeding against Knight Capital Americas LLC (October 2013).

## Case 5: Microsoft's growth-mindset culture change

### What happened

When Satya Nadella became Microsoft's CEO in 2014, the company's culture was widely described as internally competitive. Nadella placed **culture change** at the centre of his strategy, building it around the idea of a **growth mindset**, from psychologist Carol Dweck's research: believing abilities can be developed through effort and learning.

Nadella described the shift as moving from a culture of **"know-it-alls" to "learn-it-alls"**, and emphasised empathy, collaboration and customer focus. He wrote about this transformation in his book *Hit Refresh* (2017).

### The communication lesson

Culture changes when **leaders model the behaviour every day**: asking questions, admitting what they don't know, learning from failure. Slogans alone don't change culture.

**The everyday analogy:** a parent who says "no phones at dinner" while scrolling teaches the scrolling.

### Apply it on Monday

- Replace "That won't work" with "**What would have to be true for that to work?**"
- Share **what you learned** from a mistake in a team meeting.
- Praise **effort and learning**, not only results.
- Ask more questions than you answer in design reviews.

> **Boundary check:** growth mindset can be misused as "just try harder" to wave away real constraints. Dweck has written about this "false growth mindset". Pair it with real support: time, training, a realistic plan.

> **Mini-challenge:** a developer says, "I'm just not a front-end person." Which reply fits a growth mindset?

<details><summary>Answer</summary>

"Not yet. Want to pair on the next UI story?" It treats skill as learnable and offers support.

</details>

**Sources:** Satya Nadella, *Hit Refresh* (2017); Carol S. Dweck, *Mindset: The New Psychology of Success* (2006).

## Case 6: Amazon's six-page memos: writing as thinking

### What happened

Amazon is known for **banning slide decks** in many senior meetings. Instead, the presenter writes a **narrative memo** (often up to six pages), and meetings begin with everyone **reading it silently**, then discussing it. Jeff Bezos explained the reasoning: full sentences force clearer thinking than bullet points, which can hide weak logic.

Amazon also uses the **"working backwards"** method: teams write a **press release and FAQ** for a new product *before* building it, to make sure the customer benefit is clear.

### The communication lesson

**If you can't write it clearly, you haven't thought it through.** Narrative forces you to connect ideas and face weak spots.

**The everyday analogy:** writing directions to your house forces you to notice the turn you always take without thinking.

### Apply it on Monday

- Before a big proposal, write a **one-page narrative**: problem, options, recommendation, risks.
- For a new idea, write the **"press release"** first: what the client will say once it's delivered.
- Start important meetings with **five minutes of silent reading** of a short pre-read.

> **Boundary check:** a narrative memo takes days to write. For a small, reversible decision, a one-paragraph email is enough.

> **Mini-challenge:** your proposal is three bullets: "Faster. Cheaper. Lower risk." What does writing it as sentences expose?

<details><summary>Answer</summary>

The missing "because" and "than what": faster than today, by how much, and at what cost.

</details>

**Sources:** Jeff Bezos, letters to Amazon shareholders (notably 2017); Colin Bryar and Bill Carr, *Working Backwards* (2021).

## Case 7: Pixar's Braintrust: candour that improves work

### What happened

At Pixar, films go through regular meetings of the **Braintrust**: a group of experienced filmmakers who watch early versions and give **candid feedback**. Ed Catmull, Pixar's co-founder, described the principles: feedback is about **the film, not the person**; the Braintrust **has no authority** to force changes, so the director decides what to do with the notes; and everyone is expected to be **honest** in order to help the film succeed.

Catmull wrote that early versions of Pixar films are often weak ("ugly babies", as he called them), and candid, respectful feedback is how they become great.

### The communication lesson

Honest feedback works when it's about **the work**, comes from **people who want you to succeed**, and leaves the **decision with the owner**.

**The everyday analogy:** a coach in the cricket nets points out a high backlift but doesn't bat for you.

### Apply it on Monday

- In design reviews, critique **the design, not the designer**.
- Let the **owner decide** what to do with feedback.
- Share early drafts. **Early feedback is cheap; late feedback is expensive.**

> **Boundary check:** candour turns into a power play if the most senior person speaks first, because everyone else echoes them. Let the most junior reviewer speak first.

> **Mini-challenge:** after a design review, the owner ignores your main note. Was the review a failure?

<details><summary>Answer</summary>

No. Notes are advice and the owner decides. Escalate only if it's a real risk to safety, security or the client.

</details>

**Sources:** Ed Catmull with Amy Wallace, *Creativity, Inc.* (2014).

## Pulling it together

```mermaid
flowchart TB
  PS["Psychological safety<br/>Google"] --> SPEAK["People speak up early"]
  SPEAK --> CLEAR["Clear messages, key point first<br/>NASA, Amazon"]
  CLEAR --> DECIDE["Better decisions"]
  PROC["Clear process and ownership<br/>Knight Capital"] --> DECIDE
  DECIDE --> CRISIS["When things still go wrong:<br/>be transparent · GitLab"]
  CRISIS --> LEARN["Learn and grow<br/>Microsoft, Pixar"]
  LEARN --> PS
```

All seven cases share one idea: **organisations succeed when people can say the important thing clearly, early and safely, and when leaders respond well.**

## Check your understanding

1. Which of Google's five factors mattered most?

<details><summary>Answer</summary>

Psychological safety.

</details>

2. What made GitLab's outage a model for communication?

<details><summary>Answer</summary>

Early, open, scheduled updates, and a blame-free post-mortem that admitted their own mistakes.

</details>

3. What was the core communication failure on the Columbia slide?

<details><summary>Answer</summary>

The crucial caveat was buried under a reassuring headline.

</details>

4. Why does a release checklist need a second person?

<details><summary>Answer</summary>

One person ticks what they meant to do; a second checks what actually happened.

</details>

5. In Pixar's Braintrust, who decides what to do with the notes?

<details><summary>Answer</summary>

The director, the owner of the work.

</details>

## Self-check

- In my last team meeting, did anyone admit a mistake or ask a "basic" question? If not, why not?
- Is the most important risk in my latest status update in the **first sentence**?
- Do our releases have a **written checklist** and a named owner for each step?
- When did I last say "I was wrong" or "I don't know" in front of my team?
