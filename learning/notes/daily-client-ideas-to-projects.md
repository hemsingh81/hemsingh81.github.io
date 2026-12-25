---
title: Turning ideas into client projects
track: Daily
date: 2026-12-01
summary: How to find client problems worth solving, present an idea in business words, run a small proof of concept and turn it into a paid project. TCW's RAG assistant is the worked example.
---

"My team has a new hobby," says the client's operations manager while you all wait for the last person on the call. "Copying numbers on Monday mornings." Everyone laughs, and the meeting starts. But it wasn't a joke. After this page, you can hear the problem behind a sentence like this, and turn it into a small test that a client pays for.

## Learning objectives

After reading this page, you'll be able to:

- Find problems that repeat by listening to the client
- Estimate the size of a problem with the client's own numbers
- Explain an idea in business words
- Plan a small proof of concept with a clear success measure
- Turn a good result into a larger project

## In short

Clients do not buy technology. They buy **solutions to problems that cost them time, money or risk**. The best chances come when you listen carefully, notice a problem that repeats, and offer a **small, low-risk first step** that shows its value. Trust first, sales second.

Go back to that call. Everyone laughs and continues. You write the sentence down. Six weeks later it is a paid proof of concept. The steps below are those six weeks.

## Words you need

| Word | Simple meaning |
|---|---|
| Pain | A problem that costs time, money or risk |
| Size (the pain) | Estimate how big it is |
| Pitch | Present an idea to get a yes |
| POC | Proof of concept: a small test that the idea works |
| Funded | Money has been approved for it |
| Business case | The reasons why the money is worth spending |
| Gatekeeper | A person who can stop it, such as security |
| Champion | A person who supports it inside the company |
| Success measure | How you know it worked |
| Roadmap | A plan of what comes next |

## Key takeaways

- Clients buy **solutions to problems**, not technology.
- Listen for problems, then **size them** with the client's own numbers.
- Offer a **small, low-risk first step** with a clear success measure.
- Include **gatekeepers** (security, compliance) early.
- Report results **honestly**, also what did not work.

## The path from idea to project

```mermaid
flowchart TB
  L["1 · Listen and observe<br/>Where does the client lose time, money or sleep?"]
  Q["2 · Size the pain<br/>How often? How costly? Who feels it?"]
  I["3 · Shape the idea<br/>A simple solution in business words"]
  P["4 · Pitch a small first step<br/>Short proof of concept, clear success measure"]
  POC["5 · Run the POC<br/>Show real results on real data"]
  C["6 · Convert<br/>Business case, roadmap, funded project"]
  L --> Q --> I --> P --> POC --> C
```

**In plain English:** notice a problem and show that it is worth fixing. Then offer the smallest test that shows your fix works. Each step earns the next one.

Rohan, a junior developer, likes step 5 best. "I've already built it! It took me one weekend."

"Nice," you say. "Who has the problem?"

"Everybody?"

That answer means that steps 1 and 2 are still open. The next day Rohan asks the support desk, and comes back with one name and one number. Now the weekend was worth it.

**An everyday comparison:** a good family doctor asks where it hurts, how often and since when. Then they do one cheap test before anyone plans an operation. But the patient asked for help. A client usually has not, so first you need permission to look.

> **Limit:** this path needs someone who owns the problem and has money. If nobody does, even a perfect pitch goes nowhere. Keep the numbers and raise it when they plan next year's budget.

> **Mini-challenge:** in your second week with a new client, before you have delivered anything, you want to send a proposal for a problem that you noticed. What is the risk?

<details><summary>Answer</summary>

From a new person, it looks like selling, and you have not sized the problem with their numbers. First deliver well, then ask the sizing questions.

</details>

## Step 1: Listen for pain

Signs that there is a chance:
- "We do this by hand every week."
- "This always breaks at month-end."
- "Only one person knows how this works."
- "We keep getting the same questions."
- The same support tickets again and again, extra hours, or ways to get around a problem.

Useful questions to ask clients:
- "What takes your team the most time that feels like it shouldn't?"
- "If you could fix one thing this quarter, what would it be?"
- "What happens when this goes wrong? Who feels it?"

**Special cases:**

- **The complaint is about a person** ("Finance is always late"). That is office politics. Ask what the delay costs, and leave the person out.
- **The loudest problem is not the biggest.** One angry executive (senior manager) can hide a quiet daily cost. Size both.

