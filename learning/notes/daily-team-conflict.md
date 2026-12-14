---
title: Handling team conflict
track: Daily
date: 2026-12-01
summary: A calm, step-by-step way to handle disagreements in a team, the five conflict styles and when to use each, and eight real-world conflict examples with what to say.
---

## In short

Conflict in a team is normal and often useful: it means people care. Your job as a leader is to keep it about **the problem, not the people**, help everyone feel heard, and get to a clear decision. Most conflicts can be handled in five steps: **pause, listen, find the shared goal, agree options, confirm the decision.**

Tuesday, 11:20. A pull request thread has hit 34 comments. Divya: "it's four times faster, read the benchmark." Arjun, in capitals: "NOBODY ELSE CAN MAINTAIN THIS." Your next message decides whether this becomes a design discussion or a feud.

## Key takeaways

- Keep conflict about **the problem, not the people**.
- Five steps: pause, listen, find the shared goal, explore options, decide and confirm.
- Choose the right conflict style for the situation (Thomas–Kilmann).
- Agree **criteria first**, then let them decide.
- Disagree in private, align in public.

## The five-step method

```mermaid
flowchart TB
  S1["1 · Pause and cool down<br/>Don't solve it in the heat of the moment"]
  S2["2 · Listen to each side separately or together<br/>Repeat back what you heard"]
  S3["3 · Find the shared goal<br/>What do we both want?"]
  S4["4 · Explore options together<br/>Use facts and data, not opinions"]
  S5["5 · Decide and confirm<br/>Who does what, by when, then follow up"]
  S1 --> S2 --> S3 --> S4 --> S5
```

1. **Pause.** If emotions are high, say: "This is important. Let's take it offline and talk properly at 3 pm."
2. **Listen.** Let each person explain without interruption. Then repeat back: "So your concern is… Did I get that right?" People calm down when they feel understood.
3. **Find the shared goal.** "We both want the release to be stable and on time." This moves people from opponents to partners.
4. **Explore options.** Ask: "What options do we have?" Compare them on facts: risk, time, cost, quality.
5. **Decide and confirm.** Write down the decision, who owns each action and the date. Check in later.

**In plain English:** the steps slow a conflict down until facts catch up with feelings, and end with something written down so it doesn't return next week.

**The everyday analogy:** an A&E triage nurse doesn't start stitching while someone is shouting. They calm the room, hear what happened, then write the decision on the chart for the next shift. Where the analogy breaks: the nurse decides alone. You often can't, so step 5 may be "we take two options to the product owner", and that still counts.

#### A worked example: the 34-comment pull request

| Step | What you say or do |
|---|---|
| 1. Pause | In the thread: "You both have a point. Let's talk at 3 pm, 20 minutes." |
| 2. Listen | Separately. Divya: "Pricing is checkout's slowest call." Arjun: "If it breaks at 2 a.m., only Divya can fix it." |
| 3. Shared goal | "We both want pricing fast **and** fixable by whoever is on call." |
| 4. Options | Clever version plus tests; simple loop with a cache one level up; simple now, optimise later if needed. |
| 5. Decide | "Divya's version, with tests Arjun reviews. Done Friday; review in a month." |

Nobody "won": Divya keeps her speed-up, and Arjun gets the supportability he was really arguing for.

> **Boundary check:** the method assumes good faith. Bullying, harassment or discrimination is not a disagreement to mediate: note what you saw and use your HR process. And a ten-minute naming dispute just needs a decision.

**Edge cases and exceptions:**

- **Live incident.** There is no 3 pm. Decide now ("we roll back"), and run steps 2 to 4 in the post-incident review.
- **You're one of the sides.** You can't be neutral. Repeat back their view before giving yours, or ask a peer to facilitate.

> **Mini-challenge:** voices rise over an estimate in planning. You say: "Let's hear both options, then vote." What did you skip?

<details><summary>Answer</summary>

Steps 2 and 3. Nobody has been heard and there's no shared goal, so the losers remember the vote, not the arguments.

</details>

## The five conflict styles (Thomas–Kilmann)

The Thomas–Kilmann model describes five ways people handle conflict. None is always right. Good leaders choose the style that fits.

| Style | What it means | Use it when |
|---|---|---|
| **Collaborating** | Work together for a solution that meets everyone's needs | The issue is important and there's time to discuss |
| **Compromising** | Each side gives up something | Time is short and a "good enough" answer works |
| **Competing** | Stand firm on your position | Safety, security, compliance or an urgent decision |
| **Accommodating** | Let the other side have their way | The issue matters more to them than to you |
| **Avoiding** | Postpone or step away | Emotions are too high, or the issue is trivial |

The model places the styles on two axes: how hard you push for your own concerns (assertiveness) and how much you work for the other side's (cooperativeness). Compromising sits in the middle:

