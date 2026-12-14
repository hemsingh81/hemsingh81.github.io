---
title: Giving and receiving feedback
track: Daily
date: 2026-12-01
summary: The SBI method for clear, fair feedback, how to balance kindness and honesty, and how to receive criticism without getting defensive, with examples.
---

## In short

Good feedback is **specific, timely, about behaviour (not personality), and given because you care**. Use the **SBI** method: describe the **Situation**, the **Behaviour** you saw, and its **Impact**. When you receive feedback, **listen, thank, clarify and reflect**. Don't defend straight away.

Thursday, 17:40. A pull request has sat in review for three days, and you've typed and deleted "Can we talk about your code?" twice. What you send next decides whether tomorrow's chat is about the code or about blame.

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

**In plain English:** SBI sticks to what a camera could have recorded, plus what it caused. With no guesses about motives, there's no character to defend.

**The everyday analogy:** an umpire doesn't say "you're a cheat". They say "your bat landed short of the crease, so that's one short." Nobody argues with the replay. Where the analogy breaks: an umpire's call is final; SBI ends with a question, because you may have missed something.

### Positive feedback example

> "**In yesterday's client demo**, **you explained the data flow using the client's own report names**. **The client understood it immediately and approved the design in the meeting.** That was excellent. Please keep doing that."

### Improvement feedback example

> "**In this morning's stand-up**, **you spent about ten minutes on a technical detail that only affected two people.** **Others had to drop off before their updates.** Could we take deep dives into a separate call next time?"

#### Turning judgements into behaviour

Most feedback goes wrong in the **B**. The test: could a video camera have recorded it?

| Judgement (invites a fight) | Behaviour (invites a discussion) |
|---|---|
| "You're careless." | "Two of the last three releases went out without the migration script." |
| "You were rude to the client." | "You said 'that's not our problem' twice when the client raised the login bug." |

