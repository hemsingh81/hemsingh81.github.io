---
title: Coaching and mentoring
track: Daily
date: 2026-12-01
summary: How to help the people around you grow, with the GROW coaching model, situational leadership, delegation and knowledge-sharing sessions. With real examples of junior and senior engineers.
---

One short message lights up your screen. It's from Neha: "It works! And I didn't need you this time." It's one of the nicest messages that an architect can get. After this page, you know when to ask and when to explain, so that you get it more often.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between coaching and mentoring
- Run a coaching talk with the GROW model
- Choose a leading style that fits the person's skill and commitment
- Delegate work in a way that helps someone learn

## In short

Great architects do not only design systems. They also **help people grow** so that those people can design too. **Mentoring** means sharing your experience and advice. **Coaching** means asking questions that help someone find their own answer. Good leaders change between the two for each person and situation.

Thursday, 17:40. Neha sends you a message: "Quick one, how do I set the pipeline variable again?" It is the third time this month. An answer takes twenty seconds, and she will surely ask a fourth time. This page is about the slower answer that stops the next hundred questions.

## Words you need

| Word | Simple meaning |
|---|---|
| Coaching | Helping by asking questions |
| Mentoring | Helping by sharing experience |
| GROW | Goal, Reality, Options, Will |
| Competence | How well someone can do a task |
| Commitment | How keen and confident they are |
| Delegate | Give work and responsibility to someone |
| Outcome | The result you want |
| Debrief | A talk after the event to learn from it |
| Micromanaging | Controlling every small detail |
| Stretch opportunity | A task a bit harder than usual |

## Key takeaways

- **Coach** (ask) when the person has the knowledge but needs to think it through; **mentor** (tell and share) when they lack experience.
- Use **GROW** to organise coaching talks: Goal, Reality, Options, Will.
- Change your style to match the person's **competence and confidence** (situational leadership).
- **Delegate results, not only tasks**, and do it step by step.
- **Teach in public, correct in private.** Let the whole team see the learning.

## Coaching vs mentoring

| | Coaching | Mentoring |
|---|---|---|
| **Main tool** | Questions | Experience and advice |
| **Who has the answer?** | The person being coached | Often the mentor |
| **Focus** | A specific goal or problem | Long-term career and growth |
| **Example** | "What options do you see for the caching problem?" | "When I faced this at a previous client, here's what I learned…" |

**In plain English:** mentoring gives your experience to someone. Coaching leaves the thinking to them.

**An everyday comparison:** a mentor is a friend who has run the marathon and tells you where the hills are. A coach runs next to you and asks "What pace can you hold?" until you find out. But at work you often change between the two in one talk.

```mermaid
flowchart TB
  Q{"Have they met this<br/>kind of problem before?"}
  Q -->|"No"| T["Tell or show first<br/>then coach the next one"]
  Q -->|"Yes"| U{"Is it urgent or<br/>high-risk right now?"}
  U -->|"Yes"| D["Decide together now<br/>debrief afterwards"]
  U -->|"No"| A["Ask: coach them<br/>to their own answer"]
```

> **Limit:** coaching expects that the person already knows something that helps. If they have never seen the problem, your questions feel like a test. In a live incident, nobody wants GROW. Give the instruction, and coach in the debrief (the talk after).

> **Mini-challenge:** coach or mentor? (a) Amit asks how to structure his first ADR. (b) Arjun asks whether to take a tech lead role now or wait for an architect role.

<details><summary>Answer</summary>

(a) Mentor first: show a good ADR, then coach his second draft. (b) Coach: only he knows what he values.

</details>

## The GROW model

The **GROW model** is the most used structure for coaching. Sir John Whitmore made it popular in *Coaching for Performance*.

```mermaid
flowchart TB
  G["G · Goal<br/>What do you want to achieve?"]
  R["R · Reality<br/>Where are you now? What's getting in the way?"]
  O["O · Options<br/>What could you do?"]
  W["W · Will / Way forward<br/>What will you do, and when?"]
  G --> R --> O --> W
```

**An everyday comparison:** a car's map system needs a destination, your position now and the possible routes. Then you drive. But the car knows where you are. In coaching, the Reality step is where people often find that they are not where they thought.

> **Limit:** GROW is a guide, not a script. If Reality shows that the goal was wrong, go back to Goal. For example, somebody wants to make better slides. Then they find out that the client never opens them.

### Questions for each stage

