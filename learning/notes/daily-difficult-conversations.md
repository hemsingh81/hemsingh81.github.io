---
title: Difficult conversations
track: Daily
date: 2026-12-01
summary: Calm, respectful ways to say no, give bad news, push back on unrealistic requests and escalate problems, with ready-to-use scripts for team and client situations.
---

## In short

Difficult conversations go better when you **prepare, stay calm, state facts, show you care about their goal, and offer options**. Bad news gets worse with time, so share it early. "No" is easier to hear when it comes with "here's what we can do".

## Key takeaways

- Prepare: facts, their interests, options.
- Structure: **facts, impact, options, recommendation, next step**.
- Bad news gets worse with time. Share it **early**.
- "No, but here's what we can do" beats a flat no.
- Speak calmly, listen more than you talk, and summarise agreements.

## A simple structure for any difficult message

```mermaid
flowchart TB
  F["1 · Facts<br/>What happened, without blame"]
  I["2 · Impact<br/>What it means for them"]
  O["3 · Options<br/>2 or 3 realistic choices"]
  R["4 · Recommendation<br/>What you suggest and why"]
  N["5 · Next step<br/>Who does what, by when"]
  F --> I --> O --> R --> N
```

## Nonviolent Communication (NVC)

Marshall Rosenberg's NVC gives a simple, non-blaming way to raise a problem:

1. **Observation:** what you saw, without judgement. "The last two releases went out without the test report."
2. **Feeling:** how it affects you. "I'm concerned."
3. **Need:** what matters. "We need confidence that releases are safe."
4. **Request:** a specific ask. "Can we make the test report a required step before release?"

## Scripts for common situations

### Saying no to a client request

> "I understand why this feature matters to you. Adding it this sprint would put the release date at risk. Two options: we add it in the next sprint, or we swap it for something of similar size in this one. Which works better for you?"

The key is **"No, but here's what we can do."**

### Giving bad news about a delay

> "I want to flag this early. The data migration is taking longer than planned because the source data has more quality issues than expected. That puts our go-live about one week late. Options: we go live on time with two reports and add the rest a week later, or we move the full go-live by a week. I recommend the first, so your team can start using it. Can we decide by Thursday?"

### Pushing back on an unrealistic deadline

> "I want to hit this date too. Based on the team's estimates, the full scope needs about six weeks. In four weeks we can safely deliver the core features: A, B and C. Should we prioritise those, or add people, or adjust the date?"

Use **data** (estimates, past velocity), not feelings.

### Escalating a problem to your manager

> "I need your help with a blocker. **Issue:** we've been waiting two weeks for database access from the client's security team. **Impact:** the integration work stops on Friday. **What I've tried:** two emails and a call with their lead. **Ask:** could you raise it with their account director?"

Good escalation is **early, factual and comes with what you've already tried**.

### Talking to an underperforming team member

> "I want to talk about the last few tasks. The API work was due Monday and came in Thursday, and the review found several missing tests. I know you're capable of strong work. Is something getting in the way? Let's agree how I can help and what we'll both do."

### Responding to an angry client

1. **Let them speak.** Don't interrupt or defend straight away.
2. **Acknowledge:** "I understand this is frustrating, especially before your board meeting."
3. **Take ownership** of your part: "We should have flagged this sooner."
4. **Focus on the fix:** "Here's what we'll do by end of day…"
5. **Follow up in writing.**

## Before the conversation: preparation checklist

- What is my **goal** for this conversation?
- What are the **facts**? (Dates, numbers, examples.)
- What does the other person **care about**?
- What **options** can I offer?
- What will I do if they **react strongly**?
- Choose the right **place**: private, and live (call or in person), not email.

## During the conversation

- Speak **slowly and calmly**. Your tone sets theirs.
- **Listen more than you talk.**
- Use **"I"** statements, not "you always…".
- **Summarise** what you agreed before ending.

## Words to avoid

| Avoid | Use instead |
|---|---|
| "You always / you never" | "In the last two releases…" |
| "That's not my fault" | "Here's what happened, and here's what I'll change" |
| "It's impossible" | "Here's what is possible by that date" |
| "As I said before…" | "Let me put it another way" |
| "Calm down" | "I can see this matters a lot" |

## Real-life scenarios, played out

### Scenario 1: The client wants "just one more feature" two days before release

**The setting:** Thursday afternoon. Release is Monday. The client's product owner, Sunita, calls: "Leadership saw the demo and wants an export-to-Excel button. It's small, right? Can you add it before Monday?"

**A weak response (saying yes to avoid conflict):**
> "Sure, we'll try."

The team works the weekend, testing is rushed, and a bug reaches production.

**Another weak response (a flat no):**
> "No, scope is frozen."

Sunita has to go back to leadership empty-handed and feels unsupported.

