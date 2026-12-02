---
title: Influencing and negotiation
track: Daily
date: 2026-12-01
summary: How to persuade people you don't manage and negotiate fair outcomes on scope, time and budget, using Cialdini's principles of influence and the Harvard negotiation method, with real scenarios.
---

## In short

As an architect, you rarely have formal authority. Developers don't report to you, and clients certainly don't. You get things done through **influence**: being trusted, understanding what others need, and offering options that work for both sides. In negotiation, the goal isn't to "win". It's to reach an agreement **both sides can live with and keep**.

## Key takeaways

- Influence starts with **trust and credibility**, built over time.
- Understand the other person's **interests** (why they want something), not just their **position** (what they say they want).
- Offer **options**, not ultimatums.
- Use **objective criteria** (data, standards, benchmarks) instead of opinions.
- Know your **BATNA** (best alternative to a negotiated agreement) before you negotiate.
- Ethical influence only: never mislead or pressure.

## Part 1: The six principles of influence

Psychologist Robert Cialdini's research identified six principles that make people more likely to say yes (he later added a seventh, **unity**). Use them **honestly**. They're powerful, so misuse destroys trust.

| Principle | What it means | Ethical example at work |
|---|---|---|
| **Reciprocity** | People want to return favours | Help another team unblock their release; they'll be more willing to help you later |
| **Commitment and consistency** | People like to act consistently with what they've said | "Last month we agreed quality comes first. Adding an eval step fits that." |
| **Social proof** | People follow what others like them do | "Two other teams in the practice already use this pattern successfully." |
| **Authority** | People trust genuine expertise | Share relevant experience and evidence: "On a similar project, this cut errors by a quarter." |
| **Liking** | People say yes to people they like | Genuine interest, shared goals, small talk, giving credit |
| **Scarcity** | People value what's limited | "If we decide this week, we can fit it into the current release window." (Only if true!) |
| **Unity** | People favour those they see as "one of us" | "We're one team trying to get this live for your users." |

## Part 2: Influence without authority

Allan Cohen and David Bradford's model, *Influence Without Authority*, describes influence as an **exchange**: understand what the other person values (their "currencies"), and offer something valuable in return.

| Currency | What people value | Example offer |
|---|---|---|
| **Task** | Resources, help, challenge | "I'll review your design before your client review." |
| **Position** | Recognition, visibility | "I'll credit your team in the steering committee update." |
| **Relationship** | Belonging, support | "Let's solve this together." |
| **Personal** | Learning, ownership | "Would you like to own the caching design?" |
| **Inspiration** | Purpose, doing something meaningful | "This will save clinicians hours every week." |

**Example:** you need the platform team to give your project priority access to a new environment.
> "I know your queue is full. If you can get us the environment by next week, I'll write the setup guide so the next three teams can self-serve, which takes load off you."

## Part 3: Principled negotiation (the Harvard method)

From Roger Fisher and William Ury's *Getting to Yes*:

```mermaid
flowchart TB
  P["1 · Separate the people from the problem<br/>Be soft on people, firm on the issue"]
  I["2 · Focus on interests, not positions<br/>Ask why they want it"]
  O["3 · Invent options for mutual gain<br/>Brainstorm before deciding"]
  C["4 · Use objective criteria<br/>Data, standards, benchmarks"]
  B["Know your BATNA<br/>Your best alternative if no deal"]
  P --> I --> O --> C
  B -.- C
```

### Positions vs interests: the key idea

| Position (what they say) | Interest (why) | Possible solutions |
|---|---|---|
| "We need it in 4 weeks." | The CEO is presenting results at a board meeting in 5 weeks | Deliver a demo-ready core in 4 weeks; the rest later |
| "No cloud, ever." | Fear of data breaches and losing control | Private networking, customer-managed keys, data residency |
| "Cut the price by 20%." | Fixed budget for this financial year | Phase the work across two budget years |
| "Add these five features." | Users complain about one daily task | Solve the one daily pain first |

**The question that unlocks it:** "Help me understand what's driving that?"