For example, the client says: "Finance is always late." You ask: "What can't you do while you wait?" The answer: "We can't close the month." Now you have a problem that you can size, and nobody has to feel attacked.

### When the client asks for a technology by name

A client may start with the answer: "We need a data platform" or "We need an app." Behind it is a problem that they haven't said yet. If you say yes, you build a guess. If you say no, you lose the talk.

It's like a person who asks a chemist for a strong medicine. A good chemist first asks where it hurts.

Take the request seriously, and walk backwards from it:

1. Ask: "Suppose you have it next year. What is different on a normal Monday?"
2. Ask which number should move, and who cares about that number.
3. Watch the people who do the work. Managers know the goal, but users know the steps.
4. Pick one small use with clear value, few users and data that you can reach.
5. Agree how you'll measure success, and write down today's value before you build.
6. Write what is **not** included, so the large word doesn't grow back.

The result fits on one page. The example below is for illustration.

| Line | Example |
|---|---|
| Problem | Support staff search for answers for too long |
| First use | Answers from the product manuals only |
| Measure | Minutes to find an answer: now and after |
| Not included | Customer data, other languages, automatic replies |

You don't need all of this when the client already brings a clear problem and a measure.

The mistake people make is to spend weeks on the large platform design. Nothing gets used, and nobody can say if it worked.


## Step 2: Size the pain

Put rough numbers on it, and agree them with the client:
- **How often** does it happen?
- **How long** does it take each time?
- **How many people** are involved?
- **What's the risk** if it fails (missed deadline, compliance, reputation)?

Example: "Ten repeat questions a day × 30 minutes of research each = about 5 hours a day of support time."

**A worked example: size with a range.** The support lead says "loads of repeat questions". You ask how many a day ("eight to twelve") and how long each takes ("twenty minutes to an hour"). Low end: 8 × 20 minutes, about 2.7 hours a day. High end: 12 × 60 minutes, 12 hours. You say "between 3 and 12 hours a day" and ask which end feels right. They say: "Nearer the low end, but it's our two seniors." The second half is the real cost (numbers illustrative).

> **Limit:** saved hours are not saved money unless the client can use them for something else. If the free time is simply lost, talk about risk or speed. Do not give a cost number that the finance team will attack.

## Step 3: Shape the idea in business language

| Technology language | Business language |
|---|---|
| "A RAG pipeline with a vector database" | "An assistant that answers repeat questions in seconds, with links to the source" |
| "Dependency-aware DAG orchestration" | "Reports ready before market open, every day, with alerts if anything slips" |
| "Microservices on Azure Functions" | "Approvals move online, so nothing gets lost and leadership sees progress live" |

**In plain English:** say what changes for the people with the problem, in their words. The technology is the *how*. The business sentence is the *what* and *why*.

> **Limit:** business language must not be unclear. Never put a number that you have not measured into the business sentence. A safer phrase is "much faster, measured in week one".

## Step 4: Pitch a small first step

A one-page proposal works best:

1. **The problem** (in their words, with the numbers from Step 2).
2. **The idea** (one paragraph, no jargon).
3. **A small proof of concept (POC):** 2 to 6 weeks, limited scope.
4. **How we'll measure success:** one or two clear measures.
5. **What we need from you:** data access, a business owner, a short weekly check-in.
6. **What happens next** if it works.

**Pitch script:**
> "I noticed your team answers many of the same support questions each week, and the answers are spread across emails and runbooks. I'd like to propose a four-week proof of concept: an assistant that answers those questions from your own documents, with sources. If it answers most test questions correctly, we can discuss a full rollout. If it doesn't, you've learned that cheaply."

> **Limit:** "start small" expects that the client can buy small things. In some companies, a three-week POC takes as long to approve as a six-month project. First ask your account manager how this client buys.

## Step 5: Run the POC well

