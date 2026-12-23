---
title: The Security Case Files · The map of all cases
track: The Security Case Files
date: 2026-12-23
summary: Six people above a locksmith's shop, one year and twelve cases about security. Use this map to meet the team, to find the case that fits your question, and to choose a reading path.
---

This page is your map to The Security Case Files. It's a course about security for people who build software, told as twelve small detective stories. Use it to meet the people, to learn how a case works, and to find the place where you want to start.

## Learning objectives

After reading this page, you'll be able to:

- Say what the big question of the course is, and why it works for nearly every security problem.
- Find your way around the sections of a case.
- Go from a worry at work to one or two cases that may help.
- Choose a reading path as a developer, an architect or a manager.
- Know which other pages on this site go deeper.

## In short

Here's the whole course at a glance. A **case** is one security problem of one client, from the first phone call to the repair. Each case teaches one trick and the guards against it.

The stories follow a small security practice from January to December 2026. In each case, a client calls with a trouble that makes no sense. A strong password didn't help. Two people hold a ticket for the same seat. A company watches its alarms day and night, and still notices nothing. The team follows the tracks, finds the cause and closes the door for good.

This table shows what you get.

| | |
|---|---|
| **Cases** | 12, one for each month of the year |
| **Every case has** | A mystery, an early guess, a decision for you, real-looking logs, a repair in two phases, five other industries, a checklist and 8 questions |
| **Practice** | 24 cards with one trick each, and 24 situations with closed answers |
| **Point of view** | Always the defender's. You learn how to stop, notice and limit. You don't learn how to break in |
| **Level** | Beginner to advanced. You should know roughly what a web app, a database and a log are |