| Stage | Useful questions |
|---|---|
| **Goal** | "What would a good outcome look like?" "What do you want from this conversation?" |
| **Reality** | "What's happening now?" "What have you tried?" "What's stopping you?" |
| **Options** | "What could you do?" "What else?" "What would you do if you had no constraints?" "What would someone you admire do?" |
| **Will** | "Which option will you choose?" "What's the first step?" "When will you do it?" "How can I support you?" |

### A full GROW conversation

**The situation:** Karan, a mid-level developer, finds it hard to present designs in client meetings.

> **Goal**
> You: "What would you like to get better at?"
> Karan: "Presenting designs without getting nervous and losing the client."
>
> **Reality**
> You: "What happens now when you present?"
> Karan: "I start explaining the details, the client asks a question I didn't expect, and I lose track."
> You: "What have you tried?"
> Karan: "Preparing more slides."
>
> **Options**
> You: "What could you do differently?"
> Karan: "Maybe start with the main point? Practise the questions they might ask?"
> You: "What else?"
> Karan: "I could present to the team first."
>
> **Will**
> You: "Which will you try for Thursday's review?"
> Karan: "I'll open with the recommendation in one sentence, and do a 10-minute dry run with you on Wednesday."
> You: "Great. Book the slot."

**Why it works:** Karan made his own plan, so it feels like his. You only asked questions.

**Special cases:**

- **They go straight to Options** ("I'll just do more slides"). Go back: "Before we pick, what happens now?" If you skip Reality, you solve the wrong problem.
- **Will without a date is only a wish.** Karan's plan works because it names Wednesday and Thursday.

> **Mini-challenge:** find the mistake. You: "What would you like to get better at?" Karan: "Presenting." You: "Have you thought about opening with the recommendation?"

<details><summary>Answer</summary>

You jumped from Goal to your own Option and made it look like a question. First ask about Reality: "What happens now when you present?"

</details>

## Situational leadership: match your style to the person

The **Situational Leadership** model was made by Paul Hersey and Ken Blanchard. The style names below come from Blanchard's later version, called SLII. It says: change your style to match the person's **competence** and **commitment** for one task:

| Person's situation | Style | What you do | Example |
|---|---|---|---|
| New to the task, keen | **Directing** | Clear instructions, close follow-up | A new joiner's first deployment: walk through each step |
| Some skill, losing confidence | **Coaching** | Explain why, ask questions, encourage | A developer stuck on their first design document |
| Skilled, but unsure | **Supporting** | Listen, encourage, decide together | A senior developer leading their first client demo |
| Skilled and confident | **Delegating** | Give them the result to own, and be there if needed | A tech lead owning a full module |

The same person may need **directing** for a new technology and **delegating** for a task they know well.

Here are both on one afternoon:

> Vivek: "You've checked my deployment script twice today. Is something wrong with it?"
>
> You: "No. You know it better than I do. I was just nervous."
>
> Vivek: "Then give me the goal, and you'll see the result on Friday."
>
> You: "Deal. And the new message queue?"
>
> Vivek: "That's new for me. There, please show me every step."

**An everyday comparison:** teaching a teenager to drive. In an empty car park you give every instruction. By month three you sit quietly. On their first motorway (fast road) you talk again. But a senior engineer may dislike being directed, so explain why. For example: "This queue is new for you, and one mistake can lose orders. So today we go step by step."

Blanchard shows the four styles on two lines: how much you direct and how much you support. Here are the table's examples on that chart. Their places are a judgement:

```mermaid
quadrantChart
  title Situational leadership styles
  x-axis Low directive --> High directive
  y-axis Low supportive --> High supportive
  quadrant-1 Coaching
  quadrant-2 Supporting
  quadrant-3 Delegating
  quadrant-4 Directing
  New joiner first deployment: [0.78, 0.25]
  Stuck on first design document: [0.75, 0.8]
  Senior developer first client demo: [0.25, 0.8]
  Tech lead owning a full module: [0.2, 0.2]
```

> **Limit:** the usual mistake is reading the person wrongly. If you direct a skilled engineer too much, it feels like micromanaging. If you direct a new joiner too little, they feel left alone. Use the model as a helpful guide: studies that tested it had mixed results.

## Delegation that grows people

1. **Delegate the result**, not only the steps: "Own the reporting API. The goal is under 2-second responses at month-end."
2. **Agree the limits**: which decisions they make alone, and which they check with you.
3. **Agree check-in times** that match their experience: daily for new tasks, weekly when they are confident.
4. **Do not take the task back** when they find it hard. Ask GROW questions instead. For example, ask "What have you tried?" before you touch the keyboard.
5. **Give the credit publicly** when they succeed.

**A worked example: before and after.** Delegating to Amit:

