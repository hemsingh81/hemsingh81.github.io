---
title: Nagrik Mitra · Ch 17 · Nine agents for one letter
track: The Architecture Atlas
date: 2026-12-23
summary: One letter in a child's name is wrong. Nine AI agents discuss it for 70 seconds, and three people in one line get three different answers. What is missing in such a clever team?
guess: C
decide: C
---

This chapter is about the shapes of AI applications. There are many between "one question to a model" and "a team of agents", and most products need one from the middle. You'll learn to choose the smallest shape that does the job, and to say when a free agent is right.

## Learning objectives

After reading this page, you'll be able to:

- Name the common AI application shapes, and say what each one costs.
- Decide if a task needs a fixed workflow or an agent that chooses its own steps.
- Split one answer into parts: a model reads, a rule decides, a model explains, code checks.
- Put limits on an agent: steps, time, money, tools and a person at the end.
- Test an AI system by asking the same question many times.

## In short

Here's the whole chapter in plain words.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Nagrik Mitra helps people with government forms. Nine AI agents work on each question together. A simple one, "how do I correct one letter in a name?", needs 41 model calls and 70 seconds. Asked 20 times, it gives three different fees.

Better prompts don't solve it. **The steps of this job were always known, but nobody had written them down.** So the agents invent the steps again each time, and the rule lives nowhere.

The team builds a fixed workflow. A small model reads the question. A table with dates and owners decides the fee and the papers. A model explains it in simple words, and code checks the numbers. Almost eight of ten questions now need only two model calls. One agent stays, for the strange cases, with firm limits.

This card compares the two ends of the family. The seven marks at the end are the team's own judgement for a normal case.

| Card | Fixed AI workflow | Free AI agent |
|---|---|---|
| What it is | Code decides the steps. Models do some of them | A model decides the next step, again and again, with tools |
| Best for | Known steps with messy language in and out | Tasks where the next step depends on what you've just found |
| Avoid it when | A form and a rule are enough | The steps are known, or a wrong action is expensive |
| Team it suits | Product engineers with a test habit | The same team, plus time for evaluation and limits |
| Where it runs | Inside your normal service | A service with a step store, a gateway and a stop switch |
| Hard part | Writing down the rules that live in people's heads | Knowing why it did what it did |
| First sign you've outgrown it | New branches appear every week | You've added so many limits that the path is fixed now |
| Simple to build | 3 of 5 | 2 of 5 |
| Easy to change | 4 of 5 | 4 of 5 |
| Easy to test | 4 of 5 | 1 of 5 |
| Grows with load | 4 of 5 | 3 of 5 |
| Stays up | 3 of 5 | 2 of 5 |
| Fast for the user | 3 of 5 | 1 of 5 |
| Low cost | 3 of 5 | 1 of 5 |

