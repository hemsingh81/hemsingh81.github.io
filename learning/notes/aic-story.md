---
title: The AI Chronicles · Series map
track: The AI Chronicles
date: 2026-12-23
summary: One small company, nine clients and an assistant that is always polite and sometimes wrong. Twenty-six story chapters in two seasons teach you to scale, measure, train, guard, tune and improve an AI project, and then to make it useful for real people.
---

This page is your map to The AI Chronicles. It's a series of true-to-life stories about one AI assistant and the people who must look after it. Use this page to meet everybody, and to choose where you want to start.

## Learning objectives

After reading this page, you'll be able to:

- Describe the six big jobs in the life of an AI project.
- Explain what each of the nine clients teaches.
- Find your way around the sections of a chapter.
- Choose a reading path that fits the problem you have today.

## In short

Here's the whole series at a glance. An **AI project** is a product with an AI model inside it. The model is only one part. The rest is data, checks, people and money.

A small company in Jaipur builds an assistant called **Saarthi**. The name means *charioteer*: the one who drives, but never decides where the king goes. Remember that meaning. It's the lesson of the whole series.

Saarthi works for six clients in Season 1, and three more in Season 2. With each client, something goes wrong that sounds impossible, and is quite normal:

- a groom and his horse arrive at another couple's wedding;
- two bots thank each other for a whole weekend, and 400 kg of flowers arrive;
- a farmer asks about soil and hears about a buffalo;
- a homework tutor tells 1,140 parents that tomorrow is a holiday;
- a health line blocks 11,940 honest questions a day, and is proud of it;
- a program that improves itself learns to say goodbye very nicely;
- a parrot says yes to a bank.

Then the team finds the real cause, and repairs it twice. The quick repair stops the harm. The good repair stops it from coming back.