- **Before:** "Can you add a cache to the reporting endpoint with a five-minute expiry?"
- **After:** "Own the reporting API's month-end speed. Goal: under 2 seconds. You choose the approach; check with me before changing the data contract or adding cost. Check-ins Tuesday and Friday for two weeks."

> **Limit:** "do not take it back" has a limit. If a client deadline is really in danger, step in openly, work together with him and say why. If you take it back quietly, he learns that you do not trust him.

## Mentoring: sharing experience well

- **Tell stories, not rules**: "On a project in Kazakhstan, we learned that…" is easier to remember than "Always do X."
- **Share failures too.** They teach more than successes.
- **Ask about their goals** before giving career advice.
- **Open doors**: introduce mentees (the people you mentor) to others. Invite them to meetings they would normally miss. For example, Neha listens to one client call and writes the notes.
- **Meet regularly**, for example 30 minutes every two weeks, with the mentee setting the agenda.

> **Limit:** stories quickly become long "when I was young" speeches. Tell one story per meeting, then ask what they learn from it.

### Reviewing work that you would do differently

When you give a task to someone, you also give them some freedom in the how. In a review, the question isn't "is this my design?" It's "does this work, and is it safe to run and change?"

A friend cooks your recipe and cuts the onions another way. You only speak up if the food will be raw or someone can't eat it.

Sort each difference before you comment:

| Kind of difference | What you do |
|---|---|
| Wrong result | Say so clearly, with a case that fails |
| Risk: security, data, speed, hard to change | Explain the risk, and let them repair it |
| Your taste | Leave it, or share it as an idea they may ignore |

For example, for illustration: a junior builds a report with a long query, and you would use three small steps. Test it with a large month. If it's correct and fast enough, keep it. If it times out, show the test and ask how they'd fix it.

Don't rewrite it yourself at night. The person learns that their work doesn't count, and you now own the code. If time is very short, fix it together and say why.

Next time, move the talk earlier. Agree at the start what must be true, such as the size of data it must handle. Then look at a rough version after a day, when a change is still cheap.

The mistake people make is to praise the work and then quietly replace it.

### When a junior stays stuck and says nothing

Long silent struggle usually isn't laziness. The person may fear looking weak, or may have met a short answer once. If you only say "just ask", little changes, because the cost of asking still feels high.

Think of a new driver who is lost. With a passenger who sighs at questions, they drive on in the wrong direction.

Change the conditions, not the person:

1. Thank them for telling you. Don't ask "why didn't you ask?" in a sharp voice.
2. Ask what made asking hard. Listen, also if the answer is about you.
3. Agree a time box, for example 45 minutes alone, then ask. The number is for illustration.
4. Give a small form for the question: the goal, what I tried, where I'm stuck.
5. Open a daily slot or a chat channel where questions are expected.
6. Ask your own questions there, so that seniors are seen not knowing things.

The time box matters because it moves the decision. Asking is no longer a sign of weakness; it's the agreed next step.

Don't answer every question at once with the solution. First ask what they think, or they'll stop trying.

The mistake people make is to fix the single problem and feel done. The next one will hide in the same way.


## Knowledge sharing across teams

| Format | Good for | Tip |
|---|---|---|
| **Lunch-and-learn (30 min)** | Sharing a technique or lesson | One topic, one demo, 10 minutes of questions |
| **Design review open to all** | Teaching architecture thinking | Explain *why*, not only *what* |
| **Written guide or ADR** | Lasting reference | Short, with examples |
| **Pair programming / pair design** | Learning skills by doing | Let the less experienced person "drive" (type) |
| **LinkedIn post** | Sharing lessons publicly | One lesson, one story, no client confidential details |

Many people think that they have nothing to share:

> Karan: "I can't teach anybody. I only fixed a slow query."
>
> You: "How long did you look for the reason?"
>
> Karan: "Two days. It was one missing index."
>
> You: "Then ten minutes from you can save the next person two days. Shall we say Thursday, at lunch?"

> **Limit:** people forget a talk in a few weeks unless something written remains. Add a short guide to every lunch-and-learn.

## Interviewing: choosing who joins your team

Sooner or later, you sit on the other side of the table. You interview a candidate (a person who wants the job). Your answer shapes the team for years. A good interview collects evidence. A poor one collects a feeling.

An everyday example: before you hire a cook, you don't only ask "Do you like cooking?" You ask them to make a dish, and everybody gets the same dish.

Prepare it like a small test:

