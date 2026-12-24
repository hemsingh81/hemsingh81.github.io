---
title: Real-world case studies
track: Daily
date: 2026-12-01
summary: Seven well-recorded public stories (from Google, GitLab, NASA, Knight Capital, Microsoft, Amazon and Pixar) that show why communication, trust and leadership skills matter, and what to do differently on Monday.
---

At one company, 97 emails told the staff about an error, and nobody acted on them. At another company, the team repaired a big mistake live on YouTube, and many developers respected the honesty. Both stories are true. After this page, you can tell seven of them, and try something small from each one on Monday.

## Learning objectives

After reading this page, you'll be able to:

- Explain why psychological safety matters for a team
- Describe how open updates help during a crisis
- Find the message that must not be hidden in a report
- Choose one habit from these stories to try this week

## In short

On 1 August 2012, before the US market opened, Knight Capital's systems sent staff 97 automatic emails about an error. Nobody acted on them. About 45 minutes after the market opened, the firm had lost more than $460 million. The emails arrived, but the communication failed.

The skills in this section are not "soft" (unimportant) skills. In real organisations, they decide whether teams do well, whether incidents become disasters, and whether people listen to ideas. These seven cases come from **public, well-recorded sources** (listed under each case). For each one you get **what happened**, **the communication lesson**, and **what you can use in your own work**.

| # | Case | Main lesson | Related skill pages |
|---|---|---|---|
| 1 | Google's Project Aristotle | Psychological safety makes teams effective | Team conflict, Feedback, Presence |
| 2 | GitLab's 2017 database outage | Transparency during a crisis builds trust | Difficult conversations, Meetings and updates |
| 3 | NASA Columbia and the buried slide | Key messages must come first and be clear | Speaking clearly, Articulate |
| 4 | Knight Capital's 45-minute loss | Process and clear ownership prevent disasters | Introducing change, Meetings and updates |
| 5 | Microsoft's growth-mindset culture | Leaders change culture through everyday behaviour | Presence, Introducing change |
| 6 | Amazon's six-page memos | Writing forces clear thinking | Speaking clearly, Meetings and updates |
| 7 | Pixar's Braintrust | Candid feedback, given well, improves work | Feedback, Coaching |

## Words you need

| Word | Simple meaning |
|---|---|
| Psychological safety | Feeling safe to speak up and admit mistakes |
| Outage | A time when a system does not work |
| Post-mortem | A written review after something goes wrong |
| Transparency | Sharing openly what is happening |
| Caveat | A warning that limits a claim |
| Deploy | Put new software on the servers |
| Ownership | One person is clearly responsible |
| Growth mindset | Believing you can improve with effort |
| Narrative | Ideas written as full, connected sentences |
| Candid | Honest and direct |

## Case 1: Google's Project Aristotle: what makes a team effective

### What happened

Around 2012, Google's People Operations team (its HR team) started to study **why some teams worked better than others**. They looked at 180+ teams. They expected the answer to be the right mix of people: skills, level of experience and personalities. It was not.

They found that **how the team worked together** mattered much more than who was in it. Five things stood out. The most important by far was **psychological safety**: team members feel safe to take risks, admit mistakes and ask questions without shame or punishment.

Google published these five factors:
1. **Psychological safety:** can we take risks without feeling insecure or embarrassed?
2. **Dependability:** can we count on each other to do high-quality work on time?
3. **Structure and clarity:** are goals, roles and plans clear?
4. **Meaning:** is the work personally important to each of us?
5. **Impact:** do we believe the work matters?

### The communication lesson

Teams do well when people **speak up**. People speak up when leaders **react well** to questions, mistakes and bad news.

**An everyday comparison:** a team where people speak up is like a building with working smoke alarms. You hear about the small fire in the bin, not the big fire. But alarms do not fear embarrassment, and people do.

### Apply it on Monday

- When someone admits a mistake, **thank them first**: "Thanks for raising it quickly. Let's fix it together."
- In meetings, **ask the quiet people** for their view by name.
- Run **blame-free** retrospectives and post-mortems.
- Say "**I don't know, let's find out**" yourself. It gives others permission to say it too.

"Any questions?" is hard to answer. For example, try: "Pooja, you know the login page best. What could go wrong?"

