---
title: Influencing and negotiation
track: Daily
date: 2026-12-01
summary: How to persuade people you do not manage and agree fair results on scope, time and budget, with Cialdini's principles of influence and the Harvard negotiation method. With real examples.
---

Two teams want the same test environment on Friday. There's only one, and neither team reports to you. Who gets it? After this page, you know what to ask before you answer, and you can agree on scope, time and budget without any official power.

## Learning objectives

After reading this page, you'll be able to:

- Explain the principles that make people say yes
- Influence others by offering something useful in return
- Tell a person's position apart from their interests
- Prepare for a negotiation with options and a backup plan

## In short

As an architect, you rarely have official power. Developers do not report to you, and clients certainly do not. You get things done through **influence**: people trust you, you understand what they need, and you offer options that work for both sides. In a negotiation, the goal is not to "win". It is to reach an agreement that **both sides can accept and keep**.

Tuesday, 16:05. The client's programme director leans back: "All 20 reports by 31 March. Non-negotiable." Nobody in the room reports to you, and your team's estimate says 14. In the next five minutes, you leave with a plan, or with a promise that you cannot keep.

## Words you need

| Word | Simple meaning |
|---|---|
| Influence | Changing what others think or do |
| Authority | Official power, or real expert knowledge |
| Negotiation | Talking to reach an agreement |
| Position | What someone says they want |
| Interest | Why they want it |
| BATNA | Your best choice if there is no agreement |
| Objective criteria | Fair facts that both sides accept |
| Reciprocity | Returning a favour |
| Scarcity | Something is limited |
| Anchoring | The first number guides all later numbers |

## Key takeaways

- Influence starts with **trust**, built over time.
- Understand the other person's **interests** (why they want something), not just their **position** (what they say they want).
- Offer **options**, not final demands.
- Use **objective criteria** (data, standards, benchmarks) instead of opinions.
- Know your **BATNA** (best alternative to a negotiated agreement) before you negotiate.
- Influence honestly: never mislead or pressure.

## Part 1: The six principles of influence

The psychologist Robert Cialdini found six principles that make people more likely to say yes. He later added a seventh, **unity**. Use them **honestly**. They are powerful, so wrong use destroys trust.

| Principle | What it means | Ethical example at work |
|---|---|---|
| **Reciprocity** | People want to return favours | Help another team remove a problem in their release. Later they will be more willing to help you |
| **Commitment and consistency** | People like their actions to match their words | "Last month we agreed quality comes first. Adding an eval step fits that." |
| **Social proof** | People follow what others like them do | "Two other teams in the practice already use this pattern successfully." |
| **Authority** | People trust genuine expertise | Share relevant experience and evidence: "On a similar project, this cut errors by a quarter." |
| **Liking** | People say yes to people they like | Genuine interest, shared goals, small talk, giving credit |
| **Scarcity** | People value things that are limited | "If we decide this week, we can fit it into the current release window." (Only if true!) |
| **Unity** | People favour those they see as "one of us" | "We're one team trying to get this live for your users." |

**In plain English:** people rarely decide with facts only. They also ask "Do others do this? Do I trust this person?" These principles name those quick ways of deciding.

**An everyday comparison:** a busy street-food stall. The queue is social proof, the free taste is reciprocity, and "last ten portions" is scarcity. But if a stall is caught with a fake queue, it loses one sale. If an architect is caught with fake urgency, they lose trust for years.

> **Limit:** these principles change when someone decides, not the facts. If your proposal is wrong, they help you to sell a mistake.

**Special cases:**

- **Authority with experts.** Job titles do not persuade people who know more than you. Bring proof that they can check.
- **Social proof from the wrong group.** "A famous streaming company does it" fails when your size is a hundred times smaller. Choose examples that are like the listener.

Rohan, a junior developer, learns the last one in a design talk. "The biggest streaming company in the world uses this!"

"And how many users do they have?" asks Amit. "And how many do we have?"

The next day, Rohan is back: "The team next door is our size, and they've used it since May." Now Amit wants to see it.

> **Mini-challenge:** you tell a client "we must sign the licence renewal by Friday", knowing renewal is open all year. Which principle is that, and what does it cost?

<details><summary>Answer</summary>

Scarcity, used dishonestly. When the client learns the truth, every future deadline you give gets discounted, including the real ones.

</details>

## Part 2: Influence without authority

Allan Cohen and David Bradford's model, *Influence Without Authority*, says influence is an **exchange**. Understand what the other person values (their "currencies", like types of money). Then offer something useful in return.

| Currency | What people value | Example offer |
|---|---|---|
| **Task** | Resources, help, challenge | "I'll review your design before your client review." |
| **Position** | Recognition, visibility | "I'll credit your team in the steering committee update." |
| **Relationship** | Belonging, support | "Let's solve this together." |
| **Personal** | Learning, ownership | "Would you like to own the caching design?" |
| **Inspiration** | Purpose, doing something meaningful | "This will save clinicians hours every week." |