1. **Choose three or four skills** that the job really needs. "Smart" is not a skill. "Explains a design trade-off" is.
2. **Write one question for each**, and write down what a weak, good and strong answer sounds like.
3. **Ask every candidate the same main questions.** Follow-up questions can differ.
4. **Ask about real past work**: "Tell me about a time when your design was wrong." Then ask: "What did *you* do?"
5. **Take notes on words and actions**, not on your opinion.
6. **Score alone before you talk** with the other interviewers. Otherwise the first voice decides.

This table shows a small scorecard for one skill.

| Skill: explains a trade-off | What you hear |
|---|---|
| Weak | "We used it because it's the best." |
| Good | Names two options and why one won |
| Strong | Also says what the choice cost, and when they would choose differently |

Arjun asks a candidate why they chose a queue. The candidate says: "It's more reliable." Arjun asks: "What got harder because of it?" A strong candidate names the delay and the duplicate messages. That answer is evidence.

Use the same structure for internal moves too. For a short coffee chat, don't make it a test. And know the rules: ask your HR or legal team which questions you must not ask. Questions about family, health, age or religion are often not allowed.

The mistake people make is to like a candidate who is similar to them. Same school, same hobby, same way of speaking. Also, leave time for the candidate's questions, and tell them what happens next. A rejected person still talks about your team.

## Real-life scenarios

### Scenario 1: The junior developer who keeps asking the same question

**The situation:** Neha asks you how to set up the pipeline for the third time this month.

**Weak:** answer again (she'll ask a fourth time), or sigh and say "I've told you this."

**Strong (coaching, then a lasting fix):**
> "Let's work it out together. Where would you look first?" *(She finds the config file.)* "What do you think this setting does?" *(She works it out.)* "Exactly. Could you write a one-page guide on this for the next new joiner? You understand it now better than anyone who learned it years ago."

**Why it works:** she learns by doing. **Teaching it** helps her and the team remember.

> **Limit:** if people still ask after the guide exists, the pipeline may be the problem, not Neha. Fix the confusing setting, not the person.

### Scenario 2: A senior developer who wants to become an architect

**The situation:** Arjun, a strong senior developer, asks: "How do I become an architect?"

**A mentoring conversation:**
- **Ask first:** "What draws you to architecture? What do you imagine you'd do differently?"
- **Share experience:** "For me, the biggest shift was from 'How do I build this?' to 'What should we build, and what are the trade-offs?'"
- **Give stretch opportunities:** "Lead the design for the next module. Write the ADRs, and present it at the design review. I'll support you."
- **Open doors:** "Join me on the next client architecture call as an observer."

> 🔗 **More detail:** a fuller mentoring plan to help a senior engineer become an architect is in [Enterprise Architecture · Ch 10 · Mentoring senior engineers into architects](#ea-leading-influence/h-mentoring-senior-engineers-into-architects).

### Scenario 3: Feedback while coaching

**The situation:** Karan presented his design (from the GROW example above). It went better, but he still hurried through the risks.

> "That was a real step up. Opening with the recommendation landed well. The client got it immediately. One thing to try next time: you moved quickly past the risks slide. Pausing there and asking 'Any concerns about these?' would show confidence. How did it feel from your side?"

**Why it works:** exact praise first, then **one** thing to improve, and a question that keeps him thinking.

## Check your understanding

**1. When do you tell rather than ask?**

<details><summary>Answer</summary>

When they've never met the problem, or in a live incident. Coach the next one, or in the debrief.

</details>

**2. A skilled engineer is new to Kubernetes. Which style?**

<details><summary>Answer</summary>

Directing for that task, and say why. Still delegate the things they know well.

</details>

**3. Neha asks the same question after writing the guide. What do you check?**

<details><summary>Answer</summary>

If the tool itself is confusing. Fix the system before the person.

</details>

**4. What does "delegate the outcome" mean?**

<details><summary>Answer</summary>

Give the goal and the limits, not the steps.

</details>

**5. In coaching, who usually has the answer?**

<details><summary>Answer</summary>

The person being coached. In mentoring, it's often the mentor.

</details>

## Self-check

- In my last three conversations with team members, did I **ask** more than I **told**?
- Who on my team is ready for a **stretch opportunity** I haven't offered yet?
- When did I last share a **failure** and what I learned from it?
- Have I run or attended a **knowledge-sharing session** this month?

## Sources

- Sir John Whitmore, *Coaching for Performance*: the GROW model.
- Paul Hersey and Kenneth Blanchard: Situational Leadership; Ken Blanchard and co-authors, *Leadership and the One Minute Manager* (SLII).
- Michael Bungay Stanier, *The Coaching Habit*: seven essential coaching questions, including "And what else?"
- Liz Wiseman, *Multipliers*: leaders who make their teams smarter.