> **Related tracks:** [The 24 trick cards](#lock-cards) · [24 practice situations](#lock-scenarios) · [Security and identity, the deep track](#sec-story) · [The Architecture Atlas](#atl-story)

## Welcome to Tala Chabi

The staircase smells of oil and brass. On the ground floor, a locksmith cuts keys. One floor up is **Tala Chabi**, a small security practice in Lucknow. The name means "lock and key".

The founder is the locksmith's daughter. She grew up between ten thousand keys, and she learned one thing early. People choose a lock with great care. Then they put the spare key under the flowerpot, and tell the milkman.

There's a long table, a whiteboard, and a drawer that always sticks. Digambar, who sells tea downstairs, has just put four glasses on the table. And on the wall hangs the most important thing in the room.

### The key board

When a case is closed, the team hangs an old key on this board. On its paper label stands one sentence: the thing that everybody trusted and nobody checked.

In January, only old house keys hang there, from the time of Damayanti's father. By December, there are twelve new ones. You can read each label at the end of its case.

### The big question

One question goes through the whole course:

> **What did we trust, and who checked it?**

Every system trusts something. A cook trusts the label on the jar. A shop trusts the delivery note. A program trusts the date that another program sends. Trust isn't a mistake, because nobody can check everything. The trouble starts when we trust a thing *without noticing*. Then nobody has decided to accept the risk, and nobody is watching.

So the question has two halves:

- **What did we trust?** Find the silent belief. "The person on the phone is who he says he is." "The clock on this machine is right."
- **Who checked it?** Look for a name, a test or an alarm. If the answer is "somebody, surely", you've found your next piece of work.

## Meet the team

The same six people work on every case. Each one has a field, and a habit that you'll soon recognise.

| Name | Job | How you'll recognise them |
|---|---|---|
| **Damayanti Saxena** | Founder of the practice | Asks "What did we trust?" and then waits. Opens stuck drawers with a hairpin |
| **Trivikram Nair** | Identity and access | Carries 40 keys, and every one has a label |
| **Kalindi Sharma** | Application security tester | Very polite, even to a web page: "May I change this number, please?" |
| **Ratnakar Jena** | Detection and incident lead | Writes the time on everything. His watch is four minutes fast, and he subtracts it aloud |
| **Padmaja Reddy** | Cloud and platform engineer | Deletes things with joy, and keeps a list of all she has switched off |
| **Somnath Bose** | Junior analyst | Suspects a genius in a hoodie, every time. Writes his wrong guesses in a red notebook, and learns most of all |

The clients are just as different. You'll meet the head of operations at a travel agency, the founder of a shop for used books, a woman who fills theatres, and a man who looks after 85 grain stores.

There's one more person in each story: the one who did it. The team only says "the visitor". You never get a name or a face, because it would teach you nothing. The open door teaches you something.

## How a case works

All cases use the same headings. This drawing shows the road of one case, from the phone call to the key.

```mermaid
flowchart TD
  a["The call<br/>people and numbers"] --> b["Your guess<br/>A, B or C"]
  b --> c["The day it<br/>went wrong"]
  c --> d["You decide<br/>what comes first"]
  d --> e["Following<br/>the tracks"]
  e --> f["The root cause"]
  f --> g["Phase A<br/>stop the harm"]
  g --> h["Phase B<br/>close the door"]
  h --> i["A new key<br/>on the board"]
```

- You act twice on this road: once with a guess, and once with a decision.
- The clues are fair. A careful reader can solve the case from the logs.
- The repair always has two parts. The first stops the pain today. The second one changes the design.

This table shows what each part gives you.

| Section | What you get |
|---|---|
| **In short** | The whole case in plain words, and a card of the trick. The ending stays closed until you open it |
| **1 · The call** | The client, the numbers, and three believable causes. Then you make a guess |
| **2 · How it should work** | The mechanism, drawn slowly. You also see who trusts whom, and if anybody checks it |
| **3 · The day it went wrong** | Why it looked right, what happened, the emergency chat, and a decision for you |
| **4 · Following the tracks** | Logs, queries and settings, and one clue that looks true and isn't |
| **5 · The repair** | What to do today, what to build next, and a test that proves it. You also see what got worse |
| **6 · Same trick, five other places** | The trick in five other industries. In one of them, the usual guard is the wrong choice |
| **7 · A new key on the board** | The last scene, the label, and a hint of the next case |
| **The learning part** | Which guard fits when, a Monday checklist, a policy to copy, interview help and a quiz |

Four things on the page react to you:

- **Your guess.** At the end of section 1, you choose what you think is wrong. When the team finds the cause, the page tells you if you were right.
- **You decide.** In section 3, you choose what to do first. You'll see at once if it was a good choice. The page counts your right decisions.
- **The closed ending.** The short version at the top is folded away. Open it if you're in a hurry, or to repeat the case.
- **Story only.** This button at the top of a case shows the call, the bad day, your decision, the cause, the first repair and the lesson. That takes about ten minutes. The rest stays one click away.

> [!TIP]
> Don't skip the guess. Somnath is wrong in nearly every case, and he learns more than anybody else in the room. A wrong guess makes the real cause easy to remember.

### Stop, notice, limit

Every case looks for three guards, not for one. Think of a kitchen. You keep the oil away from the flame. You have a smoke alarm. And there's a lid beside the stove.

| Layer | The question | Example from a kitchen |
|---|---|---|
| **Stop** | What makes this trick fail? | The oil stands far from the flame |
| **Notice** | If it works anyway, who sees it, and how soon? | The smoke alarm rings |
| **Limit** | If nobody sees it for a week, how bad can it get? | A lid, a closed door, a fire blanket |

Most teams spend nearly everything on the first layer. But each stop fails one day. Each case also asks what a guard costs the people who only want to work. Security that hurts too much gets switched off.

## How to use this course

A full case takes about 40 minutes of reading. **Story only** takes about ten minutes. Here are four good ways to use them.

### Alone, one case at a time

1. Read sections 1 to 3. Make your guess and your decision before you read on.
2. Read section 4 slowly, like a detective. Stop before "The root cause", and say aloud what you think.
3. Read the repair, and then two of the five other places. Take the ones closest to your work.
4. Do the first two lines of the Monday checklist with your own system.

### With your team, in one hour

1. Before the meeting, everybody reads the case up to "You decide", and no further.
2. Collect the decisions on paper. The person with the rarest answer speaks first.
3. Open the ending together. Talk about the cause for ten minutes, without blame.
4. Spend the last half hour on one question: "What do *we* trust here, and who checks it?"

### Before an interview

Take one case a day, and tell it aloud in three minutes: trouble, tracks, cause, three guards, price. Then use the [interview banks](#sec-interview-tier1) of the security track for short questions.

### In ten minutes a day

Switch on **Story only** and read one case a day. After twelve days, take two [trick cards](#lock-cards) or one [practice situation](#lock-scenarios) with your morning tea.

> [!IMPORTANT]
> The course shows weak code, so that you can recognise and repair it. Test only your own systems, or systems where you have written permission. "I only wanted to help" isn't permission.

## All twelve cases

Open any case from this table. Each client tells you the trouble in their own words. You can start anywhere, but keep Case 12 for the end. It uses all the others.

> [!NOTE]
> The last column gives away the cause, so it's closed. Open a line when you've read the case.

| Case | The client tells you | You learn | What really happened |
|---|---|---|---|
| [1 · The login from two cities](#lock-c01) | **Yatra Mitra**, a travel agency. "Somebody changed the bank accounts of 22 refunds, in our colleague's name. But she has a strong password, *and* she confirms each sign-in on her phone!" | Kinds of second step, passkeys, sessions, and what a help desk should ask | The second step proved who signed in, but not where. A copy of the sign-in page passed everything on in real time, and kept the session |
| [2 · The key nobody took back](#lock-c02) | **Chaska**, food for 900 office canteens. "Our cloud bill tripled in one weekend. But our customers are offices, and they were closed!" | The life of a secret, from its birth to its end, and how programs can sign in without one | A key had stood in the code 14 months before. It was deleted from the file, but never made invalid. And it opened everything |
| [3 · The invoice with the right logo](#lock-c03) | **Dhaga Exports**, textiles. "We paid the right supplier the right amount, three times. She never got it." | Payment fraud, what mail checks can and can't do, copied voices, and the first hour with the bank | The mail was real. It came from the supplier's own mailbox, which a visitor could read. The new bank details were confirmed over the same channel that asked for them |
| [4 · The neighbour's report](#lock-c04) | **Swasth Lab**, medical tests in 40 towns. "A patient typed in the number of his report, and read somebody else's." | Rules for who may see what, where to put them, and tests with two users | The API checked that you were signed in. It never checked that the report was yours |
| [5 · The search box that took orders](#lock-c05) | **Pothi Bazaar**, used books. "318 rare books cost 1 rupee, and a horse blinks in one of our reviews." | The injection family, safe queries, safe pages, and what a web firewall can do | Text from outside was treated as an instruction, in three different places |
| [6 · The ticket anybody could print](#lock-c06) | **Rang Manch**, theatre and concert tickets. "212 people stand at the gate. Their tickets look perfect, and their seats are taken." | Encoding, encrypting, hashing and signing, one by one, and gates without a network | The code on the ticket was made unreadable, but not signed. And the gate didn't write down which tickets were used |
| [7 · The package with the friendly name](#lock-c07) | **Gaadi Seva**, bookings for car repair. "One hour after a normal update, a stranger used our deploy key." | Dependencies, lock files, pipelines, and proof of where a build comes from | The build machine ran code of strangers while it held the keys of production |
| [8 · The cupboard on the pavement](#lock-c08) | **Shiksha Setu**, school admissions. "A parent found a list of 61,000 applications. With a search engine!" | Cloud settings, sharing links, a map of your data, and telling the people concerned | One sharing link, made for one file, opened the whole cupboard for ten years. Nobody had a list of which data lay where |
| [9 · The colleague who left in March](#lock-c09) | **Godown Grid**, 85 grain stores. "He left in March. In August, his account changes our stock limits at night." | Accounts from the first day to the last, admin rights on loan, and reviews that work | The colleague was innocent. A night job still ran under his name, and a second person knew its password. In 31 systems, nobody could say who stood behind an account |
| [10 · The alarm that rang four thousand times](#lock-c10) | **Bijli Mitra**, electricity bills for 3 million homes. "Strangers knew the exact bills of 43 homes. We watch our alarms day and night, and everybody says that nothing rang." | What to log, sums about false alarms, and an owner for each alarm | Alarms were switched on because a tool offered them. Nobody had decided what each one should make a person do, so the right one was closed after 11 seconds |
| [11 · The morning every file had the same ending](#lock-c11) | **Kagaz Press**, school books. "Monday, 6 a.m., and not one file opens. School starts in three weeks." | The first hour of ransomware, safe copies, the order of a restore, and practice at a table | The backups trusted the same administrator account as everything else, so they were deleted first. And nobody had ever tried a full restore |
| [12 · The man with four glasses of tea](#lock-c12) | **Udan Khatola**, a city ropeway. "A review found 34 weak points. We open in 19 days, and there's time for six." | Threat modelling, ranking risks, a security plan for a small team, and all eleven lessons in one system | The team guarded what stood in the drawing, and not what it trusted without noticing |

## From your worry to a case

You don't need to read in order. Start with what keeps you awake. This drawing shows five kinds of worry, and the cases that speak about each one.

```mermaid
flowchart TD
  q["What worries<br/>you most?"]
  p1["People and<br/>sign-in"]
  p2["Our own<br/>application"]
  p3["Keys and code<br/>from others"]
  p4["Data in<br/>the cloud"]
  p5["Would we<br/>notice, and<br/>recover?"]
  c1["Cases<br/>1, 3 and 9"]
  c2["Cases<br/>4, 5 and 6"]
  c3["Cases<br/>2 and 7"]
  c4["Case 8"]
  c5["Cases<br/>10 and 11"]
  z["Case 12<br/>all together"]
  q --> p1 --> c1 --> z
  q --> p2 --> c2 --> z
  q --> p3 --> c3 --> z
  q --> p4 --> c4 --> z
  q --> p5 --> c5 --> z
```

- All roads end at Case 12, where one project needs every lesson.
- If you have two worries, start with the one where a loss would hurt a customer.
- If you can't name a worry, take Case 10. It asks if you would notice anything at all.

### Which case answers which question

Find the sentence that you've heard this month. The last column takes you to a card with the short facts.

> [!NOTE]
> A card explains the trick in the open. If you'd like to solve the case yourself, read the case first.

| What people say | Read | Card to compare |
|---|---|---|
| "We have a second step, so we're safe" | [Case 1](#lock-c01) | [The sign-in page in the middle](#lock-cards/h-the-sign-in-page-in-the-middle) |
| "Where do our passwords and keys live? Does anybody know?" | [Case 2](#lock-c02) | [The key that got out](#lock-cards/h-the-key-that-got-out) |
| "The supplier has a new bank account. Please pay today" | [Case 3](#lock-c03) | [The changed bank account](#lock-cards/h-the-changed-bank-account) |
| "Can one customer see the data of another?" | [Case 4](#lock-c04) | [The neighbour's record](#lock-cards/h-the-neighbour-s-record) |
| "We have a web firewall for that" | [Case 5](#lock-c05) | [Text that becomes an order](#lock-cards/h-text-that-becomes-an-order) |
| "Our tickets must also work without a network" | [Case 6](#lock-c06) | [The home-made pass](#lock-cards/h-the-home-made-pass) |
| "It's only a small package, and everybody uses it" | [Case 7](#lock-c07) | [The package with a similar name](#lock-cards/h-the-package-with-a-similar-name) |
| "I'll just send you a link to the folder" | [Case 8](#lock-c08) | [The generous link](#lock-cards/h-the-generous-link) |
| "She left in spring. Are all her accounts closed?" | [Case 9](#lock-c09) | [The shared or forgotten account](#lock-cards/h-the-shared-or-forgotten-account) |
| "Ignore that alarm. It always rings" | [Case 10](#lock-c10) | [The visitor in the noise](#lock-cards/h-the-visitor-in-the-noise) |
| "Of course we have backups" | [Case 11](#lock-c11) | [The backup that was deleted first](#lock-cards/h-the-backup-that-was-deleted-first) |
| "We can't fix everything. Where do we start?" | [Case 12](#lock-c12) | [24 tricks at a glance](#lock-cards/h-24-tricks-at-a-glance) |

## Choose your reading path

Three paths fit most readers. All of them end with Case 12.

### Path 1 · The developer

You write code, and you review the code of others. You need the tricks that live in your own files.

1. [Case 4](#lock-c04) shows the most common hole in APIs. You can test for it this afternoon.
2. [Case 5](#lock-c05) shows how text turns into orders, in SQL, in pages and in AI.
3. [Case 2](#lock-c02) is about keys, and about living without them.
4. [Case 7](#lock-c07) looks at the code that you didn't write, and at your pipeline.
5. [Case 6](#lock-c06) sorts the words encrypt, hash and sign for ever.
6. [Case 1](#lock-c01) and [Case 10](#lock-c10) teach you what your sign-in and your logs should do.

### Path 2 · The architect or tech lead

You decide where the walls and the doors are. You need the borders, the identities and the plan for a bad day.

1. [Case 1](#lock-c01), because identity is the first wall of nearly every system.
2. [Case 4](#lock-c04) and [Case 9](#lock-c09), for who may do what, and for how long.
3. [Case 7](#lock-c07) and [Case 8](#lock-c08), for the pipeline and the cloud.
4. [Case 10](#lock-c10) and [Case 11](#lock-c11), for noticing and recovering. They change designs more than most people expect.
5. [Case 12](#lock-c12), for the method: draw, ask, rank, decide.

### Path 3 · The manager or product owner

You decide about money, people and time. You can skip the code. Read these with **Story only**, and then read "Which guard, when" at the end.

1. [Case 3](#lock-c03), because payment fraud needs a rule, not a tool.
2. [Case 9](#lock-c09), about people who join, change jobs and leave.
3. [Case 11](#lock-c11), about the worst Monday of the year. It has a decision that only you can make.
4. [Case 8](#lock-c08), about data, and about telling people when it got out.
5. [Case 10](#lock-c10), about what a night shift can really do.
6. [Case 12](#lock-c12), about choosing six things from thirty-four.

Then take one situation from [part D of the practice page](#lock-scenarios/h-part-d-planning-money-and-people) into your next team meeting.

## Practise with cards and situations

Reading about tricks isn't enough. You learn to notice them by looking for them. Two pages help you with that:

- **[The trick cards](#lock-cards)** show 24 tricks, one on each card. Many of them don't have a case of their own.
- **[The practice situations](#lock-scenarios)** put you in a room with too little time. Often the best answer is small, cheap, or simply "ask first". Sometimes more security is the wrong choice.

## How this course fits with the security track

The case files ask, "What did we trust, and what do we do now?" Another track on this site, [Security and identity](#sec-story), goes deeper into the technology. It explains protocols, tokens and Azure settings in full detail. So take a case first, to understand the problem. Go there when you want to build.

| Track or page | Go there when you want… | Fits with |
|---|---|---|
| [Tokens under the hood](#sec-tokens) | To know what's inside a token, and how to check one | Cases 1 and 6 |
| [OAuth and OIDC flows](#sec-oauth-flows) | The steps of a modern sign-in, with passkeys and sessions | Case 1 |
| [Entra ID and authorisation models](#sec-entra-authz) | Roles, attributes, relations, and rules for sign-in | Cases 1, 4 and 9 |
| [Managed identities and Key Vault](#sec-managed-identity) | Programs that sign in without a stored secret | Cases 2 and 7 |
| [Zero Trust](#sec-zero-trust) | Networks and applications that trust nobody just for being inside | Cases 8 and 11 |
| [Practical threat modelling](#sec-threat-modeling) | The full method, with templates | Case 12 |
| [OWASP for web and APIs](#sec-owasp-web-api) | Weak code and strong code for the common holes | Cases 4 and 5 |
| [OWASP for LLMs](#sec-owasp-llm) | The risks of systems with an AI inside | Case 5 |
| [Secure pipelines and incident response](#sec-devsecops) | Gates in the pipeline, roles and steps on a bad day | Cases 7, 10 and 11 |
| [Security cheat sheet](#sec-cheatsheet) | One page with tables to keep open | All cases |

Some pages outside the security track help too:

- [A gate for hidden orders to an AI](#aic-c11) and [guards around a model](#aic-c10), from the AI Chronicles.
- [Calm incident command](#sre-incident-command) and [blameless reviews](#sre-postmortems-chaos), for the hours and days after an alarm.
- [Availability and recovery on Azure](#az-bcdr), for zones, regions and restore goals.

## Words you'll meet

These words come up in many cases. Each case explains its own words too.

| Word | Simple meaning |
|---|---|
| **Guard, or control** | Anything that stops a trick, notices it or limits the damage |
| **Authentication** | Proving who you are |
| **Authorisation** | Deciding what you may do |
| **Session** | The time after a sign-in in which the system still remembers you |
| **Secret** | A password, key or token that opens something for whoever holds it |
| **Least privilege** | Each person and each program gets only the rights that the job needs |
| **Trust boundary** | A line in a drawing. On the other side, somebody else has control |
| **Incident** | An event that harms your data or your service, or soon could |

## Before you begin

The course makes five promises.

1. **The stories are made up. The lessons are not.** All clients and people are invented. Real facts have a source at the end of the case.
2. **You stay on the defender's side.** You see weak code, tracks in the logs, the repair and its test. You don't get a recipe for breaking in.
3. **Nobody inside is stupid or guilty.** The team asks, "Why did the design allow this?" Whoever clicked and called quickly gets a thank-you.
4. **Each guard shows its price.** More clicks, more time, more money, or a slower Friday. You decide if it's worth it.
5. **Law stays with the experts.** Duties to report differ by country and change over time. The cases tell you when to call your legal team, and what to have ready.

**→ Start: [Case 1 · The login from two cities](#lock-c01)**

## Check your understanding

**1. What does the team write on the label of each key, and why not the name of the visitor?**

<details><summary>Answer</summary>

They write the one thing that everybody trusted and nobody checked. You can repair that. The name of the visitor changes nothing, because the same open door would let the next one in.

</details>

**2. Your team has a very good stop for a trick. A colleague says, "Then we don't need logs for it." What do you answer?**

<details><summary>Answer</summary>

Each stop can fail, or somebody switches it off for a day and forgets. Without the second layer, you wouldn't notice. Ask how long it would take you to see it, and how bad it could get until then.

</details>

**3. You have a strange feeling about a website that isn't yours. May you try the check from a case on it?**

<details><summary>Answer</summary>

No, not without written permission from its owner. Tell the owner what you saw, and stop there. Many companies publish an address for such reports.

</details>

## Key takeaways

- One question carries the whole course: "What did we trust, and who checked it?"
- Twelve cases teach twelve kinds of silent trust. The cards add more tricks.
- Make your guess and your decision before you read on. That's where the learning happens.
- Look for three guards each time: one that stops, one that notices, and one that limits the damage.
- Every guard has a price for the people who only want to work. Say it aloud.
- Nobody inside is the bad person. The design is what you can repair.

## What next?

- Begin with [Case 1 · The login from two cities](#lock-c01).
- Or see all tricks in one table: [the trick cards](#lock-cards).
- Or test yourself at once: [24 practice situations](#lock-scenarios).

Two questions for your team:

1. Which sentence from the table of questions did you hear last week?
2. What do you trust in your system that nobody has checked this year?

## Sources

- Threat Modeling Manifesto, with the four questions behind Case 12: https://www.threatmodelingmanifesto.org/
- OWASP Top 10:2025, the common risks of web applications: https://owasp.org/Top10/2025/0x00_2025-Introduction/
- NIST Cybersecurity Framework, which also asks you to detect, respond and recover: https://www.nist.gov/cyberframework
- MITRE ATT&CK, a public catalogue of real attack steps: https://attack.mitre.org/
- Security.txt, a standard place for the address where people can report a hole: https://www.rfc-editor.org/rfc/rfc9116
- Each case lists its own sources for the facts that it uses.