### BATNA: your walk-away point

Before any negotiation, know: **"What will I do if we don't agree?"** For example: "If the client won't extend the timeline or reduce scope, we escalate to the account director, because quality is non-negotiable." A clear BATNA keeps you calm and stops you agreeing to something harmful.

### Common negotiations for architects

| Negotiation | Good approach |
|---|---|
| **Scope vs time** | "We can do all of it by date X, or this core part by date Y. Which matters more?" |
| **Quality vs speed** | Make the risk visible: "Skipping performance testing saves a week but risks month-end failure." |
| **Resources** | Show impact with data: "Without a second tester, UAT takes three weeks instead of two." |
| **Technical choices with peers** | Agree criteria first, then compare options against them |
| **Budget** | Offer phases, MVPs or reuse rather than discounts on the same scope |

## Real-life scenarios

### Scenario 1: The client wants a fixed date and full scope

**The setting:** The client says: "We need all 20 reports live by 31 March. Non-negotiable." Your team estimates 14 reports are realistic by then.

**Weak:** "Okay, we'll try." (Then fail.) Or: "That's impossible." (Then argue.)

**Strong, using interests and options:**
> You: "I want to help you hit 31 March. Can you help me understand what happens on that date?"
> Client: "The quarterly board meeting is on 2 April. The CFO wants to show the new reports."
> You: "That's really helpful. Which reports will the board actually look at?"
> Client: "Probably the six executive dashboards."
> You: "Then here's an option. We prioritise those six, plus the eight most-used operational reports, all live by 31 March. The remaining six follow by 30 April. The board sees exactly what it needs, and we don't risk quality on all 20."
> Client: "That works."

The agreed option on a timeline. The board's need is met on time, and none of the 20 reports is dropped:

```mermaid
timeline
  title 20 reports, split around the board meeting
  31 March : Six executive dashboards live : Eight most-used operational reports live
  2 April : Quarterly board meeting uses the six dashboards
  30 April : Remaining six reports live
```

**Why it works:** you found the **interest** (the board meeting) behind the **position** (all 20 by March), and invented an option that meets it.

### Scenario 2: Persuading a senior developer to adopt a new standard

**The setting:** Vikram, a respected senior developer, refuses to use the new logging standard: "Our way works fine."

**Using influence principles honestly:**
- **Liking and respect:** "You've built most of the core services. Your opinion carries weight here."
- **Social proof:** "Three teams have adopted it. Their incident investigations dropped from hours to minutes."
- **Commitment:** "At the retro, we all agreed faster incident response was a priority."
- **Ownership (a personal currency):** "Would you review the standard and suggest changes before we finalise it? If it's not good enough for you, it's not good enough."

**Outcome:** Vikram suggests two improvements, which are adopted. He becomes the standard's champion.

### Scenario 3: Negotiating with another vendor

**The setting:** Another vendor controls an API your project needs. They say changes will take three months.

**Approach:**
1. **Interests:** their team is overloaded and has its own client commitments.
2. **Options:** "What if our team writes the change and your team reviews it? You keep control, and it costs you review time instead of build time."
3. **Objective criteria:** "Here's the change: about 200 lines, with full tests."
4. **BATNA (unspoken but clear):** escalate through the client, which neither side wants.

**Outcome:** the change ships in three weeks, with their team reviewing.

## Self-check

- In my last disagreement, did I ask **why** the other person wanted what they wanted?
- Do I know my **BATNA** for my current biggest negotiation?
- Who could I **help** this week, building goodwill before I need it?
- Have I used any influence technique in a way that **wasn't completely honest**? If so, stop.

## Sources

- Robert B. Cialdini, *Influence: The Psychology of Persuasion* (new and expanded edition, 2021); *Pre-Suasion* (2016), which introduced unity.
- Roger Fisher, William Ury and Bruce Patton, *Getting to Yes* (Harvard Negotiation Project).
- Allan R. Cohen and David L. Bradford, *Influence Without Authority*.
- Chris Voss, *Never Split the Difference*: tactical empathy and labelling emotions.
