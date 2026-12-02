---
title: Giving and receiving feedback
track: Daily
date: 2026-12-01
summary: The SBI method for clear, fair feedback, how to balance kindness and honesty, and how to receive criticism without getting defensive, with examples.
---

## In short

Good feedback is **specific, timely, about behaviour (not personality), and given because you care**. Use the **SBI** method: describe the **Situation**, the **Behaviour** you saw, and its **Impact**. When you receive feedback, **listen, thank, clarify and reflect**. Don't defend straight away.

## Key takeaways

- Use **SBI**: Situation, Behaviour, Impact, then ask their view.
- Care personally **and** challenge directly (Radical Candor).
- Praise in public, correct in private, and praise much more than you correct.
- When receiving feedback: **listen, thank, clarify, reflect**.
- Ask for feedback with **specific** questions.

## The SBI method

**SBI = Situation, Behaviour, Impact.** It comes from the Center for Creative Leadership.

```mermaid
flowchart TB
  S["Situation<br/>When and where"]
  B["Behaviour<br/>What the person actually did or said"]
  I["Impact<br/>The effect it had"]
  Q["Then ask<br/>How do you see it? What could we do next time?"]
  S --> B --> I --> Q
```

### Positive feedback example

> "**In yesterday's client demo**, **you explained the data flow using the client's own report names**. **The client understood it immediately and approved the design in the meeting.** That was excellent. Please keep doing that."

### Improvement feedback example

> "**In this morning's stand-up**, **you spent about ten minutes on a technical detail that only affected two people.** **Others had to drop off before their updates.** Could we take deep dives into a separate call next time?"

## Be kind and honest at the same time: Radical Candor

Kim Scott's *Radical Candor* describes good feedback as **caring personally while challenging directly**.

| | Low challenge | High challenge |
|---|---|---|
| **High care** | Ruinous empathy: being "nice" but unhelpful | **Radical candor: kind and clear** |
| **Low care** | Manipulative insincerity | Obnoxious aggression: harsh, hurtful |

Aim for the top-right: honest because you want the person to succeed.

## Tips for giving feedback

- **Give it soon**: within a day or two, while it's fresh.
- **Praise in public, correct in private.**
- **Be specific.** "Great job" is nice; "Your error handling made this easy to support" is useful.
- **Give much more praise than criticism.** People who feel valued are open to improving.
- **One point at a time.** Don't save up a list.
- **Ask, don't only tell**: "How do you see it?"
- **Agree a next step** and follow up.

## Receiving feedback

It's natural to feel defensive. Use this four-step response:

1. **Listen** fully. Don't interrupt.
2. **Thank** them: "Thanks for telling me. That's useful."
3. **Clarify**: "Can you give me an example, so I understand?"
4. **Reflect and act**: "Let me think about it. I'll try X next week."

Even if you disagree, take a day before responding. Look for the part that's true.

The four steps as a flow, including the pause when you don't agree yet:

```mermaid
flowchart TB
  fb["Feedback arrives<br/>and you feel defensive"]
  listen["1 · Listen fully<br/>no interrupting"]
  thank["2 · Thank them"]
  clar["3 · Clarify<br/>ask for an example"]
  q{"Do you agree?"}
  wait["Take a day before responding<br/>look for the part that is true"]
  act(["4 · Reflect and act<br/>name what you will try next"])
  fb --> listen --> thank --> clar --> q
  q -->|"yes"| act
  q -->|"not yet"| wait
  wait --> act
```

**Example:**
> Manager: "Your updates to the client are very detailed, but they sometimes miss the main point."
> You: "Thank you, that's helpful. Could you point me to one recent example? … I see it. I'll start each update with the main point and a one-line summary."

## Asking for feedback

Ask specific questions, not "Any feedback?":
- "What's one thing I could do to make our design reviews more useful?"
- "In the client meeting, was my explanation clear? What would you change?"
- "What should I keep doing, start doing, and stop doing?"

## Feedback for a whole team: the retrospective

