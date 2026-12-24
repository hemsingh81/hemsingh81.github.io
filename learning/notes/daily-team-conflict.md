---
title: Handling team conflict
track: Daily
date: 2026-12-01
summary: A calm, step-by-step way to handle disagreements in a team, the five conflict styles and when to use each, and eight real conflict examples with what to say.
---

Anjali is a good developer. Arjun is a good developer. Together, they've just written the worst thread of the year. After this page, you can stop a thread like that, hear both sides, and end with a decision that both of them support.

## Learning objectives

After reading this page, you'll be able to:

- Handle a disagreement in five steps
- Choose one of the five conflict styles for the situation
- Use phrases that keep the talk about the problem
- Avoid mistakes that make a conflict grow

## In short

Conflict (disagreement) in a team is normal and often useful: it means people care. As a leader, your job is to keep it about **the problem, not the people**. Help everyone feel heard, and reach a clear decision. You can handle most conflicts in five steps: **pause, listen, find the shared goal, agree options, confirm the decision.**

Tuesday, 11:20. A pull request thread (a code review chat) has 34 comments. Anjali: "it's four times faster, read the benchmark." Arjun, in capital letters: "NOBODY ELSE CAN MAINTAIN THIS." Your next message decides if this becomes a design talk or a long fight.

## Words you need

| Word | Simple meaning |
|---|---|
| Criteria | The points you use to compare options |
| Assertive | Saying clearly what you want |
| Cooperative | Willing to help the other side |
| Collaborate | Work together on one solution |
| Compromise | Each side gives up something |
| Accommodate | Let the other person have their way |
| Good faith | Honest intentions |
| Mediate | Help two sides agree |
| Handover | Passing work to another person or team |
| Peer | Someone at your level |

## Key takeaways

- Keep conflict about **the problem, not the people**.
- Five steps: pause, listen, find the shared goal, explore options, decide and confirm.
- Choose the right conflict style for the situation (Thomas–Kilmann).
- Agree **criteria first**, then let them decide.
- Disagree in private, align (show one shared view) in public.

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

1. **Pause.** If people are very upset, say: "This is important. Let's take it offline and talk properly at 3 pm."
2. **Listen.** Let each person explain without stopping them. Then repeat back: "So your concern is… Did I get that right?" People become calmer when they feel understood.
3. **Find the shared goal.** "We both want the release to be stable and on time." The two people stop being enemies and become partners.
4. **Explore options.** Ask: "What options do we have?" Compare them with facts: risk, time, cost, quality. For example, don't say "it's slow", say "the page needs nine seconds".
5. **Decide and confirm.** Write down the decision, who owns each action and the date. Check again later.

**In plain English:** the steps slow the conflict until the facts are as clear as the feelings. You end with a written decision, so it does not come back next week.

**An everyday comparison:** a nurse in a hospital emergency room does not start stitches while someone is shouting. They calm the room and hear what happened. Then they write the decision for the next shift. But the nurse decides alone. You often cannot. So step 5 may be "we take two options to the product owner", and that is fine.

#### A worked example: the 34-comment pull request

| Step | What you say or do |
|---|---|
| 1. Pause | In the thread: "You both have a point. Let's talk at 3 pm, 20 minutes." |
| 2. Listen | Separately. Anjali: "Pricing is checkout's slowest call." Arjun: "If it breaks at 2 a.m., only Anjali can fix it." |
| 3. Shared goal | "We both want pricing fast **and** fixable by whoever is on call." |
| 4. Options | Clever version plus tests; simple loop with a cache one level up; simple now, optimise later if needed. |
| 5. Decide | "Anjali's version, with tests Arjun reviews. Done Friday; review in a month." |

Nobody "won". Anjali keeps her faster code. Arjun gets what he really wanted: code that others can support.

> **Limit:** the method expects honest intentions. Bullying, harassment or unfair treatment is not a disagreement to mediate. Write down what you saw and use your HR process. Also, a ten-minute argument about a name just needs a decision.

**Special cases:**

- **Live incident.** There is no time to wait until 3 pm. Decide now ("we roll back"), and do steps 2 to 4 in the review after the incident.
- **You are one of the two sides.** You cannot be neutral. Repeat their view before you give yours, or ask a colleague at your level to lead the talk.

> **Mini-challenge:** people start speaking loudly about an estimate in planning. You say: "Let's hear both options, then vote." What did you miss?

<details><summary>Answer</summary>

Steps 2 and 3. Nobody has been heard, and there is no shared goal. So the losing side remembers the vote, not the reasons.