> **Related tracks:** [AI project types](#azure-project-types) · [AI integration reference architecture](#arch-ai-integration) · [Smart agents and workflows](#azure-agents) · [Six helpers and sixty-four stairs](#aic-c25)

## Words you need

These words are used differently by different companies. In this chapter they mean this.

| Word | Simple meaning |
|---|---|
| Model call | One question to a language model, and one answer. You pay for it each time |
| Token | A piece of a word. Models read, write and cost by the token |
| Single call | One prompt in, one answer out |
| RAG | Search in your documents first, then let the model answer from what was found |
| Workflow | Steps in an order that *code* decides. Some steps use a model |
| Router | A first step that sends each question to the right path |
| Tool | A function that a model may ask your code to run |
| Agent | A model in a loop. It chooses a tool, looks at the result, and chooses again |
| Handoff | One agent gives the whole conversation to another one |
| Group chat | Several agents talk in one shared conversation |
| AI gateway | One door for all model calls, with keys, limits, logs and costs |
| Deterministic | The same input always gives the same result |
| Golden set | Real questions with checked answers, used as a test |

## 1 · The client at the door

**Friday, 27 November, 11:00. Naksha House, Bhopal.**

The visitor has a straight back and a small wooden box. She sits down only after everybody else has a chair.

"Shakuntala Pillai," she says. "Service head of Nagrik Mitra. Before that, I sat behind a government counter for 26 years. Counter 4."

*Nagrik mitra* means "the citizen's friend". They have 118 small centres and a website. People come with a question about a form, and leave with a clear list: the fee, the papers, the days.

She opens the box and takes out a rubber stamp. She presses it on Gargi's drawing paper. It says **SEE COUNTER 4**.

"Counter 1 had this stamp," she says. "People came to me with it all day. And do you know what stamp I had?"

She takes out the second one. **SEE COUNTER 1.**

Tukaram laughs so much that he must put down his radio.

"On Wednesday I saw this stamp again," says Shakuntala. "Inside a computer."

Then she tells the story. A mother came to the centre at Station Road. On her daughter's birth certificate, one letter of the name is wrong. There's an *e* where an *a* should be. The clerk typed the question, and nine AI agents began to work.

"Nine?" asks Dhananjay. His pencil is already moving.

"A greeter, a planner, a law reader, a forms expert, a fees expert, a translator, a checker, a critic and a writer. In the first week I was proud. It looked like my old office, but polite."

These are the numbers.

| Metric | Value |
|---|---|
| Centres | 118, and a website |
| Questions a day | 14,000, so 420,000 in 30 days |
| Agents for each question | **9** |
| Model calls for the mother's question | **41** |
| Time for one answer | 41 × 1.7 s = about **70 seconds** |
| Text read and written for it | 41 × 2,900 = 118,900 tokens |
| Cost of one answer, illustrative | 41 × ₹0.10 = ₹4.10 |
| Cost a month, illustrative | 420,000 × ₹4.10 = ₹17.22 lakh (one lakh is 100,000) |
| Right answers, 400 checked by hand | 284 of 400 = 71% |

"What did the mother need to know?" asks Gargi.

"Twenty rupees. Three papers. Seven days." Shakuntala closes the box. "At counter 4, I said it in eight seconds. While drinking tea."

Maitreyi writes the wishes as tests.

| When… | the system must… | measured by… |
|---|---|---|
| the same question comes 20 times | give the same fee, papers and days 20 times | a repeat test each night |
| a citizen asks a common question | answer in 5 seconds | the middle value, for each centre |
| a fee changes on the first of a month | use the new fee from that day, everywhere | a test with yesterday's and tomorrow's date |
| the system isn't sure | give the case to a clerk in 30 seconds, with its notes | counting cases that stop without a person |
| a citizen asks "why?" | show the rule, its number and its date | 50 answers a week, read by a person |

**Your guess.** On Wednesday, three people with the same question got three different fees. What's the real cause?

- **A.** The model is too small for legal texts, so it misunderstands some of them.
- **B.** The prompts of the nine agents are unclear, so they don't work well as a team.
- **C.** The steps of this job are known, but no part of the system holds them.

## 2 · The shape, drawn slowly

Gargi doesn't draw agents first. She draws what Shakuntala did at counter 4, in eight seconds.

"You *understood* the question. You *knew* the rule. You *said* it kindly. Three different things. Which of them needs a model?"

```mermaid
flowchart TD
  q["Question in any words,<br/>any language"]
  a["Understand<br/>small model fills a small form"]
  c1["Check the form<br/>code"]
  r["Decide<br/>rule table, code"]
  e["Explain<br/>model writes simple words"]
  c2["Check the answer<br/>code compares fee, days, papers"]
  out["Answer with rule number"]
  person["Clerk"]
  q --> a --> c1
  c1 -- "clear" --> r --> e --> c2 --> out
  c1 -- "not clear" --> person
  r -- "no rule" --> person
  c2 -- "not the same" --> out2["Plain answer<br/>straight from the table"]
```

This is a **fixed AI workflow**. Code decides the order. Models work only where language is messy: at the beginning and at the end.

- **Understand.** The model reads "my child's name has an e and it should be an a". It returns a small form: *service: birth certificate, change: spelling*.
- **Decide.** No model here. A table holds the fee, the papers and the days. The same form always gives the same row.
- **Explain.** The model writes the row in simple words, in the citizen's language.
- **Check.** Code looks for every number and paper in the text. If something is different, the citizen gets the plain row. It's less friendly, and right.

### One request, step by step

This is the mother's question on the new path.

```mermaid
sequenceDiagram
  participant C as Clerk screen
  participant W as Workflow code
  participant M as Small model
  participant R as Rule table
  C->>W: one letter is wrong in the name
  W->>M: fill this form
  M-->>W: birth certificate, spelling
  W->>W: are all fields allowed values? yes
  W->>R: rule for today
  R-->>W: BC-07, 20 rupees, 3 papers, 7 days
  W->>M: say this row in simple Hindi
  M-->>W: text
  W->>W: same numbers, same papers? yes
  W-->>C: answer, with BC-07 and its date
```

Two model calls. The rest is code that you can read, test and run a million times.

### Its rules

These rules make it a fixed workflow, and not an agent in a tidy shirt.

1. **Code owns the order of the steps.** A model never chooses the next one.
2. **A model's answer has a shape,** such as a form with allowed values. Code checks it before anybody uses it.
3. **Facts come from data with an owner and a date,** never from the model's memory.
4. **Each step can fail,** and each failure has a planned way out.
5. **Every answer can show its reason:** which rule, which version, which path.

### Its family

Think of these shapes as a ladder. Each rung, or step, gives the model more freedom, and takes away some certainty. Start at the bottom, and climb only when a test shows that you must.

| Rung | Shape | Who decides the steps | Good for |
|---|---|---|---|
| 0 | Classic code: a form and a rule | You | Structured input. No AI at all |
| 1 | Single call | You | A summary, a translation, a label |
| 2 | RAG | You | "What does our handbook say about…?" |
| 3 | Fixed workflow | You | Known steps, messy language |
| 4 | Router | You draw the paths, a small model picks one | Different kinds of questions |
| 5 | One agent with tools | The model, inside your limits | Steps that depend on what's found |
| 6 | Several agents | Models, and often other models | Big tasks with truly separate parts |

Rung 6 has its own family.

| Team form | How it works | Watch out for |
|---|---|---|
| Sequential | A gives its result to B, B to C | Often it's just a workflow with a bigger bill |
| Concurrent | Several work at the same time, then one joins the results | Somebody must join them well |
| Handoff | An agent gives the whole case away | Circles: A sends to B, B sends to A |
| Group chat | All talk in one room, and a manager picks who speaks | Long talks, high cost, a new path each time |

There's a fifth form, called *magentic*: a manager agent writes the plan, and changes it while the others work.

Microsoft's guide for these patterns gives the same advice as Anthropic's engineers: begin with the simplest thing that works. Anthropic describes the border like this: in a workflow, code sets the path, and an agent directs itself.

## 3 · The day it went wrong

Nobody wanted a strange system. They wanted to help more people than the clerks could.

### Why it looked right

The first version, last spring, was one call to a model. It invented fees. So the team added a second agent that checked the fees. That helped a little.

Then came a law reader, because the checker had no sources. Then a planner, because the order was wrong. Then a critic, because the checker was too kind. Each new agent repaired a real mistake. Nobody ever had a day when "nine agents" was the plan.

And the demo was beautiful. The agents greeted each other, asked questions and thanked each other. It looked like thinking.

This drawing shows the design. All nine sit in one group chat, and the planner chooses who speaks next.

```mermaid
flowchart TD
  q["Question"]
  greet["Greeter"]
  plan["Planner<br/>picks the next speaker"]
  law["Law reader<br/>searches PDFs"]
  forms["Forms expert"]
  fee["Fees expert<br/>fees in its prompt"]
  trans["Translator"]
  check["Checker"]
  critic["Critic"]
  writer["Writer"]
  q --> greet --> plan
  law <--> plan
  forms <--> plan
  fee <--> plan
  plan <--> trans
  plan <--> check
  plan <--> critic
  plan --> writer
```

Which box would you ask for the fee? Choose one before you read on.

### What happened

This was Wednesday at Station Road.

| Time | Event |
|---|---|
| Wednesday 25 November, 10:30 | The mother asks about the wrong letter |
| 10:31:10 | Answer after 70 seconds: ₹20, three papers |
| 10:33 | A father behind her has the same problem with another letter. Answer: ₹10, two papers |
| 10:36 | A third person asks the same thing. Answer: ₹50, four papers, and a sworn court paper |
| 10:37 | The three people compare their lists |
| 10:40 | The clerk turns the screen around, so that they can't see it any more |
| 11:15 | Shakuntala asks the question herself. Twice. Two answers |
| 15:00 | Complaints of the month are counted: **340 people** paid for a court paper that they didn't need |

A court paper costs about ₹600 here, and half a day. So people lost 340 × 600 = ₹2.04 lakh, in the story's own prices. For one family, ₹600 can be the week's vegetables.

### The war room

On Friday afternoon, Nagrik Mitra's team joins from Station Road.

```plaintext
#one-letter                                                 Friday

shakuntala.p  14:02  same question. three fees. in one line of people
nachiket.p    14:03  NINE agents! I love it. can we give them a boss?
dhananjay.r   14:03  that would be number ten. each one has a price tag now
maitreyi.j    14:05  I asked it 20 times. 3 fees, 7 lists of papers
maitreyi.j    14:06  everything right: 9 of 20
lopamudra.b   14:08  who owns the fee? I want to hang a tag on it
shakuntala.p  14:09  the fees expert
lopamudra.b   14:10  it says "my fees are from march". the fee changed in july
lopamudra.b   14:11  and the law reader found BOTH papers, old and new
tukaram.s     14:13  I read one conversation. law reader says: ask the forms expert
tukaram.s     14:13  forms expert says: ask the law reader. four times
shakuntala.p  14:14  SEE COUNTER 4
nachiket.p    14:16  could a bigger model decide who's right?
gargi.v       14:17  shakuntala-ji, how did YOU know it was twenty?
shakuntala.p  14:18  there was a table on the wall. it had a date on it
gargi.v       14:19  where's that table now?
shakuntala.p  14:21  ... we took it down when the agents came
```

### You decide

It's Friday, 14:30. On Monday, 14,000 new questions come. What do you do?

- **A.** Add a tenth agent, a boss with the final word. It reads all opinions and picks the best answer.
- **B.** Move all nine to the biggest model, and set the randomness to zero, so that they agree.
- **C.** Take the 12 most common questions out of the group, and answer them with fixed steps and a table.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** The boss has the same problem as the other nine: it doesn't know the fee either. It can only choose the answer that *sounds* best. You also pay for more calls, and wait longer.

**B.** The answers become a little better and a lot more expensive. The July fee still isn't in the March prompt, and both PDFs are still in the search. Randomness at zero makes answers more alike, but it doesn't promise the same one. You'll see the proof in section 4.

**C.** This is the best choice. Twelve kinds of questions are 78% of the day. Their steps fit on one page, because clerks have known them for years. The group can wait for the rest, with a limit, and with a clerk at the end.

</details>

## 4 · Finding the cause

"An agent system writes down everything," says Maitreyi. "It's like a very long letter. Let's read it."

### Step 1 · Ask the same thing twenty times

This is the cheapest test for any AI system, and it's often forgotten. She sends the mother's question 20 times.

```plaintext
question: "one letter in my daughter's name is wrong on the birth certificate"
runs: 20

fee 20 (right)       13
fee 10 (old fee)      4
fee 50 (new name)     3

different lists of papers    7
asks for a court paper       6
fee AND list right           9
seconds    fastest 48   middle 70   slowest 131
```

- The system isn't simply *wrong*. It's right nearly half of the time, and that's harder to notice.
- A test that asks this question only once would show "right" or "wrong". It depends on the minute.

### Step 2 · Read one conversation

She takes the mother's own conversation, and counts who used the 41 calls.

```mermaid
xychart-beta
  title "41 model calls for one wrong letter"
  x-axis ["Greeter", "Planner", "Law", "Forms", "Fees", "Transl.", "Checker", "Critic", "Writer"]
  y-axis "Calls" 0 --> 8
  bar [2, 6, 7, 5, 4, 3, 6, 5, 3]
```

- The law reader and the forms expert sent the question to each other four times.
- The critic asked for "more detail" five times. Its prompt says that it must always find something.

Then Dhananjay does a small sum. Suppose that each call is good 98 times out of 100, and that all 41 must be good. Then the whole chain is good in 0.98⁴¹ = 44% of the cases. Real calls aren't that independent, and some agents repair others. But the direction is right: **long chains lose, even with good parts.**

Researchers who studied teams of agents list 14 ways to fail. Many come from the design, not from the model.

### Step 3 · Look for the owner of the fee

Lopamudra asks one question for each fact: where does it live, and since when?

| Fact | Where it lives | Date | Owner |
|---|---|---|---|
| Fee ₹10 | An old PDF in the search | 2024 | Nobody |
| Fee ₹10 | The fees expert's prompt | March | The person who wrote it, now in another team |
| Fee ₹20 | A new PDF in the search | 1 July | The state office |
| Fee ₹50 | The same new PDF, two lines lower, for a *new name* | 1 July | The state office |
| "A court paper is needed" | A line about changing the whole name | 1 July | The state office |

So all three answers of Wednesday were *in the system*. The agents didn't invent anything. They found true lines, and nobody told them which line belongs to one wrong letter.

### Step 4 · How much freedom does the work need?

The last step isn't about the machine. Shakuntala and two old clerks read 500 real questions of one day. For each one they ask: *could we have written down the steps before the person came in?*

| Kind of question | In 500 | Share |
|---|---|---|
| Known: 12 kinds, with fixed fee, papers and days | 390 | 78% |
| Steps known, but the answer is in a text ("may my uncle sign?") | 85 | 17% |
| Really open: two offices, lost papers, an unusual life | 25 | 5% |

Nachiket looks at the last line for a long time. "We gave all of them the shape that only 25 need," he says.

### Red herring: "Set the randomness to zero"

Models have a setting called *temperature*. At zero, the model takes its most likely next word each time. So 20 runs should give 20 equal answers. Half the team was sure of it, and it's a sensible idea.

Maitreyi tried it at once. She got four different lists of papers in 20 runs instead of seven, and the old ₹10 fee twice. Two things explain it.

First, many model services aren't fully deterministic, even at zero. In 2025, Thinking Machines Lab sent one prompt to one model 1,000 times at zero, and got 80 different texts. Their explanation: the server works on many requests together, and the size of this group changes with the traffic. That changes tiny rounding errors, and sometimes a word. (Some newer models don't offer the setting at all.)