- Use **real data** (with the client's permission and the right security).
- Show progress **every week**, even when it is rough.
- Be honest about **limits**.
- Measure against the **success criteria agreed at the start**.

**A worked example: the Friday update** (numbers illustrative):

> **Week 2 of 4.** 31 of 40 test questions good (78%). **Weak spot:** answers that live only in old emails. **Next:** the other 80 questions. **Need:** 30 minutes with a senior engineer to check 10 answers.

> **Limit:** if security does not allow real production data, a cleaned or made-up test set is fine. But say this next to the result, because clean data makes results look better.

> 🔗 **More detail:** how to make a fair test set for a POC: [LLMOps · Ch 2 · What makes a set "golden"](#llmops-golden-datasets/h-what-makes-a-set-golden).

**Special cases:**

- **The success measure is wrong.** For example, users care that it is never wrong about payments, not about 80% in total. Change it openly, in writing, with the owner. Never change it after you see the results.
- **People start to use the POC for real work.** It has no support or monitoring. Say what must happen first.

The last one often sounds like praise: "I used it for three real customers today!" Say thank you. Then say the important sentence: "Nobody watches it at night yet. Please check every answer yourself until we do."

## Step 6: Convert to a project

- Present results with **before-and-after numbers**.
- Offer a **roadmap** in phases: pilot → wider rollout → reusable platform.
- Show **reuse value**: "The same design can serve other teams."
- Help the client's business owner to **champion it** (support it inside their company): give them the slides and numbers. For example, they meet their boss for five minutes, and you aren't in the room. Can they say it without you? "We lose 12 hours every Monday. We tested a fix for three weeks, and it works."

> **Limit:** good results do not pay for themselves. If they arrive after budget planning ends, give your champion a small request for this year and the plan for next year.

## Worked example: TCW's first RAG application

Your CV says you "proposed and delivered TCW Group's first production RAG application and the reusable AI/LLM integration framework… turning recurring, high-cost support work into a funded, reusable platform capability". Told with this framework:

1. **Listen:** the support team kept answering the same problems.
2. **Size:** the answers existed but were spread out, so each repeat question needed long, costly research.
3. **Shape:** an assistant that answers from the firm's own emails, runbooks and threads, with sources.
4. **Pitch:** present it as the first use of an approach that the whole firm can reuse for AI.
5. **Deliver:** built with retrieval, grounding, orchestration and evaluation.
6. **Convert:** it became a paid, reusable capability, and the design became the firm's standard pattern.

> **Limit:** this uses only what the CV says. If an interviewer asks for numbers, give only numbers that you can defend.

## Golden rules

- **First earn trust by delivering.** People listen to ideas from someone who delivers well.
- **Make the client the hero.** "Your team identified this pain; we helped solve it."
- **Start small.** A small yes is easier than a big yes.
- **Never promise too much.** Promise less, deliver more.
- **Follow your company's process** for proposals, prices and contracts. Involve account management early.

## Real-life scenarios

### Scenario 1: A passing complaint becomes a proposal

**The situation:** on a regular status call, the client's operations manager says, half joking: "Monday mornings are my least favourite. My team spends three hours copying numbers from three systems into one spreadsheet for the leadership pack." (The pack is a set of reports for senior managers.)

**A missed opportunity:**
> "Ha, yes, Mondays are tough. Okay, next item…"

**A strong follow-up (on the call):**
> "That sounds painful. Can I ask two quick questions after this call? How many people do that, and what happens if a number is wrong?"

**Later, a 15-minute chat:**
- 4 people × 3 hours every Monday = **12 hours a week**, about 600 hours a year.
- Errors happen roughly once a month, and twice leadership has seen wrong numbers.
- The data is already in systems that your team connects to.

**The one-page proposal (sent a week later):**
> **Problem:** The weekly leadership pack takes about 12 person-hours to compile by hand, with occasional errors reaching leadership.
> **Idea:** Automatically pull the numbers from the three systems into one report, refreshed every Monday at 6 am.
> **First step:** a 3-week proof of concept covering the two most-used pages of the pack.
> **Success measure:** the automated pages match the manual ones for three weeks in a row.
> **What we need:** read access to the three systems and 30 minutes a week with your team.

**Why it works:** it uses the **client's own words and numbers**, starts **small** and has a clear success test that you can **measure**.

### Scenario 2: Pitching an AI idea to a cautious client

**The situation:** you see a chance for an AI assistant at a financial client. But their compliance team (rules team) is known for saying no to anything with AI.

**A weak pitch:**
> "We should use generative AI to transform your support operations!"

The compliance team hears "risk" and stops it.

**A strong approach:**
1. **Go to compliance early**, before the business pitch:
   > "Before we suggest anything, what would an AI tool need to show for you to be comfortable?"
   They answer: no client data leaving the firm's cloud, every answer traceable, and a human always in charge.
2. **Design the proposal around their rules:**
   > "The assistant only uses internal runbooks, never client data. Every answer shows its sources. Support staff decide whether to use the answer. It runs inside your own cloud."
3. **Pitch to the business** with compliance already on board.

The order is the key: the compliance team hears it first, and the business hears it last:

```mermaid
sequenceDiagram
  participant Y as You
  participant C as Compliance team
  participant B as Business
  Y->>C: What would an AI tool need to show for you to be comfortable?
  C-->>Y: No client data leaves the firm's cloud
  C-->>Y: Every answer traceable, a human always in charge
  Y->>Y: Design the proposal around those rules
  Y->>C: Internal runbooks only, sources shown, staff decide, runs in your cloud
  C-->>Y: On board
  Y->>B: Pitch the assistant with compliance already on board
```

**Lesson:** **include the people who can block you early, and design around their worries.** Then they help to own it instead of guarding the door.

> **Limit:** if compliance honestly says "nothing this year", accept it and stop. If you go around them, you lose their trust for next year.

### Scenario 3: The proof of concept that only half worked

**The situation:** your 4-week POC answered 70% of test questions well. The target was 80%.

**A weak response:** hiding the number, or saying too much: "It basically works!"

**A strong response:**
> "Here are the honest results. The assistant answered 70% of test questions correctly, against our 80% target. It was excellent on runbook questions (90%) and weak on questions answered only in old email threads (45%), because those emails are messy. Two options: clean and tag the top 200 email threads, which we estimate gets us above 80%, or launch now for runbook questions only, where it's already strong. We recommend launching for runbooks now and improving emails in phase two."

**Why it works:** honest results, with **a clear reason and a practical next step**, build more trust than a demo that looks perfect. Clients pay people they trust.

> **Mini-challenge:** the sponsor asks you to tell leadership that the result is "about 80%". What do you say?

<details><summary>Answer</summary>

Say no kindly and offer a true and strong message: "Let's lead with 90% on runbooks, which is what we're launching." If you call 70 "about 80", people find out later, and it hurts the sponsor more than you.

</details>

### Scenario 4: Turning one success into a programme

**The situation:** your first AI assistant is live and people like it. Other departments start to ask for "one like that".

**A weak response:** build a new, separate assistant for each team.

**A strong response:**
> "Rather than build five separate assistants, I'd suggest we turn what we built into a shared platform: one standard way to connect documents, test quality and control access. Each new team then takes weeks, not months, and everything follows the same security and quality rules."

This is the idea of a **reference architecture** (a standard design to reuse). This step made TCW's first RAG app the firm's standard pattern for AI.

**Lesson:** after the first success, **think platform, not project**.

> **Limit:** a platform is worth it when two or three teams really need it. If you build it before the second team asks, you are guessing.

### Scenario 5: When to stay quiet

**The situation:** you see a problem in a part of the client's system that your company does not own. Another vendor (supplier) runs it.

**The right move:** raise it **as a risk, not a sales pitch**, to your own account manager first:
> "I noticed their batch job failures could affect our reports. I'd like to raise it with the client as a risk. Can we agree how to do that without it looking like we're criticising the other vendor or chasing their work?"

**Lesson:** **the client's success comes first.** Being helpful, not pushy, earns the next chance.

## Check your understanding

**1. What four things do you ask to size a pain?**

<details><summary>Answer</summary>

How often, how long each time, how many people, and the risk if it fails. Then agree the number with the client.

</details>

**2. Your POC hit 70% against 80%. Failure?**

<details><summary>Answer</summary>

Report the honest number, where it was strong and weak, and give two practical options.

</details>

**3. What happens if the business hears an AI pitch before compliance does?**

<details><summary>Answer</summary>

The compliance team hears it from someone else, sees a risk and stops it.

</details>

**4. You spot a failing job in another vendor's system. First move?**

<details><summary>Answer</summary>

Tell your own account manager and agree how to raise it with the client as a risk, not a pitch.

</details>

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 2: from a sceptical client to a funded AI pilot and phase two.
- [Real-world case studies](#daily-case-studies-real-world), case 6 (Amazon "working backwards"): start from the customer benefit.

## Self-check

- What repeated pain have I heard from a client this month?
- Can I put a rough number on it (hours, cost, risk)?
- Who could block the idea, and have I spoken to them first?

## Sources

- Neil Rackham, *SPIN Selling*: ask about Situation, Problem, Implication and Need-payoff before proposing.
- David Maister, Charles Green and Robert Galford, *The Trusted Advisor*: trust is built through credibility, reliability, intimacy and low self-orientation.