> **Boundary check:** SBI fixes a moment, not a pattern. By the third SBI on the same behaviour, you need [Difficult conversations](#daily-difficult-conversations). And it's only as fair as your facts: second-hand reports need checking first.

**Edge cases and exceptions:**

- **You don't know the impact.** Don't invent one: "I'm not sure it caused a problem, but I noticed it."
- **It's in writing.** Chat readers fill missing tone with the worst reading. Say it by voice; confirm the next step in writing.

> **Mini-challenge:** spot the problem. "In yesterday's review, you were dismissive of the junior's idea, which hurt team morale."

<details><summary>Answer</summary>

"Dismissive" and "hurt morale" are judgements. Try: "you said 'that won't work' before she'd finished. She didn't speak again that meeting."

</details>

## Be kind and honest at the same time: Radical Candor

Kim Scott's *Radical Candor* describes good feedback as **caring personally while challenging directly**.

| | Low challenge | High challenge |
|---|---|---|
| **High care** | Ruinous empathy: being "nice" but unhelpful | **Radical candor: kind and clear** |
| **Low care** | Manipulative insincerity | Obnoxious aggression: harsh, hurtful |

Aim for the top-right: honest because you want the person to succeed.

A teammate's client demo was full of jargon. Four responses:

| Quadrant | What gets said |
|---|---|
| Ruinous empathy | "Great demo!" Nothing changes. |
| Obnoxious aggression | "Nobody understood a word of that." |
| Manipulative insincerity | "Great demo!" to their face, "what a mess" behind their back. |
| **Radical candor** | "The client asked 'what's an SLO?' twice, then went quiet. Shall we strip the jargon out together before Friday?" |

> **Boundary check:** care is shown over weeks, not claimed in one sentence. Without trust, "I'm just being candid" sounds like a licence to be harsh.

> **Mini-challenge:** a colleague points out what's wrong with people's work in the team channel, "so everyone learns". Which quadrant?

<details><summary>Answer</summary>

Obnoxious aggression: challenge with no visible care, in public. One-to-one, with a question, it could be candour.

</details>

## Tips for giving feedback

- **Give it soon**: within a day or two, while it's fresh.
- **Praise in public, correct in private.**
- **Be specific.** "Great job" is nice; "Your error handling made this easy to support" is useful.
- **Give much more praise than criticism.** People who feel valued are open to improving.
- **One point at a time.** Don't save up a list.
- **Ask, don't only tell**: "How do you see it?"
- **Agree a next step** and follow up.

**Before and after:** three issues saved for the quarterly review bring three arguments. The day after the first slip, "The login estimate was two days and it took five. What did we miss?" is one fact and one question.

> **Boundary check:** some people hate public praise, so ask first. And fixed praise-to-criticism ratios come from contested research: aim for genuine praise, not a quota.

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

#### Why it stings: the three triggers

Stone and Heen (*Thanks for the Feedback*) name three triggers:

| Trigger | The voice in your head | What to do |
|---|---|---|
| **Truth** | "That's just wrong." | Ask for an example; find the part that's right |
| **Relationship** | "Who are *you* to tell me?" | Deal with the message and the messenger separately |
| **Identity** | "So I'm bad at my job." | Shrink it: one behaviour, not who you are |

> **Boundary check:** these steps are for feedback given in good faith. Personal attacks or harassment aren't feedback: end the conversation calmly and take it to your manager or HR.

> **Mini-challenge:** your manager says "You're not strategic enough." What exactly do you ask?

<details><summary>Answer</summary>

Clarify: "Can you give me a recent example, and what more strategic would have looked like?" A label needs its behaviour.

</details>

## Asking for feedback

Ask specific questions, not "Any feedback?":
- "What's one thing I could do to make our design reviews more useful?"
- "In the client meeting, was my explanation clear? What would you change?"
- "What should I keep doing, start doing, and stop doing?"

**A worked example:** after a design review, ask "From 1 to 10, how useful was today?", then "What would have made it a 10?" The second answer is the feedback.

> **Boundary check:** asking creates a debt: if nothing changes, people stop answering. Juniors rarely criticise seniors face to face, so offer an anonymous route.

## Feedback for a whole team: the retrospective

At the end of each sprint, ask:
- What went well?
- What didn't go well?
- What will we try differently next sprint?

Keep it **blame-free**: focus on the process, not people.

**A worked example (illustrative):** *went well*, the hotfix shipped in 40 minutes; *didn't*, two people edited the same config file and the deploy failed twice; *we'll try*, one named owner per shared config file, checked at the next retro. Not "communicate better": an action needs an owner and a date.

> **Boundary check:** blame-free isn't consequence-free: a repeated individual behaviour belongs in a private one-to-one.

> 🔗 **Deep dive:** blame-free wording for incident reviews: [SRE and KQL cheat sheet — Blameless language, sentence by sentence](#sre-cheatsheet/h-blameless-language-sentence-by-sentence).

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

## Check your understanding

1. Rewrite "You're always late" as behaviour.

<details><summary>Answer</summary>

"You joined the last three stand-ups about ten minutes after they started."

</details>

2. Telling everyone "great work" to keep the peace sits in which Radical Candor quadrant?

<details><summary>Answer</summary>

Ruinous empathy: care without challenge, so nobody learns what to change.

</details>

3. What happens if you save five issues for a quarterly review?

<details><summary>Answer</summary>

They feel ambushed and argue each point. Give it within days, one at a time.

</details>

4. A client says your screens are confusing. Point to the requirements, or ask for an example?

<details><summary>Answer</summary>

Ask for an example. Defending first hides the real requirement.

</details>

5. You asked for feedback and heard nothing. What would you try?

<details><summary>Answer</summary>

A specific question, an anonymous route, and visible action on what you get.

</details>

## Self-check

- When did I last give **specific** praise?
- Is there feedback I've been avoiding giving? What's stopping me?
- When did I last **ask** for feedback, with a specific question?
- How did I react the last time I received criticism?

## Sources

- Center for Creative Leadership: Situation–Behavior–Impact (SBI) feedback model.
- Kim Scott, *Radical Candor*.
- Douglas Stone and Sheila Heen, *Thanks for the Feedback*.