> **Limit:** psychological safety does not mean comfort or low standards. Amy Edmondson joins it with high accountability (being responsible for results). Safety without standards gives a friendly team that does not deliver.

> **Mini-challenge:** in a retro, a junior developer says, "My config change caused Tuesday's errors." A senior replies, "How did you not test that?" What happens next time?

<details><summary>Answer</summary>

People report the problem later, or never. Thank them, then ask "What let an untested change reach production?" This fixes the system, not the person.

</details>

**Sources:** Google re:Work, "Guide: Understand team effectiveness"; Charles Duhigg, "What Google Learned From Its Quest to Build the Perfect Team", *The New York Times Magazine* (February 2016); Amy Edmondson's research on psychological safety (Harvard Business School).

## Case 2: GitLab's 2017 database outage: transparency in a crisis

### What happened

On 31 January 2017, a GitLab engineer was handling a heavy load on the production database. By accident, he deleted data on the **primary production database server** (the main live one). The team then tried the backups. **Several backup methods were not working as expected.** In the end they restored a copy made about six hours earlier. So about **six hours of data** (such as issues, comments and merge requests) was lost. The stored code itself was not affected.

This case became famous because of **how GitLab communicated**. They:
- shared a **live public document** with their notes while they worked,
- **live-streamed** the recovery on YouTube,
- published a **detailed post-mortem** explaining what went wrong, including their own mistakes, and what they would change.

### The communication lesson

Many companies hide bad news. GitLab chose to be very open. The outage was serious, but many developers **respected the honesty**. Many people now study the post-mortem.

**An everyday comparison:** a pilot says "We're holding for 20 minutes; I'll update you at 10:30", and the passengers stay calm. If the pilot says nothing, passengers keep pressing the call button.

### Apply it on Monday

- When something breaks, **tell people early**, even before you know everything.
- Give **updates at fixed times** ("next update at 10:30"), even if nothing has changed.
- After an incident, write a **clear, blame-free post-mortem**: what happened, the effect, the root cause and what will change.
- **Test your backups and your rollback plan**. Good communication cannot replace a missing backup.

**Worked example:** "10:05. Report exports are failing for some users. We know the cause and are restoring last night's data. Next update 10:30, even if nothing changes."

> **Limit:** openness has limits. During a security incident, do not publish details that an attacker could use. Laws about personal data, legal advice and contracts may also limit what you share. Be open about the effect and the time, but careful about how it happened. For example, "Some users can't log in since 10:05" belongs on the public page. The name of the weak setting doesn't.

> **Mini-challenge:** at 10:30 you have no news. Skip the update?

<details><summary>Answer</summary>

No. "No change, still restoring, next update 11:00" keeps trust. A missed update reads as "they've lost control".

</details>