**A strong response:**
> "I understand why leadership wants it. Export is genuinely useful. Here's my concern: adding anything now means less testing time for the whole release, and that's the bigger risk for you. Two options. One: we release Monday as planned and add export in a small update next Thursday. Two: we add it now and move the release to Wednesday. I'd recommend option one, so you get the release on time and the export within a week. Which would work better for leadership?"
>
> Sunita: "Option one works. Can you send me that in an email so I can forward it?"
>
> "I'll send it in the next 30 minutes."

**Why it works:** you **respect the request**, explain the **risk in her terms**, offer **two real options** and help her **look good to leadership**.

### Scenario 2: Telling the client about a production incident you caused

**The setting:** Last night's release had a bug. The morning reports showed wrong totals for two hours before your team rolled back. Nobody at the client has noticed yet.

**The temptation:** stay quiet and hope nobody notices.

**The right move:** tell them first, quickly and honestly. **Bad news gets worse with time**, especially if the client finds out on their own.

**Call script:**
> "Good morning, Rajesh. I want to tell you about an issue before you hear about it elsewhere. Between 6 and 8 am, the regional totals on the morning report were wrong because of a bug in last night's release. We rolled back at 8, and the numbers are correct now. Anyone who looked at that report before 8 may have seen wrong figures. I'm sorry. Here's what we're doing: we've added a test that would have caught this, and from now on we'll release on Tuesday evenings so we're not rushing before the Monday report. I'll send a short written summary by noon."

**Follow-up email:** what happened, impact, fix, what's changed to stop it happening again. No excuses, no blame on individuals.

The whole morning in order. Note where the call sits: before anyone at the client has noticed:

```mermaid
timeline
  title From bug to disclosure, in time order
  Last night : Release goes out with a bug
  6 to 8 am : Morning report shows wrong regional totals
  8 am : Team rolls back and the numbers are correct again
  Before the client notices : You call Rajesh first : Issue, impact, apology and the fix
  By noon : Short written summary sent
  From now on : A new test that would have caught it : Releases move to Tuesday evenings
```

**Why it works:** the client hears it **from you, early**, with **ownership and a fix**. Clients often trust you more after a well-handled incident.

### Scenario 3: Pushing back on your own manager's estimate

**The setting:** Your delivery manager has told the client the new module will take four weeks. Your team's estimate is seven.

**Private conversation with your manager:**
> "I want to help us meet the four-week commitment, and I'm worried we can't. The team's estimate is seven weeks, mainly because of the integration with the legacy system. Here are three options: deliver the core screens in four weeks and integration in week seven; add two developers, which gets us to about five weeks; or reset expectations with the client now, rather than in week four. Which would you prefer? I'm happy to come to the client conversation with you."

**Why it works:** private, **data-based**, offers **options**, and offers to **share the hard conversation**, not dump it.

### Scenario 4: The developer who keeps missing deadlines

**The setting:** Kiran was reliable for a year, but has missed three deadlines in a row. The team is irritated.

**Private conversation:**
> You: "Kiran, I wanted to check in. The last three tasks slipped, and that's not like you. Is everything okay?"
>
> Kiran: "Honestly, my father has been in hospital. I've been at the hospital most evenings."
>
> You: "I'm really sorry. Thank you for telling me. Let's take the pressure off. I'll move the reporting task to Arjun this sprint, and you focus on the smaller items. Would flexible hours help? And please tell me if you need time off. I'll just tell the team the work was rebalanced. Your private situation stays private."

**Lesson:** **ask before you assume.** Many performance issues have a personal cause. Handling them with care earns deep loyalty.

### Scenario 5: Disagreeing with a senior client stakeholder in a meeting

**The setting:** A client VP insists on a design you believe will cause security problems. Other people in the meeting agree with him, because he's senior.

**What to say:**
> "I can see the appeal: it's faster to build. I do have a concern I'd be failing you not to raise: this approach would store patient identifiers in the logs, which creates a compliance risk. Could I take an hour to compare both approaches on risk and effort, and share it with you tomorrow? If you still prefer your approach after seeing it, we'll document the decision and the risk, and proceed."

**Why it works:** respectful, focused on **his interests** (compliance, avoiding problems), gives him a **dignified way to change his mind**, and records the decision either way.

## Related case studies

- [Real-world case studies](#daily-case-studies-real-world), case 2 (GitLab): delivering bad news openly and quickly.
- [Architect case studies](#daily-case-studies-architect), case 1: telling a sponsor the project was amber, not green.

## Self-check

- Is there bad news I'm holding that someone should hear this week?
- For my next difficult conversation, what are my **two or three options**?
- Have I prepared what I'll do if the other person reacts strongly?

## Sources

- Kerry Patterson and co-authors, *Crucial Conversations*: stay in dialogue when stakes are high and emotions run strong.
- Marshall B. Rosenberg, *Nonviolent Communication*: observation, feeling, need, request.
- Douglas Stone, Bruce Patton and Sheila Heen, *Difficult Conversations* (Harvard Negotiation Project).