```mermaid
quadrantChart
  title Thomas–Kilmann conflict styles
  x-axis Low cooperativeness --> High cooperativeness
  y-axis Low assertiveness --> High assertiveness
  quadrant-1 A solution for everyone
  quadrant-2 Stand firm
  quadrant-3 Postpone or step away
  quadrant-4 Let the other side have it
  Collaborating: [0.85, 0.85]
  Competing: [0.15, 0.85]
  Avoiding: [0.15, 0.15]
  Accommodating: [0.85, 0.15]
  Compromising: [0.5, 0.38]
```

**In plain English:** how much does it matter to you, to them, and how much time is there? The styles are the answers.

**The everyday analogy:** a cricket captain changes the field. Four slips suits a new ball, not 280 for 2 with ten overs left. Where the analogy breaks: colleagues read your setting. Always accommodate, and they learn to push.

#### One disagreement, five ways

A product owner wants a "quick" admin screen this sprint; your team wants a permissions check first.

| Style | What you'd say | Backfires if… |
|---|---|---|
| Collaborating | "Let's find a version that's quick **and** safe." | It's a five-minute choice |
| Compromising | "Read-only now; editing next sprint, behind the check." | You gave up the safety half |
| Competing | "No permissions check is a security hole. Not negotiable." | You use it on matters of taste |
| Accommodating | "Your call. It's internal and low risk." | You do it every time and resent it |
| Avoiding | "Let's park this until Thursday's security review." | Thursday never comes |

> **Boundary check:** the model describes behaviour, not personality, and never tells you who is right: competing for a wrong answer is still wrong. Use it to spot your own default, not to label colleagues.

**Edge cases and exceptions:**

- **Compromising on safety** gives you half a lock. Compete on the requirement, then collaborate on how to meet it.
- **Power gaps.** Competing with your manager or a client rarely works; use data and options, as in example 7.

> **Mini-challenge:** ten minutes before the sprint review, a teammate argues hard for tabs over spaces. You barely mind. Which style?

<details><summary>Answer</summary>

Accommodating: it matters more to them. Better still, let a code formatter settle it for good.

</details>

## Useful phrases

- "Help me understand your concern."
- "What would a good outcome look like for you?"
- "I think we agree on the goal. We differ on how to get there."
- "Let's look at the data before we decide."
- "Can we try your approach for two weeks and review it?"
- "I hear you. Here's the constraint I'm working with…"
- "Let's disagree and commit: we'll go with option B, and I'll support it fully."

**Before and after:**

| Instead of… | Try… |
|---|---|
| "That won't work." | "What happens when the file is 2 GB?" |
| "You always overcomplicate things." | "Help me understand what this layer protects us from." |
| "As I said…" | "I don't think I explained that well. Let me try again." |

> **Boundary check:** a phrase said without meaning it is worse than none: "help me understand", with a sigh, means "explain why you're wrong". And "disagree and commit" used to end a debate early just means "do as I say".

## Eight conflict examples and how to handle them

### 1. Two developers disagree on the technical design

**Situation:** One wants microservices; the other wants to keep a single application.
**What to do:** Bring both to a short design session. Agree on the decision criteria first: team size, release frequency, cost, complexity. Then score each option. Record the decision and the reasons in an Architecture Decision Record (ADR).
**Say:** "You both have good points. Let's agree what matters most for this project, then let the criteria decide, not opinions."

**The scoring might look like this** (illustrative, scores 1 to 5):

| Criterion | Weight | Microservices | Single application |
|---|---|---|---|
| Fits a team of six | 3 | 2 | 5 |
| Scale one hot path alone | 2 | 5 | 3 |
| Running cost and complexity | 3 | 2 | 4 |
| **Weighted total** | | **22** | **33** |

Agree the weights **before** anyone scores, or they get tuned until the favourite wins.

### 2. A senior developer resists code review comments

**Situation:** They feel reviews slow them down and take comments personally.
**What to do:** Talk privately. Focus on shared standards, not personal criticism. Agree a team checklist so reviews feel fair and predictable.
**Say:** "Your code quality is strong. Reviews are about consistency across the team, not about you. Can you help me shape the checklist?"

### 3. A team member misses deadlines and others are frustrated