**Example:** you need the platform team to give your project priority access to a new environment.
> "I know your queue is full. If you can get us the environment by next week, I'll write the setup guide so the next three teams can self-serve, which takes load off you."

**An everyday comparison:** you cannot pay in Tokyo with rupees. Find out which money the other person uses, then pay with that. But favours are not cash. If you keep a list of favours and say "you owe me", you damage the relationship at once. For example, "I fixed your build last month, so now it's your turn" may work once. "I know your week is full. What would make this easier for you?" works again next month.

> **Limit:** only offer what you control. If you promise praise in a meeting that you do not attend, or a reviewer who is not free, you break a promise.

> **Mini-challenge:** the platform team lead is tired of being called "the blocker" in every programme meeting. Which currency matters most to them?

<details><summary>Answer</summary>

Position. "I'll say in Thursday's steering update that your team unblocked us" may beat any help you offer.

</details>

## Part 3: Principled negotiation (the Harvard method)

This comes from the book *Getting to Yes*, by Roger Fisher and William Ury:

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

**In plain English:** argue about the problem, not about each other. Find out why each side wants what it wants. Look for answers that help both. Solve disagreements with facts that both sides accept.

The first box is the hardest one. Listen to two developers:

> "Your design is too slow."
> "And yours is never finished!"

Now each has a new problem: the other person. The same start, done better:

> "We both want this page to open in two seconds. Shall we measure both designs?"
> "Yes. And if mine is slower, I'll help with yours."

**An everyday comparison:** two people argue over one orange and cut it in half. One wanted the juice. The other wanted the skin for a cake. If they had asked "why?", each could have had all of what they needed. But at work, needs often really conflict, for example with a fixed budget. Then criteria and your BATNA matter most.

And the two teams from the top of this page? Ask each of them what Friday is for. One needs the environment for a client demo at 11. The other one needs it for a long test that can run at night. Same Friday, no fight.

### Positions vs interests: the key idea

| Position (what they say) | Interest (why) | Possible solutions |
|---|---|---|
| "We need it in 4 weeks." | The CEO is presenting results at a board meeting in 5 weeks | Deliver a demo-ready core in 4 weeks; the rest later |
| "No cloud, ever." | Fear of data breaches and losing control | Private networking, customer-managed keys, data residency |
| "Cut the price by 20%." | Fixed budget for this financial year | Phase the work across two budget years |
| "Add these five features." | Users complain about one daily task | Solve the one daily pain first |

**The question that unlocks it:** "Help me understand what's driving that?"

> **Limit:** sometimes the position *is* the interest. If a law starts on 1 April and fixes the date, negotiate the scope, not the date.

Sometimes the real interest is personal and not said, such as fear of looking bad to their manager. Name it gently: "It sounds like you're worried about how this lands with the board." Chris Voss calls this labelling.

### BATNA: your walk-away point

Before any negotiation, know the answer to: **"What will I do if we don't agree?"** For example: "If the client won't extend the timeline or reduce scope, we escalate to the account director, because quality is non-negotiable." A clear BATNA keeps you calm and stops you from agreeing to something harmful.

**A worked example:** before you talk to the vendor in Scenario 3, list your choices if they say no. You can ask the client to push them (slow, and hard for everyone). Or you can build a small adapter (connecting code) on your side in about four weeks (illustrative). The adapter is your real BATNA. Any offer worse than that is not worth taking, so their three months does not scare you.

> **Limit:** a BATNA that you would never use is a bluff (a false threat), and people test bluffs. In a long relationship, leaving has costs beyond this deal, so count them.

> **Mini-challenge:** the client asks for 20% off. You know that no other vendor understands their system, so their BATNA is weak. Do you refuse and tell them this?

<details><summary>Answer</summary>

Stay firm about your value, but do not point at their weakness. You would win the deal and lose the relationship. Offer to split the work across two budget years instead.

</details>

### Common negotiations for architects

| Negotiation | Good approach |
|---|---|
| **Scope vs time** | "We can do all of it by date X, or this core part by date Y. Which matters more?" |
| **Quality vs speed** | Show the risk: "Skipping performance testing saves a week but risks month-end failure." |
| **Resources** | Show impact with data: "Without a second tester, UAT takes three weeks instead of two." |
| **Technical choices with peers** | Agree criteria first, then compare options against them |
| **Budget** | Offer phases, MVPs or reuse rather than discounts on the same scope |

**Special cases:**

- **Anchoring.** The first clear number often sets the range. If your estimate is good, say it first. If they say a number first, go back to your criteria ("Here's how we sized it"). Do not just meet in the middle. For example, you sized the work at nine weeks and the client says "five". If you answer "seven", you can't explain the seven. Show the nine, line by line, and ask what can go.
- **Discounts on the same scope** teach the client that your first price was too high on purpose. Change the scope or the phases instead.