Second, in a chain of 41 calls, one different word early leads to a different conversation.

*The same wrong answer 20 times is not an improvement.* Zero can't tell the agents which fee is valid today.

### The root cause

**A free team of agents did a job whose steps were already known, and no part of the system held the rules.**

Around this one cause, three things helped it to grow.

- **Each mistake got a new agent, and not a new rule.** A rule makes a mistake impossible. Another opinion only makes it rarer.
- **The table on the wall had gone.** It had one owner, one date and one answer. The prompt and the PDFs had none of that.
- **Nobody measured the same question twice.** The tests asked each question once, and the average looked fine.

## 5 · The better shape

The mother needs her answer on Monday. The architecture gets the next six weeks.

### Phase A · Stop the pain

These four actions take one weekend.

| Action | Side effect |
|---|---|
| The table goes back on the wall, and on the clerks' screens: 12 questions, with date and rule number | It's a list, not a chat. Some people miss the friendly greeting |
| The nine agents stop after 12 calls or 20 seconds, and give the case to a clerk | Clerks get more cases, up to 26 a day in each centre |
| No agent may name a fee. The screen adds it from the table, or says "ask the clerk" | Some answers have a hole in them |
| The 340 people get a call, an apology and their ₹600 | ₹2.04 lakh, and three days on the phone |

