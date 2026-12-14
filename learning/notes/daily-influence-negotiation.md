---
title: Influencing and negotiation
track: Daily
date: 2026-12-01
summary: How to persuade people you don't manage and negotiate fair outcomes on scope, time and budget, using Cialdini's principles of influence and the Harvard negotiation method, with real scenarios.
---

## In short

As an architect, you rarely have formal authority. Developers don't report to you, and clients certainly don't. You get things done through **influence**: being trusted, understanding what others need, and offering options that work for both sides. In negotiation, the goal isn't to "win". It's to reach an agreement **both sides can live with and keep**.

Tuesday, 16:05. The client's programme director leans back: "All 20 reports by 31 March. Non-negotiable." Nobody in the room reports to you, and your team's estimate says 14. The next five minutes decide whether you leave with a plan or with a promise you can't keep.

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

**In plain English:** people rarely decide on facts alone. They also ask "Do others do this? Do I trust this person?" These principles name those shortcuts.

**The everyday analogy:** a busy street-food stall. The queue is social proof, the free sample is reciprocity, and "last ten portions" is scarcity. Where the analogy breaks: a stall caught faking its queue loses one sale; an architect caught faking urgency loses trust for years.

> **Boundary check:** these principles shift the moment of decision, not the facts. If your proposal is wrong, they help you sell a mistake.

**Edge cases and exceptions:**

- **Authority with experts.** Titles don't move people who know more than you. Bring evidence they can check instead.
- **Social proof from the wrong crowd.** "A famous streaming company does it" fails when your scale is a hundredth of theirs. Pick peers who look like the listener.

> **Mini-challenge:** you tell a client "we must sign the licence renewal by Friday", knowing renewal is open all year. Which principle is that, and what does it cost?

<details><summary>Answer</summary>

Scarcity, used dishonestly. When the client learns the truth, every future deadline you give gets discounted, including the real ones.

</details>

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

**The everyday analogy:** you can't pay in Tokyo with rupees. Find out which currency the other person spends, then pay in that. Where the analogy breaks: favours aren't cash, and keeping a visible ledger ("you owe me") spends the relationship currency in one go.

> **Boundary check:** only offer what you control. Promising credit in a steering committee you don't attend, or a reviewer you can't free up, turns an exchange into a broken promise.

> **Mini-challenge:** the platform lead is tired of being called "the blocker" in every programme meeting. Which currency matters most to them?

<details><summary>Answer</summary>

Position. "I'll say in Thursday's steering update that your team unblocked us" may beat any help you offer.

</details>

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

**In plain English:** argue about the problem, not each other. Find out why each side wants what it wants, look for answers that serve both, and settle disagreements with facts both sides accept.

**The everyday analogy:** two people quarrel over one orange and cut it in half. One wanted the juice, the other the peel for a cake. Asking "why?" would have given each the whole of what they needed. Where the analogy breaks: at work, interests often really clash, as with a fixed budget. Then criteria and your BATNA carry the weight.

### Positions vs interests: the key idea

| Position (what they say) | Interest (why) | Possible solutions |
|---|---|---|
| "We need it in 4 weeks." | The CEO is presenting results at a board meeting in 5 weeks | Deliver a demo-ready core in 4 weeks; the rest later |
| "No cloud, ever." | Fear of data breaches and losing control | Private networking, customer-managed keys, data residency |
| "Cut the price by 20%." | Fixed budget for this financial year | Phase the work across two budget years |
| "Add these five features." | Users complain about one daily task | Solve the one daily pain first |

**The question that unlocks it:** "Help me understand what's driving that?"

> **Boundary check:** sometimes the position *is* the interest. If the date is fixed by a regulation that takes effect on 1 April, negotiate scope, not the date.

When the interest is personal and unspoken, such as fear of looking bad to their boss, name it gently: "It sounds like you're worried about how this lands with the board." Chris Voss calls this labelling.

### BATNA: your walk-away point