> 🔗 **More detail:** how to show a negotiation as a set of options for a senior leader: [Enterprise Architecture · Ch 10 · Writing and presenting for executives — The decision ask: three options, always](#ea-exec-communication/h-the-decision-ask-three-options-always).

## Real-life scenarios

### Scenario 1: The client wants a fixed date and full scope

**The situation:** the client says: "We need all 20 reports live by 31 March. Non-negotiable." Your team thinks that 14 reports are realistic by then.

**Weak:** "Okay, we'll try." (Then fail.) Or: "That's impossible." (Then argue.)

**Strong, using interests and options:**
> You: "I want to help you hit 31 March. Can you help me understand what happens on that date?"
> Client: "The quarterly board meeting is on 2 April. The CFO wants to show the new reports."
> You: "That's really helpful. Which reports will the board actually look at?"
> Client: "Probably the six executive dashboards."
> You: "Then here's an option. We prioritise those six, plus the eight most-used operational reports, all live by 31 March. The remaining six follow by 30 April. The board sees exactly what it needs, and we don't risk quality on all 20."
> Client: "That works."

This is the agreed option on a timeline. The board gets what it needs on time, and none of the 20 reports is dropped:

```mermaid
timeline
  title 20 reports, split around the board meeting
  31 March : Six executive dashboards live : Eight most-used operational reports live
  2 April : Quarterly board meeting uses the six dashboards
  30 April : Remaining six reports live
```

**Why it works:** you found the **interest** (the board meeting) behind the **position** (all 20 by March), and made an option that meets it.

### Scenario 2: Persuading a senior developer to adopt a new standard

**The situation:** Amit, a respected senior developer, refuses to use the new logging standard: "Our way works fine."

**Using influence principles honestly:**
- **Liking and respect:** "You've built most of the core services. Your opinion carries weight here."
- **Social proof:** "Three teams have adopted it. Their incident investigations dropped from hours to minutes."
- **Commitment:** "At the retro, we all agreed faster incident response was a priority."
- **Ownership (a personal currency):** "Would you review the standard and suggest changes before we finalise it? If it's not good enough for you, it's not good enough."

**Result:** Amit suggests two improvements, and the team accepts them. He becomes a strong supporter of the standard.

> **Limit:** influence can fail. If the standard is required (security or audit), do not keep persuading forever. Use the team's agreed way to decide, as in [Enterprise Architecture · Ch 3 · ADRs and RFC culture — Who decides: the advice process, DACI and RAPID](#ea-adr-rfc/h-who-decides-the-advice-process-daci-and-rapid).

### Scenario 3: Negotiating with another vendor

**The situation:** another vendor controls an API that your project needs. They say changes will take three months.

**Approach:**
1. **Interests:** their team has too much work and has promises to its own clients.
2. **Options:** "What if our team writes the change and your team reviews it? You keep control, and it costs you review time instead of build time."
3. **Objective criteria:** "Here's the change: about 200 lines, with full tests."
4. **BATNA (not said, but clear):** ask the client to push them, which neither side wants.

**Result:** the change goes live in three weeks, with their team reviewing.

## Check your understanding

1. "We need it in four weeks" is a position. What's your next question?

<details><summary>Answer</summary>

"Help me understand what's driving that date?" The answer is the interest you can design around.

</details>

2. What's the difference between a BATNA and a bottom line?

<details><summary>Answer</summary>

A bottom line is a number that you will not go past. A BATNA is what you will really do without a deal. So it shows which offers are better than leaving.

</details>

3. A respected peer rejects your design. Social proof or ownership: which would you try first?

<details><summary>Answer</summary>

Usually ownership. Experts do not like "everyone else does it", but they accept what they helped to build.

</details>

4. The client wants 20% off the same scope. What do you offer instead?

<details><summary>Answer</summary>

Phases, a smaller first release or reuse. The scope moves, not the price of the same work.

</details>

5. When is "scarcity" ethical?

<details><summary>Answer</summary>

Only when it is true, such as a real release window, and you would say the same even if you lost the deal.

</details>

## Self-check

- In my last disagreement, did I ask **why** the other person wanted what they wanted?
- Do I know my **BATNA** for my current biggest negotiation?
- Who could I **help** this week, building goodwill before I need it?
- Have I used any influence method in a way that **was not fully honest**? If so, stop.

## Sources

- Robert B. Cialdini, *Influence: The Psychology of Persuasion* (new and expanded edition, 2021); *Pre-Suasion* (2016), which introduced unity.
- Roger Fisher, William Ury and Bruce Patton, *Getting to Yes* (Harvard Negotiation Project).
- Allan R. Cohen and David L. Bradford, *Influence Without Authority*.
- Chris Voss, *Never Split the Difference*: tactical empathy and labelling emotions.