On Monday, Station Road has one line of people and one fee. Shakuntala brings the clerk a cup of tea.

### Phase B · Change the shape

The new system has five parts. Only one of them is an agent.

**1. The rules become data.** Shakuntala and the two old clerks write them. An engineer types. Each row has a number, an owner and two dates.

```sql
CREATE TABLE service_rule (
  rule_id    text PRIMARY KEY,          -- 'BC-07'
  service    text NOT NULL,             -- 'birth_certificate'
  change     text NOT NULL,             -- 'spelling' or 'new_name'
  fee_rupees int  NOT NULL CHECK (fee_rupees >= 0),
  papers     text[] NOT NULL,
  days       int  NOT NULL,
  source     text NOT NULL,             -- which order of the state office
  owner      text NOT NULL,             -- a person who reads new orders
  valid_from date NOT NULL,
  valid_to   date                       -- empty = still valid
);

SELECT * FROM service_rule
WHERE  service = 'birth_certificate' AND change = 'spelling'
  AND  valid_from <= current_date
  AND  (valid_to IS NULL OR valid_to > current_date);
```

A new fee is now a new row with a date in the future, and an end date on the old row. No prompt changes, and nobody must remember anything at midnight.

There's one trap. `current_date` follows the clock of the database. If that clock runs on UTC, the new fee starts at 05:30 in India. So set the time zone.

**2. A fixed workflow for the known questions.** This is the heart, in TypeScript. The two functions at the top are stand-ins, so that you can run it.