</details>

## The five conflict styles (Thomas–Kilmann)

The Thomas–Kilmann model describes five ways people handle conflict. No way is always right. Good leaders choose the style that fits.

| Style | What it means | Use it when |
|---|---|---|
| **Collaborating** | Work together for a solution that meets everyone's needs | The issue is important and there's time to discuss |
| **Compromising** | Each side gives up something | Time is short and a "good enough" answer works |
| **Competing** | Stand firm on your position | Safety, security, compliance or an urgent decision |
| **Accommodating** | Let the other side have their way | The issue matters more to them than to you |
| **Avoiding** | Delay or leave it | People are too upset, or the problem is very small |

The model puts the styles on two lines. One is how hard you push for what you want (assertiveness). The other is how much you help the other side get what they want (cooperativeness). Compromising is in the middle:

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

**In plain English:** ask how much it matters to you and to them, and how much time there is. The answers tell you which style to use.

> Neha: "So which style is the best one?"
>
> You: "How much time do we have, and how much does it matter?"
>
> Neha: "It's the colour of one button, and we release in an hour."
>
> You: "Then let them have their colour."

**An everyday comparison:** a cricket captain moves the players in the field. Many catchers behind the batter are good for a new ball. They are wrong when the score is 280 for 2 with ten overs left. But colleagues also notice your habit. If you always accommodate, they learn to push you. For example, after your fifth "as you like", nobody asks you any more.

#### One disagreement, five ways

A product owner wants a "quick" admin screen this sprint. Your team wants a permissions check first.

| Style | What you'd say | Backfires if… |
|---|---|---|
| Collaborating | "Let's find a version that's quick **and** safe." | It's a five-minute choice |
| Compromising | "Read-only now; editing next sprint, behind the check." | You gave up the safety half |
| Competing | "No permissions check is a security hole. Not negotiable." | You use it on matters of taste |
| Accommodating | "Your call. It's internal and low risk." | You do it every time and resent it |
| Avoiding | "Let's park this until Thursday's security review." | Thursday never comes |

> **Limit:** the model describes behaviour, not personality. It never tells you who is right. If you push hard for a wrong answer, it is still wrong. Use it to see your own habit, not to label colleagues.

**Special cases:**

- **Compromising on safety** is like half a lock. Stand firm on the requirement, then work together on how to meet it.
- **Power differences.** Pushing hard against your manager or a client rarely works. Use data and options, as in example 7.

> **Mini-challenge:** ten minutes before the sprint review, a teammate argues strongly for tabs instead of spaces in code. You do not really care. Which style?

<details><summary>Answer</summary>

Accommodating: it matters more to them. Even better, let a code formatter (a tool) decide it forever.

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

> **Limit:** a phrase that you do not mean is worse than no phrase. A "help me understand" said with a sigh, means "explain why you're wrong". And "disagree and commit" used to stop a debate early just means "do as I say".

## Eight conflict examples and how to handle them

### 1. Two developers disagree on the technical design

**Situation:** one person wants microservices. The other wants to keep a single application.
**What to do:** bring both to a short design meeting. First agree the criteria for the decision: team size, how often you release, cost and complexity. Then score each option. Record the decision and reasons in an Architecture Decision Record (ADR).
**Say:** "You both have good points. Let's agree what matters most for this project, then let the criteria decide, not opinions."

**The scoring might look like this** (illustrative, scores 1 to 5):

| Criterion | Weight | Microservices | Single application |
|---|---|---|---|
| Fits a team of six | 3 | 2 | 5 |
| Scale one hot path alone | 2 | 5 | 3 |
| Running cost and complexity | 3 | 2 | 4 |
| **Weighted total** | | **22** | **33** |

Agree the weights (how important each point is) **before** anyone gives scores. If not, people change them until their favourite wins.

### 2. A senior developer resists code review comments

**Situation:** they feel that reviews slow them down, and they take comments personally.
**What to do:** talk privately. Focus on shared standards, not on criticising the person. Agree a team checklist, so reviews feel fair and predictable.
**Say:** "Your code quality is strong. Reviews are about consistency across the team, not about you. Can you help me shape the checklist?"

### 3. A team member misses deadlines and others are frustrated