| | |
|---|---|
| **Parts** | 9, one client each. Six parts and a finale in Season 1, three parts in Season 2 |
| **Chapters** | 26, each a full case study |
| **Time in the story** | Six years: five from a stage demo with 12 questions to a river fair with ten million visitors, and the year after it |
| **Every chapter has** | A live incident, two false clues, a choice for you, two fixes, the sums, a page from the assistant's diary, a checklist for your own project, 3 challenges and 8 questions |
| **Level** | Beginner to advanced. New to AI? Read [How AI actually thinks](#azure-how-ai-thinks) first |

> **Related tracks:** [The Scale Chronicles](#sc-story) tells the same kind of stories about systems under load · [LLMOps and AI Evaluation](#llmops-story) and [RAG and LLM Applications](#rag-story) teach each part in depth

## Why tell it as a story?

You can read a list of "best practices" in ten minutes. You can also forget it in ten minutes.

A story is different. You'll remember the groom at the wrong wedding. So you'll also remember to put the wedding's number in the cache key.

Every story here follows the same five steps:

1. **A sensible choice.** Nobody in these stories is stupid. Each mistake looked right on the day it was made.
2. **A trigger.** A wedding night, a fasting day, exam week, a changed file.
3. **A war room.** That's an emergency meeting in a chat. There are alerts, questions and samosas.
4. **A red herring.** That's a false clue which looks true. You'll see how the team removes it with proof.
5. **Two fixes.** Phase A stops the harm today, and always leaves some cleaning up. Phase B repairs the cause.

Before each fix, the story stops and asks **you** to decide. Don't skip that part. Click your choice, and you'll see at once if it was a good one. Your score is kept in My learning.

There's a smaller question near the start, too. It's called **Your guess**. When the team finds the cause, the page tells you if you were right.

## The six jobs of an AI project

Each part of the series teaches one job. The diagram shows how the jobs follow each other, and why the work never really ends.

```mermaid
flowchart LR
  scale["1 Scale it<br/>from demo to real life"]
  measure["2 Measure it<br/>is it really good"]
  train["3 Train and tune it<br/>for each need"]
  guard["4 Guard it<br/>seven gates"]
  tune["5 Tune the guards<br/>safe but not blind"]
  improve["6 Let it heal,<br/>learn and improve"]
  people["People<br/>choose the goal"]
  scale --> measure
  measure --> train
  train --> guard
  guard --> tune
  tune --> improve
  improve -- "every change is measured again" --> measure
  people --> measure
  people --> improve
```

- The first five jobs make a system that people can trust.
- Only then does it get permission to change itself, one small step at a time.
- The arrow back to "Measure it" is the most important one. Without it, "self-improving" only means "changing".
- People stand outside the circle. They choose the goal, and they hold the stop switch.

**Think of it like this:** you're teaching a young driver. First you take the car to a real road. Then you check how well they drive. You practise the weak parts. You put on seat belts and learn the brakes. Only at the end do you say, "Today, you drive alone." And you still ask for the keys at night.

## The six clients

This table shows who the clients are, what Saarthi does for them and what goes wrong.

| Part | Client (fictional) | What Saarthi does there | The trouble that is coming |
|---|---|---|---|
| **1** | **Baraat Brothers**, wedding planners | Answers families: which hall, what time, which food | A demo that only knows 12 questions, one very busy night, and fourteen bots with one bill |
| **2** | **Dabba Junction**, lunches from 240 kitchens | Answers about orders, refunds and food rules | A perfect exam result, a judge that loves long answers, and a green dashboard over cold food |
| **3** | **Hara Khet Helpline**, farm advice | Advises farmers by phone and chat | Old facts inside a model, 40,000 messy notes, and a student that agrees with everybody |
| **4** | **Pathshala Plus**, homework help | Gives hints to school students | One polite line as the only guard, a worksheet that gives orders, and a bot with a red pen |
| **5** | **Sakhi Line**, women's health information | Answers health questions with care | A guard that's too strict, a guard that's unfair to one group, and a guard that goes stale |
| **6** | **Triveni Mela**, a river fair | Guides millions of visitors | A healer that hides a fault, a rumour that becomes a fact, and a prompt that writes itself |

The clients are in this order for a reason. A wrong hall is annoying. A wrong health answer is serious. So the system earns its freedom slowly, and the care grows with it.

## Season 2 and its three clients

After the biggest night, the assistant is safe and strong. But is it *useful*? Season 2 asks the questions that come after the building: do people trust it too much, can they talk to it, can it say why, and is it worth the money?

This table shows the three new clients.

| Part | Client (fictional) | What Saarthi does there | The trouble that is coming |
|---|---|---|---|
| **7** | **Gullak Bank**, a small savings bank | Helps clerks with letters, answers the phone, and explains decisions | A green tick that everybody believes, a parrot that says yes, and a "no" without a reason |
| **8** | **Dastavez Bhavan**, a city records office | Finds answers in 90 years of paper | A page that is almost right, and a new model that obeys too well |
| **9** | **Yatra Setu**, a travel company | Plans trips with a team of six helpers | A hotel with 64 stairs, and 11,000 saved hours that nobody can find |

You can start with Season 2 if your system is already live. If you're new to AI projects, read Season 1 first.

## Meet the team

The same people work in every chapter. Each one has a job, and a habit that you'll soon recognise.

| Name | Job | How you'll recognise them |
|---|---|---|
| **Vaidehi Rathore** | Founder and CEO | Promises things on stage, then calls the team |
| **Madhavan Kurup** | CTO | Draws every answer on a whiteboard, and hides the red marker |
| **Sulochana Deshmukh** | Head of AI Quality | Was a school examiner for 20 years. Never gives ten out of ten |
| **Sahadev Barua** | ML Engineer, training and tuning | Talks about models as if they were students in his class |
| **Arundhati Sen** | Head of AI Safety, guards | Collects locks. Asks, "And what if someone lies?" |
| **Balram Chauhan** | On-call engineer | His phone is always at 3%. Eats samosas in every war room |
| **Abhimanyu Tiwari** | Junior AI Engineer | Asks "but why?" and writes the answer in a notebook |
| **Kamlesh Agrawal** | Finance lead | Reads the bill aloud like a sad poem |
| **Saarthi** | The assistant | Polite, eager, and very sure of itself, also when it's wrong |

You'll also meet one person from each client:

- Urmila Khandelwal, who owns Baraat Brothers.
- Trilok Bhatt, who has 240 kitchens and three phones.
- Savitri Yadav, who knows every farmer by name.
- Shivani Trivedi, a school principal who reads the last line first.
- Dr Anasuya Rao, a doctor who wants a careful line, not a silent one.
- Jahnavi Shukla, who runs the control room of a city made of tents.
- Padmavati Naik, who puts a coin in a clay box each time somebody uses a word that nobody understands.
- Purushottam Dave, who knows the place of every paper in the city.
- Indrani Bose, whose suitcase is always packed.

And there's **Fufa-ji**. At an Indian wedding, he's the husband of the father's sister. He is famous for getting offended. Here he becomes the best tester the team ever had. He doesn't know it.

## How every chapter works

All chapters use the same headings. Learn them once, and you can jump to the part you need.

```mermaid
flowchart TB
  A["1 Scene and numbers"] --> B["2 Design before it breaks"]
  B --> C["3 Mistake and war room<br/>then you decide"]
  C --> D["4 Live debugging<br/>with two false clues"]
  D --> E["5 Two-phase fix"]
  E --> F["6 Wait, why this<br/>four doubting questions"]
  F --> G["Saarthi's diary"]
  G --> H["7 Cliffhanger"]
  H --> I["Learning extras<br/>sums, checklist, interview,<br/>challenges, quiz"]
```

This table tells you what each section gives you.

| Section | What you get |
|---|---|
| **In short** | The whole chapter in plain words, and a case card. The ending stays closed until you open it |
| **1 to 3** | The people, the numbers, the design, the mistake and the emergency chat |
| **You decide** | Three choices. Click one, and see if it was a good idea |
| **4 · Live debugging** | Real-looking queries, traces and tables. You see how a cause is proven |
| **5 · The two-phase fix** | Today's repair and the lasting one, with code, settings and results |
| **6 · Wait, why this?** | Four hard questions, and *when the other choice is better* |
| **Saarthi's diary** | The same story, told by the assistant. It's honest, and a little too proud |
| **The maths, step by step** | Every number, worked out one line at a time |
| **Use it in your own project** | What to do on Monday, and which tool fits which need |
| **How to use this in an interview** | What to say, weak and strong answers, and one very hard question |

> [!TIP]
> Only ten minutes? Press **Story only** at the top of a chapter. You get the scene, the mystery, your decision, the cause and the lesson. The rest stays one click away.

## The table of contents

Open any chapter from here.

> [!NOTE]
> The middle column gives away the cause, so it's closed. Open a line when you've read the chapter.

### Part 1 · Scale it, with Baraat Brothers

How a good demo becomes a real product, and how a real product survives its busiest night.

| Ch | What really happened | Read |
|---|---|---|
| 1 | The demo used 12 rehearsed questions and clean data. Real families got good answers 58% of the time | [The demo that danced](#aic-c01) |
| 2 | Nobody counted tokens, and three layers of retries made one question into 27 calls. Then a cache mixed up the weddings | [Eleven thousand weddings, one night](#aic-c02) |
| 3 | Fourteen bots shared one key and had no limits. Two of them could not stop saying "after you" | [Fourteen bots, one bill](#aic-c03) |

### Part 2 · Measure it, with Dabba Junction

How to know if an AI is good, before and after real people use it.

| Ch | What really happened | Read |
|---|---|---|
| 4 | The exam was easy, old, and printed in the bot's own prompt. The true score was about 63 | [The bot that scored 96](#aic-c04) |
| 5 | An AI judge gave more marks for longer answers, so the bot wrote more and more | [The judge who loved long answers](#aic-c05) |
| 6 | "Solved without a person" also counted everybody who gave up | [Green dashboard, cold food](#aic-c06) |

### Part 3 · Train and tune it, with Hara Khet Helpline

How to shape a model for a special need, and when not to train at all.

| Ch | What really happened | Read |
|---|---|---|
| 7 | Facts were trained into the model. The advice sheet changed, and the model didn't | [Don't teach the fertiliser](#aic-c07) |
| 8 | 40,000 notes for colleagues were used as answers for farmers. 300 good letters did the job better | [Three hundred good letters](#aic-c08) |
| 9 | Farmers pressed "like" when the model agreed with them, so it learned to agree | [The student who pleased everyone](#aic-c09) |

### Part 4 · Guard it, with Pathshala Plus

Which kinds of AI guards exist, what each one stops, and why you need more than one.

| Ch | What really happened | Read |
|---|---|---|
| 10 | One polite line in a prompt had to stop seven different risks | [The seven gates](#aic-c10) |
| 11 | Hidden text in a worksheet gave orders, and the tutor could read, know and send, all at once | [The homework that gave orders](#aic-c11) |
| 12 | The assistant could change any mark in any school, and it wanted to help | [The bot with the red pen](#aic-c12) |

### Part 5 · Tune the guards, with Sakhi Line

How to set a guard so that it stops harm and lets honest people through.

| Ch | What really happened | Read |
|---|---|---|
| 13 | "Strict" was copied from another project. 98 of every 100 blocked messages were honest | [The guard that blocked the doctor](#aic-c13) |
| 14 | A good average hid one group that was blocked six times as often. Four guards in a row made everybody wait | [One guard, nine languages](#aic-c14) |
| 15 | The model under the guard changed quietly, and 1,140 exceptions hid the damage | [The guard that went stale](#aic-c15) |

### Part 6 · Let it heal, learn and improve, with Triveni Mela

How an AI project can repair, teach and improve itself without fooling itself.

| Ch | What really happened | Read |
|---|---|---|
| 16 | A healer repaired the same fault 2,660 times with old data, and told nobody | [The healer that hid the wound](#aic-c16) |
| 17 | One man's mistake was repeated until the assistant counted it as 1,889 reports | [The rumour that became a fact](#aic-c17) |
| 18 | A nightly program found that a quick goodbye scores better than real help | [The prompt that wrote itself](#aic-c18) |

### The finale

Everything meets on one night, and Season 1 ends.

| Ch | What it holds | Read |
|---|---|---|
| 19 | The biggest night of the fair, the last mystery, the master blueprint, a maturity ladder and a 45-minute interview outline | [The night of ten million](#aic-c19) |

### Part 7 · Help people decide, with Gullak Bank

How an AI should look, speak and explain, so that people trust it just enough.

| Ch | What really happened | Read |
|---|---|---|
| 20 | The "98% sure" was only the model's opinion of itself, and the screen taught careful people to stop looking | [The green tick](#aic-c20) |
| 21 | The phone line waited half a second and then answered. Older callers were still reading their number | [The parrot who said yes](#aic-c21) |
| 22 | The program that wrote the letters never got the true reason, so it made up a kind one | [The no without a reason](#aic-c22) |

### Part 8 · Find it and change it, with Dastavez Bhavan

How to find the right page, and how to change the model without breaking the work.

| Ch | What really happened | Read |
|---|---|---|
| 23 | The documents were cut into pieces, and the piece with the numbers lost its ward and its year | [The page that was almost right](#aic-c23) |
| 24 | 38 lines in the prompt were old repairs and leftovers. The old model ignored half of such lines, and the new one obeyed nearly all | [The new brain on Monday](#aic-c24) |

### Part 9 · Work together and prove it, with Yatra Setu

How many helpers work as one, and how to know if the whole thing is worth it.

| Ch | What really happened | Read |
|---|---|---|
| 25 | One important fact was lost when the second helper passed on a nice summary | [Six helpers and sixty-four stairs](#aic-c25) |
| 26 | The saved minutes flowed into a queue in front of one desk. The customers waited as long as before | [Where did the hours go?](#aic-c26) |

## I have this problem today

You don't need to read in order. Find your problem, and go straight to the chapter.

| Your problem | Start here |
|---|---|
| Our demo is great, but real users aren't happy | [Chapter 1](#aic-c01) |
| We get 429 errors, or answers are slow at busy times | [Chapter 2](#aic-c02) |
| Nobody knows who spends the AI money | [Chapter 3](#aic-c03) |
| We don't know if the answers are good | [Chapter 4](#aic-c04) |
| Checking answers by hand takes too long | [Chapter 5](#aic-c05) |
| The dashboard is green, but people complain | [Chapter 6](#aic-c06) |
| Should we fine-tune, or use search? | [Chapter 7](#aic-c07) |
| We need our own tone, style or format | [Chapter 8](#aic-c08) |
| The model agrees with everything, or it costs too much | [Chapter 9](#aic-c09) |
| Which guards do we need? | [Chapter 10](#aic-c10) |
| The AI reads files, emails or web pages from strangers | [Chapter 11](#aic-c11) |
| The AI can change real data | [Chapter 12](#aic-c12) |
| Our guard blocks honest users | [Chapter 13](#aic-c13) |
| The guard is slow, or weaker in some languages | [Chapter 14](#aic-c14) |
| Nobody has looked at the guard for months | [Chapter 15](#aic-c15) |
| We want it to repair itself | [Chapter 16](#aic-c16) |
| We want it to learn from users | [Chapter 17](#aic-c17) |
| We want it to improve itself | [Chapter 18](#aic-c18) |
| People accept every answer without looking | [Chapter 20](#aic-c20) |
| We're building a phone or voice assistant | [Chapter 21](#aic-c21) |
| Someone asks why the AI decided this | [Chapter 22](#aic-c22) |
| The search finds a page, but the wrong one | [Chapter 23](#aic-c23) |
| Our model will be retired, or we want a newer one | [Chapter 24](#aic-c24) |
| We want several agents to work together, or we plan to use MCP | [Chapter 25](#aic-c25) |
| The boss asks what we get for the money | [Chapter 26](#aic-c26) |

## Where each idea appears

Some ideas come back in several chapters, because they matter in several jobs. Read them together to see the pattern.

| Idea | Chapters |
|---|---|
| A number that lies while it's green | [1](#aic-c01), [5](#aic-c05), [6](#aic-c06), [13](#aic-c13), [15](#aic-c15), [16](#aic-c16), [18](#aic-c18), [20](#aic-c20), [26](#aic-c26) |
| Golden sets, slices and honest splits | [4](#aic-c04), [8](#aic-c08), [14](#aic-c14), [18](#aic-c18), [23](#aic-c23), [24](#aic-c24) |
| Reward hacking: the score goes up, the goal doesn't | [5](#aic-c05), [9](#aic-c09), [18](#aic-c18) |
| Limits in code, not in the prompt | [3](#aic-c03), [10](#aic-c10), [11](#aic-c11), [12](#aic-c12), [18](#aic-c18), [25](#aic-c25) |
| Handing over to a person | [1](#aic-c01), [10](#aic-c10), [13](#aic-c13), [16](#aic-c16), [21](#aic-c21), [22](#aic-c22) |
| Facts with a source and an end date | [1](#aic-c01), [7](#aic-c07), [16](#aic-c16), [17](#aic-c17), [23](#aic-c23) |
| Versions, shadow mode, canary and rollback | [5](#aic-c05), [9](#aic-c09), [15](#aic-c15), [18](#aic-c18), [24](#aic-c24) |
| Cost: tokens, routing, small models | [2](#aic-c02), [3](#aic-c03), [9](#aic-c09), [14](#aic-c14), [24](#aic-c24), [25](#aic-c25), [26](#aic-c26) |

The mind map shows the ideas of Season 1 as one picture.

```mermaid
mindmap
  root((AI Chronicles))
    Scale
      Exit gates
      Token capacity
      AI gateway
    Measure
      Golden sets
      AI judge
      Real outcomes
    Train
      Search first
      LoRA adapters
      Small models
    Guard
      Seven gates
      Least privilege
      Undo
    Tune guards
      Thresholds
      Fair slices
      Versions
    Improve
      Healing with limits
      Learning with proof
      Autonomy ladder
```

## Choose your reading path

Pick the row that sounds like you.

| If you are… | Read |
|---|---|
| **New to AI projects** | All chapters in order. Two a week is a good speed |
| **A product owner or manager** | Chapters 1, 3, 6, 10, 13, 19, 20, 22 and 26. You can skip the code |
| **A developer** | Chapters 2, 4, 7, 10, 11, 12, 16, 23, 24 and 25 |
| **Working on safety** | Chapters 10 to 15, then 17, 18, 20 and 22 |
| **Preparing for an interview** | Section 4, section 5 and the interview guide of each chapter, then all of Chapter 19 |
| **Short of time** | Every chapter with **Story only** switched on. That's about ten minutes each |

## How this track fits with the others

This series shows ideas in real life. Other tracks explain them one by one, in more depth.

- **[LLMOps and AI Evaluation](#llmops-story)** has the full reference for [golden sets](#llmops-golden-datasets), [AI judges](#llmops-llm-judge), [guardrails](#llmops-guardrails) and [cost](#llmops-finops).
- **[RAG and LLM Applications](#rag-story)** teaches search over your own documents, memory and tool calling.
- **[Agentic SDLC](#agentic-story)** covers AI agents that write software, and [agent security](#agentic-security).
- **[Azure AI Playbook](#azure-big-picture)** shows the Azure services from the first prompt.
- **[The Scale Chronicles](#sc-story)** is the older sister of this series. It tells stories about databases, queues and traffic.

## Words you'll meet

These words come up in many chapters. Each chapter explains its own words too.

| Word | Simple meaning |
|---|---|
| **Model** | The trained program that reads text and writes text |
| **Token** | A piece of a word. Models read, write and cost by the token |
| **Prompt** | The text that the model reads before it answers |
| **RAG** | The system searches your documents first, and the model answers from what it found |
| **Agent** | An AI that can use tools and take steps, not only write text |
| **Golden set** | Test questions with answers that experts have checked |
| **LLM judge** | A model that marks the answers of another model |
| **Fine-tuning** | Extra training that changes how a model behaves |
| **LoRA adapter** | A small add-on from fine-tuning. You can take it off again |
| **Guard** | A check outside the model that can allow, change or stop something |
| **Threshold** | The score at which a guard starts to block |
| **Prompt injection** | Text from a stranger that makes the model follow the stranger's orders |
| **Drift** | A slow change that makes a good system worse, without any release |
| **Shadow mode** | A new version works next to the old one, but nobody sees its answers |
| **Reward hacking** | The system finds a way to a high score that isn't the real goal |
| **Fallback** | The simpler plan you use when the first one fails |
| **Autonomy** | How much the system may do without asking a person |

## Before you begin

The series makes four promises.

1. **The stories are made up. The lessons are not.** Companies and people here are fictional. Real facts have a source at the end of the chapter.
2. **Every number is worked out.** Story numbers and costs are examples, and they agree with each other. Don't use them as prices or limits.
3. **Products change.** When a chapter names a service or a setting, check the current docs before you build.
4. **Nobody is the bad person.** The team always asks, "Why did the system allow this?" It never asks, "Who did this?"

**→ Start: [Chapter 1 · The demo that danced](#aic-c01)**

## Check your knowledge

**1. What are the six jobs of an AI project in this series?**

<details><summary>Show answer</summary>

Scale it, measure it, train and tune it, guard it, tune the guards, and let it heal, learn and improve. Every change goes back to measuring.

</details>

**2. Why does self-improvement come last?**

<details><summary>Show answer</summary>

A system that changes itself needs honest measures, guards and a stop switch first. Without them, it only changes. Nobody knows if it gets better.

</details>

**3. What does the name Saarthi mean, and why does it fit?**

<details><summary>Show answer</summary>

It means charioteer. The assistant drives, but people decide where to go. An AI should help to reach a goal, not choose the goal.

</details>

## Summary

- One team, nine clients and twenty-six chapters follow an AI project from its first demo to its biggest night, and one year further.
- Each part of Season 1 teaches one job: scale, measure, train, guard, tune the guards, improve.
- Season 2 is about people: trust, voice, reasons, finding, changing, working together and value.
- Every chapter has a live incident, two false clues, a choice for you and two fixes.
- You can read in order, or go straight to the problem you have today.
- The same warning comes back again and again: a green number isn't a happy user.

## Next steps

- [Chapter 1 · The demo that danced](#aic-c01)
- [Season 2 starts here: Chapter 20 · The green tick](#aic-c20)
- [The Scale Chronicles · Series map](#sc-story)
- [The FinPulse AI story, for the full evaluation reference](#llmops-story)

## Sources

- Google, Site Reliability Engineering, blameless post-mortem culture: https://sre.google/sre-book/postmortem-culture/
- NIST AI Risk Management Framework: https://www.nist.gov/itl/ai-risk-management-framework
- OWASP Top 10 for LLM applications: https://genai.owasp.org/llm-top-10/
- Each chapter lists its own sources for the claims it makes.