```typescript
type Ask = { service: string; change: string };
type Rule = { fee: number; papers: string[]; days: number; ruleId: string };
type Reply = { text: string; path: "known" | "search" | "clerk"; ruleId?: string };

// Stand-ins. In real life these sit behind the AI gateway and the database.
const callModel = async (job: "understand" | "explain", input: string): Promise<string> =>
  job === "understand"
    ? '{"service":"birth_certificate","change":"spelling"}'
    : "Pay 20 rupees. Bring the old certificate, a parent's identity card and a school paper. Come back in 7 days.";
const rules = new Map<string, Rule>([["birth_certificate/spelling",
  { fee: 20, papers: ["old certificate", "identity card", "school paper"], days: 7, ruleId: "BC-07" }]]);

const parseAsk = (s: string): Ask | null => {
  try {
    const a = JSON.parse(s);
    return typeof a.service === "string" && typeof a.change === "string" ? a : null;
  } catch { return null; }
};

const plain = (r: Rule) => `Fee: ${r.fee} rupees. Time: ${r.days} days. Bring: ${r.papers.join(", ")}.`;

const faithful = (text: string, r: Rule) => {
  const numbers = text.match(/\d+/g) ?? [];
  return text.includes(`${r.fee} rupees`) && text.includes(`${r.days} days`)
    && numbers.every(n => n === String(r.fee) || n === String(r.days))
    && r.papers.every(p => text.includes(p));
};

export async function answer(question: string): Promise<Reply> {
  const ask = parseAsk(await callModel("understand", question));          // 1. a model reads
  if (!ask) return { text: "A clerk will help you.", path: "clerk" };
  const rule = rules.get(`${ask.service}/${ask.change}`);                 // 2. a table decides
  if (!rule) return { text: "", path: "search" };                         //    try the next path
  const text = await callModel("explain", `${question}\n${plain(rule)}`); // 3. a model explains
  return { text: faithful(text, rule) ? text : plain(rule),               // 4. code checks
           path: "known", ruleId: rule.ruleId };
}
```

- The model never sees an old fee, so it can't choose one.
- `faithful` is simple on purpose. An extra number, or a missing paper, and the plain text goes out.
- It can't see everything. "You *don't* need the identity card" would pass. So people still read a sample each week.
- For Hindi and other languages, the check uses the words of that language, from the same table. It also turns other digits, such as २०, into 20 first.

**3. A router with three ways.** The first step sends each question to one path. Known questions go to the workflow. Text questions go to **RAG**, which searches only orders that are valid today, and must show the paragraph. The open 5% go to one agent.

**4. One agent, with firm limits.** Freedom is useful for the 25 strange cases. So one agent stays. It has four tools that can only read, and these limits live in code, not in its prompt.

```yaml
# agent/open_cases.yaml
model: large
tools: [find_rule, search_orders, office_hours, case_notes]     # all read-only
limits:
  model_calls: 8
  seconds: 25
  rupees: 1
  same_tool_same_question: 2          # stops the "see counter 4" circle
must:
  - case_notes opens only the case of this citizen
  - a fee may only come from find_rule
  - show the source of every claim
at_a_limit: give the case to a clerk, with notes
stop_switch: open_cases_enabled       # one setting, used in the monthly practice
```

**5. A gateway and a test set.** All model calls go through one **AI gateway**. It keeps the keys, counts the cost of each path, hides identity numbers and fixes the model version. Beside it stands a golden set: 260 real questions with answers from the clerks. Each night, 40 of them run 20 times. The fee, the papers and the days must be the same in every run. The *words* may be different, and that's fine.

> **Wait, why this?** Why not one very good agent for everything, with the rule table as a tool? It would work better than nine agents, and it's quicker to build. But for 78% of the questions it adds choices that nobody needs: it can skip the table, ask twice, or stop early. The agent is the better option when you can't write down the steps, because they change with each finding. A lost certificate, two offices and an uncle abroad: that's a real job for an agent.

### The design after

The big change isn't the number of boxes. It's that the rules have a home. All three paths call their models through the gateway; the drawing shows only one of these arrows.

```mermaid
flowchart TD
  q["Question"]
  gate["AI gateway<br/>keys, cost, logs, limits"]
  router["Understand and route<br/>small model, checked form"]
  flow["Fixed workflow<br/>78 percent"]
  rag["Search and answer<br/>17 percent, shows the paragraph"]
  agent["One agent<br/>5 percent, 8 calls at most"]
  rules["Rule table<br/>number, owner, dates"]
  orders["Valid orders only"]
  check["Check in code"]
  clerk["Clerk"]
  out["Answer with its reason"]
  q --> router
  router -.-> gate
  router --> flow --> check
  router --> rag --> check
  router --> agent --> check
  flow --> rules
  agent --> rules
  rag --> orders
  check --> out
  agent -- "limit reached" --> clerk
```

The average number of calls follows from the shares: 0.78 × 2 + 0.17 × 3 + 0.05 × 6 = **2.37**.

### Did it work?

After six weeks, Maitreyi repeats every test from section 4.

| Measure | Nine agents | New design |
|---|---|---|
| Right answers, 400 checked by hand | 284 (71%) | 390 (97.5%) |
| Same facts in 20 runs, common questions | 9 of 20 right | 20 of 20 |
| Model calls per question | about 41 | 2.37 |
| Middle time | 70 s | 4 s |
| Slowest 5% | 118 s | 21 s |
| Cost a month, illustrative | ₹17.22 lakh | ₹0.41 lakh, with a small model and short texts |
| "Why this fee?" | A long conversation | "Rule BC-07, valid from 1 July" |

And these things got worse, or stayed hard.