**Situation:** the team does this person's work for them, and tension is growing.
**What to do:** speak to the person privately first. Ask before you guess: there may be a personal or workload problem. Agree a clear plan. Tell the team you are handling it, without sharing private details.
**Say (privately):** "I've noticed the last two tasks slipped. Is something getting in the way? How can I help?"
**To the team:** "I'm on it; bring concerns to me, not the channel." Played out in full in [Difficult conversations · Scenario 4](#daily-difficult-conversations/h-scenario-4-the-developer-who-keeps-missing-deadlines).

### 4. Offshore and onshore teams blame each other

**Situation:** when work passes between time zones, things are lost and must be done again. Each side blames the other.
**What to do:** fix the handover as a process, not as a person problem: a written handover template, a short shared call and one shared task board. Celebrate shared successes.
**Say:** "This is a process gap, not a people gap. Let's fix the handover so nobody has to guess."

### 5. Developers versus testers on a bug's priority

**Situation:** testing says a bug stops the release. Development says it is small.
**What to do:** talk about the effect on the business. Ask the product owner: "How many users does this affect, and how badly?" Decide by the effect, not by who argues hardest.
**Say:** "Let's ask: what happens to the user if we release with this?"
**For example:** a small screen layout problem with another way to do the task goes out as a known issue. A bug that could charge a customer twice stops the release.

### 6. Two people clash on a personal level

**Situation:** comments in meetings are becoming unkind, and others feel uncomfortable.
**What to do:** meet each person privately. Describe what they did (not their character) and say clearly what you expect. If it continues, bring them together with a clear plan for the talk.
**Say:** "In yesterday's meeting, the comment about the design being 'lazy' landed badly with the team. I need everyone to challenge ideas, not people."
That is [SBI](#daily-feedback/h-the-sbi-method): name the words that were said, not the person's attitude.

### 7. You disagree with your manager's decision

**Situation:** you believe a deadline is not realistic.
**What to do:** disagree privately, with data, and offer options. If the decision stays the same, support it fully.
**Say:** "I want us to hit this date. Based on the estimates, we can deliver scope A by then, or the full scope two weeks later. Which matters more?"
Longer version: [Difficult conversations · Scenario 3](#daily-difficult-conversations/h-scenario-3-pushing-back-on-your-own-manager-s-estimate).

### 8. A team member resists using AI tools

**Situation:** they worry that AI code is poor or that AI will replace them.
**What to do:** accept the worry. It is partly right. Set rules for reviewing AI code. Show how AI does the boring work, so people can do the interesting work.
**Say:** "You're right that AI code needs review. That's why every AI-assisted change goes through the same review as any other code. Try it on test scaffolding for a week and tell me what you think."

> **Limit:** these are first steps, not full scripts. If the private talk in example 3 shows a health or family problem, it needs support and HR. It is not a team conflict.

> **Mini-challenge:** testers and developers have argued about bug priority for three releases in a row. Each time you ask the product owner, and the argument stops. What is the real fix?

<details><summary>Answer</summary>

Agree a rule for severity (how serious a bug is) once. Payment problems, data loss or security problems stop a release. Small visual problems with another way to do the task go out as known issues. Fix the process, as in example 4.

</details>

## What to avoid

- Taking sides before hearing both people.
- Discussing a conflict in a group chat or email. Talk instead.
- Blaming in public. **Praise in public, correct in private.**
- Waiting too long. A conflict that is not solved grows. For example, on Monday two people don't talk. By Friday, their teams don't talk either.

The first point is harder than it looks, because the first story always sounds true:

> Karan: "Did you see what Vivek wrote in the channel? It's clear who's wrong!"
>
> You: "After one side, it's always clear. I haven't heard Vivek yet."
>
> Karan: "And if I'm right?"
>
> You: "Then you'll still be right after I've called Vivek."

> **Limit:** "talk, don't type" does not mean "leave no record". Confirm the decision in two written lines afterwards. Also, some people dislike public praise, so ask.

## Full scenarios, played out

The examples above are short. These three show the full talk. You can see how the five steps sound in a real conversation.

### Scenario A: "Your design won't scale," said in front of the whole team

**The situation:** in a design review, Arjun, a strong senior developer, says loudly: "Honestly, this design won't scale. We're going to regret it." The room goes quiet. Everyone looks at you, because it is your design.

**The natural reaction (avoid):**
> "It will scale. I've done this many times. Let's move on."

This wins for one moment, but Arjun feels ignored. The team learns that it is not safe to question the architect.

**A better response, step by step:**

1. **Pause and stay calm.** Take a breath. Do not defend yourself immediately.
2. **Show interest:**
   > "That's an important concern. What part worries you most?"
3. **Listen and repeat back:**
   > Arjun: "Every request hits the database to check codes. At peak, that's thousands of calls."
   > You: "So your concern is database load at peak, not the overall design. Is that right?"
   > Arjun: "Yes, exactly."
4. **Find the shared goal:**
   > "We both want this to stay fast at peak. Let's check it with numbers rather than opinions."
5. **Agree the next step:**
   > "Arjun, could you and Anjali run a quick load test on that path by Thursday? If it's a problem, caching the code list is an easy fix, and I'd value your design for it."

**What happened next (a typical result):** the test shows that load is fine today, but there will be a problem at three times the volume. Arjun designs the caching. He becomes one of the design's strongest supporters, because he helped to make it.

**Lesson:** make a public challenge into a shared investigation. This protects the person's dignity (self-respect) and improves the design.

### Scenario B: Offshore and onshore teams blaming each other

**The situation:** the onshore team in the US says the offshore team in India "keeps breaking the build overnight". The offshore team says "requirements change after we've gone home". Messages in the team chat are becoming unkind.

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

**The situation:** in planning, Pooja always says "okay", but later she quietly does the work in a different way. You think she disagrees but avoids conflict.

**What to do:** talk privately, so she feels safe.
> "Pooja, I noticed you built the export differently from what we discussed. I'm not upset. I'm curious. I think you might have had a better reason. Can you walk me through it?"
>
> Pooja: "Honestly, the agreed approach would have broken for large files. I didn't want to argue in the meeting."
>
> "That's a really good catch. Next time, could you message me before the meeting, or just say 'I see a risk'? I'd much rather hear it early. You clearly see things others miss."

**Lesson:** some people avoid open conflict. Give them **private, low-pressure ways** to disagree, and **thank them** when they do.

### Scenario D: You and a peer architect disagree in front of the client

**The situation:** on a client call, another architect from your company suggests a different database from the one you proposed. The client looks confused.

**What to say on the call:**
> "We have two good options here, and we clearly have different views on the trade-offs. Rather than debate it now, let us compare them properly on cost, performance and your team's skills, and bring you one recommendation by Friday."

**After the call, privately with your peer:**
> "I think we confused the client a bit. Let's agree that we align before client calls. Can we compare both options today and agree one recommendation?"

**Lesson:** **disagree in private, align in public.** The client should see one team.

> **Limit:** in every example, the other person wanted a good result. If someone keeps working against decisions after you have heard them, it is now a performance problem ([Difficult conversations](#daily-difficult-conversations)). Also, "align in public" never means hiding a real risk from the client.

> **Mini-challenge:** think about Scenario A again, but now the load test shows that Arjun was right: the design fails at today's peak. What do you say at the next design review?

<details><summary>Answer</summary>

Praise him in front of the same people: "Arjun was right, and his caching design fixes it." A public challenge deserves public thanks. The team learns that questioning the architect helps.

</details>

## Check your understanding

1. What are the five steps, in order?

<details><summary>Answer</summary>

Pause, listen (and repeat back), find the shared goal, compare options with facts, decide and confirm in writing.

</details>

2. A teammate wants to log full card numbers "just for this sprint" to debug a fault. Which conflict style?

<details><summary>Answer</summary>

First stand firm on the requirement (a security rule). Then work together on a safe way to debug, for example with masked (hidden) values.

</details>

3. What goes wrong if the team scores options before agreeing weights?

<details><summary>Answer</summary>

People change the weights until their favourite wins. Then the "objective" (fair) score is only an opinion.

</details>

4. On a client call, a peer architect contradicts your proposal. What do you say there and then?

<details><summary>Answer</summary>

Accept that both options are good, promise one recommendation by a date, and agree with your colleague privately afterwards.

</details>

5. Pooja says "okay" in planning, then builds something different. What's the first move?

<details><summary>Answer</summary>

Ask a private, friendly question about her reasons. Then give her an easy way to raise risks early.

</details>

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 1: a personal design argument solved with criteria and a shared ADR.
- [Real-world case studies](#daily-case-studies-real-world), case 1 (Google's Project Aristotle): when people feel safe to speak, disagreement is healthy.

## Self-check

- Is there a conflict in my team that I am avoiding now?
- In my last disagreement, did I repeat back the other person's view before answering?
- Do my team members disagree openly, or only in private? What does that tell me?

## Sources

- Thomas–Kilmann Conflict Mode Instrument (Kenneth Thomas and Ralph Kilmann): the five conflict styles.
- Fisher and Ury, *Getting to Yes*: focus on interests, not positions; use objective criteria.
- "Disagree and commit": a leadership rule that Amazon made popular.