> 🔗 **More detail:** how often to send updates in a live incident is in [Observability and SRE · Ch 8 · Incident command and on-call — The status page rhythm](#sre-incident-command/h-the-status-page-rhythm).

**Sources:** GitLab, "Postmortem of database outage of January 31" (GitLab blog, February 2017).

## Case 3: NASA Columbia: when the key message is buried

### What happened

In January 2003, during the launch of Space Shuttle Columbia, a piece of foam (light cover material) broke off and hit the left wing. While Columbia was in space, engineers studied whether this could be dangerous. They showed their study to NASA managers as slides.

The **Columbia Accident Investigation Board (CAIB)**, the group that studied the accident, later criticised how this study was communicated. People often discuss one slide. Its calm headline suggested that things were fine. But the **very important warning** was **hidden in small bullet points lower down**. The warning was that the test data came from foam pieces much smaller than the one that really hit. Edward Tufte, an expert in showing information, studied this slide in detail. He used it as an example of how crowded slides can hide important meaning.

On 1 February 2003, Columbia broke apart on its way back to Earth, and all seven crew members died. The investigation found that the foam had damaged the wing.

The causes of the disaster were technical and organisational, and much bigger than one slide. But the board clearly named the way technical information was shown and communicated as part of the problem.

### The communication lesson

**If the most important point is not first and clear, the people who decide may never see it.** A misleading headline with a hidden warning is dangerous.

**Worked example (a sketch, not the original wording):** *Before:* "Test data shows our model is conservative." *After:* "We can't rule out serious damage: the debris was far larger than anything we tested."

### Apply it on Monday

- **Say the risk first**, not the comfort: "This could be serious, because our tests don't cover this case."
- Make each slide title **a full, honest sentence**.
- Never hide the most important warning in a small bullet point.
- When the risk is big, **say it aloud and in writing**, and ask: "Is everyone clear on this risk?"

> **Limit:** saying the risk first does not mean frightening people. If every update starts with the worst case, people stop listening. Say how likely and how bad it is, so that a real alarm is easy to notice.

> **Mini-challenge:** find the problem in this slide title: "Load test passed", with a small note at the bottom saying the test used 10% of peak traffic.

<details><summary>Answer</summary>

The warning is the real news. Use this title: "Load test passed at 10% of peak; peak itself is untested."

</details>

**Sources:** *Columbia Accident Investigation Board Report*, Volume 1 (2003); Edward Tufte, *The Cognitive Style of PowerPoint* (2003, updated 2006).

## Case 4: Knight Capital: losing a fortune in 45 minutes

### What happened

On 1 August 2012, Knight Capital, a large US trading company, put new trading software on its servers. The new code should have gone on **eight servers**, but **one server was missed**. On that server, old code that was no longer used started working again by accident. When trading opened, it sent a huge number of orders that nobody wanted.

In about **45 minutes**, Knight lost **more than $460 million** (the number comes from the US Securities and Exchange Commission, the SEC). The firm needed emergency money and was later bought by another company.

The SEC found weak controls and procedures at Knight. For example, there were **no good written steps for deploying software**. There was also no strong way to check that the release was correct on every server.

This shows how one missed server became the loss, and where a release check would fit:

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

There was no **checklist**, no clear **owner** and no **second person to check**. This made a normal release into a disaster. A process is a way for a team to communicate.

The SEC also noted the 97 emails sent before the market opened. They were not designed as alerts, so nobody was responsible for them. If nobody is told to read a message, it is not communication.

Kavya, a support engineer, reads this story and stops at the 97. "We have a mailbox like that, too."

"Who reads it?" asks Neha.

Kavya opens it. Its last reader has moved to another team. By evening, every message has an owner, or it's turned off.

**An everyday comparison:** a team of surgeons reads its checklist aloud before the first cut, and a second person confirms each line. Nobody trusts memory alone.

### Apply it on Monday

- Use a **written release checklist**, and have a second person confirm each step.
- Make **ownership** clear: "Who confirms all servers are on the new version?"
- Before go-live, have a **rollback plan** and name the person who can say "stop".
- Remove **dead code** (code no longer used) and unused feature flags.

> **Limit:** checklists catch known problems, not new ones. People tick long checklists without reading them. Let a script check everything that it can.

**Special cases:**

- **The deploy tool says "success" but one server failed silently.** Check from outside: ask each server which version it runs.
- **Automatic messages with no owner.** Give every alert a named owner and an action, or turn it off. Too many messages teach people to ignore the important one.

> **Mini-challenge:** your release checklist says "Deploy to all servers ☐". What's wrong?

<details><summary>Answer</summary>

A tick shows that someone meant to do it, not that it happened. Write instead: "Version check on each of the eight servers shows the new release; second person confirms."

</details>

**Sources:** US Securities and Exchange Commission, Administrative Proceeding against Knight Capital Americas LLC (October 2013).

## Case 5: Microsoft's growth-mindset culture change

### What happened

Satya Nadella became Microsoft's CEO in 2014. Many people said that teams inside the company competed strongly with each other. Nadella made **changing the culture** a main part of his plan. He built it on the idea of a **growth mindset**, from research by the psychologist Carol Dweck. It means believing that you can develop your abilities through effort and learning.

Nadella described the change as a move from **"know-it-alls" to "learn-it-alls"**. He also stressed empathy (understanding others), working together and focus on customers. He wrote about this change in his book *Hit Refresh* (2017).

### The communication lesson

Culture changes when **leaders show the behaviour every day**: they ask questions, admit what they do not know and learn from failure. Slogans alone do not change culture.

**An everyday comparison:** a parent says "no phones at dinner" while looking at their own phone. The child learns to look at the phone.

### Apply it on Monday

- Replace "That won't work" with "**What would have to be true for that to work?**"
- Share **what you learned** from a mistake in a team meeting.
- Praise **effort and learning**, not only results.
- Ask more questions than you answer in design reviews.

For example, somebody says: "We can't copy this data in one night." You ask: "What would have to be true for that to work?" The answer: "We'd have to leave out the old orders."

> **Limit:** people can misuse growth mindset as "just try harder", and ignore real limits. Dweck has written about this "false growth mindset". Add real help: time, training and a realistic plan.

> **Mini-challenge:** a developer says, "I'm just not a front-end person." Which reply fits a growth mindset?

<details><summary>Answer</summary>

"Not yet. Want to pair on the next UI story?" It says that the skill can be learned, and offers help.

</details>

**Sources:** Satya Nadella, *Hit Refresh* (2017); Carol S. Dweck, *Mindset: The New Psychology of Success* (2006).

## Case 6: Amazon's six-page memos: writing as thinking

### What happened

Amazon is known for **not allowing slide presentations** in many senior meetings. Instead, the presenter writes a **narrative memo** (a written story of up to six pages). Meetings start with everyone **reading it in silence**, then they discuss it. Jeff Bezos explained why: full sentences make you think more clearly than bullet points, which can hide weak logic.

Amazon also uses the **"working backwards"** method. Teams write a **press release** (a news announcement) and **FAQ** (common questions) for a new product *before* they build it. This makes sure the benefit for the customer is clear.

### The communication lesson

**If you cannot write it clearly, you have not fully thought about it.** Writing in full makes you connect ideas and see weak points.

**An everyday comparison:** when you write directions to your house, you must notice the turn that you always take without thinking.

### Apply it on Monday

- Before a big proposal, write a **one-page narrative**: problem, options, recommendation, risks.
- For a new idea, write the **"press release"** first: what the client will say once it's delivered.
- Start important meetings with **five minutes of silent reading** of a short pre-read.

Pooja tries the second point for a new search page. The first line says: "We introduce a new search engine."

"Would you stop and read that on a train?" asks Anjali.

Pooja writes a new one: "Find any order in five seconds." Two planned features don't fit that sentence, so they can wait.

> **Limit:** a narrative memo takes days to write. For a small decision that you can change later, a one-paragraph email is enough.

> **Mini-challenge:** your proposal is three bullets: "Faster. Cheaper. Lower risk." What does writing it as sentences expose?

<details><summary>Answer</summary>

The missing "because" and "compared with what": faster than today by how much, and at what cost.

</details>

**Sources:** Jeff Bezos, letters to Amazon shareholders (notably 2017); Colin Bryar and Bill Carr, *Working Backwards* (2021).

## Case 7: Pixar's Braintrust: candour that improves work

### What happened

At Pixar, films go through regular meetings of the **Braintrust**. This is a group of experienced film makers who watch early versions and give **honest, direct feedback**. Ed Catmull, a co-founder of Pixar, described the rules. Feedback is about **the film, not the person**. The Braintrust **cannot force** changes, so the director decides what to do with the comments. And everyone must be **honest**, to help the film succeed.

Catmull wrote that early versions of Pixar films are often weak ("ugly babies", as he called them). Honest, respectful feedback is how they become great.

### The communication lesson

Honest feedback works when it is about **the work**, comes from **people who want you to succeed**, and leaves the **decision with the owner**.

**An everyday comparison:** in cricket practice, a coach tells you that you lift the bat too high behind you. The coach does not bat for you.

### Apply it on Monday

- In design reviews, critique **the design, not the designer**.
- Let the **owner decide** what to do with feedback.
- Share early drafts. **Early feedback is cheap; late feedback is expensive.**

Amit shows an early draft in the next design review. "Neha, you first, please."

Neha waits a moment. "I don't understand why we store the address twice."

Amit was proud of exactly this part. "Now I don't understand it either." It's Amit's design, so Amit decides: one address is enough.

> **Limit:** honest feedback becomes a show of power if the most senior person speaks first, because others repeat them. Let the most junior reviewer speak first.

> **Mini-challenge:** after a design review, the owner ignores your main note. Was the review a failure?

<details><summary>Answer</summary>

No. Comments are advice, and the owner decides. Raise it higher only if it is a real risk to safety, security or the client.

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

3. What was the main communication failure on the Columbia slide?

<details><summary>Answer</summary>

The very important warning was hidden under a comforting headline.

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