- **Somebody must feed the table.** Two clerks read new orders every Tuesday. That's a real job, and it never ends.
- **A new kind of question takes days.** A person writes the rule, and a second one checks it.
- **The system knows its limits, so clerks get work.** About 280 cases a day, or 2 to 3 in each centre.
- **The remaining 2.5% wrong answers** mostly come from the first step. "Name correction" can mean one letter or a new name. The screen now asks back when it isn't clear.
- **The demo is boring.** You type, and it's right.

## 6 · Same shape, five other places

Each story below asks the same question: can you write down the steps *before* the work begins?

### Scenario 1 · Open source: three hundred issues a week

A popular open source library gets 300 new issues a week. Six volunteers read them in the evening. Most issues are one of five kinds: bug, question, wish, double, or no useful information.

A router and small fixed workflows fit well. A small model picks the kind. Code checks if a version number and an example are there. If not, a friendly standard text asks for them. For possible doubles, a search shows the three nearest issues, and a *person* closes them.

What changes: the rules are the project's own guide, kept in the same repository. What to watch: issue texts come from strangers, so treat them as data, never as orders. The workflow may add labels. It can't close, merge or publish. Each month, compare 50 labels with a person's choice.

### Scenario 2 · Travel: the trip that fell apart

A traveller's first train is cancelled. Now the second train, the hotel and the boat don't fit together. Which step comes next? It depends on what's still free. If there's a night bus, keep the hotel. If not, move the boat first.

Here **one agent with tools** is the right shape. You can't draw the path, because each answer changes the next question. It searches trains, buses and rooms, and builds two or three complete plans.

What changes from the fixed shape: the *path* is free, but the ends are firm. All search tools are read-only. Booking is a normal, fixed step, after the traveller presses a button and sees the full price. What to watch: circles and half plans. Give it 15 steps and 60 seconds, then a person. And test complete trips, not single answers. A plan with one missing night is a wrong plan.

### Scenario 3 · Science: two hundred papers by Thursday

A research group wants to know what's written about a new battery material. There are about 200 papers, in six directions: chemistry, safety, cost, and so on. The directions are truly separate.

This is a fair case for **several agents at the same time**. One lead agent makes the plan. Six helpers each take one direction and read alone. The lead joins their notes. Anthropic reported that such a design clearly beat a single agent in its own research tests. It also used about 15 times the tokens of a normal chat.

What changes: the value of the result must pay for that. Two weeks of reading saved is worth it. A question for a quick chat isn't. What to watch: sources. A helper can write a sentence that no paper says. So code checks that each quoted line really stands in the paper, and a researcher reads the ten most important ones completely.

### Scenario 4 · Factory: the voice note at the end of the shift

After each shift, 40 machine operators leave a voice note. "Press 3 was loud again, I changed the belt, oil is low." The next shift needs a clean list, and the repair team needs its orders.

A fixed workflow fits: speech to text, then a model fills a form with machine, problem, action and part. Code checks that press 3 exists, and that the part number is real. The operator sees the form on a screen, and presses "yes" or corrects it.