Before any negotiation, know: **"What will I do if we don't agree?"** For example: "If the client won't extend the timeline or reduce scope, we escalate to the account director, because quality is non-negotiable." A clear BATNA keeps you calm and stops you agreeing to something harmful.

**A worked example:** before talking to the vendor in Scenario 3, you list your options if they say no. Escalate through the client (slow, and it strains everyone), or build a thin adapter on your side in about four weeks (illustrative). The adapter is your real BATNA: any offer worse than that isn't worth taking, so their three months doesn't panic you.

> **Boundary check:** a BATNA you'd never use is a bluff, and bluffs get called. In a long relationship, walking away has costs beyond this deal, so count them.

> **Mini-challenge:** the client asks for 20% off. You know no other vendor understands their system, so their BATNA is weak. Do you hold firm and say so?

<details><summary>Answer</summary>

Hold firm on value, but don't wave their weakness at them: you'd win the deal and lose the relationship. Offer phasing across budget years instead.

</details>

### Common negotiations for architects

| Negotiation | Good approach |
|---|---|
| **Scope vs time** | "We can do all of it by date X, or this core part by date Y. Which matters more?" |
| **Quality vs speed** | Make the risk visible: "Skipping performance testing saves a week but risks month-end failure." |
| **Resources** | Show impact with data: "Without a second tester, UAT takes three weeks instead of two." |
| **Technical choices with peers** | Agree criteria first, then compare options against them |
| **Budget** | Offer phases, MVPs or reuse rather than discounts on the same scope |

**Edge cases and exceptions:**

- **Anchoring.** The first concrete number tends to set the range. If you have a sound estimate, say it first; if they anchor first, return to your criteria ("Here's how we sized it") rather than splitting the difference.
- **Discounts on the same scope** teach the client that your first price was padding. Change the scope or the phasing instead.

> 🔗 **Deep dive:** framing a negotiation as a set of options for an executive is covered in [Enterprise Architecture · Ch 9 · Writing and presenting for executives — The decision ask: three options, always](#ea-exec-communication/h-the-decision-ask-three-options-always).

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

> **Boundary check:** influence can fail. If the standard is mandatory (security or audit), don't keep persuading forever: take it through the team's agreed decision process, as in [Enterprise Architecture · Ch 3 · ADRs and RFC culture — Who decides: the advice process, DACI and RAPID](#ea-adr-rfc/h-who-decides-the-advice-process-daci-and-rapid).

### Scenario 3: Negotiating with another vendor

**The setting:** Another vendor controls an API your project needs. They say changes will take three months.

**Approach:**
1. **Interests:** their team is overloaded and has its own client commitments.
2. **Options:** "What if our team writes the change and your team reviews it? You keep control, and it costs you review time instead of build time."
3. **Objective criteria:** "Here's the change: about 200 lines, with full tests."
4. **BATNA (unspoken but clear):** escalate through the client, which neither side wants.

**Outcome:** the change ships in three weeks, with their team reviewing.

## Check your understanding

1. "We need it in four weeks" is a position. What's your next question?

<details><summary>Answer</summary>

"Help me understand what's driving that date?" The answer is the interest you can design around.

</details>

2. What's the difference between a BATNA and a bottom line?

<details><summary>Answer</summary>

A bottom line is a number you won't cross. A BATNA is what you'll actually do without a deal, so it shows which offers beat walking away.

</details>

3. A respected peer rejects your design. Social proof or ownership: which would you try first?

<details><summary>Answer</summary>

Usually ownership. Experts resist "everyone else does it" but adopt what they helped shape.

</details>

4. The client wants 20% off the same scope. What do you offer instead?

<details><summary>Answer</summary>

Phases, a smaller first release or reuse. The scope moves, not the price of the same work.

</details>

5. When is "scarcity" ethical?

<details><summary>Answer</summary>

Only when it's true, such as a real release window, and you'd say the same thing if it cost you the deal.

</details>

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
