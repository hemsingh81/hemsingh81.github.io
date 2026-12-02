---
title: Turning ideas into client projects
track: Daily
date: 2026-12-01
summary: How to spot client problems worth solving, pitch an idea in business terms, run a small proof of concept and turn it into a funded project, with the TCW RAG assistant as a worked example.
---

## In short

Clients don't buy technology. They buy **solutions to problems that cost them time, money or risk**. The best opportunities come from listening closely, noticing a repeating pain, and offering a **small, low-risk first step** that proves value. Trust first, sales second.

## Key takeaways

- Clients buy **solutions to problems**, not technology.
- Listen for pain, then **size it** with the client's own numbers.
- Pitch a **small, low-risk first step** with a clear success measure.
- Bring **gatekeepers** (security, compliance) in early.
- Report results **honestly**, including what didn't work.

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

## Step 1: Listen for pain

Signals that an opportunity exists:
- "We do this by hand every week."
- "This always breaks at month-end."
- "Only one person knows how this works."
- "We keep getting the same questions."
- Repeated support tickets, overtime or workarounds.

Useful questions to ask clients:
- "What takes your team the most time that feels like it shouldn't?"
- "If you could fix one thing this quarter, what would it be?"
- "What happens when this goes wrong? Who feels it?"

## Step 2: Size the pain

Put rough numbers on it, and agree them with the client:
- **How often** does it happen?
- **How long** does it take each time?
- **How many people** are involved?
- **What's the risk** if it fails (missed deadline, compliance, reputation)?

Example: "Ten repeat questions a day × 30 minutes of research each = about 5 hours a day of support time."

## Step 3: Shape the idea in business language

| Technology language | Business language |
|---|---|
| "A RAG pipeline with a vector database" | "An assistant that answers repeat questions in seconds, with links to the source" |
| "Dependency-aware DAG orchestration" | "Reports ready before market open, every day, with alerts if anything slips" |
| "Microservices on Azure Functions" | "Approvals move online, so nothing gets lost and leadership sees progress live" |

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

## Step 5: Run the POC well

- Use **real data** (with the client's approval and the right security).
- Show progress **weekly**, even when it's rough.
- Be honest about **limitations**.
- Measure against the **success criteria agreed upfront**.

## Step 6: Convert to a project

- Present results with **before-and-after numbers**.
- Offer a **roadmap** in phases: pilot → wider rollout → reusable platform.
- Show **reuse value**: "The same design can serve other teams."
- Let the client's business owner **champion it internally**: give them the slides and numbers.

## Worked example: TCW's first RAG application

Your CV says you "proposed and delivered TCW Group's first production RAG application and the reusable AI/LLM integration framework… turning recurring, high-cost support work into a funded, reusable platform capability". Told with this framework:

1. **Listen:** the support team kept answering the same recurring issues.
2. **Size:** the answers existed but were scattered, so each repeat question took expensive research time.
3. **Shape:** an assistant that answers from the firm's own emails, runbooks and threads, with sources.
4. **Pitch:** position it as the first use of a reusable approach for AI across the firm.
5. **Deliver:** built with retrieval, grounding, orchestration and evaluation.
6. **Convert:** it became a funded, reusable capability, and the design became the firm's reference pattern.

## Golden rules

- **Earn trust on delivery first.** Ideas from someone who delivers reliably get heard.
- **Make the client the hero.** "Your team identified this pain; we helped solve it."
- **Start small.** A small yes is easier than a big yes.
- **Never oversell.** Under-promise, over-deliver.
- **Follow your company's process** for proposals, pricing and contracts. Bring in account management early.

## Real-life scenarios

### Scenario 1: A passing complaint becomes a proposal

**The setting:** On a regular status call, the client's operations manager says, half-joking: "Monday mornings are my least favourite. My team spends three hours copying numbers from three systems into one spreadsheet for the leadership pack."

**A missed opportunity:**
> "Ha, yes, Mondays are tough. Okay, next item…"

**A strong follow-up (on the call):**
> "That sounds painful. Can I ask two quick questions after this call? How many people do that, and what happens if a number is wrong?"

**Later, a 15-minute chat:**
- 4 people × 3 hours every Monday = **12 hours a week**, about 600 hours a year.
- Errors happen roughly once a month, and twice leadership has seen wrong numbers.
- The data already exists in systems your team already connects to.

**The one-page proposal (sent a week later):**
> **Problem:** The weekly leadership pack takes about 12 person-hours to compile by hand, with occasional errors reaching leadership.
> **Idea:** Automatically pull the numbers from the three systems into one report, refreshed every Monday at 6 am.
> **First step:** a 3-week proof of concept covering the two most-used pages of the pack.
> **Success measure:** the automated pages match the manual ones for three weeks in a row.
> **What we need:** read access to the three systems and 30 minutes a week with your team.

**Why it works:** it uses the **client's own words and numbers**, starts **small**, and has a clear, **measurable** success test.

### Scenario 2: Pitching an AI idea to a cautious client

**The setting:** You see an opportunity for an AI assistant at a financial client. But their compliance team is known for saying no to anything AI.

**A weak pitch:**
> "We should use generative AI to transform your support operations!"

Compliance hears "risk" and stops it.

**A strong approach:**
1. **Go to compliance early**, before the business pitch:
   > "Before we suggest anything, what would an AI tool need to show for you to be comfortable?"
   They answer: no client data leaving the firm's cloud, every answer traceable, and a human always in charge.
2. **Design the proposal around their rules:**
   > "The assistant only uses internal runbooks, never client data. Every answer shows its sources. Support staff decide whether to use the answer. It runs inside your own cloud."
3. **Pitch to the business** with compliance already on board.

The order is the whole trick: compliance hears it first, and the business hears it last:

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

**Lesson:** **bring blockers in early and design around their concerns.** They become co-owners instead of gatekeepers.

### Scenario 3: The proof of concept that only half worked

**The setting:** Your 4-week POC answered 70% of test questions well. The target was 80%.

**A weak response:** hiding the number, or overselling: "It basically works!"

**A strong response:**
> "Here are the honest results. The assistant answered 70% of test questions correctly, against our 80% target. It was excellent on runbook questions (90%) and weak on questions answered only in old email threads (45%), because those emails are messy. Two options: clean and tag the top 200 email threads, which we estimate gets us above 80%, or launch now for runbook questions only, where it's already strong. We recommend launching for runbooks now and improving emails in phase two."

**Why it works:** honesty about results, with **a clear explanation and a practical path**, builds more trust than a perfect-looking demo. Clients fund people they trust.

### Scenario 4: Turning one success into a programme

**The setting:** Your first AI assistant is live and liked. Other departments start asking for "one like that".

**A weak response:** build a new, separate assistant for each team.

**A strong response:**
> "Rather than build five separate assistants, I'd suggest we turn what we built into a shared platform: one standard way to connect documents, test quality and control access. Each new team then takes weeks, not months, and everything follows the same security and quality rules."

This is the idea behind a **reference architecture**: the step that turned TCW's first RAG app into the firm's standard pattern for AI.

**Lesson:** after the first success, **think platform, not project**.

### Scenario 5: When to stay quiet

**The setting:** You spot a problem in a part of the client's system your company doesn't own. Another vendor runs it.

**The right move:** raise it **as a risk, not a sales pitch**, to your own account manager first:
> "I noticed their batch job failures could affect our reports. I'd like to raise it with the client as a risk. Can we agree how to do that without it looking like we're criticising the other vendor or chasing their work?"

**Lesson:** **the client's success comes first.** Being helpful, not pushy, is what earns the next opportunity.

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