What changes: the check happens with the person who knows the truth, 20 seconds after they spoke. What to watch: noise, dialect and short names for machines. Collect the corrections each week, and add the local words to a list. When the network is down, keep the voice note on the device, as in [chapter 15](#atl-c15).

### Scenario 5 · Internal tool: sixty people and their taxi bills

A company of 60 people wants "an AI workflow for expense claims". It would read the claim, check the rules, write a friendly decision and tell finance. The shape from this chapter seems perfect: known steps, clear rules, a text at the end.

Look at the input, though. Employees already fill in a form: date, amount, kind, project. Nothing is messy, so there's nothing for a model to understand. And nobody needs a friendly text for "approved".

So go down to rung 0: the form, eight rules in code, and an e-mail from a template. It's cheaper, faster, and gives the same result each time.

What to watch: photos of paper bills. *There* the input is messy. One single model call can read the amount and the date, and the employee confirms it.

## 7 · A new page in the Atlas

**A Tuesday in January, 16:45. The Station Road centre.**

The mother is back. Her daughter is with her, six years old, and holds the new certificate with both hands. She reads her name aloud, one letter at a time. At the *a* she looks up. Everybody claps, also two people who are only there for a water bill.

"Seven days," says the mother. "Like you said."

Nachiket sits next to the clerk and watches the screen. A question comes in, and four seconds later there's an answer. No greetings, no discussion.

"It's a little sad," he says. "They were so polite to each other."

"One of them is still here," says Shakuntala. She points at a small lamp on the screen. "Yesterday a man came. His father had two names, in two states, and the office had burned the papers in 1987. The agent looked for eight steps, and then it wrote: *I can't solve this. Here's what I found.* My clerk solved it in an hour." She thinks. "I've had colleagues who never learned that sentence."

Back in Bhopal, the team stands around the Atlas.

"Do we need an agent for the next one?" asks Nachiket. "It depends…" He looks at the jar, and breathes in. "It depends on the path. If I can write the steps down before the work begins, I write them down. If the next step depends on what we've just found, I take one agent, with limits and a person at the end."

"And several agents?" asks Gargi.

"If the parts are truly separate, and the result is worth the bill."

The coin stays in his pocket. That's three clients in a row. Dhananjay writes it down as a risk for the jar's income.

Gargi writes the page.

> **AI workflow and AI agent.** Models read messy words and write kind ones. Rules decide. Code checks. Costs: somebody must write the rules, and keep them true. A free agent fits open work, with limits. *A stamp can send people from counter to counter all day. It never knows the fee.*

Under the text, Shakuntala presses her stamp. **SEE COUNTER 4.** Then she draws a line through it, and writes the rule number beside it.

"By the way," she says at the door, "do you know the question that we *can't* answer? It comes 300 times a day. 'Which button do I press on the scholarship portal?'"

"Chhatravritti?" asks Lopamudra. "The state portal from 2009?"

"The new one will be ready soon. They've been saying that for more than a year." She puts the stamps back into their box. "The department secretary asked me for your number. He asked very quietly."

**→ Next: [Chapter 18 · Moving the temple stone by stone](#atl-c18)**

## When to choose it, and when not

Go down this table with one real task. Stop at the first row that clearly fits.

| Sign | Points to a fixed workflow | Points to another shape (which) |
|---|---|---|
| Input | Free text, voice, photos, many languages | A clean form: classic code, no model |
| Steps | You can write them on one page | They change with each finding: one agent with tools |
| Answer | Rules and facts, said kindly | It's somewhere in long texts: RAG |
| One wrong answer | Costs money or trust | Is only a bad idea among ten: a single call and a person who picks |
| Parts of the task | One chain | Truly separate and big: several agents at once |
| Kinds of questions | A few | Many different ones: a router in front |

These signs say that you've outgrown the fixed workflow:

- **You add a new branch every week,** and most of them are used once. Next step: one agent for this open part, and only for it.
- **Clerks get more and more cases of one kind.** Next step: it's a new rule, not a new agent.

It goes the other way too. If your agent takes the same five steps in 95 of 100 runs, write these steps down as code. You've found a workflow.

## Use it in your own project

This Monday list needs no new tool.

- [ ] Take 100 real questions. For each one ask: could we have known the steps before?
- [ ] Ask your system one question 20 times. Count the different *facts*, not the different words.
- [ ] Write down each fact that it uses: where it lives, its date and its owner.
- [ ] Look in your prompts for prices, dates and rules. Move them into data.
- [ ] Put limits in code: calls, seconds, money, the same tool twice.
- [ ] Decide who gets the case when a limit is reached. Send the notes with it.
- [ ] Practise the stop switch once.

Here's the decision record of the team.

```markdown
# ADR 017: Fixed workflow for known questions, one agent for open ones

Status: accepted · Date: 2026-11-30 · Owner: service team

## Context
Nine agents need about 41 model calls and 70 seconds for one answer.
The same question asked 20 times gave 3 fees. Only 9 answers were fully right.
In 500 questions, 78 percent had known steps and only 5 percent were open.

## Decision
Known questions: a model reads, the rule table decides, a model explains, code checks.
Questions about texts: search in valid orders, and show the paragraph.
Open questions: one agent, read-only tools, 8 calls, 25 seconds, then a clerk.

## Consequences
+ The same facts each time, 4 seconds, and a rule number for "why?".
- Two clerks must keep the rules up to date every week.
- A new kind of question waits until a person writes its rule.

## When we look again
Open questions grow above 15 percent, or a rule is wrong twice in one month.
```

This **fitness function** guards the home of the rules. For each kind of question, exactly one rule must be valid on each day. It finds holes and overlaps before a citizen does. A second check, the 20-times test, runs at night.

```python
# test_rules.py
from datetime import date

RULES = [
    {"service": "birth_certificate", "change": "spelling", "fee": 10,
     "valid_from": date(2024, 1, 1), "valid_to": date(2026, 7, 1)},
    {"service": "birth_certificate", "change": "spelling", "fee": 20,
     "valid_from": date(2026, 7, 1), "valid_to": None},
]

def holes_and_overlaps(rules):
    """For each kind of question, exactly one rule must be valid on every day."""
    bad, by_kind = [], {}
    for r in rules:
        by_kind.setdefault((r["service"], r["change"]), []).append(r)
    for kind, rows in by_kind.items():
        rows.sort(key=lambda r: r["valid_from"])
        for a, b in zip(rows, rows[1:]):
            if a["valid_to"] != b["valid_from"]:
                bad.append((kind, a["valid_to"], b["valid_from"]))
        if rows[-1]["valid_to"] is not None:
            bad.append((kind, rows[-1]["valid_to"], None))
    return bad

def test_every_day_has_exactly_one_rule():
    assert holes_and_overlaps(RULES) == []
```

These tools fit the parts. This field changes every few months, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Model calls | Microsoft Foundry models | vLLM or Ollama with an open model | One HTTP call in one function |
| Workflow | Microsoft Agent Framework workflows, Durable Functions | LangGraph, Temporal | Normal code with `if` |
| Agent with tools | Foundry Agent Service, Agent Framework | LangGraph, Pydantic AI | A loop with a counter |
| AI gateway | API Management | LiteLLM, Envoy AI Gateway | One shared library with limits |
| Rules | Azure SQL or PostgreSQL | PostgreSQL | A table with dates |
| Tests and traces | Foundry evaluation, Azure Monitor | Langfuse, promptfoo, OpenTelemetry | A file with 50 questions, and a loop |

## In plain English

You want to bake the family's lemon cake, so you call nine relatives into the kitchen.

An aunt reads old cookbooks. A cousin remembers how much sugar there was, in 2019. An uncle doesn't bake, but always finds something to improve. After an hour you have a cake. Next Sunday, the same nine people make a different one.

Then your grandmother takes a card out of a drawer. *200 grams of sugar. Two lemons. 45 minutes.* You need one person who can read, and one oven.

But last month there was no flour, no eggs, and eleven guests at the door. There was no card for that. You needed one clever cousin who opens every cupboard, looks, and thinks again. And you told her, "In half an hour we order food."

The card is the rule table. The clever cousin is the agent. The half hour is the limit.

**Where this example does not fit.** Relatives remember last Sunday and slowly learn. Agents begin each question fresh, unless you build a memory. And a strange cake is still a cake, but a wrong fee sends a family across the city.

## How to use this in an interview

These sentences show that you choose, and don't follow.

- "I start with the smallest shape: code, then one call, then search, then a workflow. I climb when a test says so."
- "I split the answer. A model understands and explains. A rule decides. Code checks."
- "An agent is right when the next step depends on what was just found. Then I limit calls, time, money and tools."
- "I ask the same question 20 times. I compare the facts, not the words."
- "Several agents make sense when the parts are independent and the result is worth many more tokens."

Compare these pairs of answers.

| Red flag | Strong answer |
|---|---|
| "We use agents because it's the modern way" | "78% of our questions have known steps, so they get a workflow. 5% get an agent" |
| "Temperature zero makes it deterministic" | "It makes it more alike. For the same facts each time, the facts must come from data" |
| "Another agent will check the result" | "A check in code or a rule is better, when the thing can be checked" |
| "On average it's 90% right" | "Here's the result for each kind of question, and for 20 repeats" |

**Follow-up:** "Your agent works well for open cases. When would you replace it?" *Answer:* I read its traces each month. If one kind of case takes the same steps almost every time, I write these steps as a workflow, and add the rule. The agent keeps the rest. I'd remove it fully if one clerk can do the open cases in an hour.

## Check your understanding

Try each one before you open the answer.

1. The three fees on Wednesday were 20, 10 and 50. Did the agents invent them?
<details><summary>Answer</summary>
No. All three were in the system: a new order, an old order with an old prompt, and a line about a completely new name. The agents found true lines, but nothing told them which one is valid today for one wrong letter.
</details>

2. What's the difference between a workflow and an agent?
<details><summary>Answer</summary>
In a workflow, code decides which step comes next, and models do some of the steps. In an agent, the model decides the next step in a loop, looks at the result, and decides again.
</details>

3. Which shape would you pick, and why? A shop wants product descriptions in 11 languages from a clean list of facts.
<details><summary>Answer</summary>
A single call for each language, plus a check in code that all numbers and sizes are the same as in the list. Run it as a batch job. The steps are fixed, and there's nothing to search or to decide. A person reads a sample in each language.
</details>

4. Which shape would you pick, and why? Support engineers look for the reason of a failure in logs, metrics and recent changes. It's different each time.
<details><summary>Answer</summary>
One agent with read-only tools and firm limits. The next look depends on the last finding, so the path can't be drawn. It ends with a proposal and its proof, and a person decides. If one kind of failure comes often, turn that path into a workflow.
</details>

5. Which shape would you pick, and why? A tax office calculates a fee from four fields in an online form.
<details><summary>Answer</summary>
Classic code with a tested function, and no model. The input is clean, and the result must be exact and explainable. A model would add cost and doubt, and give nothing back.
</details>

6. Why is "ask it 20 times" a better test than "ask 20 questions once"?
<details><summary>Answer</summary>
You need both. Twenty questions show how broad the knowledge is. Twenty repeats show if one citizen gets the same facts as the next one.
</details>

7. Why are the agent's limits in code and not in its prompt?
<details><summary>Answer</summary>
A prompt is a request, and the model may not follow it each time. A counter in code always works. The tools also can only read, so even a confused agent can't change anything.
</details>

8. The workflow says "Fee: 20" but the model's text says "about 20 to 25 rupees". What happens, and why?
<details><summary>Answer</summary>
The check finds a number, 25, that isn't in the rule. So the plain text from the table goes to the citizen. It's less friendly, but it's right.
</details>

## Key takeaways

- If you can write the steps before the work begins, write them down as code.
- Let models read and explain. Let rules with an owner and a date decide.
- Each agent you add brings an opinion, a delay and a bill. A rule brings an answer.
- Long chains lose, even when each part is good.
- Ask the same question 20 times, and compare the facts.
- A free agent is right for open work. Limit its calls, time, money and tools, and give it a person at the end.
- Sometimes the best AI shape is a form without AI.

## What next?

The next client has a system from 2009, a rewrite that's late, and a very quiet voice: [Chapter 18 · Moving the temple stone by stone](#atl-c18).

These pages go deeper:

- [AI project types and reference architectures](#azure-project-types): 17 kinds of AI products, side by side.
- [The autonomy ladder](#azure-agents/h-part-2-the-autonomy-ladder-or-how-much-freedom-to-give): how much freedom to give a model.
- [Don't teach the fertiliser](#aic-c07): prompt, search, tools or training, and why facts belong in data.

Two questions for your team:

1. Which rule of ours lives only in a prompt, or only in one person's head?
2. If we removed one model call from our product, which one would nobody miss?

All shapes and chapters are on the [map of the Atlas](#atl-story).

## Sources

- Microsoft Learn, AI agent orchestration patterns: https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns
- Anthropic, Building effective agents (workflows and agents): https://www.anthropic.com/engineering/building-effective-agents
- Anthropic, How we built our multi-agent research system (token use, research tests): https://www.anthropic.com/engineering/multi-agent-research-system
- Cemri and others, Why Do Multi-Agent LLM Systems Fail? (14 kinds of failure): https://arxiv.org/abs/2503.13657
- Thinking Machines Lab, Defeating Nondeterminism in LLM Inference (2025): https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/
- Microsoft Learn, API Management as an AI gateway: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