At the end of each sprint, ask:
- What went well?
- What didn't go well?
- What will we try differently next sprint?

Keep it **blame-free**: focus on the process, not people.

## Real-life scenarios

### Scenario 1: Feedback to a talented developer whose code is hard to read

**The setting:** Divya writes clever, fast code, but others struggle to understand and maintain it. Two developers have complained to you.

**A weak approach:**
> "People are saying your code is too complicated."

Vague, second-hand, and it feels like an attack.

**A strong approach (SBI + a question):**
> "Divya, I want to give you some feedback on last week's pull request for the pricing module. **(Situation)** The logic was packed into one 200-line function with short variable names. **(Behaviour)** When Ravi had to fix a bug in it on Friday, it took him most of the day to understand it. **(Impact)** Your solutions are genuinely smart, and I want others to be able to build on them. How do you see it?"
>
> Divya: "I was rushing. I know it's dense."
>
> "That's fair. Could you split it into smaller functions with clear names next time? And would you run a short session showing the team how the pricing logic works? You understand it best."

**Why it works:** specific, about **behaviour and impact**, not personality. It ends with **respect and a next step**.

### Scenario 2: Praise that actually motivates

**Weak praise:**
> "Great job, everyone!"

**Strong, specific praise (in the team channel):**
> "Shout-out to Anita: during last night's data load failure, her retry logic and clear error messages meant support identified the cause in five minutes instead of an hour. That's exactly the kind of work that makes our system trustworthy. Thank you."

**Why it works:** it names **what she did** and **why it mattered**, so she and everyone else know what good looks like.

### Scenario 3: Receiving harsh feedback from a client

**The setting:** After a demo, the client's head of operations says: "Frankly, this is not what we asked for. The screens are confusing."

**The defensive reaction (avoid):**
> "We built exactly what was in the requirements document."

Even if it's true, it starts an argument.

**A strong reaction:**
> "Thank you for being direct. That's what demos are for. Can you show me where it felt confusing? I'd like to understand it through your team's eyes." *(Listen, take notes.)* "So the main problem is that your team thinks in terms of customer accounts, and we've organised the screens by product. That's a really useful insight. Let me come back on Thursday with a revised layout. Could one of your team leads give us 30 minutes to check it?"

**Why it works:** you **thank, clarify, reflect and act**. The client feels heard, and you get the real requirement.

### Scenario 4: Feedback to your own manager

**The setting:** Your manager often promises clients dates before asking the team. It creates stress.

**How to raise it (privately, with care):**
> "Can I share an observation? I know you're trying to keep clients happy. In the last two client calls, dates were committed before we'd estimated: the export feature and the API upgrade. The team then worked late to meet them. Could we agree that you check with me before committing a date? I'll always get you an answer within a day."

**Why it works:** it **assumes good intent**, uses **specific examples** and **offers a solution** that helps your manager too.

### Scenario 5: Asking for feedback after a presentation

**A weak ask:**
> "How did it go?" (Usual answer: "Fine.")

**A strong ask:**
> "I'm working on being clearer with senior stakeholders. In today's presentation, what's one thing I should do differently next time?"
>
> Colleague: "You spent the first ten minutes on background. The CIO only got to your recommendation at the end."
>
> "That's really useful. Next time I'll start with the recommendation. Thank you."

**Why it works:** a **specific question** gets a **specific, useful answer**.

## Related case studies

- [Real-world case studies](#daily-case-studies-real-world), case 7 (Pixar's Braintrust): candid feedback about the work, with the owner deciding.
- [Real-world case studies](#daily-case-studies-real-world), case 1 (Google's Project Aristotle): feedback works where people feel safe.

## Self-check

- When did I last give **specific** praise?
- Is there feedback I've been avoiding giving? What's stopping me?
- When did I last **ask** for feedback, with a specific question?
- How did I react the last time I received criticism?

## Sources

- Center for Creative Leadership: Situation–Behavior–Impact (SBI) feedback model.
- Kim Scott, *Radical Candor*.
- Douglas Stone and Sheila Heen, *Thanks for the Feedback*.