**Situation:** The team is covering for one person and tension is growing.
**What to do:** Speak to the person privately first. Ask before assuming: there may be a personal or workload problem. Agree a clear plan. Tell the team you're handling it, without sharing private details.
**Say (privately):** "I've noticed the last two tasks slipped. Is something getting in the way? How can I help?"
**To the team:** "I'm on it; bring concerns to me, not the channel." Played out in full in [Difficult conversations · Scenario 4](#daily-difficult-conversations/h-scenario-4-the-developer-who-keeps-missing-deadlines).

### 4. Offshore and onshore teams blame each other

**Situation:** Handover gaps between time zones cause rework, and each side blames the other.
**What to do:** Make the handover a process, not a person problem: a written handover template, a short overlap call, and one shared board. Celebrate joint wins.
**Say:** "This is a process gap, not a people gap. Let's fix the handover so nobody has to guess."

### 5. Developers versus testers on a bug's priority

**Situation:** Testing says a bug blocks release; development says it's minor.
**What to do:** Bring in the business impact. Ask the product owner: "How many users does this affect, and how badly?" Decide on impact, not on who argues hardest.
**Say:** "Let's ask: what happens to the user if we release with this?"
**For example:** a layout glitch with a workaround ships as a known issue; a bug that could charge a customer twice blocks the release.

### 6. Two people clash on a personal level

**Situation:** Comments in meetings are getting sharp; others feel uncomfortable.
**What to do:** Meet each person privately, describe the behaviour (not their character), and set a clear expectation. If it continues, bring them together with a clear agenda.
**Say:** "In yesterday's meeting, the comment about the design being 'lazy' landed badly with the team. I need everyone to challenge ideas, not people."
That's [SBI](#daily-feedback/h-the-sbi-method): name the words said, not the person's attitude.

### 7. You disagree with your manager's decision

**Situation:** You believe a deadline is unrealistic.
**What to do:** Disagree privately, with data, and offer options. If the decision stays, commit fully.
**Say:** "I want us to hit this date. Based on the estimates, we can deliver scope A by then, or the full scope two weeks later. Which matters more?"
Longer version: [Difficult conversations · Scenario 3](#daily-difficult-conversations/h-scenario-3-pushing-back-on-your-own-manager-s-estimate).

### 8. A team member resists using AI tools

**Situation:** They worry AI code is low quality or will replace them.
**What to do:** Acknowledge the concern; it's partly valid. Set review guidelines and show how AI handles boring work so people can focus on interesting work.
**Say:** "You're right that AI code needs review. That's why every AI-assisted change goes through the same review as any other code. Try it on test scaffolding for a week and tell me what you think."

> **Boundary check:** these are opening moves, not full scripts. If example 3's private chat reveals a health or family problem, it's a support and HR matter, not a team conflict.

> **Mini-challenge:** testers and developers have argued about bug priority three releases running. Each time you ask the product owner, and it stops. What's the real fix?

<details><summary>Answer</summary>

Agree a severity rule once: payments, data loss or security block a release; cosmetic issues with a workaround ship as known issues. Fix the process, as in example 4.

</details>

## What to avoid

- Taking sides before hearing both people.
- Discussing a conflict in a group chat or email thread; talk instead.
- Blaming in public. **Praise in public, correct in private.**
- Letting it drag on. Unresolved conflict grows.

> **Boundary check:** "talk, don't type" doesn't mean "leave no record": confirm the decision in two written lines afterwards. And some people dislike public praise, so ask.

## Full scenarios, played out

The examples above give the short version. These three are played out in full, showing what was said, so you can see how the five-step method sounds in a real conversation.

### Scenario A: "Your design won't scale," said in front of the whole team

**The setting:** In a design review, Arjun, a strong senior developer, says loudly: "Honestly, this design won't scale. We're going to regret it." The room goes quiet. Everyone looks at you, because it's your design.

**The natural reaction (avoid):**
> "It will scale. I've done this many times. Let's move on."

This wins the moment, but Arjun feels dismissed, and the team learns that challenging the architect isn't safe.

**A better response, step by step:**

1. **Pause and stay calm.** Take a breath. Don't defend straight away.
2. **Show interest:**
   > "That's an important concern. What part worries you most?"
3. **Listen and repeat back:**
   > Arjun: "Every request hits the database to check codes. At peak, that's thousands of calls."
   > You: "So your concern is database load at peak, not the overall design. Is that right?"
   > Arjun: "Yes, exactly."
4. **Find the shared goal:**
   > "We both want this to stay fast at peak. Let's check it with numbers rather than opinions."
5. **Agree the next step:**
   > "Arjun, could you and Divya run a quick load test on that path by Thursday? If it's a problem, caching the code list is an easy fix, and I'd value your design for it."

**What happened next (a typical outcome):** the test shows load is fine today but would become a problem at three times the volume. Arjun designs the caching. He becomes one of the design's strongest supporters, because he helped shape it.

**Lesson:** turning a public challenge into a shared investigation protects the person's dignity and improves the design.

### Scenario B: Offshore and onshore teams blaming each other

**The setting:** The onshore team in the US says the offshore team in India "keeps breaking the build overnight". The offshore team says "requirements change after we've gone home". Messages in the team chat are getting sharp.

**Step 1: take it out of the chat.**
> (in the channel) "I can see frustration on both sides. Let's not solve this in chat. I've set up a 30-minute call tomorrow in the overlap hour for leads from both teams."

**Step 2: listen to each side separately first.**
- Onshore lead: "We wake up to failed builds and lose our morning fixing them."
- Offshore lead: "Stories change in the US evening. We build what was agreed, then it's 'wrong' the next day."

**Step 3: name the shared problem, not the people.**
> "Both teams are losing time to the same gap: the handover. Nobody is doing bad work. The process between us is broken."

**Step 4: agree concrete changes together.**
- A **written handover note** at the end of each day, in a fixed template.
- **No story changes after 2 pm US time** without a message to the offshore lead.
- **Build checks run before merging**, so broken builds never reach the main branch.
- A **15-minute overlap call** three times a week.

**Step 5: follow up.**
> Two weeks later: "Build failures went from four a week to one. Thank you, both teams. Let's keep the handover note."

**Lesson:** most "people conflicts" between teams are really **process gaps**. Fix the process and the blame stops.

### Scenario C: A quiet team member who disagrees but won't say so

**The setting:** In planning, Pooja always says "okay" but later her work quietly goes a different way. You suspect she disagrees but avoids conflict.

**What to do:** create a safe space, privately.
> "Pooja, I noticed you built the export differently from what we discussed. I'm not upset. I'm curious. I think you might have had a better reason. Can you walk me through it?"
>
> Pooja: "Honestly, the agreed approach would have broken for large files. I didn't want to argue in the meeting."
>
> "That's a really good catch. Next time, could you message me before the meeting, or just say 'I see a risk'? I'd much rather hear it early. You clearly see things others miss."

**Lesson:** some people avoid open conflict. Give them **private, low-pressure ways** to disagree, and **thank them** when they do.

### Scenario D: You and a peer architect disagree in front of the client

**The setting:** On a client call, another architect from your company suggests a different database than the one you proposed. The client looks confused.

**What to say on the call:**
> "We have two good options here, and we clearly have different views on the trade-offs. Rather than debate it now, let us compare them properly on cost, performance and your team's skills, and bring you one recommendation by Friday."

**After the call, privately with your peer:**
> "I think we confused the client a bit. Let's agree that we align before client calls. Can we compare both options today and agree one recommendation?"

**Lesson:** **disagree in private, align in public.** The client should see one team.

> **Boundary check:** in every scenario, the other person wanted a good outcome. If someone keeps undermining decisions after being heard, it's now a performance conversation ([Difficult conversations](#daily-difficult-conversations)). And "align in public" never means hiding a real risk from the client.

> **Mini-challenge:** replay Scenario A, but the load test shows Arjun was right: the design fails at today's peak. What do you say at the next design review?

<details><summary>Answer</summary>

Credit him in the same room: "Arjun was right, and his caching design fixes it." A public challenge earns public credit, and the team learns that challenging the architect pays off.

</details>

## Check your understanding

1. What are the five steps, in order?

<details><summary>Answer</summary>

Pause, listen (and repeat back), find the shared goal, explore options on facts, decide and confirm in writing.

</details>

2. A teammate wants to log full card numbers "just for this sprint" to debug a fault. Which conflict style?

<details><summary>Answer</summary>

Competing on the requirement (a security line), then collaborating on how to debug safely, for example with masked values.

</details>

3. What goes wrong if the team scores options before agreeing weights?

<details><summary>Answer</summary>

Weights get adjusted until the favourite wins, and the "objective" score becomes an opinion in disguise.

</details>

4. On a client call, a peer architect contradicts your proposal. What do you say there and then?

<details><summary>Answer</summary>

Acknowledge both options, promise one recommendation by a date, and align privately afterwards.

</details>

5. Pooja says "okay" in planning, then builds something different. What's the first move?

<details><summary>Answer</summary>

A private, curious question about her reasons, then a low-pressure way to raise risks early.

</details>

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 1: a personal design dispute settled with criteria and a shared ADR.
- [Real-world case studies](#daily-case-studies-real-world), case 1 (Google's Project Aristotle): psychological safety lets disagreement be healthy.

## Self-check

- Is there a conflict on my team I'm avoiding right now?
- In my last disagreement, did I repeat back the other person's view before answering?
- Do my team members disagree openly, or only in private? What does that tell me?

## Sources

- Thomas–Kilmann Conflict Mode Instrument (Kenneth Thomas and Ralph Kilmann): the five conflict styles.
- Fisher and Ury, *Getting to Yes*: focus on interests, not positions; use objective criteria.
- "Disagree and commit": a leadership principle popularised by Amazon.
